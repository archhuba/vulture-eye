import * as THREE from 'three';
import type { HoveredPropInfo, Language, PropId } from '../types';
import {
  VOICE_MANIFEST,
  getVoiceCueDurationSec,
  playVoiceCue,
  runLockedSequence,
  type VoiceCueId,
} from './voiceDialogueManager';

export type ChessPieceKind = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K';
export type ChessColor = 1 | -1; // 1 = White (Player), -1 = Black (Old Man)

export interface ChessMove {
  from: number;
  to: number;
  promotion?: ChessPieceKind;
  capture: number;
  enPassantCaptureSq?: number;
}

export interface ChessAudioOptions {
  sfxVolume: number;
  muted: boolean;
}

export interface ChessSubtitleOptions {
  subtitlesEnabled: boolean;
  sdhSubtitles: boolean;
  englishSubtitles: boolean;
}

export interface ChessPuzzleCallbacks {
  onEnterFocus: () => void;
  onExitFocus: () => void;
  onOldManTaunt: (remark: string) => void;
  onChessCheckmate: () => void;
  onLockBedroomDoorSilent?: () => void;
  getLanguage: () => Language;
  getAudioOptions: () => ChessAudioOptions;
  getSubtitleOptions?: () => ChessSubtitleOptions;
}

const SQ_SIZE = 0.432 / 8; // 0.054 m per square
const BOARD_Y = 0.787; // Flush on boardTop inside chessAreaGroup
const MATE_SCORE = 100000;
const AI_THINK_DELAY = 0.6;
const SEARCH_DEPTH = 4;

// Piece codes in Int8Array(64): 0 = empty, +1..+6 = White, -1..-6 = Black
const EMPTY = 0;
const W_PAWN = 1;
const W_KNIGHT = 2;
const W_BISHOP = 3;
const W_ROOK = 4;
const W_QUEEN = 5;
const W_KING = 6;

const PIECE_VALUES = [0, 100, 320, 330, 500, 900, 20000];

const WHITE_PAWN_RANK_BONUS = [0, 8, 18, 34, 58, 105, 220, 0];
const BLACK_PAWN_RANK_BONUS = [0, 240, 120, 72, 42, 22, 10, 0];

const OLD_MAN_TAUNTS = [
  'عجله داری... همیشه عجله داشتی. دوباره بچین.',
  'این همه سال گذشته و هنوز همون اشتباهِ تکراری رو می‌کنی... از نو.',
  'با این بی‌فکری فقط خودت رو در بن‌بست می‌ندازی. یه فرصت دیگه بهت می‌دم.',
] as const;

const OLD_MAN_TAUNTS_EN = [
  'Always rushing... you were always in a rush. Set the board again.',
  'All these years later, and you still make the exact same mistake... from the start.',
  'With this carelessness you only trap yourself. I will grant you one more chance.',
] as const;

const _raycaster = new THREE.Raycaster();
const _centerNdc = new THREE.Vector2(0, 0);
const _pointerNdc = new THREE.Vector2();
const _boardWorldPos = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalLook = new THREE.Vector3();
const _localPos = new THREE.Vector3();

function sqIndex(file: number, rank: number): number {
  return rank * 8 + file;
}

function sqFile(idx: number): number {
  return idx & 7;
}

function sqRank(idx: number): number {
  return idx >> 3;
}

function squareToLocalXZ(file: number, rank: number): [number, number] {
  // White sits on +Z (rank 1 = rank 0 -> +3.5*sq), Black on -Z (rank 8 = rank 7 -> -3.5*sq)
  return [(file - 3.5) * SQ_SIZE, (3.5 - rank) * SQ_SIZE];
}

function pieceKindFromAbs(absCode: number): ChessPieceKind {
  switch (absCode) {
    case W_PAWN:
      return 'P';
    case W_KNIGHT:
      return 'N';
    case W_BISHOP:
      return 'B';
    case W_ROOK:
      return 'R';
    case W_QUEEN:
      return 'Q';
    default:
      return 'K';
  }
}

function codeFromKind(kind: ChessPieceKind, color: ChessColor): number {
  const base =
    kind === 'P'
      ? W_PAWN
      : kind === 'N'
        ? W_KNIGHT
        : kind === 'B'
          ? W_BISHOP
          : kind === 'R'
            ? W_ROOK
            : kind === 'Q'
              ? W_QUEEN
              : W_KING;
  return color * base;
}

function positionKey(board: Int8Array, sideToMove: ChessColor, epSq: number): string {
  let key = sideToMove === 1 ? 'w:' : 'b:';
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p !== 0) key += `${i}:${p},`;
  }
  if (epSq >= 0) key += `ep${epSq}`;
  return key;
}

function isSquareAttacked(board: Int8Array, sq: number, byColor: ChessColor): boolean {
  const f = sqFile(sq);
  const r = sqRank(sq);

  // Pawn attacks
  const pawnDir = byColor === 1 ? -1 : 1; // Square from which a pawn of `byColor` attacks `sq`
  const pr = r + pawnDir;
  if (pr >= 0 && pr < 8) {
    const enemyPawn = byColor * W_PAWN;
    if (f > 0 && board[sqIndex(f - 1, pr)] === enemyPawn) return true;
    if (f < 7 && board[sqIndex(f + 1, pr)] === enemyPawn) return true;
  }

  // Knight attacks
  const enemyKnight = byColor * W_KNIGHT;
  const kOffsets = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ];
  for (let i = 0; i < 8; i++) {
    const nf = f + kOffsets[i][0];
    const nr = r + kOffsets[i][1];
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
      if (board[sqIndex(nf, nr)] === enemyKnight) return true;
    }
  }

  // King adjacency
  const enemyKing = byColor * W_KING;
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const kf = f + df;
      const kr = r + dr;
      if (kf >= 0 && kf < 8 && kr >= 0 && kr < 8) {
        if (board[sqIndex(kf, kr)] === enemyKing) return true;
      }
    }
  }

  // Orthogonal rays (Rook / Queen)
  const enemyRook = byColor * W_ROOK;
  const enemyQueen = byColor * W_QUEEN;
  const orthoDirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (let d = 0; d < 4; d++) {
    const df = orthoDirs[d][0];
    const dr = orthoDirs[d][1];
    let cf = f + df;
    let cr = r + dr;
    while (cf >= 0 && cf < 8 && cr >= 0 && cr < 8) {
      const p = board[sqIndex(cf, cr)];
      if (p !== 0) {
        if (p === enemyRook || p === enemyQueen) return true;
        break;
      }
      cf += df;
      cr += dr;
    }
  }

  // Diagonal rays (Bishop / Queen)
  const enemyBishop = byColor * W_BISHOP;
  const diagDirs = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  for (let d = 0; d < 4; d++) {
    const df = diagDirs[d][0];
    const dr = diagDirs[d][1];
    let cf = f + df;
    let cr = r + dr;
    while (cf >= 0 && cf < 8 && cr >= 0 && cr < 8) {
      const p = board[sqIndex(cf, cr)];
      if (p !== 0) {
        if (p === enemyBishop || p === enemyQueen) return true;
        break;
      }
      cf += df;
      cr += dr;
    }
  }

  return false;
}

function findKingSquare(board: Int8Array, color: ChessColor): number {
  const k = color * W_KING;
  for (let i = 0; i < 64; i++) {
    if (board[i] === k) return i;
  }
  return -1;
}

function isInCheck(board: Int8Array, color: ChessColor): boolean {
  const kSq = findKingSquare(board, color);
  if (kSq < 0) return false;
  return isSquareAttacked(board, kSq, (color === 1 ? -1 : 1) as ChessColor);
}

function generateLegalMoves(
  board: Int8Array,
  side: ChessColor,
  epSq: number,
  capturesOnly = false,
): ChessMove[] {
  const moves: ChessMove[] = [];
  const enemySign = side === 1 ? -1 : 1;

  const tryPush = (
    from: number,
    to: number,
    capture: number,
    promotion?: ChessPieceKind,
    enPassantCaptureSq?: number,
  ) => {
    const savedFrom = board[from];
    const savedTo = board[to];
    let savedEp = 0;
    board[from] = EMPTY;
    board[to] = promotion ? codeFromKind(promotion, side) : savedFrom;
    if (enPassantCaptureSq !== undefined) {
      savedEp = board[enPassantCaptureSq];
      board[enPassantCaptureSq] = EMPTY;
    }

    const legal = !isInCheck(board, side);

    board[from] = savedFrom;
    board[to] = savedTo;
    if (enPassantCaptureSq !== undefined) {
      board[enPassantCaptureSq] = savedEp;
    }

    if (legal) {
      moves.push({ from, to, capture, promotion, enPassantCaptureSq });
    }
  };

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p === 0 || Math.sign(p) !== side) continue;
    const abs = Math.abs(p);
    const f = sqFile(sq);
    const r = sqRank(sq);

    if (abs === W_PAWN) {
      const dir = side === 1 ? 1 : -1;
      const startRank = side === 1 ? 1 : 6;
      const promoRank = side === 1 ? 7 : 0;
      const nr = r + dir;

      if (nr >= 0 && nr < 8) {
        // Forward pushes
        const fwd1 = sqIndex(f, nr);
        if (board[fwd1] === EMPTY) {
          if (nr === promoRank) {
            tryPush(sq, fwd1, EMPTY, 'Q');
          } else if (!capturesOnly) {
            tryPush(sq, fwd1, EMPTY);
            if (r === startRank) {
              const fwd2 = sqIndex(f, r + dir * 2);
              if (board[fwd2] === EMPTY) {
                tryPush(sq, fwd2, EMPTY);
              }
            }
          }
        }

        // Diagonal captures & en passant
        for (const df of [-1, 1]) {
          const nf = f + df;
          if (nf < 0 || nf > 7) continue;
          const capSq = sqIndex(nf, nr);
          const target = board[capSq];
          if (target !== EMPTY && Math.sign(target) === enemySign) {
            tryPush(sq, capSq, target, nr === promoRank ? 'Q' : undefined);
          } else if (capSq === epSq) {
            const epPawnSq = sqIndex(nf, r);
            if (board[epPawnSq] === enemySign * W_PAWN) {
              tryPush(sq, capSq, board[epPawnSq], undefined, epPawnSq);
            }
          }
        }
      }
    } else if (abs === W_KNIGHT) {
      const jumps = [
        [-2, -1],
        [-2, 1],
        [-1, -2],
        [-1, 2],
        [1, -2],
        [1, 2],
        [2, -1],
        [2, 1],
      ];
      for (let i = 0; i < 8; i++) {
        const nf = f + jumps[i][0];
        const nr = r + jumps[i][1];
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        const to = sqIndex(nf, nr);
        const target = board[to];
        if (target === EMPTY) {
          if (!capturesOnly) tryPush(sq, to, EMPTY);
        } else if (Math.sign(target) === enemySign) {
          tryPush(sq, to, target);
        }
      }
    } else if (abs === W_KING) {
      for (let df = -1; df <= 1; df++) {
        for (let dr = -1; dr <= 1; dr++) {
          if (df === 0 && dr === 0) continue;
          const nf = f + df;
          const nr = r + dr;
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          const to = sqIndex(nf, nr);
          const target = board[to];
          if (target === EMPTY) {
            if (!capturesOnly) tryPush(sq, to, EMPTY);
          } else if (Math.sign(target) === enemySign) {
            tryPush(sq, to, target);
          }
        }
      }
    } else {
      const dirs: number[][] = [];
      if (abs === W_ROOK || abs === W_QUEEN) {
        dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
      }
      if (abs === W_BISHOP || abs === W_QUEEN) {
        dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
      }
      for (let d = 0; d < dirs.length; d++) {
        const df = dirs[d][0];
        const dr = dirs[d][1];
        let cf = f + df;
        let cr = r + dr;
        while (cf >= 0 && cf < 8 && cr >= 0 && cr < 8) {
          const to = sqIndex(cf, cr);
          const target = board[to];
          if (target === EMPTY) {
            if (!capturesOnly) tryPush(sq, to, EMPTY);
          } else {
            if (Math.sign(target) === enemySign) {
              tryPush(sq, to, target);
            }
            break;
          }
          cf += df;
          cr += dr;
        }
      }
    }
  }

  return moves;
}

function isInsufficientMaterial(board: Int8Array): boolean {
  let wMinor = 0;
  let bMinor = 0;
  let wBishopColor = -1;
  let bBishopColor = -1;

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p === EMPTY) continue;
    const abs = Math.abs(p);
    if (abs === W_PAWN || abs === W_ROOK || abs === W_QUEEN) return false;
    if (abs === W_KNIGHT) {
      if (p > 0) wMinor++;
      else bMinor++;
    } else if (abs === W_BISHOP) {
      const sqColor = (sqFile(sq) + sqRank(sq)) & 1;
      if (p > 0) {
        wMinor++;
        wBishopColor = sqColor;
      } else {
        bMinor++;
        bBishopColor = sqColor;
      }
    }
  }

  if (wMinor === 0 && bMinor === 0) return true;
  if ((wMinor === 1 && bMinor === 0) || (bMinor === 1 && wMinor === 0)) return true;
  if (wMinor === 1 && bMinor === 1 && wBishopColor >= 0 && wBishopColor === bBishopColor) {
    return true;
  }
  return false;
}

function orderMoves(moves: ChessMove[], board: Int8Array): void {
  moves.sort((a, b) => {
    const scoreA =
      (a.capture !== EMPTY ? PIECE_VALUES[Math.abs(a.capture)] * 10 - PIECE_VALUES[Math.abs(board[a.from])] : 0) +
      (a.promotion ? 850 : 0);
    const scoreB =
      (b.capture !== EMPTY ? PIECE_VALUES[Math.abs(b.capture)] * 10 - PIECE_VALUES[Math.abs(board[b.from])] : 0) +
      (b.promotion ? 850 : 0);
    return scoreB - scoreA;
  });
}

function evaluateBoard(board: Int8Array, sideToMove: ChessColor): number {
  if (isInsufficientMaterial(board)) return 0;

  let score = 0;
  let wMat = 0;
  let bMat = 0;
  let wKingSq = -1;
  let bKingSq = -1;

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p === EMPTY) continue;
    const abs = Math.abs(p);
    const r = sqRank(sq);
    const f = sqFile(sq);
    if (p > 0) {
      if (abs === W_KING) {
        wKingSq = sq;
      } else {
        wMat += PIECE_VALUES[abs];
        if (abs === W_PAWN) {
          score += WHITE_PAWN_RANK_BONUS[r];
        } else if (abs === W_ROOK && r === 6) {
          score += 24;
        }
      }
    } else {
      if (abs === W_KING) {
        bKingSq = sq;
      } else {
        bMat += PIECE_VALUES[abs];
        if (abs === W_PAWN) {
          score -= BLACK_PAWN_RANK_BONUS[r];
          // Extra bonus for Black passed pawn advancing unobstructed
          let blocked = false;
          for (let cr = r - 1; cr >= 0; cr--) {
            if (board[sqIndex(f, cr)] > 0) {
              blocked = true;
              break;
            }
          }
          if (!blocked) score -= 22;
        } else if (abs === W_ROOK && r === 1) {
          score -= 24;
        }
      }
    }
  }

  score += wMat - bMat;

  if (wKingSq >= 0 && bKingSq >= 0) {
    const wf = sqFile(wKingSq);
    const wr = sqRank(wKingSq);
    const bf = sqFile(bKingSq);
    const br = sqRank(bKingSq);

    const wCenterDist = Math.abs(wf - 3.5) + Math.abs(wr - 3.5);
    const bCenterDist = Math.abs(bf - 3.5) + Math.abs(br - 3.5);
    const kingDist = Math.abs(wf - bf) + Math.abs(wr - br);

    if (wMat > bMat + 150) {
      // White is ahead: Black wants its King centralized & away from edges to delay mate
      score -= Math.round(bCenterDist * 14);
      score += Math.round((7 - wCenterDist) * 4);
      score += Math.round((14 - kingDist) * 5);
    } else if (bMat > wMat + 150) {
      // Black is ahead: drive White King to edge
      score += Math.round(wCenterDist * 14);
      score -= Math.round((14 - kingDist) * 6);
    } else {
      score += Math.round((bCenterDist - wCenterDist) * 6);
    }
  }

  return sideToMove === 1 ? score : -score;
}

function applyMoveOnTemp(
  src: Int8Array,
  dst: Int8Array,
  move: ChessMove,
  side: ChessColor,
): number {
  dst.set(src);
  const moved = dst[move.from];
  dst[move.from] = EMPTY;
  dst[move.to] = move.promotion ? codeFromKind(move.promotion, side) : moved;
  if (move.enPassantCaptureSq !== undefined) {
    dst[move.enPassantCaptureSq] = EMPTY;
  }
  if (Math.abs(moved) === W_PAWN && Math.abs(sqRank(move.to) - sqRank(move.from)) === 2) {
    return sqIndex(sqFile(move.from), (sqRank(move.from) + sqRank(move.to)) >> 1);
  }
  return -1;
}

// Pre-allocated search board stack for zero-GC Minimax / Alpha-Beta search
const MAX_SEARCH_PLY = 10;
const _searchBoards: Int8Array[] = Array.from(
  { length: MAX_SEARCH_PLY },
  () => new Int8Array(64),
);

function quiescence(
  board: Int8Array,
  side: ChessColor,
  epSq: number,
  alpha: number,
  beta: number,
  ply: number,
): number {
  const standPat = evaluateBoard(board, side);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  if (ply >= MAX_SEARCH_PLY - 1) return alpha;

  const caps = generateLegalMoves(board, side, epSq, true);
  if (caps.length === 0) return alpha;
  orderMoves(caps, board);

  const nextBoard = _searchBoards[ply + 1];
  const nextSide = (side === 1 ? -1 : 1) as ChessColor;

  for (let i = 0; i < caps.length; i++) {
    const nextEp = applyMoveOnTemp(board, nextBoard, caps[i], side);
    const score = -quiescence(nextBoard, nextSide, nextEp, -beta, -alpha, ply + 1);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(
  board: Int8Array,
  side: ChessColor,
  epSq: number,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
): number {
  if (isInsufficientMaterial(board)) return 0;

  const legalMoves = generateLegalMoves(board, side, epSq, false);
  if (legalMoves.length === 0) {
    if (isInCheck(board, side)) {
      return -MATE_SCORE + ply;
    }
    return 0; // Stalemate
  }

  if (depth <= 0 || ply >= MAX_SEARCH_PLY - 2) {
    return quiescence(board, side, epSq, alpha, beta, ply);
  }

  orderMoves(legalMoves, board);

  const nextBoard = _searchBoards[ply + 1];
  const nextSide = (side === 1 ? -1 : 1) as ChessColor;
  let best = -Infinity;

  for (let i = 0; i < legalMoves.length; i++) {
    const nextEp = applyMoveOnTemp(board, nextBoard, legalMoves[i], side);
    const score = -negamax(nextBoard, nextSide, nextEp, depth - 1, -beta, -alpha, ply + 1);
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

function chooseBestMove(
  board: Int8Array,
  side: ChessColor,
  epSq: number,
  depth: number,
): { move: ChessMove | null; score: number } {
  const legalMoves = generateLegalMoves(board, side, epSq, false);
  if (legalMoves.length === 0) {
    return { move: null, score: isInCheck(board, side) ? -MATE_SCORE : 0 };
  }

  orderMoves(legalMoves, board);
  const nextBoard = _searchBoards[1];
  const nextSide = (side === 1 ? -1 : 1) as ChessColor;

  let bestMove = legalMoves[0];
  let bestScore = -Infinity;
  let alpha = -Infinity;
  const beta = Infinity;

  for (let i = 0; i < legalMoves.length; i++) {
    const move = legalMoves[i];
    const nextEp = applyMoveOnTemp(board, nextBoard, move, side);
    const score = -negamax(nextBoard, nextSide, nextEp, depth - 1, -beta, -alpha, 1);
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
    if (score > alpha) alpha = score;
  }

  return { move: bestMove, score: bestScore };
}

/**
 * Procedural Web Audio synthesizer for crisp wooden chess piece taps & King topple clack.
 */
class ChessWoodAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playWoodTap(opts: ChessAudioOptions, heavy = false) {
    if (opts.muted || opts.sfxVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const vol = THREE.MathUtils.clamp(opts.sfxVolume, 0, 1) * (heavy ? 0.56 : 0.42);

    // 1. Short wooden board resonance body thump
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 210 : 275, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 76 : 98, now + 0.055);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(vol * 0.85, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);

    // 2. Crisp wood-on-wood transient click
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = heavy ? 1350 : 1880;
    bp.Q.value = 1.9;

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(vol * 1.15, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    src.connect(bp);
    bp.connect(clickGain);
    clickGain.connect(ctx.destination);
    src.start(now, 0, 0.04);
  }

  public playKingToppleClack(opts: ChessAudioOptions) {
    if (opts.muted || opts.sfxVolume <= 0.001) return;
    this.playWoodTap(opts, true);
    window.setTimeout(() => this.playWoodTap({ ...opts, sfxVolume: opts.sfxVolume * 0.62 }, false), 115);
    window.setTimeout(() => this.playWoodTap({ ...opts, sfxVolume: opts.sfxVolume * 0.3 }, false), 205);
  }

  private wheezeGain: GainNode | null = null;
  private wheezeSrc: AudioBufferSourceNode | null = null;
  private wheezeLfo: OscillatorNode | null = null;

  public startDialogueWheeze(opts: ChessAudioOptions) {
    if (opts.muted || opts.sfxVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopDialogueWheezeImmediate();

    // Build 1.8s filtered pink-ish breath noise buffer
    const len = Math.floor(ctx.sampleRate * 1.8);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.045 * w) / 1.045;
      ch[i] = last * 2.3 + w * 0.24;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 510;
    bp.Q.value = 4.6;

    const masterGain = ctx.createGain();
    const vol = THREE.MathUtils.clamp(opts.sfxVolume, 0, 1) * 0.16;
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(vol, ctx.currentTime + 0.35);

    // Slow, labored inhale/exhale wheezing cadence (~0.42 Hz)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.42;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = vol * 0.72;
    lfo.connect(lfoDepth);
    lfoDepth.connect(masterGain.gain);

    src.connect(bp);
    bp.connect(masterGain);
    masterGain.connect(ctx.destination);

    src.start();
    lfo.start();
    this.wheezeSrc = src;
    this.wheezeLfo = lfo;
    this.wheezeGain = masterGain;
  }

  public stopDialogueWheezeImmediate() {
    if (this.wheezeGain && this.ctx) {
      try {
        this.wheezeGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.wheezeGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      } catch {
        // Ignore
      }
    }
    if (this.wheezeSrc) {
      try {
        this.wheezeSrc.stop();
        this.wheezeSrc.disconnect();
      } catch {
        // Ignore
      }
      this.wheezeSrc = null;
    }
    if (this.wheezeLfo) {
      try {
        this.wheezeLfo.stop();
        this.wheezeLfo.disconnect();
      } catch {
        // Ignore
      }
      this.wheezeLfo = null;
    }
    this.wheezeGain = null;
  }

  public dispose() {
    this.stopDialogueWheezeImmediate();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

interface Piece3DEntry {
  id: number;
  kind: ChessPieceKind;
  color: ChessColor;
  square: number; // 0..63, or -1 if captured
  group: THREE.Group;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  animTime: number;
  animDuration: number;
  animating: boolean;
  arcHeight: number;
  tipped: boolean;
}

interface PendingMoveAnim {
  kind: 'player' | 'ai';
  willCheckmateBlack: boolean;
  onSettled: () => void;
}

export class ChessEndgamePuzzle {
  private callbacks: ChessPuzzleCallbacks;
  private woodAudio = new ChessWoodAudio();

  private chessAreaGroup: THREE.Group | null = null;
  private puzzleRoot = new THREE.Group();
  private boardLight: THREE.PointLight | null = null;
  private tableHoverProxy: THREE.Mesh | null = null;
  private squareHitMeshes: THREE.Mesh[] = [];
  private squareHighlightMeshes: THREE.Mesh[] = [];
  private hoverRingMesh: THREE.Mesh | null = null;
  private checkRingMesh: THREE.Mesh | null = null;

  private ownedGeometries: THREE.BufferGeometry[] = [];
  private ownedMaterials: THREE.Material[] = [];
  private ivoryMat!: THREE.MeshStandardMaterial;
  private ebonyMat!: THREE.MeshStandardMaterial;
  private feltWhiteMat!: THREE.MeshStandardMaterial;
  private feltBlackMat!: THREE.MeshStandardMaterial;
  private brassAccentMat!: THREE.MeshStandardMaterial;

  // Logical chess state
  private board = new Int8Array(64);
  private sideToMove: ChessColor = 1;
  private epSq = -1;
  private halfMoveClock = 0;
  private positionCounts = new Map<string, number>();

  // 3D piece tracking
  private pieces: Piece3DEntry[] = [];
  private nextPieceId = 1;
  private capturedCountWhite = 0;
  private capturedCountBlack = 0;

  // UI & Flow state
  private open = false;
  private hoveredTable = false;
  private selectedSq = -1;
  private legalTargetsForSelected: ChessMove[] = [];
  private hoveredSq = -1;
  private aiThinkTimer = -1;
  private resetPauseTimer = -1;
  private checkmateHoldTimer = -1;
  private checkmateAchieved = false;
  private postCheckmatePhase:
    | 'none'
    | 'king_topple'
    | 'final_dialogue'
    | 'silence_vanish'
    | 'stand_up' = 'none';
  private postCheckmateTimer = 0;
  private isResettingBoard = false;
  private lastTauntIdx = -1;
  private introPlayed = false;
  private pendingMoveAnim: PendingMoveAnim | null = null;
  private kingToppleActive = false;
  private kingToppleProgress = 0;
  private topplingKingGroup: THREE.Group | null = null;

  // Camera focus smoothing & seamless stand-up transition
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private entryCamPos = new THREE.Vector3();
  private standStartPos = new THREE.Vector3();
  private standStartLook = new THREE.Vector3();
  private readonly bedLookWorldPos = new THREE.Vector3(-4.1, 4.58, -23.62);

  // Minimal DOM overlay (Back button + Old Man taunt subtitle only; zero hints/spoilers)
  private overlayRoot: HTMLDivElement | null = null;
  private backBtnEl: HTMLButtonElement | null = null;
  private tauntBannerEl: HTMLDivElement | null = null;
  private tauntSpeakerEl: HTMLDivElement | null = null;
  private tauntTextEl: HTMLParagraphElement | null = null;
  private tauntHideTimer = -1;

  constructor(callbacks: ChessPuzzleCallbacks) {
    this.callbacks = callbacks;
    this.initSharedMaterials();
  }

  private trackGeom<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMaterials.push(m);
    return m;
  }

  private initSharedMaterials() {
    this.ivoryMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xcab996,
        roughness: 0.44,
        metalness: 0.04,
      }),
    );
    this.ebonyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1b1614,
        roughness: 0.38,
        metalness: 0.07,
      }),
    );
    this.feltWhiteMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x203326, roughness: 0.95, metalness: 0 }),
    );
    this.feltBlackMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b1a18, roughness: 0.95, metalness: 0 }),
    );
    this.brassAccentMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8f713a, roughness: 0.36, metalness: 0.55 }),
    );
  }

  public attachToChessArea(chessAreaGroup: THREE.Group): void {
    if (this.chessAreaGroup === chessAreaGroup) return;
    this.chessAreaGroup = chessAreaGroup;
    chessAreaGroup.add(this.puzzleRoot);

    // Subtle moonlight-matched overhead reading light for crisp silhouette contrast on pieces
    const light = new THREE.PointLight(0x9bb5de, 0.32, 2.2, 1.8);
    light.position.set(-0.22, 1.46, 0.14);
    light.castShadow = false;
    this.puzzleRoot.add(light);
    this.boardLight = light;

    // Invisible hover proxy over the chessboard & table surface for first-person interaction
    const proxy = new THREE.Mesh(
      this.trackGeom(new THREE.BoxGeometry(0.68, 0.24, 0.68)),
      this.trackMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    proxy.position.set(0, 0.81, 0);
    this.puzzleRoot.add(proxy);
    this.tableHoverProxy = proxy;

    // 64 invisible square hit planes + subtle highlight plates
    const hitGeom = this.trackGeom(new THREE.PlaneGeometry(SQ_SIZE * 0.98, SQ_SIZE * 0.98));
    const hitMat = this.trackMat(new THREE.MeshBasicMaterial({ visible: false }));
    const hlGeom = this.trackGeom(new THREE.RingGeometry(SQ_SIZE * 0.22, SQ_SIZE * 0.38, 24));

    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const idx = sqIndex(file, rank);
        const [lx, lz] = squareToLocalXZ(file, rank);

        const hitMesh = new THREE.Mesh(hitGeom, hitMat);
        hitMesh.rotation.x = -Math.PI / 2;
        hitMesh.position.set(lx, BOARD_Y + 0.002, lz);
        hitMesh.userData.chessSquare = idx;
        this.puzzleRoot.add(hitMesh);
        this.squareHitMeshes.push(hitMesh);

        const hlMat = this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xdca14c,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          }),
        );
        const hlMesh = new THREE.Mesh(hlGeom, hlMat);
        hlMesh.rotation.x = -Math.PI / 2;
        hlMesh.position.set(lx, BOARD_Y + 0.0018, lz);
        hlMesh.visible = false;
        this.puzzleRoot.add(hlMesh);
        this.squareHighlightMeshes.push(hlMesh);
      }
    }

    // Hover ring indicator
    const hoverGeom = this.trackGeom(new THREE.RingGeometry(SQ_SIZE * 0.38, SQ_SIZE * 0.45, 28));
    const hoverMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe6dac2,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      }),
    );
    const hoverRing = new THREE.Mesh(hoverGeom, hoverMat);
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.position.set(0, BOARD_Y + 0.0022, 0);
    hoverRing.visible = false;
    this.puzzleRoot.add(hoverRing);
    this.hoverRingMesh = hoverRing;

    // Check alert ring beneath a checked King
    const checkGeom = this.trackGeom(new THREE.RingGeometry(SQ_SIZE * 0.34, SQ_SIZE * 0.46, 28));
    const checkMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xb82c2c,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    const checkRing = new THREE.Mesh(checkGeom, checkMat);
    checkRing.rotation.x = -Math.PI / 2;
    checkRing.position.set(0, BOARD_Y + 0.0024, 0);
    checkRing.visible = false;
    this.puzzleRoot.add(checkRing);
    this.checkRingMesh = checkRing;

    this.setupStartingPosition(false);
  }

  private buildStauntonPieceGroup(kind: ChessPieceKind, color: ChessColor): THREE.Group {
    const group = new THREE.Group();
    const mat = color === 1 ? this.ivoryMat : this.ebonyMat;
    const feltMat = color === 1 ? this.feltWhiteMat : this.feltBlackMat;

    const baseR =
      kind === 'K'
        ? 0.0175
        : kind === 'Q'
          ? 0.0168
          : kind === 'R' || kind === 'B' || kind === 'N'
            ? 0.0155
            : 0.0132;
    const stemH =
      kind === 'K'
        ? 0.056
        : kind === 'Q'
          ? 0.05
          : kind === 'B' || kind === 'N'
            ? 0.042
            : kind === 'R'
              ? 0.036
              : 0.028;

    // 1. Felt base pad (bottom-center grounded at y = 0)
    const felt = new THREE.Mesh(
      this.trackGeom(new THREE.CylinderGeometry(baseR * 0.96, baseR * 0.98, 0.0022, 14)),
      feltMat,
    );
    felt.position.y = 0.0011;
    group.add(felt);

    // 2. Lathe-turned Staunton body profile
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(baseR, 0.002),
      new THREE.Vector2(baseR * 1.02, 0.006),
      new THREE.Vector2(baseR * 0.82, 0.011),
      new THREE.Vector2(baseR * 0.88, 0.014),
      new THREE.Vector2(baseR * 0.54, 0.02),
      new THREE.Vector2(baseR * 0.42, stemH * 0.72),
      new THREE.Vector2(baseR * 0.68, stemH * 0.84),
      new THREE.Vector2(baseR * 0.46, stemH * 0.92),
      new THREE.Vector2(baseR * 0.56, stemH),
    ];
    const lathe = new THREE.Mesh(this.trackGeom(new THREE.LatheGeometry(pts, 16)), mat);
    group.add(lathe);

    // 3. Subtle collar accent ring
    const collar = new THREE.Mesh(
      this.trackGeom(new THREE.TorusGeometry(baseR * 0.55, 0.0014, 6, 16)),
      this.brassAccentMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = stemH * 0.85;
    group.add(collar);

    // 4. Distinct silhouette crown per piece kind
    if (kind === 'K') {
      const crown = new THREE.Mesh(
        this.trackGeom(new THREE.CylinderGeometry(0.0135, 0.0095, 0.015, 14)),
        mat,
      );
      crown.position.y = stemH + 0.007;
      group.add(crown);

      const orb = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.005, 10, 8)), mat);
      orb.position.y = stemH + 0.016;
      group.add(orb);

      const crossV = new THREE.Mesh(
        this.trackGeom(new THREE.BoxGeometry(0.0036, 0.013, 0.0036)),
        mat,
      );
      crossV.position.y = stemH + 0.024;
      group.add(crossV);

      const crossH = new THREE.Mesh(
        this.trackGeom(new THREE.BoxGeometry(0.011, 0.0034, 0.0036)),
        mat,
      );
      crossH.position.y = stemH + 0.026;
      group.add(crossH);
    } else if (kind === 'Q') {
      const coronet = new THREE.Mesh(
        this.trackGeom(new THREE.CylinderGeometry(0.013, 0.0085, 0.013, 14)),
        mat,
      );
      coronet.position.y = stemH + 0.006;
      group.add(coronet);

      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const pearl = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.0024, 6, 5)), mat);
        pearl.position.set(Math.cos(ang) * 0.011, stemH + 0.013, Math.sin(ang) * 0.011);
        group.add(pearl);
      }

      const dome = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.0072, 10, 8)), mat);
      dome.position.y = stemH + 0.012;
      group.add(dome);

      const finial = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.0032, 8, 6)), mat);
      finial.position.y = stemH + 0.02;
      group.add(finial);
    } else if (kind === 'R') {
      const turret = new THREE.Mesh(
        this.trackGeom(new THREE.CylinderGeometry(0.0125, 0.011, 0.012, 14)),
        mat,
      );
      turret.position.y = stemH + 0.005;
      group.add(turret);

      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const merlon = new THREE.Mesh(
          this.trackGeom(new THREE.BoxGeometry(0.0055, 0.0055, 0.0045)),
          mat,
        );
        merlon.position.set(Math.cos(ang) * 0.0095, stemH + 0.013, Math.sin(ang) * 0.0095);
        merlon.rotation.y = -ang;
        group.add(merlon);
      }
    } else if (kind === 'B') {
      const mitre = new THREE.Mesh(
        this.trackGeom(new THREE.SphereGeometry(0.01, 12, 10)),
        mat,
      );
      mitre.scale.set(0.85, 1.32, 0.85);
      mitre.position.y = stemH + 0.01;
      group.add(mitre);

      const bead = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.0032, 8, 6)), mat);
      bead.position.y = stemH + 0.024;
      group.add(bead);
    } else if (kind === 'N') {
      const neck = new THREE.Mesh(
        this.trackGeom(new THREE.BoxGeometry(0.012, 0.02, 0.015)),
        mat,
      );
      neck.position.set(0, stemH + 0.009, 0.001);
      neck.rotation.x = 0.25;
      group.add(neck);

      const snout = new THREE.Mesh(
        this.trackGeom(new THREE.BoxGeometry(0.01, 0.01, 0.018)),
        mat,
      );
      snout.position.set(0, stemH + 0.016, 0.007);
      snout.rotation.x = -0.35;
      group.add(snout);
    } else {
      const head = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.0092, 12, 10)), mat);
      head.position.y = stemH + 0.008;
      group.add(head);
    }

    return group;
  }

  private clear3DPieces() {
    for (const entry of this.pieces) {
      this.puzzleRoot.remove(entry.group);
    }
    this.pieces = [];
  }

  private spawnPiece(
    kind: ChessPieceKind,
    color: ChessColor,
    file: number,
    rank: number,
    animateFrom?: THREE.Vector3,
  ): Piece3DEntry {
    const group = this.buildStauntonPieceGroup(kind, color);
    const [lx, lz] = squareToLocalXZ(file, rank);
    const target = new THREE.Vector3(lx, BOARD_Y, lz);
    const start = animateFrom ? animateFrom.clone() : target.clone();
    group.position.copy(start);

    const sq = sqIndex(file, rank);
    group.traverse((obj) => {
      obj.userData.chessSquare = sq;
    });
    this.puzzleRoot.add(group);

    const entry: Piece3DEntry = {
      id: this.nextPieceId++,
      kind,
      color,
      square: sq,
      group,
      startPos: start,
      targetPos: target,
      animTime: 0,
      animDuration: animateFrom ? 0.72 : 0,
      animating: Boolean(animateFrom),
      arcHeight: animateFrom ? 0.035 : 0,
      tipped: false,
    };
    this.pieces.push(entry);
    return entry;
  }

  private setupStartingPosition(animateSlide: boolean) {
    // Logical 90%-completed endgame setup:
    // White: King e5 (4,4), Rook a1 (0,0), Pawn d6 (3,5)
    // Black: King e8 (4,7), Pawn f7 (5,6)
    this.board.fill(EMPTY);
    this.board[sqIndex(4, 4)] = W_KING;
    this.board[sqIndex(0, 0)] = W_ROOK;
    this.board[sqIndex(3, 5)] = W_PAWN;
    this.board[sqIndex(4, 7)] = -W_KING;
    this.board[sqIndex(5, 6)] = -W_PAWN;

    this.sideToMove = 1;
    this.epSq = -1;
    this.halfMoveClock = 0;
    this.positionCounts.clear();
    this.positionCounts.set(positionKey(this.board, 1, -1), 1);

    this.selectedSq = -1;
    this.legalTargetsForSelected = [];
    this.hoveredSq = -1;
    this.aiThinkTimer = -1;
    this.pendingMoveAnim = null;
    this.capturedCountWhite = 0;
    this.capturedCountBlack = 0;
    this.kingToppleActive = false;
    this.kingToppleProgress = 0;
    this.topplingKingGroup = null;

    if (!animateSlide) {
      this.clear3DPieces();
      this.spawnPiece('K', 1, 4, 4);
      this.spawnPiece('R', 1, 0, 0);
      this.spawnPiece('P', 1, 3, 5);
      this.spawnPiece('K', -1, 4, 7);
      this.spawnPiece('P', -1, 5, 6);
      this.isResettingBoard = false;
      this.refreshVisualHighlights();
      return;
    }

    // Smoothly slide existing pieces (or respawn any promoted/missing pieces) back to starting squares
    const oldPositions = new Map<string, THREE.Vector3>();
    for (const p of this.pieces) {
      const k = `${p.color}:${p.kind}`;
      if (!oldPositions.has(k)) {
        oldPositions.set(k, p.group.position.clone());
      } else {
        oldPositions.set(`${p.color}:${p.kind}:alt`, p.group.position.clone());
      }
    }
    this.clear3DPieces();

    const startSpecs: Array<[ChessPieceKind, ChessColor, number, number]> = [
      ['K', 1, 4, 4],
      ['R', 1, 0, 0],
      ['P', 1, 3, 5],
      ['K', -1, 4, 7],
      ['P', -1, 5, 6],
    ];
    for (const [kind, color, file, rank] of startSpecs) {
      let from = oldPositions.get(`${color}:${kind}`);
      // If a pawn was promoted to Queen, slide from the Queen's last position!
      if (!from && kind === 'P') {
        from = oldPositions.get(`${color}:Q`);
      }
      if (!from) {
        from = new THREE.Vector3(color === 1 ? 0.3 : -0.3, BOARD_Y + 0.04, 0);
      }
      this.spawnPiece(kind, color, file, rank, from);
    }

    this.isResettingBoard = true;
    this.refreshVisualHighlights();
  }

  private getPieceAtSquare(sq: number): Piece3DEntry | undefined {
    return this.pieces.find((p) => p.square === sq);
  }

  private syncPieceHitTags(entry: Piece3DEntry) {
    entry.group.traverse((obj) => {
      obj.userData.chessSquare = entry.square;
    });
  }

  public isOpen(): boolean {
    return this.open;
  }

  public isHovered(): boolean {
    return this.hoveredTable;
  }

  public isCompleted(): boolean {
    return this.checkmateAchieved;
  }

  public restoreSolvedState(): void {
    this.checkmateAchieved = true;
    this.introPlayed = true;
    this.hoveredTable = false;
    this.postCheckmatePhase = 'none';
    this.aiThinkTimer = -1;
    this.resetPauseTimer = -1;
    for (const p of this.pieces) {
      if (p.color === -1 && p.kind === 'K') {
        const angle = Math.PI * 0.47;
        p.group.rotation.z = angle;
        p.group.position.y = BOARD_Y + Math.sin(angle) * 0.014;
      }
    }
  }

  public getHoveredPrompt(language: Language): HoveredPropInfo | null {
    if (!this.hoveredTable || this.checkmateAchieved) return null;
    return {
      id: 'oldman_chess_table' as PropId,
      label: language === 'fa' ? 'میز شطرنج' : 'Chess Table',
      hint: language === 'fa' ? 'بررسی [E]' : 'Inspect [E]',
    };
  }

  public updateHover(camera: THREE.Camera, inBedroom: boolean, allowHover: boolean): boolean {
    let next = false;
    if (
      allowHover &&
      inBedroom &&
      !this.open &&
      !this.checkmateAchieved &&
      this.tableHoverProxy &&
      this.chessAreaGroup
    ) {
      _raycaster.setFromCamera(_centerNdc, camera);
      _raycaster.far = 2.25;
      const hits = _raycaster.intersectObject(this.tableHoverProxy, false);
      next = hits.length > 0;
      _raycaster.far = Infinity;
    }

    if (next !== this.hoveredTable) {
      this.hoveredTable = next;
      return true;
    }
    return false;
  }

  public openView(container: HTMLElement, camera: THREE.Camera): void {
    if (this.open || this.checkmateAchieved || !this.chessAreaGroup) return;
    this.open = true;
    this.hoveredTable = false;
    this.selectedSq = -1;
    this.legalTargetsForSelected = [];
    this.hoveredSq = -1;

    this.entryCamPos.copy(camera.position);
    this.camPos.copy(camera.position);
    camera.getWorldDirection(_camGoalLook);
    this.camLook.copy(camera.position).addScaledVector(_camGoalLook, 1.0);

    if (this.boardLight) {
      this.boardLight.intensity = 0.62;
    }

    this.mountOverlay(container);
    this.refreshVisualHighlights();
    this.callbacks.onLockBedroomDoorSilent?.();
    window.dispatchEvent(new CustomEvent('cheshm:silentlyLockOldManDoor'));
    this.callbacks.onEnterFocus();

    if (!this.introPlayed) {
      this.introPlayed = true;
      const subOpts = this.callbacks.getSubtitleOptions?.();
      const useEn = Boolean(subOpts?.englishSubtitles || this.callbacks.getLanguage() === 'en');
      const introCue = VOICE_MANIFEST.old_man_chess_intro;
      this.showTauntBanner(
        useEn ? introCue.en : introCue.fa,
        getVoiceCueDurationSec('old_man_chess_intro') * 1000,
      );
      void playVoiceCue('old_man_chess_intro', {
        worldPosition: { x: -4.1, y: 4.85, z: -22.8 },
      });
    }
  }

  public closeView(silent = false, force = false): void {
    if (!this.open) return;
    if (this.checkmateAchieved && !force) return;
    this.open = false;
    this.selectedSq = -1;
    this.legalTargetsForSelected = [];
    this.hoveredSq = -1;
    this.unmountOverlay();

    if (this.boardLight) {
      this.boardLight.intensity = 0.32;
    }
    this.refreshVisualHighlights();
    if (!silent) {
      this.callbacks.onExitFocus();
    }
  }

  private mountOverlay(container: HTMLElement) {
    this.unmountOverlay();

    const lang = this.callbacks.getLanguage();
    const isRtl = lang === 'fa';

    const root = document.createElement('div');
    root.dir = isRtl ? 'rtl' : 'ltr';
    root.className = `pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-5 ${
      isRtl ? 'font-persian' : 'font-ui-en'
    }`;

    // Minimal top bar with ONLY Back button (zero move counters, zero hints, zero spoilers)
    const topBar = document.createElement('div');
    topBar.className = 'flex items-center justify-end';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className =
      'pointer-events-auto cursor-pointer border border-[#E2D6C2]/25 bg-[#090C11]/90 px-4 py-2 text-xs font-medium text-[#EAE4D7] transition-colors hover:border-[#E8A246] hover:text-white';
    backBtn.textContent = lang === 'fa' ? 'بازگشت [ESC]' : 'Back [ESC]';
    backBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    backBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeView();
    });

    topBar.appendChild(backBtn);
    root.appendChild(topBar);

    // Bottom subtitle container (hidden unless Old Man delivers a cold taunt)
    const bottomWrap = document.createElement('div');
    bottomWrap.className = 'flex justify-center pb-2';

    const banner = document.createElement('div');
    banner.className =
      'hidden max-w-2xl border border-[#E2D6C2]/22 bg-[#090C11]/94 px-5 py-3 text-center shadow-xl';

    const speakerEl = document.createElement('div');
    speakerEl.className = 'text-[11px] font-semibold text-[#E8A246]';

    const textEl = document.createElement('p');
    textEl.className = 'mt-1 text-sm leading-relaxed text-[#EFEAE0]';

    banner.appendChild(speakerEl);
    banner.appendChild(textEl);
    bottomWrap.appendChild(banner);
    root.appendChild(bottomWrap);

    container.appendChild(root);
    this.overlayRoot = root;
    this.backBtnEl = backBtn;
    this.tauntBannerEl = banner;
    this.tauntSpeakerEl = speakerEl;
    this.tauntTextEl = textEl;
  }

  private unmountOverlay() {
    if (this.tauntHideTimer >= 0) {
      window.clearTimeout(this.tauntHideTimer);
      this.tauntHideTimer = -1;
    }
    if (this.overlayRoot && this.overlayRoot.parentElement) {
      this.overlayRoot.parentElement.removeChild(this.overlayRoot);
    }
    this.overlayRoot = null;
    this.backBtnEl = null;
    this.tauntBannerEl = null;
    this.tauntSpeakerEl = null;
    this.tauntTextEl = null;
  }

  public syncLanguage() {
    if (!this.backBtnEl) return;
    const lang = this.callbacks.getLanguage();
    this.backBtnEl.textContent = lang === 'fa' ? 'بازگشت [ESC]' : 'Back [ESC]';
    if (this.overlayRoot) {
      this.overlayRoot.dir = lang === 'fa' ? 'rtl' : 'ltr';
    }
  }

  private showTauntBanner(remark: string, durationMs = 5200, customSpeaker?: string) {
    this.callbacks.onOldManTaunt(remark);
    if (!this.tauntBannerEl || !this.tauntSpeakerEl || !this.tauntTextEl) return;
    const subOpts = this.callbacks.getSubtitleOptions?.();
    const subtitlesOn = subOpts
      ? subOpts.subtitlesEnabled || subOpts.sdhSubtitles || subOpts.englishSubtitles
      : false;
    if (!subtitlesOn) {
      this.tauntBannerEl.classList.add('hidden');
      return;
    }

    const lang = this.callbacks.getLanguage();
    const useEn = Boolean(subOpts?.englishSubtitles || lang === 'en');
    this.tauntBannerEl.dir = useEn ? 'ltr' : 'rtl';
    this.tauntSpeakerEl.textContent = customSpeaker ?? (useEn ? 'The Old Man' : 'پیرمرد');
    this.tauntTextEl.textContent = remark;
    this.tauntBannerEl.classList.remove('hidden');

    if (this.tauntHideTimer >= 0) {
      window.clearTimeout(this.tauntHideTimer);
    }
    this.tauntHideTimer = window.setTimeout(() => {
      this.tauntBannerEl?.classList.add('hidden');
      this.tauntHideTimer = -1;
    }, durationMs);
  }

  private raycastSquareFromPointer(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
  ): number {
    _pointerNdc.set(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1),
    );
    _raycaster.setFromCamera(_pointerNdc, camera);

    // Intersect both square planes and active pieces so clicking a piece body selects its square
    const targets: THREE.Object3D[] = [...this.squareHitMeshes];
    for (const p of this.pieces) {
      if (p.square >= 0) targets.push(p.group);
    }
    const hits = _raycaster.intersectObjects(targets, true);
    for (let i = 0; i < hits.length; i++) {
      const sq = hits[i].object.userData.chessSquare;
      if (typeof sq === 'number' && sq >= 0 && sq < 64) {
        return sq;
      }
    }
    return -1;
  }

  public handlePointerMove(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
    domElement: HTMLElement,
  ): void {
    if (!this.open) return;
    const canInteract =
      this.sideToMove === 1 &&
      !this.isBusyAnimating() &&
      !this.checkmateAchieved &&
      !this.isResettingBoard &&
      this.resetPauseTimer < 0;

    if (!canInteract) {
      if (this.hoveredSq !== -1) {
        this.hoveredSq = -1;
        this.refreshVisualHighlights();
      }
      domElement.style.cursor = 'default';
      return;
    }

    const sq = this.raycastSquareFromPointer(clientX, clientY, rect, camera);
    if (sq !== this.hoveredSq) {
      this.hoveredSq = sq;
      this.refreshVisualHighlights();
    }

    const isClickable =
      sq >= 0 &&
      (this.board[sq] > 0 || this.legalTargetsForSelected.some((m) => m.to === sq));
    domElement.style.cursor = isClickable ? 'pointer' : 'default';
  }

  public handlePointerDown(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
  ): void {
    if (
      !this.open ||
      this.sideToMove !== 1 ||
      this.isBusyAnimating() ||
      this.checkmateAchieved ||
      this.isResettingBoard ||
      this.resetPauseTimer >= 0
    ) {
      return;
    }

    const sq = this.raycastSquareFromPointer(clientX, clientY, rect, camera);
    if (sq < 0) {
      if (this.selectedSq !== -1) {
        this.selectedSq = -1;
        this.legalTargetsForSelected = [];
        this.refreshVisualHighlights();
      }
      return;
    }

    // 1. If clicking a legal destination square for currently selected piece -> Execute move!
    const chosenMove = this.legalTargetsForSelected.find((m) => m.to === sq);
    if (chosenMove) {
      this.selectedSq = -1;
      this.legalTargetsForSelected = [];
      this.executeMove(chosenMove, 1);
      return;
    }

    // 2. If clicking a White piece -> Select (or deselect if clicking same piece)
    if (this.board[sq] > 0) {
      if (this.selectedSq === sq) {
        this.selectedSq = -1;
        this.legalTargetsForSelected = [];
      } else {
        this.selectedSq = sq;
        const allWhiteMoves = generateLegalMoves(this.board, 1, this.epSq, false);
        this.legalTargetsForSelected = allWhiteMoves.filter((m) => m.from === sq);
      }
      this.refreshVisualHighlights();
      return;
    }

    // 3. Otherwise clear selection
    if (this.selectedSq !== -1) {
      this.selectedSq = -1;
      this.legalTargetsForSelected = [];
      this.refreshVisualHighlights();
    }
  }

  private isBusyAnimating(): boolean {
    return (
      this.pendingMoveAnim !== null ||
      this.kingToppleActive ||
      this.pieces.some((p) => p.animating)
    );
  }

  private executeMove(move: ChessMove, side: ChessColor): void {
    const movedCode = this.board[move.from];
    const movingPiece = this.getPieceAtSquare(move.from);
    if (!movingPiece) return;

    // Handle capture (normal or en passant)
    const captureSq = move.enPassantCaptureSq !== undefined ? move.enPassantCaptureSq : move.to;
    const capturedPiece = move.capture !== EMPTY ? this.getPieceAtSquare(captureSq) : undefined;
    if (capturedPiece) {
      capturedPiece.square = -1;
      this.syncPieceHitTags(capturedPiece);
      const isWhiteCap = capturedPiece.color === 1;
      const slot = isWhiteCap ? this.capturedCountWhite++ : this.capturedCountBlack++;
      const capX = isWhiteCap ? 0.278 + (slot % 2) * 0.032 : -0.278 - (slot % 2) * 0.032;
      const capZ = (isWhiteCap ? 0.215 : -0.215) + (isWhiteCap ? -1 : 1) * Math.floor(slot / 2) * 0.042;
      capturedPiece.startPos.copy(capturedPiece.group.position);
      capturedPiece.targetPos.set(capX, BOARD_Y - 0.023, capZ);
      capturedPiece.animTime = 0;
      capturedPiece.animDuration = 0.34;
      capturedPiece.animating = true;
      capturedPiece.arcHeight = 0.03;
    }

    // Update logical board
    this.board[move.from] = EMPTY;
    this.board[move.to] = move.promotion ? codeFromKind(move.promotion, side) : movedCode;
    if (move.enPassantCaptureSq !== undefined) {
      this.board[move.enPassantCaptureSq] = EMPTY;
    }

    if (Math.abs(movedCode) === W_PAWN && Math.abs(sqRank(move.to) - sqRank(move.from)) === 2) {
      this.epSq = sqIndex(sqFile(move.from), (sqRank(move.from) + sqRank(move.to)) >> 1);
    } else {
      this.epSq = -1;
    }

    if (Math.abs(movedCode) === W_PAWN || move.capture !== EMPTY) {
      this.halfMoveClock = 0;
    } else {
      this.halfMoveClock++;
    }

    const nextSide = (side === 1 ? -1 : 1) as ChessColor;
    this.sideToMove = nextSide;

    const pKey = positionKey(this.board, nextSide, this.epSq);
    const repCount = (this.positionCounts.get(pKey) ?? 0) + 1;
    this.positionCounts.set(pKey, repCount);

    // Handle Pawn Promotion to Queen visually
    if (move.promotion) {
      const prevPos = movingPiece.group.position.clone();
      this.puzzleRoot.remove(movingPiece.group);
      this.pieces = this.pieces.filter((p) => p.id !== movingPiece.id);

      const queen = this.spawnPiece(move.promotion, side, sqFile(move.to), sqRank(move.to));
      queen.group.position.copy(prevPos);
      queen.startPos.copy(prevPos);
      const [tx, tz] = squareToLocalXZ(sqFile(move.to), sqRank(move.to));
      queen.targetPos.set(tx, BOARD_Y, tz);
      queen.animTime = 0;
      queen.animDuration = 0.28;
      queen.animating = true;
      queen.arcHeight = 0.024;
    } else {
      movingPiece.square = move.to;
      this.syncPieceHitTags(movingPiece);
      const [tx, tz] = squareToLocalXZ(sqFile(move.to), sqRank(move.to));
      movingPiece.startPos.copy(movingPiece.group.position);
      movingPiece.targetPos.set(tx, BOARD_Y, tz);
      movingPiece.animTime = 0;
      movingPiece.animDuration = 0.26;
      movingPiece.animating = true;
      movingPiece.arcHeight = 0.022;
    }

    const nextLegal = generateLegalMoves(this.board, nextSide, this.epSq, false);
    const nextInCheck = isInCheck(this.board, nextSide);
    const willCheckmateBlack = side === 1 && nextLegal.length === 0 && nextInCheck;

    this.refreshVisualHighlights();

    this.pendingMoveAnim = {
      kind: side === 1 ? 'player' : 'ai',
      willCheckmateBlack,
      onSettled: () => {
        this.woodAudio.playWoodTap(
          this.callbacks.getAudioOptions(),
          move.capture !== EMPTY || willCheckmateBlack,
        );
        this.evaluatePostMoveState(side, nextSide, nextLegal, nextInCheck, repCount);
      },
    };
  }

  private evaluatePostMoveState(
    lastMover: ChessColor,
    nextSide: ChessColor,
    nextLegal: ChessMove[],
    nextInCheck: boolean,
    repCount: number,
  ) {
    // 1. Checkmate on Black -> Victory!
    if (lastMover === 1 && nextLegal.length === 0 && nextInCheck) {
      this.triggerCheckmateSequence();
      return;
    }

    // 2. Checkmate on White, Stalemate, Insufficient Material, 3-fold repetition, or 50-move rule
    if (
      nextLegal.length === 0 ||
      isInsufficientMaterial(this.board) ||
      repCount >= 3 ||
      this.halfMoveClock >= 100
    ) {
      this.triggerTauntAndReset();
      return;
    }

    // 3. Check if White blundered its Rook/Queen and lost winning chances
    let whiteHeavy = 0;
    let whitePawns = 0;
    for (let i = 0; i < 64; i++) {
      const p = this.board[i];
      if (p === W_ROOK || p === W_QUEEN) whiteHeavy++;
      else if (p === W_PAWN) whitePawns++;
    }

    if (whiteHeavy === 0) {
      if (whitePawns === 0) {
        this.triggerTauntAndReset();
        return;
      }
      if (lastMover === -1) {
        // After Black captures White's Rook/Queen, verify if White's remaining pawn is stopped/losing
        const { score } = chooseBestMove(this.board, 1, this.epSq, 3);
        if (score < -40) {
          this.triggerTauntAndReset();
          return;
        }
      }
    }

    // 4. Schedule Old Man's AI response (~0.6s pause)
    if (nextSide === -1) {
      this.aiThinkTimer = AI_THINK_DELAY;
    }
  }

  private triggerTauntAndReset() {
    if (this.resetPauseTimer >= 0 || this.isResettingBoard || this.checkmateAchieved) return;
    const loseCueIds: VoiceCueId[] = [
      'old_man_chess_lose_1',
      'old_man_chess_lose_2',
      'old_man_chess_lose_3',
    ];
    let idx = Math.floor(Math.random() * loseCueIds.length);
    if (idx === this.lastTauntIdx) {
      idx = (idx + 1) % loseCueIds.length;
    }
    this.lastTauntIdx = idx;
    const cueId = loseCueIds[idx];
    const cue = VOICE_MANIFEST[cueId];
    const subOpts = this.callbacks.getSubtitleOptions?.();
    const useEn = Boolean(subOpts?.englishSubtitles || this.callbacks.getLanguage() === 'en');
    this.showTauntBanner(
      useEn ? cue.en : cue.fa,
      getVoiceCueDurationSec(cueId) * 1000,
    );
    void playVoiceCue(cueId, {
      worldPosition: { x: -4.1, y: 4.85, z: -22.8 },
    });
    this.aiThinkTimer = -1;
    this.selectedSq = -1;
    this.legalTargetsForSelected = [];
    this.resetPauseTimer = 1.05;
  }

  private triggerCheckmateSequence() {
    this.checkmateAchieved = true;
    this.aiThinkTimer = -1;
    this.selectedSq = -1;
    this.legalTargetsForSelected = [];
    this.refreshVisualHighlights();

    // Lock chessboard view (hide Back button & block ESC until confrontation stand-up)
    this.backBtnEl?.classList.add('hidden');

    const blackKingSq = findKingSquare(this.board, -1);
    const kingEntry = blackKingSq >= 0 ? this.getPieceAtSquare(blackKingSq) : undefined;
    if (kingEntry) {
      this.topplingKingGroup = kingEntry.group;
      this.kingToppleActive = true;
      this.kingToppleProgress = 0;
    }

    this.woodAudio.playKingToppleClack(this.callbacks.getAudioOptions());
    this.postCheckmatePhase = 'king_topple';
    this.postCheckmateTimer = 0;
    this.checkmateHoldTimer = -1;
  }

  private refreshVisualHighlights() {
    if (!this.open) {
      for (const m of this.squareHighlightMeshes) m.visible = false;
      if (this.hoverRingMesh) this.hoverRingMesh.visible = false;
      if (this.checkRingMesh) this.checkRingMesh.visible = false;
      return;
    }

    const legalSet = new Set<number>();
    const captureSet = new Set<number>();
    for (const m of this.legalTargetsForSelected) {
      legalSet.add(m.to);
      if (m.capture !== EMPTY) captureSet.add(m.to);
    }

    for (let sq = 0; sq < 64; sq++) {
      const mesh = this.squareHighlightMeshes[sq];
      if (!mesh) continue;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      if (sq === this.selectedSq) {
        mesh.visible = true;
        mat.color.setHex(0xe8a246);
        mat.opacity = 0.85;
        mesh.scale.setScalar(1.12);
      } else if (captureSet.has(sq)) {
        mesh.visible = true;
        mat.color.setHex(0xd45b47);
        mat.opacity = 0.78;
        mesh.scale.setScalar(1.06);
      } else if (legalSet.has(sq)) {
        mesh.visible = true;
        mat.color.setHex(0xdcc9a3);
        mat.opacity = 0.54;
        mesh.scale.setScalar(0.68);
      } else {
        mesh.visible = false;
      }
    }

    if (this.hoverRingMesh) {
      if (
        this.hoveredSq >= 0 &&
        this.hoveredSq !== this.selectedSq &&
        !this.isBusyAnimating()
      ) {
        const [hx, hz] = squareToLocalXZ(sqFile(this.hoveredSq), sqRank(this.hoveredSq));
        this.hoverRingMesh.position.set(hx, BOARD_Y + 0.0022, hz);
        this.hoverRingMesh.visible = true;
      } else {
        this.hoverRingMesh.visible = false;
      }
    }

    if (this.checkRingMesh) {
      let checkedKingSq = -1;
      if (isInCheck(this.board, 1)) checkedKingSq = findKingSquare(this.board, 1);
      else if (isInCheck(this.board, -1)) checkedKingSq = findKingSquare(this.board, -1);

      if (checkedKingSq >= 0) {
        const [kx, kz] = squareToLocalXZ(sqFile(checkedKingSq), sqRank(checkedKingSq));
        this.checkRingMesh.position.set(kx, BOARD_Y + 0.0024, kz);
        this.checkRingMesh.visible = true;
      } else {
        this.checkRingMesh.visible = false;
      }
    }
  }

  public update(dt: number, camera?: THREE.PerspectiveCamera): void {
    // 1. Animate sliding / capturing / resetting pieces
    let anyAnimating = false;
    for (let i = 0; i < this.pieces.length; i++) {
      const p = this.pieces[i];
      if (!p.animating) continue;
      p.animTime += dt;
      const t = Math.min(1, p.animTime / Math.max(0.001, p.animDuration));
      const eased = 1 - Math.pow(1 - t, 3);

      p.group.position.lerpVectors(p.startPos, p.targetPos, eased);
      p.group.position.y += Math.sin(Math.PI * t) * p.arcHeight;

      if (p.square < 0 && !p.tipped) {
        // Captured piece gently tips onto its side on the walnut table
        p.group.rotation.z = THREE.MathUtils.lerp(0, Math.PI / 2 - 0.12, eased);
        if (t >= 1) p.tipped = true;
      }

      if (t >= 1) {
        p.animating = false;
        p.group.position.copy(p.targetPos);
      } else {
        anyAnimating = true;
      }
    }

    if (this.pendingMoveAnim && !anyAnimating) {
      const settled = this.pendingMoveAnim;
      this.pendingMoveAnim = null;
      settled.onSettled();
    }

    if (this.isResettingBoard && !anyAnimating) {
      this.isResettingBoard = false;
      this.woodAudio.playWoodTap(this.callbacks.getAudioOptions(), false);
      this.refreshVisualHighlights();
    }

    // 2. Topple Black King onto the board on Checkmate
    if (this.kingToppleActive && this.topplingKingGroup) {
      this.kingToppleProgress = Math.min(1, this.kingToppleProgress + dt / 0.34);
      const t = this.kingToppleProgress;
      // Tip forward/sideways with a subtle wooden bounce at the end
      const bounce = t > 0.78 ? Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.08 : 0;
      const angle = THREE.MathUtils.lerp(0, Math.PI * 0.47, t * t) - bounce;
      this.topplingKingGroup.rotation.z = angle;
      this.topplingKingGroup.position.y = BOARD_Y + Math.sin(angle) * 0.014;
      if (t >= 1) {
        this.kingToppleActive = false;
      }
    }

    // 3. Checkmate post-sequence choreography (locked on chessboard -> dialogue -> abrupt wheeze stop + silent vanish -> stand up)
    if (this.postCheckmatePhase === 'king_topple') {
      this.postCheckmateTimer += dt;
      if (this.postCheckmateTimer >= 0.72) {
        this.postCheckmatePhase = 'final_dialogue';
        this.postCheckmateTimer = 0;
        this.woodAudio.startDialogueWheeze(this.callbacks.getAudioOptions());
        void runLockedSequence([
          {
            cueId: 'narrator_act2_checkmate',
            postDelayMs: 350,
            onStepStart: () => {
              const subOpts = this.callbacks.getSubtitleOptions?.();
              const useEn = Boolean(
                subOpts?.englishSubtitles || this.callbacks.getLanguage() === 'en',
              );
              const cue = VOICE_MANIFEST.narrator_act2_checkmate;
              this.showTauntBanner(
                useEn ? cue.en : cue.fa,
                getVoiceCueDurationSec('narrator_act2_checkmate') * 1000,
                useEn ? 'Narrator' : 'راوی',
              );
            },
          },
          {
            cueId: 'old_man_checkmate_death',
            worldPosition: { x: -4.1, y: 4.85, z: -22.8 },
            postDelayMs: 400,
            onStepStart: () => {
              const subOpts = this.callbacks.getSubtitleOptions?.();
              const useEn = Boolean(
                subOpts?.englishSubtitles || this.callbacks.getLanguage() === 'en',
              );
              const cue = VOICE_MANIFEST.old_man_checkmate_death;
              this.showTauntBanner(
                useEn ? cue.en : cue.fa,
                getVoiceCueDurationSec('old_man_checkmate_death') * 1000,
                useEn ? 'The Old Man' : 'پیرمرد',
              );
            },
          },
        ]).then(() => {
          if (this.postCheckmatePhase !== 'final_dialogue') return;
          // Final line finished -> abruptly stop wheezing and silently remove Old Man from the bed
          // while camera is STILL focused down on the chessboard!
          this.woodAudio.stopDialogueWheezeImmediate();
          this.tauntBannerEl?.classList.add('hidden');
          window.dispatchEvent(new CustomEvent('cheshm:chessVanishOldMan'));
          this.postCheckmatePhase = 'silence_vanish';
          this.postCheckmateTimer = 0;
        });
      }
    } else if (this.postCheckmatePhase === 'final_dialogue') {
      this.postCheckmateTimer += dt;
    } else if (this.postCheckmatePhase === 'silence_vanish') {
      this.postCheckmateTimer += dt;
      if (this.postCheckmateTimer >= 0.55) {
        this.postCheckmatePhase = 'stand_up';
        this.postCheckmateTimer = 0;
        this.standStartPos.copy(this.camPos);
        this.standStartLook.copy(this.camLook);
      }
    } else if (this.postCheckmatePhase === 'stand_up') {
      this.postCheckmateTimer += dt;
      const rawT = Math.min(1, this.postCheckmateTimer / 0.92);
      const eased =
        rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      this.camPos.lerpVectors(this.standStartPos, this.entryCamPos, eased);
      this.camLook.lerpVectors(this.standStartLook, this.bedLookWorldPos, eased);

      if (camera) {
        camera.position.copy(this.camPos);
        camera.lookAt(this.camLook);
      }

      if (rawT >= 1) {
        this.postCheckmatePhase = 'none';
        this.closeView(false, true);
        this.callbacks.onChessCheckmate();
      }
    }

    // 4. Taunt pause -> smoothly slide pieces back to starting endgame layout
    if (this.resetPauseTimer >= 0) {
      this.resetPauseTimer -= dt;
      if (this.resetPauseTimer <= 0) {
        this.resetPauseTimer = -1;
        this.setupStartingPosition(true);
      }
    }

    // 5. AI Think Timer (~0.6s pause before Black responds via Alpha-Beta Minimax)
    if (this.aiThinkTimer >= 0) {
      this.aiThinkTimer -= dt;
      if (this.aiThinkTimer <= 0) {
        this.aiThinkTimer = -1;
        if (this.sideToMove === -1 && !this.checkmateAchieved && !this.isResettingBoard) {
          const { move } = chooseBestMove(this.board, -1, this.epSq, SEARCH_DEPTH);
          if (move) {
            this.executeMove(move, -1);
          }
        }
      }
    }

    // 6. Smooth angled top-down focus camera interpolation (skipped during stand_up handoff)
    if (this.open && camera && this.chessAreaGroup && this.postCheckmatePhase !== 'stand_up') {
      this.chessAreaGroup.getWorldPosition(_boardWorldPos);
      const aspect = camera.aspect || 1.6;
      const distScale = aspect < 1 ? Math.min(1.42, 0.92 / Math.max(0.48, aspect)) : 1.0;

      _localPos.set(0, BOARD_Y + 0.56 * distScale, 0.45 * distScale);
      _camGoalPos.copy(_boardWorldPos).add(_localPos);
      _camGoalLook.set(_boardWorldPos.x, _boardWorldPos.y + BOARD_Y, _boardWorldPos.z - 0.015);

      const lambda = 7.0;
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _camGoalPos.x, lambda, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _camGoalPos.y, lambda, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _camGoalPos.z, lambda, dt);
      this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _camGoalLook.x, lambda, dt);
      this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _camGoalLook.y, lambda, dt);
      this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _camGoalLook.z, lambda, dt);

      camera.position.copy(this.camPos);
      camera.lookAt(this.camLook);
    }
  }

  public dispose(): void {
    this.unmountOverlay();
    this.woodAudio.dispose();
    if (this.chessAreaGroup) {
      this.chessAreaGroup.remove(this.puzzleRoot);
    }
    for (const g of this.ownedGeometries) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    this.ownedGeometries = [];
    this.ownedMaterials = [];
  }
}

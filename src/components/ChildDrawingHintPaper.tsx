import React, { useId } from 'react';
import { HINT_PUZZLE_MAX_LEVELS } from '../game/core/hintSystem';
import { COPY } from '../game/localization';
import type { HintPuzzleId, Language } from '../game/types';

export interface ChildDrawingHintPaperProps {
  puzzleId: HintPuzzleId;
  level: number;
  language: Language;
  compact?: boolean;
}

export interface ChildDrawingThumbnailProps {
  puzzleId: HintPuzzleId;
  level: number;
}

// Child wax-crayon & colored-pencil palette
const CRAYON = {
  charcoal: '#2A231E',
  red: '#C02C22',
  blue: '#26518E',
  green: '#386B38',
  ochre: '#C58A24',
  brown: '#6E4728',
  softRed: 'rgba(192, 44, 34, 0.16)',
  softBlue: 'rgba(38, 81, 142, 0.15)',
  softGreen: 'rgba(56, 107, 56, 0.16)',
  softOchre: 'rgba(197, 138, 36, 0.2)',
  softBrown: 'rgba(110, 71, 40, 0.16)',
};

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
function toLocalDigits(val: string | number, language: Language): string {
  const s = String(val);
  if (language !== 'fa') return s;
  return s.replace(/\d/g, (d) => FA_DIGITS[Number(d)] ?? d);
}

/**
 * Reusable wobbly crayon wall calendar sketch.
 */
function CalendarSketch({
  x = 0,
  y = 0,
  scale = 1,
  plain = false,
}: {
  x?: number;
  y?: number;
  scale?: number;
  plain?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* Nail & string */}
      <circle cx="52" cy="8" r="3" fill={CRAYON.charcoal} />
      <path d="M52 10 L36 22 M52 10 L68 22" fill="none" stroke={CRAYON.charcoal} strokeWidth="2" strokeLinecap="round" />
      {/* Calendar page */}
      <path
        d="M14 22 L91 20 L89 98 L16 100 Z"
        fill="#FBF3E0"
        stroke={CRAYON.charcoal}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Header bar */}
      <path
        d="M15 22 L90 20 L90 38 L15 39 Z"
        fill={plain ? CRAYON.softBrown : CRAYON.softRed}
        stroke={plain ? CRAYON.brown : CRAYON.red}
        strokeWidth="2.5"
      />
      {/* Spiral rings */}
      <path d="M28 17 V27 M44 17 V27 M60 17 V27 M76 17 V27" stroke={CRAYON.charcoal} strokeWidth="2.4" strokeLinecap="round" />
      {/* Grid lines */}
      <path
        d="M16 53 H89 M16 68 H89 M16 83 H89 M34 39 V99 M52 39 V99 M70 39 V99"
        stroke={CRAYON.blue}
        strokeWidth="1.6"
        opacity="0.7"
      />
      {!plain && (
        <>
          {/* Red crayon circled date */}
          <ellipse
            cx="61"
            cy="60"
            rx="10"
            ry="8"
            fill={CRAYON.softRed}
            stroke={CRAYON.red}
            strokeWidth="3"
            transform="rotate(-9 61 60)"
          />
          {/* Little crayon X marks on passed days */}
          <path d="M21 43 L29 50 M29 43 L21 50" stroke={CRAYON.charcoal} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M39 43 L47 50 M47 43 L39 50" stroke={CRAYON.charcoal} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
    </g>
  );
}

/**
 * Reusable wobbly crayon framed portrait sketch.
 */
function FramedPictureSketch({ x = 0, y = 0, scale = 1 }: { x?: number; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* Table line underneath */}
      <path d="M4 98 L98 96" stroke={CRAYON.brown} strokeWidth="2.8" strokeLinecap="round" />
      {/* Outer wooden frame */}
      <path
        d="M18 14 L86 16 L84 95 L16 94 Z"
        fill={CRAYON.softBrown}
        stroke={CRAYON.brown}
        strokeWidth="3.6"
        strokeLinejoin="round"
      />
      {/* Inner mat */}
      <path
        d="M27 23 L77 24 L76 85 L26 84 Z"
        fill="#F8EFE0"
        stroke={CRAYON.charcoal}
        strokeWidth="2"
      />
      {/* Childlike stick-portrait silhouette */}
      <circle cx="51" cy="44" r="11" fill={CRAYON.softOchre} stroke={CRAYON.charcoal} strokeWidth="2.4" />
      <circle cx="47" cy="42" r="1.6" fill={CRAYON.charcoal} />
      <circle cx="55" cy="42" r="1.6" fill={CRAYON.charcoal} />
      <path d="M47 48 Q51 50 55 48" fill="none" stroke={CRAYON.charcoal} strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M34 83 C36 62 66 62 68 83"
        fill={CRAYON.softBlue}
        stroke={CRAYON.blue}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* Diagonal crack across glass */}
      <path d="M31 30 L56 58 L71 48" fill="none" stroke={CRAYON.red} strokeWidth="2" strokeDasharray="4 2" />
    </g>
  );
}

/**
 * Reusable wobbly crayon vintage tabletop radio sketch.
 */
function VintageRadioSketch({ x = 0, y = 0, scale = 1 }: { x?: number; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* Antenna */}
      <path d="M72 28 L96 4" stroke={CRAYON.charcoal} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="96" cy="4" r="3" fill={CRAYON.red} />
      {/* Wooden radio box */}
      <path
        d="M10 30 L88 28 L90 88 L12 90 Z"
        fill={CRAYON.softBrown}
        stroke={CRAYON.brown}
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      {/* Speaker grill */}
      <rect x="19" y="39" width="34" height="39" rx="3" fill={CRAYON.softOchre} stroke={CRAYON.charcoal} strokeWidth="2.2" />
      <path d="M23 47 H49 M23 55 H49 M23 63 H49 M23 71 H49" stroke={CRAYON.charcoal} strokeWidth="2" strokeLinecap="round" />
      {/* Cassette / tuning window */}
      <rect x="59" y="39" width="23" height="17" fill="#FBF3E0" stroke={CRAYON.blue} strokeWidth="2.1" />
      <path d="M63 48 H78" stroke={CRAYON.red} strokeWidth="2.2" />
      {/* Two round dials */}
      <circle cx="65" cy="70" r="6" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.2" />
      <circle cx="79" cy="70" r="6" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.2" />
      {/* Sound waves */}
      <path d="M95 36 Q104 46 95 58" fill="none" stroke={CRAYON.red} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M103 30 Q115 46 103 64" fill="none" stroke={CRAYON.red} strokeWidth="2.2" strokeLinecap="round" />
    </g>
  );
}

/**
 * Reusable wobbly grandfather/wall clock sketch.
 */
function ClockSketch({ x = 0, y = 0, scale = 1, showCrowbar = false }: { x?: number; y?: number; scale?: number; showCrowbar?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* Tall wooden clock body */}
      <path
        d="M18 14 L74 12 L78 134 L16 135 Z"
        fill={CRAYON.softBrown}
        stroke={CRAYON.brown}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Top pediment */}
      <path d="M14 16 Q46 -2 78 14" fill="none" stroke={CRAYON.brown} strokeWidth="3.2" strokeLinecap="round" />
      {/* Round dial (tick marks only — no text numbers) */}
      <circle cx="46" cy="42" r="21" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.6" />
      <path
        d="M46 23 V26 M46 58 V61 M27 42 H30 M62 42 H65"
        stroke={CRAYON.charcoal}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Hands */}
      <path d="M46 42 L46 28" stroke={CRAYON.red} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M46 42 L56 42" stroke={CRAYON.blue} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="46" cy="42" r="2.5" fill={CRAYON.charcoal} />
      {/* Lower compartment door */}
      <rect x="26" y="72" width="40" height="54" fill={showCrowbar ? '#FBF3E0' : CRAYON.softOchre} stroke={CRAYON.charcoal} strokeWidth="2.2" />
      {showCrowbar ? (
        <g>
          {/* Open door flap */}
          <path d="M66 72 L86 78 L86 122 L66 126" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.2" />
          {/* Iron crowbar standing inside */}
          <path
            d="M39 120 L51 84 C54 78 60 80 58 86"
            fill="none"
            stroke={CRAYON.red}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path d="M36 121 L43 118" stroke={CRAYON.charcoal} strokeWidth="3" strokeLinecap="round" />
        </g>
      ) : (
        <>
          <line x1="46" y1="74" x2="46" y2="108" stroke={CRAYON.charcoal} strokeWidth="2" />
          <circle cx="46" cy="112" r="6.5" fill={CRAYON.softOchre} stroke={CRAYON.ochre} strokeWidth="2.4" />
        </>
      )}
    </g>
  );
}

/**
 * Renders the exact pure visual crayon SVG scene for (puzzleId, level).
 */
function renderHintScene(
  puzzleId: HintPuzzleId,
  level: number,
  language: Language,
): React.ReactNode {
  const isFa = language === 'fa';

  switch (puzzleId) {
    /* ==================== PUZZLE 1: LIVING ROOM LOCKBOX (4 LEVELS) ==================== */
    case 'living_room_box': {
      if (level === 1) {
        return (
          <g>
            {/* Level 1: Pure child drawing of a plain wall calendar */}
            <CalendarSketch x={125} y={32} scale={1.35} plain />
          </g>
        );
      }
      if (level === 2) {
        return (
          <g>
            {/* Level 2: Pure child drawing of framed portrait + arrow peeking behind frame */}
            <FramedPictureSketch x={86} y={32} scale={1.28} />
            {/* Curved arrow pointing behind the frame */}
            <path
              d="M214 60 C238 42, 260 44, 272 64"
              fill="none"
              stroke={CRAYON.red}
              strokeWidth="3.6"
              strokeLinecap="round"
            />
            <path d="M261 60 L273 66 L273 52" fill="none" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
            {/* Wooden back of frame with scratched notches */}
            <g transform="translate(242 54)">
              <rect x="0" y="16" width="76" height="92" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="3" />
              <line x1="12" y1="30" x2="64" y2="96" stroke={CRAYON.charcoal} strokeWidth="1.6" opacity="0.35" />
              <line x1="64" y1="30" x2="12" y2="96" stroke={CRAYON.charcoal} strokeWidth="1.6" opacity="0.35" />
              {/* Scratched dashes hinting hidden marks on the back */}
              <path d="M22 60 H34 M42 60 H54" stroke={CRAYON.red} strokeWidth="3.4" strokeLinecap="round" />
            </g>
          </g>
        );
      }
      if (level === 3) {
        return (
          <g>
            {/* Level 3: 3-digit lock [ ] - ? - ? with arrow from 1st slot to wall calendar */}
            <g transform="translate(22 52)">
              {/* Lockbox body */}
              <rect x="0" y="22" width="166" height="84" rx="5" fill={CRAYON.softBrown} stroke={CRAYON.charcoal} strokeWidth="3.2" />
              {/* Slot 1 (highlighted red box) */}
              <rect x="14" y="42" width="38" height="44" fill="#FBF3E0" stroke={CRAYON.red} strokeWidth="3.6" />
              <text x="58" y="70" fontSize="20" fontWeight="bold" fill={CRAYON.charcoal}>-</text>
              {/* Slot 2 (?) */}
              <rect x="68" y="42" width="36" height="44" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.2" />
              <text x="86" y="73" textAnchor="middle" fontSize="26" fontWeight="bold" fill={CRAYON.blue}>?</text>
              <text x="110" y="70" fontSize="20" fontWeight="bold" fill={CRAYON.charcoal}>-</text>
              {/* Slot 3 (?) */}
              <rect x="120" y="42" width="36" height="44" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.2" />
              <text x="138" y="73" textAnchor="middle" fontSize="26" fontWeight="bold" fill={CRAYON.blue}>?</text>
            </g>

            {/* Bold red crayon curved arrow from 1st slot -> Wall Calendar */}
            <path
              d="M55 92 C58 34, 152 24, 232 54"
              fill="none"
              stroke={CRAYON.red}
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path d="M220 42 L236 55 L218 61" fill="none" stroke={CRAYON.red} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />

            {/* Wall Calendar on right */}
            <CalendarSketch x={238} y={38} scale={1.12} />
          </g>
        );
      }
      // Level 4: 3-digit lock ? - [ ] - [ ] with arrows from 2nd & 3rd slots to table picture frame
      return (
        <g>
          <g transform="translate(20 52)">
            <rect x="0" y="22" width="166" height="84" rx="5" fill={CRAYON.softBrown} stroke={CRAYON.charcoal} strokeWidth="3.2" />
            {/* Slot 1 (?) */}
            <rect x="12" y="42" width="36" height="44" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.2" />
            <text x="30" y="73" textAnchor="middle" fontSize="26" fontWeight="bold" fill={CRAYON.charcoal}>?</text>
            <text x="54" y="70" fontSize="20" fontWeight="bold" fill={CRAYON.charcoal}>-</text>
            {/* Slot 2 ([ ] highlighted red) */}
            <rect x="64" y="42" width="38" height="44" fill="#FBF3E0" stroke={CRAYON.red} strokeWidth="3.6" />
            <text x="108" y="70" fontSize="20" fontWeight="bold" fill={CRAYON.charcoal}>-</text>
            {/* Slot 3 ([ ] highlighted blue/red) */}
            <rect x="118" y="42" width="38" height="44" fill="#FBF3E0" stroke={CRAYON.red} strokeWidth="3.6" />
          </g>

          {/* Arrow from 2nd slot -> picture frame */}
          <path
            d="M103 92 C112 32, 184 22, 240 50"
            fill="none"
            stroke={CRAYON.red}
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <path d="M229 39 L243 52 L226 56" fill="none" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />

          {/* Arrow from 3rd slot -> picture frame */}
          <path
            d="M158 140 C184 166, 224 162, 248 134"
            fill="none"
            stroke={CRAYON.blue}
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <path d="M235 134 L250 132 L248 148" fill="none" stroke={CRAYON.blue} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />

          {/* Table picture frame on right */}
          <FramedPictureSketch x={244} y={34} scale={1.15} />
        </g>
      );
    }

    /* ==================== PUZZLE 2: LIVING ROOM 4 PAINTINGS (4 LEVELS) ==================== */
    case 'living_room_paintings': {
      if (level === 1) {
        return (
          <g>
            {/* Level 1: Empty picture frame with bold arrow pointing to bottom-left corner, labeled 1 2 3 4 */}
            <rect x="116" y="20" width="154" height="122" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="4" />
            <rect x="129" y="33" width="128" height="96" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.2" />
            {/* Small target circle in bottom-left corner of the frame */}
            <circle cx="143" cy="115" r="10" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="3" />
            {/* Bold arrow pointing specifically to bottom-left corner */}
            <path d="M54 150 Q94 142 130 120" fill="none" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" />
            <path d="M115 117 L133 119 L124 134" fill="none" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
            {/* Ordering numbers 1 2 3 4 underneath */}
            <text
              x="193"
              y="182"
              textAnchor="middle"
              fontSize="26"
              fontWeight="bold"
              letterSpacing="10"
              fill={CRAYON.blue}
            >
              {toLocalDigits('1 2 3 4', language)}
            </text>
          </g>
        );
      }

      if (level === 2) {
        return (
          <g>
            {/* Level 2: Unrelated food-chain scene WITHOUT arrows:
                leaf -> insect eating leaf -> frog ambushing insect -> bird diving at frog */}
            {/* Ground line */}
            <path d="M18 148 Q125 142 238 148" fill="none" stroke={CRAYON.green} strokeWidth="3" strokeLinecap="round" />

            {/* Leaf on left */}
            <path
              d="M28 134 C30 108 62 104 72 126 C56 140 36 144 28 134 Z"
              fill={CRAYON.softGreen}
              stroke={CRAYON.green}
              strokeWidth="2.8"
            />
            <path d="M30 133 Q50 124 68 125" stroke={CRAYON.green} strokeWidth="1.8" />
            {/* Insect / caterpillar eating the leaf */}
            <circle cx="72" cy="122" r="5.5" fill={CRAYON.softOchre} stroke={CRAYON.charcoal} strokeWidth="2" />
            <circle cx="81" cy="125" r="5.5" fill={CRAYON.softOchre} stroke={CRAYON.charcoal} strokeWidth="2" />
            <circle cx="90" cy="124" r="5.5" fill={CRAYON.softOchre} stroke={CRAYON.charcoal} strokeWidth="2" />
            <path d="M68 117 L64 111 M73 116 L71 110" stroke={CRAYON.charcoal} strokeWidth="1.6" strokeLinecap="round" />

            {/* Frog crouching & ambushing insect */}
            <g transform="translate(118 106)">
              <ellipse cx="26" cy="26" rx="22" ry="14" fill={CRAYON.softGreen} stroke={CRAYON.green} strokeWidth="3" />
              <circle cx="13" cy="13" r="6" fill="#FBF3E0" stroke={CRAYON.green} strokeWidth="2.4" />
              <circle cx="12" cy="13" r="2" fill={CRAYON.charcoal} />
              <circle cx="24" cy="12" r="5.5" fill="#FBF3E0" stroke={CRAYON.green} strokeWidth="2.4" />
              <circle cx="23" cy="12" r="2" fill={CRAYON.charcoal} />
              {/* Frog tongue darting toward bug */}
              <path d="M4 24 Q-12 20 -22 18" fill="none" stroke={CRAYON.red} strokeWidth="2.6" strokeLinecap="round" />
              {/* Back legs */}
              <path d="M42 32 Q54 22 48 39 L56 41" fill="none" stroke={CRAYON.green} strokeWidth="3" strokeLinecap="round" />
            </g>

            {/* Bird diving down at the frog */}
            <g transform="translate(154 26)">
              <path
                d="M12 40 Q32 22 52 28 Q38 46 18 48 Z"
                fill={CRAYON.softBlue}
                stroke={CRAYON.blue}
                strokeWidth="2.8"
              />
              {/* Spread diving wings */}
              <path d="M32 30 Q48 4 72 10 Q52 26 42 32" fill={CRAYON.softBlue} stroke={CRAYON.blue} strokeWidth="2.6" />
              <path d="M26 30 Q28 8 44 4" fill="none" stroke={CRAYON.blue} strokeWidth="2.5" strokeLinecap="round" />
              {/* Beak aiming down at frog */}
              <path d="M12 40 L2 48 L15 47 Z" fill={CRAYON.ochre} stroke={CRAYON.charcoal} strokeWidth="1.8" />
              <circle cx="19" cy="39" r="2" fill={CRAYON.charcoal} />
            </g>

            {/* Vertical dashed divider to the game's painting corner */}
            <line x1="252" y1="22" x2="252" y2="180" stroke={CRAYON.charcoal} strokeWidth="1.6" strokeDasharray="5 5" opacity="0.55" />

            {/* Game Painting frame miniature on right + separate red arrow pointing to its bottom-left food-chain icon */}
            <rect x="278" y="34" width="84" height="98" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="3.2" />
            <rect x="286" y="42" width="68" height="82" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="1.8" />
            {/* Tiny bottom-left food-chain emblem inside painting */}
            <circle cx="297" cy="113" r="8" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="2.6" />
            {/* Separate arrow pointing toward the bottom-left corner icon */}
            <path d="M266 164 Q282 146 293 124" fill="none" stroke={CRAYON.red} strokeWidth="3.8" strokeLinecap="round" />
            <path d="M282 127 L294 122 L296 136" fill="none" stroke={CRAYON.red} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      }

      if (level === 3) {
        // Level 3: Unified nature landscape showing ALL 4 subjects in their exact orientations:
        // Seed/sprout on ground, worm crawling horizontally, bird flying upward toward moon,
        // and upside-down shot vulture falling downward with red blood drops dripping down!
        return (
          <g>
          {/* Sky moon in upper-left */}
          <path
            d="M78 24 C62 28 60 52 78 56 C69 50 69 30 78 24 Z"
            fill={CRAYON.softOchre}
            stroke={CRAYON.ochre}
            strokeWidth="2.8"
          />

          {/* Rolling dark soil / meadow ground line */}
          <path d="M14 164 Q190 156 366 164" fill="none" stroke={CRAYON.brown} strokeWidth="3.6" strokeLinecap="round" />

          {/* 1. Seed sprouting upright from soil (left) */}
          <g transform="translate(32 138)">
            <ellipse cx="14" cy="24" rx="9" ry="6" fill={CRAYON.softOchre} stroke={CRAYON.brown} strokeWidth="2.4" />
            <path d="M14 18 Q13 8 16 2" fill="none" stroke={CRAYON.green} strokeWidth="2.6" strokeLinecap="round" />
            <path d="M15 9 Q26 4 24 14 Q18 14 15 9 Z" fill={CRAYON.softGreen} stroke={CRAYON.green} strokeWidth="2" />
            <path d="M14 11 Q4 5 5 15 Q11 16 14 11 Z" fill={CRAYON.softGreen} stroke={CRAYON.green} strokeWidth="2" />
          </g>

          {/* 2. Worm crawling horizontally along the ground (center-bottom) */}
          <g transform="translate(104 147)">
            <path
              d="M6 12 Q20 2 34 12 Q48 20 62 10 Q74 2 88 11"
              fill="none"
              stroke={CRAYON.red}
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            <path
              d="M6 12 Q20 2 34 12 Q48 20 62 10 Q74 2 88 11"
              fill="none"
              stroke={CRAYON.charcoal}
              strokeWidth="1.6"
              strokeDasharray="3 7"
            />
            <circle cx="89" cy="10" r="2" fill={CRAYON.charcoal} />
          </g>

          {/* 3. Bird flying UPWARD toward the moon (left-center sky) */}
          <g transform="translate(114 48)">
            {/* Body angled upward toward moon */}
            <path d="M22 44 Q32 22 48 16 Q44 36 32 50 Z" fill={CRAYON.softBlue} stroke={CRAYON.blue} strokeWidth="2.8" />
            {/* Wings swept out */}
            <path d="M30 28 Q8 12 4 26 Q18 32 26 36" fill={CRAYON.softBlue} stroke={CRAYON.blue} strokeWidth="2.5" />
            <path d="M40 28 Q62 18 68 34 Q52 38 42 36" fill={CRAYON.softBlue} stroke={CRAYON.blue} strokeWidth="2.5" />
            {/* Beak pointing up-left toward moon */}
            <path d="M25 26 L16 16 L29 21 Z" fill={CRAYON.ochre} stroke={CRAYON.charcoal} strokeWidth="1.6" />
            {/* Small upward flight dashed motion lines */}
            <path d="M48 56 L58 68 M38 60 L48 72" stroke={CRAYON.blue} strokeWidth="1.8" strokeDasharray="3 3" strokeLinecap="round" />
          </g>

          {/* 4. Upside-down shot vulture falling DOWNWARD with red blood drops dripping down (right side) */}
          <g transform="translate(234 28)">
            {/* Falling motion lines above */}
            <path d="M38 2 V18 M62 0 V15 M84 4 V20" stroke={CRAYON.charcoal} strokeWidth="1.8" strokeDasharray="3 4" strokeLinecap="round" />
            {/* Upside-down vulture body */}
            <path
              d="M28 54 Q60 36 92 54 Q76 78 60 80 Q44 78 28 54 Z"
              fill="rgba(42,35,30,0.22)"
              stroke={CRAYON.charcoal}
              strokeWidth="3"
            />
            {/* Limp upside-down wings splayed wide */}
            <path d="M34 56 Q8 34 2 62 Q16 74 38 66" fill="rgba(42,35,30,0.16)" stroke={CRAYON.charcoal} strokeWidth="2.8" />
            <path d="M86 56 Q112 34 118 62 Q104 74 82 66" fill="rgba(42,35,30,0.16)" stroke={CRAYON.charcoal} strokeWidth="2.8" />
            {/* Upside-down head & hooked beak hanging straight down */}
            <path d="M60 80 Q58 96 63 102" fill="none" stroke={CRAYON.charcoal} strokeWidth="4.2" strokeLinecap="round" />
            <path d="M63 102 L72 106 L62 110" fill={CRAYON.ochre} stroke={CRAYON.charcoal} strokeWidth="1.8" />
            {/* X eye (shot) */}
            <path d="M56 91 L62 97 M62 91 L56 97" stroke={CRAYON.red} strokeWidth="2" strokeLinecap="round" />
            {/* Red bullet wound + red blood drops dripping straight down! */}
            <circle cx="58" cy="60" r="6" fill={CRAYON.red} opacity="0.88" />
            <path d="M48 76 C44 85 52 85 48 76 Z" fill={CRAYON.red} />
            <path d="M58 112 C53 123 63 123 58 112 Z" fill={CRAYON.red} />
            <path d="M72 86 C68 96 76 96 72 86 Z" fill={CRAYON.red} />
            <path d="M50 100 C46 109 54 109 50 100 Z" fill={CRAYON.red} />
            {/* Little downward red fall arrow beside vulture */}
            <path d="M112 76 V116 M105 108 L112 118 L119 108" fill="none" stroke={CRAYON.red} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
        );
      }

      // Level 4: Painting/frame with double-headed arrow pointing between the
      // bottom-left side of the painting/frame and "چرخه طبیعت", plus clear world-logic note.
      if (level === 4) {
        return (
          <g>
            {/* Hand-drawn wooden painting frame on right */}
            <rect x="206" y="16" width="144" height="108" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="3.8" />
            <rect x="218" y="28" width="120" height="84" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.1" />
            {/* Subtle sketched nature horizon inside canvas so it clearly reads as a painting */}
            <path d="M232 66 Q268 48 302 64 Q318 70 330 62" fill="none" stroke={CRAYON.green} strokeWidth="2" opacity="0.45" strokeLinecap="round" />
            <circle cx="310" cy="44" r="7" fill={CRAYON.softOchre} stroke={CRAYON.ochre} strokeWidth="1.8" opacity="0.6" />

            {/* Highlighted bottom-left corner/side of the painting */}
            <circle cx="232" cy="99" r="9.5" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="2.8" />
            <circle cx="232" cy="99" r="3" fill={CRAYON.red} />

            {/* Bold double-headed arrow (↔) linking "چرخه طبیعت" and bottom-left side of painting */}
            <path
              d="M132 95 Q173 91 214 99"
              fill="none"
              stroke={CRAYON.red}
              strokeWidth="3.8"
              strokeLinecap="round"
            />
            {/* Arrowhead pointing right toward bottom-left side of painting/frame */}
            <path
              d="M201 91 L215 99 L200 106"
              fill="none"
              stroke={CRAYON.red}
              strokeWidth="3.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Arrowhead pointing left toward "چرخه طبیعت" */}
            <path
              d="M145 87 L131 95 L146 102"
              fill="none"
              stroke={CRAYON.red}
              strokeWidth="3.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Warm hand-drawn crayon badge frame around "چرخه طبیعت" */}
            <rect
              x="20"
              y="72"
              width="106"
              height="44"
              rx="6"
              fill={CRAYON.softOchre}
              stroke={CRAYON.ochre}
              strokeWidth="2.4"
            />

            {/* Crayon-bordered note box at the bottom for the orientation instruction */}
            <rect
              x="16"
              y="136"
              width="348"
              height="52"
              rx="5"
              fill={CRAYON.softBlue}
              stroke={CRAYON.blue}
              strokeWidth="2.2"
              strokeDasharray="6 3"
            />
          </g>
        );
      }

      // Level 5 (Final Hint): Bilingual Cycle of Nature / world-logic painting orientation card
      return (
        <g>
          {/* Hand-drawn wooden painting frame on right */}
          <rect x="216" y="16" width="138" height="106" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="3.8" />
          <rect x="228" y="28" width="114" height="82" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.1" />
          <path d="M240 66 Q274 48 306 64 Q320 70 332 62" fill="none" stroke={CRAYON.green} strokeWidth="2" opacity="0.45" strokeLinecap="round" />
          <circle cx="314" cy="44" r="7" fill={CRAYON.softOchre} stroke={CRAYON.ochre} strokeWidth="1.8" opacity="0.6" />

          {/* Highlighted bottom-left side/corner of the painting */}
          <circle cx="242" cy="98" r="9.5" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="2.8" />
          <circle cx="242" cy="98" r="3" fill={CRAYON.red} />

          {/* Bold red double-headed arrow (↔) between badge and bottom-left side of painting */}
          <path
            d="M136 95 Q176 91 218 98"
            fill="none"
            stroke={CRAYON.red}
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <path
            d="M205 90 L219 98 L204 105"
            fill="none"
            stroke={CRAYON.red}
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M149 87 L135 95 L150 102"
            fill="none"
            stroke={CRAYON.red}
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Crayon badge frame on left for "چرخه طبیعت" / "Cycle of Nature" */}
          <rect
            x="16"
            y="72"
            width="114"
            height="44"
            rx="6"
            fill={CRAYON.softOchre}
            stroke={CRAYON.ochre}
            strokeWidth="2.4"
          />

          {/* Bottom dashed crayon note box */}
          <rect
            x="16"
            y="136"
            width="348"
            height="52"
            rx="5"
            fill={CRAYON.softBlue}
            stroke={CRAYON.blue}
            strokeWidth="2.2"
            strokeDasharray="6 3"
          />
        </g>
      );
    }

    /* ==================== PUZZLE 3: STUDY / LIBRARY (4 LEVELS) ==================== */
    case 'study_library': {
      if (level === 1) {
        return (
          <g>
            {/* Level 1: Pure visual arrow from blank doctor line on front page to reversed back-page writing */}
            {/* Front page */}
            <g transform="translate(22 26)">
              <rect x="0" y="0" width="132" height="146" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.8" />
              {/* Tiny clinical cross emblem at top */}
              <path d="M22 14 V26 M16 20 H28" stroke={CRAYON.red} strokeWidth="2.8" strokeLinecap="round" />
              <line x1="36" y1="22" x2="116" y2="22" stroke={CRAYON.blue} strokeWidth="2" />
              <line x1="14" y1="42" x2="106" y2="42" stroke={CRAYON.charcoal} strokeWidth="1.8" />
              {/* Blank / blotted doctor signature line highlighted in red */}
              <rect x="14" y="58" width="98" height="24" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="2.6" strokeDasharray="5 3" />
              <line x1="24" y1="74" x2="102" y2="74" stroke={CRAYON.red} strokeWidth="2.4" strokeDasharray="3 4" />
              <line x1="14" y1="102" x2="112" y2="102" stroke={CRAYON.charcoal} strokeWidth="1.6" />
              <line x1="14" y1="120" x2="88" y2="120" stroke={CRAYON.charcoal} strokeWidth="1.6" />
            </g>

            {/* Curved red flip arrow from blank line -> back page */}
            <path
              d="M138 92 C176 48, 208 48, 232 82"
              fill="none"
              stroke={CRAYON.red}
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path d="M219 79 L234 84 L232 68" fill="none" stroke={CRAYON.red} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />

            {/* Back page with curved flip loop + upside-down jagged writing */}
            <g transform="translate(228 28)">
              <rect x="0" y="0" width="132" height="146" fill="#F2E4C8" stroke={CRAYON.charcoal} strokeWidth="2.8" />
              {/* Page flip curl arrow at top */}
              <path d="M46 28 C58 14, 78 14, 88 28" fill="none" stroke={CRAYON.blue} strokeWidth="2.6" strokeLinecap="round" />
              <path d="M80 28 L89 29 L88 20" fill="none" stroke={CRAYON.blue} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              {/* Reversed scribbles rotated 180deg */}
              <g transform="rotate(180 66 90)">
                <path d="M18 68 Q44 60 72 70 Q96 76 114 66" fill="none" stroke={CRAYON.charcoal} strokeWidth="2.6" strokeLinecap="round" />
                <path d="M22 92 Q52 100 84 90 Q100 86 112 94" fill="none" stroke={CRAYON.red} strokeWidth="2.6" strokeLinecap="round" />
                <path d="M26 114 Q64 108 104 116" fill="none" stroke={CRAYON.charcoal} strokeWidth="2.2" strokeLinecap="round" />
              </g>
            </g>
          </g>
        );
      }

      if (level === 2) {
        return (
          <g>
            {/* Level 2: ONLY the reversed back-page riddle text itself with ONLY the first letter of the first word highlighted in red */}
            <rect x="24" y="28" width="332" height="144" rx="3" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.8" />
            <text
              x="190"
              y="88"
              textAnchor="middle"
              direction="rtl"
              unicodeBidi="bidi-override"
              fontSize="21"
              fontWeight="600"
              fill={CRAYON.charcoal}
            >
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="28">
                ک
              </tspan>
              ابوسِ این منزل راهِ امنی ندارد؛
            </text>
            <text
              x="190"
              y="132"
              textAnchor="middle"
              direction="rtl"
              fontSize="20"
              fontWeight="500"
              fill={CRAYON.charcoal}
            >
              مرگ همه‌جا راهت را بسته است.
            </text>
            {/* Red crayon circle around the very first letter */}
            <ellipse
              cx="315"
              cy="81"
              rx="18"
              ry="18"
              fill={CRAYON.softRed}
              stroke={CRAYON.red}
              strokeWidth="3.2"
              transform="rotate(-8 315 81)"
            />
          </g>
        );
      }

      if (level === 3) {
        return (
          <g>
            {/* Level 3: ONLY the reversed back-page riddle text with first letter of EVERY word highlighted in red */}
            <rect x="18" y="26" width="344" height="148" rx="3" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.8" />
            <text
              x="190"
              y="84"
              textAnchor="middle"
              direction="rtl"
              fontSize="21"
              fontWeight="500"
              fill={CRAYON.charcoal}
            >
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">ک</tspan>ابوسِ{' '}
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">ا</tspan>ین{' '}
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">م</tspan>نزل{' '}
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">ر</tspan>اهِ{' '}
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">ا</tspan>منی{' '}
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">ن</tspan>دارد؛
            </text>
            <text
              x="190"
              y="130"
              textAnchor="middle"
              direction="rtl"
              fontSize="21"
              fontWeight="500"
              fill={CRAYON.charcoal}
            >
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">م</tspan>رگ{' '}
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">ه</tspan>مه‌جا{' '}
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">ر</tspan>اهت{' '}
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">ر</tspan>ا{' '}
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">ب</tspan>سته{' '}
              <tspan fill={CRAYON.red} fontWeight="900" fontSize="26">ا</tspan>ست.
            </text>
          </g>
        );
      }

      // Level 4: Pure visual drawing of archive book with vulture emblem on its SIDE COVER (SPINE) containing cassette & key + 3 torn paper scraps
      if (level === 4) {
        return (
          <g>
            {/* Left: Thick book standing at angle showing its SPINE with vulture crest */}
            <g transform="translate(24 22)">
              {/* Book spine (side cover) highlighted */}
              <path d="M16 14 L52 6 L54 146 L18 152 Z" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="3.2" />
              {/* Front cover angled back */}
              <path d="M52 6 L136 22 L134 156 L54 146 Z" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.8" />
              {/* Vulture emblem drawn clearly on the SPINE */}
              <path d="M22 68 Q35 54 48 68 Q35 76 22 68 Z" fill="none" stroke={CRAYON.charcoal} strokeWidth="2.6" />
              <path d="M25 78 Q35 66 45 78" fill="none" stroke={CRAYON.charcoal} strokeWidth="2.4" />
              <circle cx="35" cy="66" r="3" fill={CRAYON.red} />
              {/* Pointer arrow explicitly to the spine */}
              <path d="M0 74 H13" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" />
              <path d="M7 68 L14 74 L7 80" fill="none" stroke={CRAYON.red} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              {/* Open hollow interior peek: Cassette Tape + Key inside */}
              <rect x="66" y="42" width="54" height="36" rx="2" fill="#FBF3E0" stroke={CRAYON.blue} strokeWidth="2.4" />
              <circle cx="82" cy="60" r="6" fill="none" stroke={CRAYON.charcoal} strokeWidth="2" />
              <circle cx="104" cy="60" r="6" fill="none" stroke={CRAYON.charcoal} strokeWidth="2" />
              <line x1="88" y1="60" x2="98" y2="60" stroke={CRAYON.red} strokeWidth="2" />
              {/* Rusty key underneath cassette */}
              <circle cx="79" cy="108" r="9" fill={CRAYON.softOchre} stroke={CRAYON.ochre} strokeWidth="2.8" />
              <line x1="88" y1="108" x2="119" y2="108" stroke={CRAYON.ochre} strokeWidth="3.2" strokeLinecap="round" />
              <path d="M108 108 V118 M116 108 V116" stroke={CRAYON.ochre} strokeWidth="2.8" strokeLinecap="round" />
            </g>

            {/* Right: 3 torn paper scraps (purely visual, no text) */}
            <g transform="translate(198 24)">
              {/* Scrap 1 */}
              <path d="M18 22 L72 18 L76 54 L54 58 L44 50 L22 58 Z" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.6" />
              <path d="M28 32 H62 M28 42 H54" stroke={CRAYON.blue} strokeWidth="2" strokeLinecap="round" />
              {/* Scrap 2 */}
              <path d="M98 34 L152 30 L154 68 L128 72 L114 63 L96 70 Z" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.6" />
              <path d="M106 44 H140 M106 54 H134" stroke={CRAYON.blue} strokeWidth="2" strokeLinecap="round" />
              {/* Scrap 3 */}
              <path d="M56 96 L112 92 L116 130 L90 134 L76 125 L54 132 Z" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.6" />
              <path d="M66 108 H102 M66 118 H94" stroke={CRAYON.blue} strokeWidth="2" strokeLinecap="round" />
              {/* Red pointer arrows showing scraps join toward book */}
              <path d="M44 64 Q26 92 6 100" fill="none" stroke={CRAYON.red} strokeWidth="3" strokeDasharray="5 3" strokeLinecap="round" />
              <path d="M54 114 L8 102" fill="none" stroke={CRAYON.red} strokeWidth="3" strokeLinecap="round" />
              <path d="M18 96 L6 102 L16 110" fill="none" stroke={CRAYON.red} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        );
      }

      // Level 5 (Final Hint): Bookshelf with tilted vulture-crest book -> opened hollow cavity holding Kitchen Key + Cassette Tape
      return (
        <g>
          {/* Left: Wooden bookshelf with rows of books */}
          <g transform="translate(18 14)">
            <rect x="0" y="0" width="144" height="120" rx="3" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="3" />
            {/* Shelf planks */}
            <line x1="2" y1="60" x2="142" y2="60" stroke={CRAYON.brown} strokeWidth="3.2" />
            <line x1="2" y1="114" x2="142" y2="114" stroke={CRAYON.brown} strokeWidth="3.2" />
            {/* Top row books */}
            <rect x="10" y="14" width="16" height="44" fill={CRAYON.softBlue} stroke={CRAYON.charcoal} strokeWidth="2" />
            <rect x="28" y="18" width="14" height="40" fill={CRAYON.softOchre} stroke={CRAYON.charcoal} strokeWidth="2" />
            <rect x="44" y="16" width="15" height="42" fill={CRAYON.softGreen} stroke={CRAYON.charcoal} strokeWidth="2" />
            {/* Standout tilted book with Vulture crest on spine */}
            <g transform="translate(68 10) rotate(-10 11 24)">
              <rect x="0" y="0" width="22" height="48" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="2.8" />
              <path d="M4 22 Q11 14 18 22" fill="none" stroke={CRAYON.charcoal} strokeWidth="2.2" strokeLinecap="round" />
              <path d="M6 27 Q11 21 16 27" fill="none" stroke={CRAYON.charcoal} strokeWidth="2" strokeLinecap="round" />
              <circle cx="11" cy="18" r="2.2" fill={CRAYON.red} />
            </g>
            <rect x="102" y="15" width="16" height="43" fill="#E9D7B7" stroke={CRAYON.charcoal} strokeWidth="2" />
            <rect x="120" y="19" width="14" height="39" fill={CRAYON.softBlue} stroke={CRAYON.charcoal} strokeWidth="2" />
            {/* Bottom row books */}
            <rect x="12" y="68" width="18" height="44" fill="#E9D7B7" stroke={CRAYON.charcoal} strokeWidth="2" />
            <rect x="33" y="72" width="15" height="40" fill={CRAYON.softBlue} stroke={CRAYON.charcoal} strokeWidth="2" />
            <rect x="52" y="70" width="17" height="42" fill={CRAYON.softGreen} stroke={CRAYON.charcoal} strokeWidth="2" />
            <rect x="74" y="74" width="16" height="38" fill={CRAYON.softOchre} stroke={CRAYON.charcoal} strokeWidth="2" />
            <rect x="94" y="69" width="18" height="43" fill="#E9D7B7" stroke={CRAYON.charcoal} strokeWidth="2" />
            <rect x="115" y="73" width="16" height="39" fill={CRAYON.softBlue} stroke={CRAYON.charcoal} strokeWidth="2" />
            {/* Bold red arrow pointing straight at the tilted Vulture book */}
            <path d="M138 6 Q116 2 96 14" fill="none" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" />
            <path d="M107 17 L94 15 L101 4" fill="none" stroke={CRAYON.red} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          </g>

          {/* Transition red arrow to opened hollow book */}
          <path d="M168 74 H198" stroke={CRAYON.red} strokeWidth="3.8" strokeLinecap="round" />
          <path d="M188 64 L200 74 L188 84" fill="none" stroke={CRAYON.red} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />

          {/* Right: Hollow book opened flat revealing Kitchen Key + Cassette Tape inside cavity */}
          <g transform="translate(206 16)">
            <rect x="0" y="0" width="156" height="116" rx="4" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="3" />
            <rect x="8" y="8" width="140" height="100" rx="2" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2" />
            {/* Carved rectangular hollow page cavity */}
            <rect x="20" y="18" width="116" height="80" rx="3" fill="#E6D2AE" stroke={CRAYON.red} strokeWidth="2.4" strokeDasharray="5 3" />
            {/* Cassette Tape inside top half of cavity */}
            <rect x="44" y="25" width="68" height="32" rx="2" fill="#FBF3E0" stroke={CRAYON.blue} strokeWidth="2.4" />
            <circle cx="64" cy="41" r="6" fill="none" stroke={CRAYON.charcoal} strokeWidth="2" />
            <circle cx="92" cy="41" r="6" fill="none" stroke={CRAYON.charcoal} strokeWidth="2" />
            <line x1="70" y1="41" x2="86" y2="41" stroke={CRAYON.red} strokeWidth="2" />
            {/* Rusty Kitchen Key inside bottom half of cavity */}
            <circle cx="52" cy="76" r="10" fill={CRAYON.softOchre} stroke={CRAYON.ochre} strokeWidth="3" />
            <circle cx="52" cy="76" r="3.2" fill="#E6D2AE" stroke={CRAYON.ochre} strokeWidth="1.6" />
            <line x1="62" y1="76" x2="112" y2="76" stroke={CRAYON.ochre} strokeWidth="3.6" strokeLinecap="round" />
            <path d="M98 76 V87 M108 76 V85" stroke={CRAYON.ochre} strokeWidth="3" strokeLinecap="round" />
          </g>

          {/* Bottom crayon caption box */}
          <rect
            x="16"
            y="142"
            width="348"
            height="46"
            rx="5"
            fill={CRAYON.softOchre}
            stroke={CRAYON.ochre}
            strokeWidth="2.2"
            strokeDasharray="6 3"
          />
        </g>
      );
    }

    /* ==================== PUZZLE 4: KITCHEN RADIO, MORSE, CLOCK & DRAIN (4 LEVELS) ==================== */
    case 'kitchen_radio_clock': {
      if (level === 1) {
        return (
          <g>
            {/* Level 1: Double-headed arrow connecting vintage radio sketch and two digits (7 2) ONLY */}
            <VintageRadioSketch x={22} y={48} scale={1.12} />

            {/* Double-headed red crayon arrow */}
            <path d="M160 100 H238" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" />
            <path d="M172 89 L158 100 L172 111" fill="none" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M226 89 L240 100 L226 111" fill="none" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />

            {/* Only 7 2 inside dashed box */}
            <rect x="252" y="56" width="106" height="86" rx="4" fill="#FBF3E0" stroke={CRAYON.blue} strokeWidth="3" strokeDasharray="6 4" />
            <text
              x="305"
              y="116"
              textAnchor="middle"
              fontSize="44"
              fontWeight="bold"
              letterSpacing="12"
              fill={CRAYON.blue}
            >
              {toLocalDigits('7 2', language)}
            </text>
          </g>
        );
      }

      if (level === 2) {
        return (
          <g>
            {/* Level 2: Arrows pointing to BOTH the radio and the specific kitchen counter drawer holding the Morse code sheet */}
            <VintageRadioSketch x={18} y={50} scale={0.96} />

            {/* Kitchen counter + sink on right with the specific drawer pulled open showing dot-dash sheet */}
            <g transform="translate(178 30)">
              {/* Countertop */}
              <rect x="8" y="24" width="176" height="14" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.8" />
              {/* Sink faucet on far right */}
              <path d="M148 24 V8 Q148 0 138 2 Q132 4 132 12" fill="none" stroke={CRAYON.blue} strokeWidth="3" strokeLinecap="round" />
              <ellipse cx="142" cy="30" rx="22" ry="6" fill={CRAYON.softBlue} stroke={CRAYON.blue} strokeWidth="2" />
              {/* Base cabinets */}
              <rect x="14" y="38" width="164" height="106" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.8" />
              {/* Left drawer (closed) */}
              <rect x="22" y="46" width="48" height="24" fill="#E9D7B7" stroke={CRAYON.charcoal} strokeWidth="2" />
              <circle cx="46" cy="58" r="3" fill={CRAYON.charcoal} />
              {/* Middle drawer (beside sink — PULLED OPEN with dot-dash sheet sticking out!) */}
              <path d="M74 44 L126 44 L132 76 L70 76 Z" fill="#FBF3E0" stroke={CRAYON.red} strokeWidth="3.2" />
              <circle cx="101" cy="64" r="3" fill={CRAYON.charcoal} />
              {/* Sheet sticking out with drawn dot/dash symbols (pure shapes, zero text) */}
              <path d="M80 34 L118 32 L120 56 L82 58 Z" fill="#FFF8E6" stroke={CRAYON.blue} strokeWidth="2.2" />
              <circle cx="90" cy="43" r="2" fill={CRAYON.red} />
              <line x1="96" y1="43" x2="106" y2="43" stroke={CRAYON.red} strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="111" cy="43" r="2" fill={CRAYON.red} />
              {/* Lower cabinet doors */}
              <rect x="22" y="84" width="48" height="52" fill="none" stroke={CRAYON.charcoal} strokeWidth="2" />
              <rect x="76" y="84" width="48" height="52" fill="none" stroke={CRAYON.charcoal} strokeWidth="2" />
            </g>

            {/* Bold red arrows pointing to Radio AND to the Morse Sheet Drawer */}
            <path d="M146 28 Q104 20 82 48" fill="none" stroke={CRAYON.red} strokeWidth="3.8" strokeLinecap="round" />
            <path d="M80 36 L81 50 L94 46" fill="none" stroke={CRAYON.red} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />

            <path d="M158 28 Q216 14 268 58" fill="none" stroke={CRAYON.red} strokeWidth="3.8" strokeLinecap="round" />
            <path d="M256 58 L270 60 L265 46" fill="none" stroke={CRAYON.red} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      }

      if (level === 3) {
        return (
          <g>
            {/* Level 3: Double-headed arrow between the radio and the wall/grandfather clock */}
            <VintageRadioSketch x={22} y={50} scale={1.08} />

            {/* Double-headed red crayon arrow */}
            <path d="M154 98 H242" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" />
            <path d="M167 87 L152 98 L167 109" fill="none" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M229 87 L244 98 L229 109" fill="none" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />

            {/* Wall / Grandfather clock on right */}
            <ClockSketch x={256} y={24} scale={1.08} />
          </g>
        );
      }

      // Level 4: Pointers to fridge note about rusted sink drain + sketch of crowbar inside grandfather clock
      return (
        <g>
          {/* Left: Fridge with taped note pointing to rusted sink drain */}
          <g transform="translate(18 22)">
            {/* Fridge body */}
            <rect x="6" y="8" width="76" height="140" rx="5" fill={CRAYON.softBlue} stroke={CRAYON.blue} strokeWidth="3" />
            <line x1="6" y1="54" x2="82" y2="54" stroke={CRAYON.blue} strokeWidth="2.4" />
            <line x1="70" y1="22" x2="70" y2="44" stroke={CRAYON.charcoal} strokeWidth="3" strokeLinecap="round" />
            <line x1="70" y1="68" x2="70" y2="100" stroke={CRAYON.charcoal} strokeWidth="3" strokeLinecap="round" />
            {/* Fridge note */}
            <rect x="20" y="66" width="38" height="44" fill="#FBF3E0" stroke={CRAYON.red} strokeWidth="2.6" transform="rotate(-4 39 88)" />
            <path d="M26 78 H50 M26 88 H48 M26 98 H44" stroke={CRAYON.charcoal} strokeWidth="1.8" />
          </g>

          {/* Center: Rusted sink drain grate with gleaming key underneath */}
          <g transform="translate(136 86)">
            <ellipse cx="44" cy="42" rx="34" ry="26" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="3" />
            {/* Grate bars */}
            <path d="M22 34 H66 M18 42 H70 M22 50 H66 M34 20 V64 M44 18 V66 M54 20 V64" stroke={CRAYON.charcoal} strokeWidth="2.4" />
            {/* Golden key hint beneath grate */}
            <circle cx="44" cy="78" r="7" fill={CRAYON.softOchre} stroke={CRAYON.ochre} strokeWidth="2.6" />
            <line x1="51" y1="78" x2="72" y2="78" stroke={CRAYON.ochre} strokeWidth="3" strokeLinecap="round" />
          </g>

          {/* Right: Grandfather clock with open lower door revealing IRON CROWBAR */}
          <ClockSketch x={258} y={22} scale={1.06} showCrowbar />

          {/* Pointer from fridge note -> sink drain */}
          <path d="M84 108 Q112 114 142 122" fill="none" stroke={CRAYON.blue} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M132 114 L144 123 L131 128" fill="none" stroke={CRAYON.blue} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />

          {/* Bold red arrow from crowbar inside clock -> sink drain */}
          <path d="M294 128 Q254 102 212 118" fill="none" stroke={CRAYON.red} strokeWidth="3.8" strokeLinecap="round" />
          <path d="M222 108 L210 119 L225 123" fill="none" stroke={CRAYON.red} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    }

    /* ==================== PUZZLE 5: OLD MAN'S CHESS ENDGAME (4 LEVELS) ==================== */
    case 'oldman_chess': {
      if (level === 1) {
        return (
          <g>
            {/* Level 1: Pure visual endgame stalemate / draw warning (= ✕) — don't settle for draw or lose Rook */}
            <g transform="translate(36 26)">
              {/* Mini 3x3 top corner showing Black King boxed without check (stalemate = ✕) */}
              <rect x="0" y="0" width="144" height="144" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="3" />
              <path d="M0 48 H144 M0 96 H144 M48 0 V144 M96 0 V144" stroke={CRAYON.charcoal} strokeWidth="1.6" opacity="0.5" />
              {/* Black King in corner/top */}
              <g transform="translate(56 8)">
                <path d="M4 28 L9 12 L16 19 L23 12 L28 28 Z" fill={CRAYON.charcoal} stroke={CRAYON.charcoal} strokeWidth="2" />
                <path d="M16 2 V11 M12 6 H20" stroke={CRAYON.charcoal} strokeWidth="2.4" strokeLinecap="round" />
              </g>
              {/* White King facing across */}
              <g transform="translate(56 102)">
                <path d="M4 28 L9 12 L16 19 L23 12 L28 28 Z" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.6" />
                <path d="M16 2 V11 M12 6 H20" stroke={CRAYON.blue} strokeWidth="2.4" strokeLinecap="round" />
              </g>
              {/* Blocked escape squares */}
              <path d="M18 18 L30 30 M30 18 L18 30 M114 18 L126 30 M126 18 L114 30" stroke={CRAYON.charcoal} strokeWidth="2.4" strokeLinecap="round" opacity="0.45" />
            </g>

            {/* Bold = ✕ sign on right */}
            <text
              x="274"
              y="112"
              textAnchor="middle"
              fontSize="46"
              fontWeight="bold"
              fill={CRAYON.red}
            >
              = ✕
            </text>
          </g>
        );
      }

      if (level === 2) {
        return (
          <g>
            {/* Level 2: Mini chess board showing White Rook marching straight up to the 8th rank to trap the Black King */}
            <g transform="translate(86 18)">
              <rect x="0" y="0" width="208" height="160" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="3" />
              <rect x="0" y="0" width="208" height="32" fill={CRAYON.softRed} />
              <path d="M0 32 H208 M0 64 H208 M0 96 H208 M0 128 H208 M42 0 V160 M84 0 V160 M126 0 V160 M168 0 V160" stroke={CRAYON.charcoal} strokeWidth="1.5" opacity="0.55" />
              {/* Black King on top row */}
              <g transform="translate(132 4)">
                <path d="M6 24 L10 10 L16 16 L22 10 L26 24 Z" fill={CRAYON.charcoal} stroke={CRAYON.charcoal} strokeWidth="2" />
                <path d="M16 2 V10 M12 6 H20" stroke={CRAYON.charcoal} strokeWidth="2.4" strokeLinecap="round" />
              </g>
              {/* White Rook at bottom-left */}
              <g transform="translate(8 130)">
                <path d="M4 24 V8 H9 V12 H14 V8 H19 V12 H24 V8 H28 V24 Z" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.6" />
              </g>
              {/* Bold red crayon arrow racing straight up file A to the top rank */}
              <path d="M22 124 V24" stroke={CRAYON.red} strokeWidth="4.2" strokeLinecap="round" />
              <path d="M12 34 L22 18 L32 34" fill="none" stroke={CRAYON.red} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M36 16 H122" stroke={CRAYON.red} strokeWidth="3" strokeDasharray="6 4" strokeLinecap="round" />
            </g>
          </g>
        );
      }

      if (level === 3) {
        return (
          <g>
            {/* Level 3: White King + White Pawn forming a blocking fence around Black King */}
            <g transform="translate(76 20)">
              <rect x="0" y="0" width="228" height="156" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="3" />
              <path d="M0 39 H228 M0 78 H228 M0 117 H228 M57 0 V156 M114 0 V156 M171 0 V156" stroke={CRAYON.charcoal} strokeWidth="1.5" opacity="0.5" />
              {/* Black King trapped at top */}
              <g transform="translate(128 6)">
                <path d="M4 26 L9 10 L16 17 L23 10 L28 26 Z" fill={CRAYON.charcoal} stroke={CRAYON.charcoal} strokeWidth="2" />
                <path d="M16 1 V10 M12 5 H20" stroke={CRAYON.charcoal} strokeWidth="2.4" strokeLinecap="round" />
              </g>
              {/* Red fence line cutting off Black King's escape squares */}
              <path d="M46 42 H196" stroke={CRAYON.red} strokeWidth="4" strokeDasharray="8 5" strokeLinecap="round" />
              <path d="M78 52 L94 68 M94 52 L78 68" stroke={CRAYON.red} strokeWidth="3" strokeLinecap="round" />
              <path d="M134 52 L150 68 M150 52 L134 68" stroke={CRAYON.red} strokeWidth="3" strokeLinecap="round" />
              {/* White Pawn on d6 */}
              <g transform="translate(72 82)">
                <circle cx="14" cy="9" r="7" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.6" />
                <path d="M5 29 Q14 16 23 29 Z" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.6" />
              </g>
              {/* White King on e5 */}
              <g transform="translate(128 118)">
                <path d="M4 28 L9 12 L16 19 L23 12 L28 28 Z" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.6" />
                <path d="M16 2 V11 M12 6 H20" stroke={CRAYON.blue} strokeWidth="2.4" strokeLinecap="round" />
              </g>
            </g>
          </g>
        );
      }

      // Level 4: Pawn promotion to Queen + Rook sweeping top row -> red X over toppled Black King (no text!)
      if (level === 4) {
        return (
          <g>
            {/* Left: Pawn marching up -> Queen Crown */}
            <g transform="translate(36 30)">
              <circle cx="34" cy="112" r="9" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.8" />
              <path d="M22 140 Q34 122 46 140 Z" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.8" />
              <path d="M34 96 V46" stroke={CRAYON.blue} strokeWidth="4" strokeLinecap="round" />
              <path d="M24 58 L34 42 L44 58" fill="none" stroke={CRAYON.blue} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              {/* Golden Queen crown at top */}
              <path d="M12 34 L18 12 L28 24 L34 8 L40 24 L50 12 L56 34 Z" fill={CRAYON.softOchre} stroke={CRAYON.ochre} strokeWidth="2.8" />
            </g>

            {/* Center: Rook sweeping right */}
            <g transform="translate(124 72)">
              <path d="M6 40 V12 H14 V18 H22 V12 H30 V18 H38 V12 H44 V40 Z" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.8" />
              <path d="M56 26 H122" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" />
              <path d="M108 14 L126 26 L108 38" fill="none" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
            </g>

            {/* Right: Fallen Black King crossed out with bold red X (no text) */}
            <g transform="translate(264 56)">
              <g transform="rotate(34 40 44)">
                <path d="M16 66 L24 30 L40 44 L56 30 L64 66 Z" fill={CRAYON.charcoal} stroke={CRAYON.charcoal} strokeWidth="3" />
                <path d="M40 12 V30 M32 20 H48" stroke={CRAYON.charcoal} strokeWidth="3.4" strokeLinecap="round" />
              </g>
              <path d="M10 14 L78 82 M78 14 L10 82" stroke={CRAYON.red} strokeWidth="5.2" strokeLinecap="round" />
            </g>
          </g>
        );
      }

      // Level 5 (Final Hint): Exact 2-move sequence (1: Promote Pawn to Queen, 2: Slide Rook to top rank -> Checkmate)
      return (
        <g>
          {/* Step 1 Card: Pawn advances onto top promotion square -> Golden Queen */}
          <rect x="16" y="12" width="164" height="124" rx="4" fill="#FBF3E0" stroke={CRAYON.blue} strokeWidth="2.6" />
          <circle cx="34" cy="29" r="11" fill={CRAYON.blue} />
          {/* Mini promotion file grid */}
          <g transform="translate(66 20)">
            <rect x="0" y="0" width="64" height="32" fill={CRAYON.softOchre} stroke={CRAYON.charcoal} strokeWidth="1.8" />
            <rect x="0" y="32" width="64" height="32" fill="none" stroke={CRAYON.charcoal} strokeWidth="1.5" opacity="0.6" />
            <rect x="0" y="64" width="64" height="36" fill="none" stroke={CRAYON.charcoal} strokeWidth="1.5" opacity="0.6" />
            {/* Golden Queen crown on top promotion square */}
            <path d="M18 25 L22 10 L29 18 L32 7 L35 18 L42 10 L46 25 Z" fill={CRAYON.softOchre} stroke={CRAYON.ochre} strokeWidth="2.4" />
            {/* White Pawn at bottom advancing up */}
            <circle cx="32" cy="75" r="6.5" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.4" />
            <path d="M23 94 Q32 80 41 94 Z" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.4" />
            {/* Upward blue promotion arrow */}
            <path d="M32 65 V38" stroke={CRAYON.blue} strokeWidth="3.4" strokeLinecap="round" />
            <path d="M24 46 L32 35 L40 46" fill="none" stroke={CRAYON.blue} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          </g>

          {/* Transition arrow between step 1 and step 2 */}
          <path d="M183 74 H197" stroke={CRAYON.charcoal} strokeWidth="3" strokeLinecap="round" />
          <path d="M192 68 L199 74 L192 80" fill="none" stroke={CRAYON.charcoal} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

          {/* Step 2 Card: Rook slides across top rank into Black King -> Checkmate (#) */}
          <rect x="200" y="12" width="164" height="124" rx="4" fill="#FBF3E0" stroke={CRAYON.red} strokeWidth="2.6" />
          <circle cx="218" cy="29" r="11" fill={CRAYON.red} />
          {/* Mini top-ranks grid */}
          <g transform="translate(212 48)">
            <rect x="0" y="0" width="140" height="38" fill={CRAYON.softRed} stroke={CRAYON.charcoal} strokeWidth="1.8" />
            <rect x="0" y="38" width="140" height="34" fill="none" stroke={CRAYON.charcoal} strokeWidth="1.5" opacity="0.55" />
            <line x1="46" y1="0" x2="46" y2="72" stroke={CRAYON.charcoal} strokeWidth="1.4" opacity="0.45" />
            <line x1="94" y1="0" x2="94" y2="72" stroke={CRAYON.charcoal} strokeWidth="1.4" opacity="0.45" />
            {/* White Rook on top-left sliding right */}
            <path d="M10 31 V12 H15 V16 H20 V12 H25 V16 H30 V12 H35 V31 Z" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.3" />
            {/* Bold red slide arrow along top rank */}
            <path d="M40 20 H98" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" />
            <path d="M89 12 L100 20 L89 28" fill="none" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
            {/* Black King checkmated at top-right */}
            <g transform="translate(103 4)">
              <path d="M4 26 L8 12 L14 18 L20 12 L24 26 Z" fill={CRAYON.charcoal} stroke={CRAYON.charcoal} strokeWidth="1.8" />
              <path d="M14 3 V11 M10 7 H18" stroke={CRAYON.charcoal} strokeWidth="2.2" strokeLinecap="round" />
              <path d="M2 6 L26 28 M26 6 L2 28" stroke={CRAYON.red} strokeWidth="2.6" strokeLinecap="round" />
            </g>
          </g>

          {/* Bottom step label boxes */}
          <rect x="16" y="144" width="164" height="44" rx="4" fill={CRAYON.softBlue} stroke={CRAYON.blue} strokeWidth="2" />
          <rect x="200" y="144" width="164" height="44" rx="4" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="2" />
        </g>
      );
    }

    /* ==================== PUZZLE 6: OLD MAN'S FLOORBOARD RIDDLE (4 LEVELS) ==================== */
    case 'oldman_floorboard': {
      if (level === 1) {
        return (
          <g>
            {/* Level 1: Pure double-headed arrow between bed poem plaque and floorboards (no text) */}
            {/* Left: Wooden bed with headboard + etched poem plaque on wall above */}
            <g transform="translate(18 22)">
              {/* Carved wall poem plaque above bed */}
              <rect x="20" y="6" width="96" height="44" rx="2" fill="#FBF3E0" stroke={CRAYON.brown} strokeWidth="2.6" />
              <path d="M30 20 H106 M32 32 H102 M38 42 H94" stroke={CRAYON.charcoal} strokeWidth="2.2" strokeLinecap="round" />
              {/* Wooden bed */}
              <path d="M14 70 V142 M14 102 H126 V142" fill="none" stroke={CRAYON.brown} strokeWidth="3.4" strokeLinecap="round" />
              <rect x="14" y="92" width="112" height="24" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.6" />
              {/* Pillow */}
              <ellipse cx="34" cy="86" rx="14" ry="7" fill="#FFF8E6" stroke={CRAYON.charcoal} strokeWidth="2" />
            </g>

            {/* Center: Double-headed red crayon arrow */}
            <path d="M158 96 H224" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" />
            <path d="M170 85 L156 96 L170 107" fill="none" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M212 85 L226 96 L212 107" fill="none" stroke={CRAYON.red} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />

            {/* Right: Wooden floorboards with faint carved symbol tiles */}
            <g transform="translate(238 36)">
              <rect x="0" y="16" width="38" height="106" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.6" />
              <rect x="42" y="16" width="38" height="106" fill={CRAYON.softOchre} stroke={CRAYON.brown} strokeWidth="2.6" />
              <rect x="84" y="16" width="38" height="106" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.6" />
              {/* Tiny faint carvings on planks */}
              <path d="M24 52 C14 56 14 72 24 76" fill="none" stroke={CRAYON.charcoal} strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="61" cy="64" r="9" fill="none" stroke={CRAYON.charcoal} strokeWidth="2" />
              <path d="M90 64 Q103 54 116 64 Q103 74 90 64 Z" fill="none" stroke={CRAYON.charcoal} strokeWidth="2" />
            </g>
          </g>
        );
      }

      if (level === 2) {
        return (
          <g>
            {/* Level 2: ONLY the short note «شعر استعاری است» / "The poem is metaphorical" */}
            <rect x="42" y="54" width="296" height="92" rx="4" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.8" />
            <text
              x="190"
              y="108"
              textAnchor="middle"
              direction={isFa ? 'rtl' : 'ltr'}
              fontSize={isFa ? '24' : '19'}
              fontWeight="700"
              fill={CRAYON.red}
            >
              {isFa ? 'شعر استعاری است' : 'The poem is metaphorical'}
            </text>
          </g>
        );
      }

      if (level === 3) {
        return (
          <g>
            {/* Level 3: ONLY the riddle lines with «دو خورشید» / "two suns" crossed out in red */}
            <rect x="16" y="22" width="348" height="156" rx="4" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.8" />
            {isFa ? (
              <g>
                <text x="190" y="64" textAnchor="middle" direction="rtl" fontSize="13.5" fontWeight="600" fill={CRAYON.charcoal}>
                  چو شب‌گردِ فلک بر بامِ گردون، نقاب از چهره‌ی تابان گشاید،
                </text>
                <text x="190" y="96" textAnchor="middle" direction="rtl" fontSize="13.5" fontWeight="600" fill={CRAYON.charcoal}>
                  به فرمانِ دو تیغِ بی‌زبانش، زِ چشمه‌ی روشنایی خواب آید.
                </text>
                {/* Crossed-out «دو خورشید» */}
                <text x="190" y="146" textAnchor="middle" direction="rtl" fontSize="20" fontWeight="700" fill={CRAYON.charcoal}>
                  دو خورشید
                </text>
                <path d="M132 140 L248 139" stroke={CRAYON.red} strokeWidth="4.2" strokeLinecap="round" />
                <path d="M138 134 L242 146" stroke={CRAYON.red} strokeWidth="2.8" strokeLinecap="round" />
              </g>
            ) : (
              <g>
                <text x="190" y="62" textAnchor="middle" fontSize="12" fontWeight="600" fill={CRAYON.charcoal}>
                  When the sky&apos;s night-wanderer unveils its radiant face above,
                </text>
                <text x="190" y="92" textAnchor="middle" fontSize="12" fontWeight="600" fill={CRAYON.charcoal}>
                  At its two blades&apos; silent command, sleep falls from light&apos;s spring.
                </text>
                {/* Crossed-out "two suns" */}
                <text x="190" y="144" textAnchor="middle" fontSize="20" fontWeight="700" fill={CRAYON.charcoal}>
                  two suns
                </text>
                <path d="M140 138 L240 137" stroke={CRAYON.red} strokeWidth="4.2" strokeLinecap="round" />
                <path d="M144 132 L236 144" stroke={CRAYON.red} strokeWidth="2.8" strokeLinecap="round" />
              </g>
            )}
          </g>
        );
      }

      // Level 4: ONLY the riddle lines with BOTH «دو خورشید» / "two suns" AND «دو تیغ» / "two blades" crossed out in red
      if (level === 4) {
        return (
          <g>
            <rect x="16" y="22" width="348" height="156" rx="4" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.8" />
            {isFa ? (
              <g>
                <text x="190" y="64" textAnchor="middle" direction="rtl" fontSize="13.5" fontWeight="600" fill={CRAYON.charcoal}>
                  چو شب‌گردِ فلک بر بامِ گردون، نقاب از چهره‌ی تابان گشاید،
                </text>
                <text x="190" y="96" textAnchor="middle" direction="rtl" fontSize="13.5" fontWeight="600" fill={CRAYON.charcoal}>
                  به فرمانِ دو تیغِ بی‌زبانش، زِ چشمه‌ی روشنایی خواب آید.
                </text>
                {/* Strikethrough directly over «دو تیغ» inside Line 2 */}
                <path d="M236 90 L282 91" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" />

                {/* Crossed-out «دو خورشید» and «دو تیغ» */}
                <text x="248" y="146" textAnchor="middle" direction="rtl" fontSize="19" fontWeight="700" fill={CRAYON.charcoal}>
                  دو خورشید
                </text>
                <path d="M196 140 L300 139" stroke={CRAYON.red} strokeWidth="4" strokeLinecap="round" />
                <path d="M202 134 L294 146" stroke={CRAYON.red} strokeWidth="2.6" strokeLinecap="round" />

                <text x="122" y="146" textAnchor="middle" direction="rtl" fontSize="19" fontWeight="700" fill={CRAYON.charcoal}>
                  دو تیغ
                </text>
                <path d="M84 140 L160 139" stroke={CRAYON.red} strokeWidth="4" strokeLinecap="round" />
                <path d="M88 134 L156 146" stroke={CRAYON.red} strokeWidth="2.6" strokeLinecap="round" />
              </g>
            ) : (
              <g>
                <text x="190" y="62" textAnchor="middle" fontSize="12" fontWeight="600" fill={CRAYON.charcoal}>
                  When the sky&apos;s night-wanderer unveils its radiant face above,
                </text>
                <text x="190" y="92" textAnchor="middle" fontSize="12" fontWeight="600" fill={CRAYON.charcoal}>
                  At its two blades&apos; silent command, sleep falls from light&apos;s spring.
                </text>
                {/* Strikethrough directly over "two blades" inside Line 2 */}
                <path d="M74 87 L138 87" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" />

                {/* Crossed-out "two suns" and "two blades" */}
                <text x="122" y="144" textAnchor="middle" fontSize="19" fontWeight="700" fill={CRAYON.charcoal}>
                  two suns
                </text>
                <path d="M76 138 L168 137" stroke={CRAYON.red} strokeWidth="4" strokeLinecap="round" />
                <path d="M80 132 L164 144" stroke={CRAYON.red} strokeWidth="2.6" strokeLinecap="round" />

                <text x="256" y="144" textAnchor="middle" fontSize="19" fontWeight="700" fill={CRAYON.charcoal}>
                  two blades
                </text>
                <path d="M204 138 L308 137" stroke={CRAYON.red} strokeWidth="4" strokeLinecap="round" />
                <path d="M208 132 L304 144" stroke={CRAYON.red} strokeWidth="2.6" strokeLinecap="round" />
              </g>
            )}
          </g>
        );
      }

      // Level 5 (Final Hint): Poem clues (Moon -> Night & Clock -> Time) pointing with Brass Lantern beam to Loose Floorboard
      return (
        <g>
          {/* Clue Badge 1: Crescent Moon (شب / Night) */}
          <rect x="18" y="14" width="150" height="54" rx="5" fill={CRAYON.softOchre} stroke={CRAYON.ochre} strokeWidth="2.4" />
          <path
            d="M52 24 C34 27 32 53 52 57 C42 50 42 30 52 24 Z"
            fill="#FBF3E0"
            stroke={CRAYON.ochre}
            strokeWidth="2.6"
          />

          {/* Clue Badge 2: Clock face at 12:00 / Midnight (زمان / Time) */}
          <rect x="212" y="14" width="150" height="54" rx="5" fill={CRAYON.softBlue} stroke={CRAYON.blue} strokeWidth="2.4" />
          <circle cx="334" cy="41" r="16" fill="#FBF3E0" stroke={CRAYON.blue} strokeWidth="2.4" />
          <line x1="334" y1="41" x2="334" y2="29" stroke={CRAYON.red} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="334" y1="41" x2="334" y2="33" stroke={CRAYON.charcoal} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="334" cy="41" r="2.2" fill={CRAYON.charcoal} />

          {/* Two converging red crayon arrows from Night & Time clues -> Loose Floorboard */}
          <path d="M92 70 Q114 92 146 98" fill="none" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" />
          <path d="M134 90 L148 98 L135 106" fill="none" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />

          <path d="M288 70 Q266 92 234 98" fill="none" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" />
          <path d="M246 90 L232 98 L245 106" fill="none" stroke={CRAYON.red} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />

          {/* Left: Brass Lantern casting warm beam onto the loose floorboard */}
          <g transform="translate(22 104)">
            {/* Lantern handle & cap */}
            <path d="M16 14 Q26 2 36 14" fill="none" stroke={CRAYON.ochre} strokeWidth="2.6" strokeLinecap="round" />
            <path d="M12 16 H40 L36 24 H16 Z" fill={CRAYON.softOchre} stroke={CRAYON.brown} strokeWidth="2.4" />
            {/* Glass body + flame */}
            <rect x="14" y="24" width="24" height="34" rx="3" fill="#FFF4C2" stroke={CRAYON.brown} strokeWidth="2.4" />
            <path d="M26 32 Q31 40 26 48 Q21 40 26 32 Z" fill={CRAYON.ochre} stroke={CRAYON.red} strokeWidth="1.6" />
            {/* Lantern base */}
            <rect x="10" y="58" width="32" height="10" rx="2" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.4" />
            {/* Warm beam toward floorboard */}
            <path d="M40 28 L122 6 L122 66 L40 52 Z" fill={CRAYON.softOchre} opacity="0.7" />
          </g>

          {/* Center: Wooden floorboards with middle loose plank lifted open over dark recess */}
          <g transform="translate(120 96)">
            <rect x="0" y="20" width="34" height="72" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.4" />
            <rect x="86" y="20" width="34" height="72" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.4" />
            {/* Dark recessed cavity beneath loose board */}
            <rect x="38" y="26" width="44" height="62" fill="rgba(42,35,30,0.42)" stroke={CRAYON.charcoal} strokeWidth="2" />
            {/* Lifted / tilted loose floorboard */}
            <g transform="translate(38 14) rotate(-14 22 40)">
              <rect x="0" y="0" width="44" height="72" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="3" />
              <line x1="12" y1="12" x2="12" y2="60" stroke={CRAYON.brown} strokeWidth="1.4" opacity="0.55" />
              <line x1="30" y1="14" x2="30" y2="58" stroke={CRAYON.brown} strokeWidth="1.4" opacity="0.55" />
              <circle cx="8" cy="10" r="2" fill={CRAYON.charcoal} />
              <circle cx="36" cy="10" r="2" fill={CRAYON.charcoal} />
            </g>
            {/* Creak / lift wiggle marks */}
            <path d="M40 6 Q58 -4 78 6" fill="none" stroke={CRAYON.red} strokeWidth="2.4" strokeDasharray="4 3" strokeLinecap="round" />
          </g>

          {/* Bottom-right label box for "تخته لق کف اتاق" / "Loose Floorboard" */}
          <rect x="248" y="144" width="118" height="42" rx="5" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="2.2" />
        </g>
      );
    }
  }
}

/**
 * Compact square crayon-sketch thumbnail for the left Polaroid spread in the Inventory Notebook.
 */
export const ChildDrawingThumbnail: React.FC<ChildDrawingThumbnailProps> = ({
  puzzleId,
  level,
}) => {
  const displayLevel = Math.max(1, Math.min(HINT_PUZZLE_MAX_LEVELS[puzzleId], level));
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
      {/* Lined school-paper hint backdrop */}
      <rect x="6" y="6" width="84" height="84" rx="2" fill="#F8EED8" stroke={CRAYON.brown} strokeWidth="1.6" />
      <path d="M10 24 H86 M10 40 H86 M10 56 H86 M10 72 H86" stroke="#6D8BB5" strokeWidth="0.9" opacity="0.35" />
      <line x1="20" y1="6" x2="20" y2="90" stroke={CRAYON.red} strokeWidth="1" opacity="0.35" />

      {/* Quick recognizable childlike crayon icon per puzzle */}
      {puzzleId === 'living_room_box' && (
        <g>
          <rect
            x="26"
            y="24"
            width="44"
            height="44"
            fill={displayLevel === 1 ? '#FBF3E0' : CRAYON.softRed}
            stroke={CRAYON.charcoal}
            strokeWidth="2.4"
          />
          <path
            d="M26 36 H70"
            stroke={displayLevel === 1 ? CRAYON.brown : CRAYON.red}
            strokeWidth="2.6"
          />
          {displayLevel === 1 ? (
            <path
              d="M27 47 H69 M27 58 H69 M41 36 V68 M55 36 V68"
              stroke={CRAYON.blue}
              strokeWidth="1.2"
              opacity="0.65"
            />
          ) : (
            <circle cx="52" cy="52" r="8" fill="none" stroke={CRAYON.red} strokeWidth="2.6" />
          )}
        </g>
      )}
      {puzzleId === 'living_room_paintings' && (
        <g>
          <rect x="24" y="20" width="48" height="52" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.6" />
          <circle cx="34" cy="62" r="6" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="2.4" />
          {displayLevel >= 4 ? (
            <path d="M14 62 H26 M18 58 L14 62 L18 66 M22 58 L26 62 L22 66" fill="none" stroke={CRAYON.red} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <path d="M40 44 Q52 30 62 44" fill="none" stroke={CRAYON.blue} strokeWidth="2.4" strokeLinecap="round" />
          )}
        </g>
      )}
      {puzzleId === 'study_library' && (
        <g>
          <rect x="24" y="18" width="48" height="60" fill="#FFF8E6" stroke={CRAYON.charcoal} strokeWidth="2.4" />
          <path d="M32 34 H64 M32 48 H64 M32 62 H54" stroke={CRAYON.charcoal} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="60" cy="34" r="7" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="2.5" />
        </g>
      )}
      {puzzleId === 'kitchen_radio_clock' && (
        <g>
          <rect x="20" y="34" width="56" height="36" rx="3" fill={CRAYON.softBrown} stroke={CRAYON.brown} strokeWidth="2.5" />
          <path d="M58 34 L72 16" stroke={CRAYON.charcoal} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="58" cy="54" r="5" fill="#FBF3E0" stroke={CRAYON.red} strokeWidth="2.2" />
          <path d="M28 46 H44 M28 54 H44" stroke={CRAYON.charcoal} strokeWidth="2" />
        </g>
      )}
      {puzzleId === 'oldman_chess' && (
        <g>
          <path d="M32 70 V34 H40 V42 H46 V34 H52 V42 H58 V34 H66 V70 Z" fill="#FFFFFF" stroke={CRAYON.blue} strokeWidth="2.6" />
          <path d="M49 28 V16 M42 22 L49 14 L56 22" fill="none" stroke={CRAYON.red} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {puzzleId === 'oldman_floorboard' && (
        <g>
          <path d="M22 48 Q48 28 74 48 Q48 68 22 48 Z" fill="#FBF3E0" stroke={CRAYON.charcoal} strokeWidth="2.6" />
          <circle cx="48" cy="48" r="8" fill={CRAYON.softRed} stroke={CRAYON.red} strokeWidth="2.5" />
          <circle cx="48" cy="48" r="3" fill={CRAYON.charcoal} />
        </g>
      )}

      {/* Handwritten crayon level badge in bottom corner */}
      <circle cx="76" cy="76" r="10" fill={CRAYON.red} />
      <text x="76" y="80" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#FFF8E8">
        {displayLevel}
      </text>
    </svg>
  );
};

/**
 * Full aged lined-notebook child-drawn crayon sketch paper component.
 */
export const ChildDrawingHintPaper: React.FC<ChildDrawingHintPaperProps> = ({
  puzzleId,
  level,
  language,
  compact = false,
}) => {
  const filterId = useId().replace(/:/g, '');
  const isFa = language === 'fa';
  const hintsCopy = COPY[language].hints;
  const puzzleCopy = hintsCopy.puzzles[puzzleId];
  const maxLevel = Math.min(5, puzzleCopy.levelCount);
  const clampedLevel = Math.max(1, Math.min(maxLevel, level));

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      className={`relative overflow-hidden rounded-[2px] border border-[#9E8764] shadow-[0_8px_22px_rgba(32,20,9,0.28)] ${
        compact ? 'p-3' : 'p-4 sm:p-5'
      }`}
      style={{
        backgroundColor: '#F5EAD1',
        backgroundImage:
          'radial-gradient(circle at 14% 16%, rgba(164,120,66,0.14) 0%, transparent 42%), radial-gradient(circle at 86% 84%, rgba(124,84,44,0.12) 0%, transparent 38%), repeating-linear-gradient(to bottom, transparent 0px, transparent 25px, rgba(72, 108, 158, 0.17) 25px, rgba(72, 108, 158, 0.17) 26px)',
      }}
    >
      {/* Classic Notebook Red Vertical Margin Rule */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 w-px bg-[#C02C22]/30 ${
          isFa ? 'right-7' : 'left-7'
        }`}
      />

      {/* Top Tape Strip */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-1.5 left-1/2 h-3.5 w-16 -translate-x-1/2 -rotate-1 border border-[#C6AF80]/55 bg-[#E7D3A4]/75"
      />

      {/* Minimal Numeric Counter Badge */}
      <div className="relative z-10 flex items-baseline justify-between gap-2 border-b border-[#6C5339]/25 pb-1.5">
        <span className="text-[11px] font-semibold text-[#7A2A1F]">
          {hintsCopy.paperBadge}
        </span>
        <span className="font-mono text-[11px] font-bold tabular-nums text-[#4E3B29]">
          {toLocalDigits(`${clampedLevel}/${maxLevel}`, language)}
        </span>
      </div>

      {/* Hand-drawn Crayon SVG Canvas with organic wax-crayon turbulence filter */}
      <div className="relative z-10 mt-2.5 overflow-hidden rounded-[2px] border border-[#B9A27E]/65 bg-[#FAF2DF]/85">
        <svg
          viewBox="0 0 380 200"
          className={`block w-full ${compact ? 'max-h-[215px]' : 'max-h-[340px]'}`}
          role="img"
          aria-label={`${puzzleCopy.title} ${clampedLevel}/${maxLevel}`}
        >
          <defs>
            <filter id={`crayon-${filterId}`} x="-6%" y="-6%" width="112%" height="112%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.045"
                numOctaves="2"
                seed={clampedLevel * 13 + puzzleId.length}
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale="2.1"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>

          {/* Faint notebook lines inside sketch box */}
          <g opacity="0.22">
            <line x1="0" y1="36" x2="380" y2="36" stroke="#5A82B8" strokeWidth="1" />
            <line x1="0" y1="72" x2="380" y2="72" stroke="#5A82B8" strokeWidth="1" />
            <line x1="0" y1="108" x2="380" y2="108" stroke="#5A82B8" strokeWidth="1" />
            <line x1="0" y1="144" x2="380" y2="144" stroke="#5A82B8" strokeWidth="1" />
            <line x1="0" y1="180" x2="380" y2="180" stroke="#5A82B8" strokeWidth="1" />
          </g>

          {/* Filtered pure visual child crayon artwork */}
          <g filter={`url(#crayon-${filterId})`}>
            {renderHintScene(puzzleId, clampedLevel, language)}
          </g>

          {/* Crisp unfiltered Persian RTL text overlay for final paintings hint (Level 4 preserved untouched) */}
          {puzzleId === 'living_room_paintings' && clampedLevel === 4 && (
            <g
              lang="fa"
              style={{
                fontFamily: "'Vazirmatn', 'IRANSans', 'Segoe UI', Tahoma, sans-serif",
              }}
            >
              <text
                x="73"
                y="99"
                textAnchor="middle"
                direction="rtl"
                unicodeBidi="plaintext"
                fontSize="15"
                fontWeight="700"
                fill={CRAYON.charcoal}
              >
                چرخه طبیعت
              </text>
              <text
                x="190"
                y="157"
                textAnchor="middle"
                direction="rtl"
                unicodeBidi="plaintext"
                fontSize="14"
                fontWeight="600"
                fill={CRAYON.charcoal}
              >
                از منطق جهان استفاده کنید.
              </text>
              <text
                x="190"
                y="179"
                textAnchor="middle"
                direction="rtl"
                unicodeBidi="plaintext"
                fontSize="14"
                fontWeight="600"
                fill={CRAYON.charcoal}
              >
                برای مثال کرم در طبیعت افقی می‌خزد.
              </text>
            </g>
          )}

          {/* Crisp unfiltered bilingual text overlays for Level 5 hints */}
          {clampedLevel === 5 && puzzleId === 'living_room_paintings' && (
            <g
              lang={isFa ? 'fa' : 'en'}
              style={{
                fontFamily: isFa
                  ? "'Vazirmatn', 'IRANSans', 'Segoe UI', Tahoma, sans-serif"
                  : "'Segoe UI', Tahoma, sans-serif",
              }}
            >
              <text
                x="73"
                y="99"
                textAnchor="middle"
                direction={isFa ? 'rtl' : 'ltr'}
                unicodeBidi="plaintext"
                fontSize={isFa ? '14.5' : '12.5'}
                fontWeight="700"
                fill={CRAYON.charcoal}
              >
                {isFa ? 'چرخه طبیعت' : 'Cycle of Nature'}
              </text>
              <text
                x="190"
                y="157"
                textAnchor="middle"
                direction={isFa ? 'rtl' : 'ltr'}
                unicodeBidi="plaintext"
                fontSize={isFa ? '12.5' : '11.5'}
                fontWeight="600"
                fill={CRAYON.charcoal}
              >
                {isFa
                  ? 'برای جهت تابلوها از منطق جهان استفاده کنید؛'
                  : 'Use real-world logic for painting orientation;'}
              </text>
              <text
                x="190"
                y="179"
                textAnchor="middle"
                direction={isFa ? 'rtl' : 'ltr'}
                unicodeBidi="plaintext"
                fontSize={isFa ? '12.5' : '11.5'}
                fontWeight="600"
                fill={CRAYON.charcoal}
              >
                {isFa
                  ? 'برای مثال کرم در طبیعت افقی می‌خزد.'
                  : 'for example, a worm crawls horizontally in nature.'}
              </text>
            </g>
          )}

          {clampedLevel === 5 && puzzleId === 'study_library' && (
            <g
              lang={isFa ? 'fa' : 'en'}
              style={{
                fontFamily: isFa
                  ? "'Vazirmatn', 'IRANSans', 'Segoe UI', Tahoma, sans-serif"
                  : "'Segoe UI', Tahoma, sans-serif",
              }}
            >
              <text
                x="190"
                y="161"
                textAnchor="middle"
                direction={isFa ? 'rtl' : 'ltr'}
                unicodeBidi="plaintext"
                fontSize={isFa ? '12.5' : '11.5'}
                fontWeight="700"
                fill={CRAYON.charcoal}
              >
                {isFa
                  ? 'کتاب توخالی با نشان کرکس در قفسه —'
                  : 'Hollow book with vulture crest on the shelf —'}
              </text>
              <text
                x="190"
                y="180"
                textAnchor="middle"
                direction={isFa ? 'rtl' : 'ltr'}
                unicodeBidi="plaintext"
                fontSize={isFa ? '12.5' : '11.5'}
                fontWeight="700"
                fill={CRAYON.red}
              >
                {isFa ? 'کلید آشپزخانه داخل آن است' : 'the Kitchen Key is inside'}
              </text>
            </g>
          )}

          {clampedLevel === 5 && puzzleId === 'oldman_chess' && (
            <g
              lang={isFa ? 'fa' : 'en'}
              style={{
                fontFamily: isFa
                  ? "'Vazirmatn', 'IRANSans', 'Segoe UI', Tahoma, sans-serif"
                  : "'Segoe UI', Tahoma, sans-serif",
              }}
            >
              {/* Step badge numbers */}
              <text x="34" y="33.5" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#FFF8E8">
                {toLocalDigits('1', language)}
              </text>
              <text x="218" y="33.5" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#FFF8E8">
                {toLocalDigits('2', language)}
              </text>
              {/* Step 1 caption */}
              <text
                x="98"
                y="170"
                textAnchor="middle"
                direction={isFa ? 'rtl' : 'ltr'}
                unicodeBidi="plaintext"
                fontSize={isFa ? '12.5' : '11'}
                fontWeight="700"
                fill={CRAYON.blue}
              >
                {isFa ? '۱. پیاده را وزیر کن' : '1. Promote Pawn to Queen'}
              </text>
              {/* Step 2 caption */}
              <text
                x="282"
                y="162"
                textAnchor="middle"
                direction={isFa ? 'rtl' : 'ltr'}
                unicodeBidi="plaintext"
                fontSize={isFa ? '11.5' : '10.5'}
                fontWeight="700"
                fill={CRAYON.red}
              >
                {isFa ? '۲. رخ به ردیف بالا' : '2. Slide Rook to top rank'}
              </text>
              <text
                x="282"
                y="179"
                textAnchor="middle"
                direction={isFa ? 'rtl' : 'ltr'}
                unicodeBidi="plaintext"
                fontSize={isFa ? '11.5' : '10.5'}
                fontWeight="700"
                fill={CRAYON.red}
              >
                {isFa ? 'کیش و مات!' : 'Checkmate!'}
              </text>
            </g>
          )}

          {clampedLevel === 5 && puzzleId === 'oldman_floorboard' && (
            <g
              lang={isFa ? 'fa' : 'en'}
              style={{
                fontFamily: isFa
                  ? "'Vazirmatn', 'IRANSans', 'Segoe UI', Tahoma, sans-serif"
                  : "'Segoe UI', Tahoma, sans-serif",
              }}
            >
              {/* Moon clue label */}
              <text
                x="114"
                y="46"
                textAnchor="middle"
                direction={isFa ? 'rtl' : 'ltr'}
                unicodeBidi="plaintext"
                fontSize={isFa ? '16' : '14.5'}
                fontWeight="700"
                fill={CRAYON.charcoal}
              >
                {isFa ? 'شب' : 'Night'}
              </text>
              {/* Clock clue label */}
              <text
                x="264"
                y="46"
                textAnchor="middle"
                direction={isFa ? 'rtl' : 'ltr'}
                unicodeBidi="plaintext"
                fontSize={isFa ? '16' : '14.5'}
                fontWeight="700"
                fill={CRAYON.charcoal}
              >
                {isFa ? 'زمان' : 'Time'}
              </text>
              {/* Loose floorboard target label */}
              <text
                x="307"
                y="169"
                textAnchor="middle"
                direction={isFa ? 'rtl' : 'ltr'}
                unicodeBidi="plaintext"
                fontSize={isFa ? '12' : '11.5'}
                fontWeight="700"
                fill={CRAYON.red}
              >
                {isFa ? 'تخته لق کف اتاق' : 'Loose Floorboard'}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};

export default ChildDrawingHintPaper;

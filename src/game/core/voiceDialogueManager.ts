/**
 * voiceDialogueManager.ts
 * Production Web Audio API dialogue sequencer with all 31 script cues,
 * FA / EN / SDH subtitle sync, acoustic filters ('normal' | 'mind_echo' | 'behind_door' | 'whisper'),
 * 404 & unknown-cue reading-speed fallback, and progression locking.
 */

import * as THREE from 'three';
import {
  getCachedAssetBytes,
  getCachedAssetSize,
  isAssetKnownMissing,
  registerPreloadCompletionTask,
  SHORT_AUDIO_BYTE_LIMIT,
} from './assetPreloader';
import { soundManager } from './soundManager';

export type VoiceSpeaker = 'narrator' | 'mom' | 'old_man' | 'officer';
export type AcousticDeliveryMode = 'normal' | 'mind_echo' | 'behind_door' | 'whisper';

export type VoiceWorldPosition =
  | { x: number; y: number; z: number }
  | (() => { x: number; y: number; z: number } | null);

export type VoiceCueId =
  // Mother (6 cues)
  | 'mom_act1_midnight'
  | 'mom_act2_mirror_shatter'
  | 'mom_act3_door_plea'
  | 'mom_act4_police_whisper'
  | 'mom_act4_look_mirror'
  | 'mom_ending1_awakening'
  // Police Officer (4 cues)
  | 'officer_act3_door_knock'
  | 'officer_act4_whisper'
  | 'officer_scream_question'
  | 'officer_oldman_question'
  // Old Man (6 cues)
  | 'old_man_bed_creak'
  | 'old_man_chess_intro'
  | 'old_man_chess_lose_1'
  | 'old_man_chess_lose_2'
  | 'old_man_chess_lose_3'
  | 'old_man_checkmate_death'
  // Narrator (15 cues)
  | 'narrator_act1_intro'
  | 'narrator_act1_livingroom'
  | 'narrator_act1_kitchen_loop'
  | 'narrator_act1_lantern_slit'
  | 'narrator_act2_seven_nights'
  | 'narrator_act2_see_eye'
  | 'narrator_act2_checkmate'
  | 'narrator_act3_hide_body'
  | 'narrator_act3_4am'
  | 'narrator_scream_reply'
  | 'narrator_oldman_reply'
  | 'narrator_invite_in'
  | 'narrator_act4_madness_peak'
  | 'narrator_ending1_confession'
  | 'narrator_ending2_denial';

export interface VoiceManifestEntry {
  speaker: VoiceSpeaker;
  src: string;
  fa: string;
  en: string;
  sdh: string;
  delivery: AcousticDeliveryMode;
  forceSubtitle?: boolean;
  fallbackDurationMs?: number;
}

export interface SubtitlePayload extends VoiceManifestEntry {
  cueId: VoiceCueId | string;
}

export interface PlayVoiceOptions {
  postDelayMs?: number;
  queue?: boolean;
  priority?: number;
  deliveryOverride?: AcousticDeliveryMode;
  worldPosition?: VoiceWorldPosition;
  forceSubtitle?: boolean;
  minDurationMs?: number;
  onDurationKnown?: (durationSec: number) => void;
  onAudioEnded?: (cueId: string) => void;
  onSubtitleStart?: (payload: SubtitlePayload) => void;
  onSubtitleEnd?: (cueId: string) => void;
}

export interface DialogueStep {
  cueId: VoiceCueId | string;
  postDelayMs?: number;
  deliveryOverride?: AcousticDeliveryMode;
  worldPosition?: VoiceWorldPosition;
  forceSubtitle?: boolean;
  minDurationMs?: number;
  onStepStart?: () => void;
  onStepEnd?: () => void;
}

export const VOICE_BASE_PATHS: Record<VoiceSpeaker, string> = {
  narrator: '/audio/voice/narrator/',
  mom: '/audio/voice/mom/',
  old_man: '/audio/voice/old_man/',
  officer: '/audio/voice/officer/',
};

const defCue = (
  speaker: VoiceSpeaker,
  id: VoiceCueId,
  delivery: AcousticDeliveryMode,
  fa: string,
  en: string,
  sdh: string
): VoiceManifestEntry => ({
  speaker,
  src: `${VOICE_BASE_PATHS[speaker]}${id}.mp3`,
  fa,
  en,
  sdh,
  delivery,
});

export const VOICE_MANIFEST: Record<VoiceCueId, VoiceManifestEntry> = {
  // 1. Mother Cues (6)
  mom_act1_midnight: defCue(
    'mom', 'mom_act1_midnight', 'mind_echo',
    '«ساعت دوازده شب است... باز هم داری به خودت دروغ می‌گویی؟»',
    "It's midnight... are you still lying to yourself?",
    '[زمزمه مرموز و هشداردهنده با افکت اکو از عمق تاریکی] ساعت دوازده شب است... باز هم داری به خودت دروغ می‌گویی؟'
  ),
  mom_act2_mirror_shatter: defCue(
    'mom', 'mom_act2_mirror_shatter', 'mind_echo',
    '«صدای شکستن شیشه اومد... خدای من، آینه رو شکوندی! چرا داری به تصویر خودت حمله می‌کنی؟»',
    'I heard glass shattering... oh my God, you broke the mirror! Why are you attacking your own reflection?',
    '[صدای لرزان و بهت‌زده با افکت اکو در سکوت پس از رعد و برق] آینه رو شکوندی! چرا داری به تصویر خودت حمله می‌کنی؟'
  ),
  mom_act3_door_plea: defCue(
    'mom', 'mom_act3_door_plea', 'behind_door',
    '«پسرم! پسرم! پسرم درو باز کن، خواهش می‌کنم! تو اون داخل تنهایی... چرا داری با خودت حرف می‌زنی؟ باز کن!»',
    "Son! Son! Open the door, please! You're alone in there... why are you talking to yourself? Open up!",
    '[صدای خفه، نگران و ملتمس مادر از پشت در بسته] پسرم درو باز کن، خواهش می‌کنم!'
  ),
  mom_act4_police_whisper: defCue(
    'mom', 'mom_act4_police_whisper', 'whisper',
    '«آقای پلیس، از وقتی پدرش فوت کرده حالش این‌طوری شده... قرصاشو نخورده. لطفاً باهاش آروم رفتار کنید که نترسه.»',
    "Officer, he's been like this ever since his father passed away... he hasn't taken his medication. Please be gentle with him so he doesn't get scared.",
    '[پچ‌پچ آرام و بغض‌آلود مادر رو به مأمور پلیس] لطفاً باهاش آروم رفتار کنید که نترسه.'
  ),
  mom_act4_look_mirror: {
    ...defCue(
      'mom', 'mom_act4_look_mirror', 'normal',
      '«پسرم، به آینه نگاه کن. عزیزم، تو فقط خودت اینجایی.»',
      "My son, look in the mirror. Sweetheart, you're the only one here.",
      '[صدای بلندتر و مهربان مادر] پسرم، به آینه نگاه کن. عزیزم، تو فقط خودت اینجایی.'
    ),
    src: '/audio/voice/mom/mom_mirror_look.mp3',
    forceSubtitle: true,
  },
  mom_ending1_awakening: defCue(
    'mom', 'mom_ending1_awakening', 'normal',
    '«تموم شد پسرم... کابوس تموم شد. من اینجا پیشِتم... پیشِتم عزیزم.»',
    "It's over, my son... the nightmare is over. I'm right here with you... right here with you, darling.",
    '[صدای آرامش‌بخش مادر هم‌زمان با قطع شدن باران] تموم شد پسرم... کابوس تموم شد.'
  ),

  // 2. Police Officer Cues (4)
  officer_act3_door_knock: defCue(
    'officer', 'officer_act3_door_knock', 'behind_door',
    '«هی، درو باز کن! همسایه‌ها صدای فریاد و شکستن شیشه شنیدن... مطمئنی حالت خوبه؟»',
    "Hey, open the door! Neighbors heard screaming and shattering glass... are you sure you're okay?",
    '[صدای جدی و محکم مأمور پلیس از پشت در] هی، درو باز کن!'
  ),
  officer_act4_whisper: defCue(
    'officer', 'officer_act4_whisper', 'whisper',
    '«خانم، اینجا هیچ پیرمردی زندگی نمی‌کنه... تموم وسایل این اتاق سال‌هاست که عتیقه شده. اینم زده آینه رو شکونده و دستش با شیشه بریده.»',
    "Ma'am, no old man lives here... everything in this room has been untouched for years. And he shattered the mirror and cut his hand on the glass.",
    '[پچ‌پچ آهسته و جدی مأمور پلیس] خانم، اینجا هیچ پیرمردی زندگی نمی‌کنه...'
  ),
  officer_scream_question: defCue(
    'officer', 'officer_scream_question', 'normal',
    '«این صدا فریاد مال چیه؟»',
    'Where did that scream come from?',
    '[صدای جدی و پرسشگر مأمور پلیس در آستانه در] این صدا فریاد مال چیه؟'
  ),
  officer_oldman_question: defCue(
    'officer', 'officer_oldman_question', 'normal',
    '«خب اون پیرمرده کوش؟»',
    'Well, where is that old man?',
    '[صدای کنجکاو و جدی مأمور پلیس] خب اون پیرمرده کوش؟'
  ),

  // 3. Old Man Cues (6)
  old_man_bed_creak: defCue(
    'old_man', 'old_man_bed_creak', 'normal',
    '«کی اون‌جاست؟ صدای چی بود؟ کی اون‌جا وایساده؟»',
    "Who's there? What was that sound? Who's standing there?",
    '[صدای لرزان و وحشت‌زده پیرمرد در تاریکی] کی اون‌جاست؟'
  ),
  old_man_chess_intro: defCue(
    'old_man', 'old_man_chess_intro', 'normal',
    '«می‌خوای تمومش کنی؟ بشین... مهره‌هاتو حرکت بده ببینیم بالاخره می‌تونی این بازی رو ببندی یا بازم درجا می‌زنی.»',
    "You want to finish it? Sit down... move your pieces and let's see if you can finally close this game or keep stalling.",
    '[صدای خسته، خس‌خس‌دار و طعنه‌آمیز پیرمرد] بشین... مهره‌هاتو حرکت بده.'
  ),
  old_man_chess_lose_1: defCue(
    'old_man', 'old_man_chess_lose_1', 'normal',
    '«دیدی؟ باز هم بن‌بست... نه راه پیش داری و نه راه پس... دوباره از اول بچین.»',
    'See? Another stalemate... nowhere forward and nowhere back... set the board from the start.',
    '[پوزخند خسته و صدای خس‌خس پیرمرد] دیدی؟ باز هم بن‌بست...'
  ),
  old_man_chess_lose_2: defCue(
    'old_man', 'old_man_chess_lose_2', 'normal',
    '«با این عجله و ترس هیچ‌وقت نمی‌تونی حریف قدری باشی. دوباره بازی کن.»',
    'With this haste and fear you will never be a worthy opponent. Play again.',
    '[لحن سرد و تمسخرآمیز پیرمرد] دوباره بازی کن.'
  ),
  old_man_chess_lose_3: defCue(
    'old_man', 'old_man_chess_lose_3', 'normal',
    '«هفت شب تمام داری همین اشتباه رو می‌کنی... تمرکز کن.»',
    "Seven whole nights you've been making the exact same mistake... focus.",
    '[صدای آرام و سنگین پیرمرد] تمرکز کن.'
  ),
  old_man_checkmate_death: defCue(
    'old_man', 'old_man_checkmate_death', 'normal',
    '«تموم شد... بالاخره مات شدم... دیگه نوبت من نیست...»',
    "It's over... finally checkmated... it is no longer my turn...",
    '[نفس‌های بریده‌بریده و قطع ناگهانی خس‌خس پیرمرد] تموم شد... بالاخره مات شدم...'
  ),

  // 4. Narrator Cues (15)
  narrator_act1_intro: defCue(
    'narrator', 'narrator_act1_intro', 'normal',
    '«عصبی‌ام... خیلی عصبی. همیشه همین‌طوری بودما... اما چرا می‌گی دیوونه‌ام؟ اصلاً این بیماری هم حواسمو تیزتر کرده... همه‌چیو تو آسمون و زمین دارم می‌شنوم... گوش کن ببین چقدر آروم و منطقی واست تعریف می‌کنم.»',
    "I'm nervous... very nervous. I've always been like this... but why do you say I'm mad? This illness has only sharpened my senses... I hear everything in heaven and earth... listen how calmly and logically I tell you.",
    '[صدای راوی در تاریکی همراه با تیک‌تاک ساعت و باران] عصبی‌ام... خیلی عصبی.'
  ),
  narrator_act1_livingroom: defCue(
    'narrator', 'narrator_act1_livingroom', 'normal',
    '«من هیچ کینه‌ای از اون پیرمرد ندارم... طلاهاشم نمی‌خوام. فقط مشکلم چشماشه! اون چشم آبی کدر بی‌روحش... درست مثل چشم کرکس. امشب باید واسه همیشه از شرش خلاص شم.»',
    "I hold no grudge against that old man... I don't want his gold either. My only problem is his eye! That pale, lifeless blue eye... just like a vulture's eye. Tonight I must rid myself of it forever.",
    '[لحن سرد و منزجر راوی] امشب باید واسه همیشه از شر آن چشم خلاص شوم.'
  ),
  narrator_act1_kitchen_loop: defCue(
    'narrator', 'narrator_act1_kitchen_loop', 'normal',
    '«چی؟... من که الان از آشپزخونه اومدم بیرون... این در چطور به اینجا باز شد؟»',
    'What?... I just walked out of the kitchen... how did this door open back here?',
    '[مکث گیج و ناباورانه راوی] چی؟... من که الان از آشپزخونه اومدم بیرون...'
  ),
  narrator_act1_lantern_slit: defCue(
    'narrator', 'narrator_act1_lantern_slit', 'normal',
    '«دقیقاً همین‌طور... یه شکاف باریک مثل یک تار عنکبوت. نوری هم نباید به بیرون درز کنه که بیدار نشه. آروم... آروم... آروم.»',
    "Just like that... a narrow slit like a spider's thread. Not a ray of light must leak out to wake him. Slowly... slowly...",
    '[نجوای راضی راوی] یه شکاف باریک مثل یک تار عنکبوت.'
  ),
  narrator_act2_seven_nights: defCue(
    'narrator', 'narrator_act2_seven_nights', 'normal',
    '«هفت شب پیاپی... هر شب رأس ۱۲ در اتاقشو با یه بند انگشت وا می‌کردم. این‌قدر آهسته که شاید یک ساعت زمان می‌برد تا سرم از لای در رد بشه. هیچ دیوونه‌ای این‌قدر باهوش و صبور نیست که من هستم!»',
    "Seven nights in a row... every night at midnight I opened his door a finger's width. So slowly it took an hour just to slip my head through. No madman is as clever and patient as I am!",
    '[زمزمه آهسته با غرور بیمارگونه] هفت شب پیاپی... هر شب رأس ۱۲...'
  ),
  narrator_act2_see_eye: defCue(
    'narrator', 'narrator_act2_see_eye', 'normal',
    '«آن‌جاست... باز هم چشمش باز است... نگاهش مغز استخوانم را می‌سوزاند...»',
    'There it is... his eye is open again... its gaze burns into the marrow of my bones...',
    '[نفس لرزان و وحشت راوی] آن‌جاست... باز هم چشمش باز است...'
  ),
  narrator_act2_checkmate: defCue(
    'narrator', 'narrator_act2_checkmate', 'normal',
    '«امشب شب هشتمه... واقعاً دیگه صبرم داره تموم می‌شه... امشب دیگه کیش و مات! تموم! دیگه با اون چشم کرکسش نمی‌تونه بهم زل بزنه!»',
    'Tonight is the eighth night... my patience is running out... checkmate tonight! Over! He can never stare at me with that vulture eye again!',
    '[نفس‌نفس زدن هیجان‌زده و خارج از کنترل راوی] کیش و مات! تموم!'
  ),
  narrator_act3_hide_body: defCue(
    'narrator', 'narrator_act3_hide_body', 'normal',
    '«بالاخره تموم شد... دیگه چشمی هم نداره. خیلی تمیز و بی‌نقص کارم رو تموم کردم. لکه‌ای هم که نیست... فقط باید اینا رو زیر تخته‌های کف این اتاق پنهون کنم. حتی باهوش‌ترین بازرس‌ها هم چیزی پیدا نمی‌کنن.»',
    "It's finally over... no more eye. I finished my work cleanly and flawlessly. Not a stain... I just have to hide these under the floorboards. Even the sharpest investigators won't find a thing.",
    '[لحن خونسرد و پیروزمندانه راوی] بالاخره تموم شد... دیگه چشمی هم نداره.'
  ),
  narrator_act3_4am: defCue(
    'narrator', 'narrator_act3_4am', 'normal',
    '«دینگ دینگ... ساعت ۴ صبح. همسایه‌ها صدای داد و فریاد شنیدن و خبر دادن. ولی چه اهمیتی داره؟ من که آرومِ آرومم... چیزی هم واسه پنهون کردن ندارم.»',
    'Ding dong... four in the morning. The neighbors heard screaming and called it in. What does it matter? I am completely calm... nothing to hide.',
    '[لبخند و لحن مطمئن راوی] ساعت ۴ صبح... من که آرومِ آرومم.'
  ),
  narrator_scream_reply: defCue(
    'narrator', 'narrator_scream_reply', 'normal',
    '«صدای فریاد؟... اوه آره آره ببخشید صدای فریاد خود من توی خواب بود. می‌دونید کابوس دیده بودم.»',
    'A scream?... Oh, yeah, yeah, sorry, that was my own scream in my sleep. You know, I was having a nightmare.',
    '[پاسخ مودبانه و ظاهراً آرام راوی] صدای فریاد؟... اوه آره آره ببخشید صدای فریاد خود من توی خواب بود.'
  ),
  narrator_oldman_reply: defCue(
    'narrator', 'narrator_oldman_reply', 'normal',
    '«پیرمرد؟ آها اون امروز صبح رفت ییلاق.»',
    'The old man? Oh, he went up to the countryside cabin this morning.',
    '[پاسخ سریع و مطمئن راوی] پیرمرد؟ آها اون امروز صبح رفت ییلاق.'
  ),
  narrator_invite_in: {
    ...defCue(
      'narrator', 'narrator_invite_in', 'normal',
      '«بفرمایید داخل. همه جای خونه رو بگردید. باز در خدمتم.»',
      "Please come inside. Search the entire house. I'm at your service.",
      '[لحن گرم و مهمان‌نواز راوی] بفرمایید داخل. همه جای خونه رو بگردید. باز در خدمتم.'
    ),
    src: '/audio/voice/narrator/narrator_invite_in_short.mp3',
  },
  narrator_act4_madness_peak: defCue(
    'narrator', 'narrator_act4_madness_peak', 'mind_echo',
    '«چرا نمی‌رن پس؟ چرا پچ‌پچ می‌کنن؟ دارن لبخند می‌زنن... حتماً شنیدن دارن مسخره‌ام می‌کنن! خدایا این صدای لعنتی چیه تو سرم چرا قطع نمی‌شه؟ بلندتر... بلندتر... دیگه طاقت ندارم!»',
    "Why won't they leave? Why are they whispering? They're smiling... they must hear it and they're mocking me! God, what is this cursed sound in my head, why won't it stop? Louder... louder... I can't take it anymore!",
    '[کوبش شدید ضربان قلب و فریاد استیصال در ذهن راوی] خدایا این صدای لعنتی چرا قطع نمی‌شه؟ بلندتر... بلندتر!'
  ),
  narrator_ending1_confession: defCue(
    'narrator', 'narrator_ending1_confession', 'normal',
    '«بسه... بسه دیگه دروغ نمی‌گم! هیچ پیرمردی نبود اینجا... همه‌ش تو سر خودم بود! اینجاست... دقیقاً زیر همین تخته‌ها!»',
    "Enough... enough, I won't lie anymore! There was no old man here... it was all in my own head! It's right here... right under these floorboards!",
    '[فریاد رهایی و اشک راوی هنگام کندن تخته‌ها] هیچ پیرمردی نبود اینجا... همه‌ش تو سر خودم بود!'
  ),
  narrator_ending2_denial: defCue(
    'narrator', 'narrator_ending2_denial', 'normal',
    '«نه! او واقعی است! آینه دروغ می‌گوید! من دیوانه نیستم... من دیوانه نیستم!»',
    'No! He is real! The mirror is lying! I am not mad... I am not mad!',
    '[صدای خشمگین و وحشت‌زده راوی در تاریکی] آینه دروغ می‌گوید! من دیوانه نیستم!'
  ),
};

/* ==========================================================================
   WEB AUDIO ENGINE, ACOUSTIC FILTERS & PROGRESSION LOCK SEQUENCER
   ========================================================================== */

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let busVolume = 0.9;
let busMuted = false;
let progressionLocked = false;
let voiceSessionToken = 0;

const bufferCache = new Map<string, AudioBuffer>();
const largeVoiceSrcs = new Set<string>();
const failedVoiceSrcs = new Set<string>();
const pendingVoiceLoads = new Map<string, Promise<AudioBuffer | null>>();
let activeCancelFn: (() => void) | null = null;
let activePauseFn: (() => void) | null = null;
let activeResumeFn: (() => void) | null = null;
let activePriority = -1;
let voicePaused = false;
let queueChain: Promise<void> = Promise.resolve();

let globalSubtitleStart: ((payload: SubtitlePayload) => void) | null = null;
let globalSubtitleEnd: ((cueId: string) => void) | null = null;
let globalTalkingHook: ((speaker: VoiceSpeaker, isTalking: boolean) => void) | null = null;

function ensureAudioBus(): { ctx: AudioContext; master: GainNode } | null {
  try {
    // Share the Three.js AudioListener context so 3D HRTF PannerNodes automatically
    // use the live camera listener position and orientation every frame.
    let sharedCtx: AudioContext | null = null;
    try {
      const candidate = THREE.AudioContext.getContext() as unknown as AudioContext;
      if (candidate && candidate.state !== 'closed') {
        sharedCtx = candidate;
      }
    } catch {
      sharedCtx = null;
    }

    if (audioCtx && audioCtx.state === 'closed') {
      audioCtx = null;
      masterGain = null;
    }

    if (!audioCtx || (sharedCtx && audioCtx !== sharedCtx)) {
      if (sharedCtx) {
        audioCtx = sharedCtx;
      } else {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new Ctor();
        try {
          THREE.AudioContext.setContext(audioCtx);
        } catch {
          // Ignore Three.js context setter error
        }
      }
      masterGain = audioCtx.createGain();
      masterGain.gain.value = busMuted ? 0 : busVolume;
      masterGain.connect(audioCtx.destination);
    } else if (!masterGain && audioCtx) {
      masterGain = audioCtx.createGain();
      masterGain.gain.value = busMuted ? 0 : busVolume;
      masterGain.connect(audioCtx.destination);
    }

    if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => {});
    return { ctx: audioCtx, master: masterGain! };
  } catch {
    return null;
  }
}

export function setVoiceEventHooks(hooks: {
  onSubtitleStart?: (payload: SubtitlePayload) => void;
  onSubtitleEnd?: (cueId: string) => void;
  onTalkingStateChange?: (speaker: VoiceSpeaker, isTalking: boolean) => void;
}): void {
  globalSubtitleStart = hooks.onSubtitleStart ?? null;
  globalSubtitleEnd = hooks.onSubtitleEnd ?? null;
  globalTalkingHook = hooks.onTalkingStateChange ?? null;
}

export function setVoiceBusVolume(volume0to1: number, muted: boolean): void {
  busVolume = Math.max(0, Math.min(1, volume0to1));
  busMuted = muted;
  if (audioCtx && audioCtx.state !== 'closed' && masterGain) {
    masterGain.gain.setTargetAtTime(busMuted ? 0 : busVolume, audioCtx.currentTime, 0.02);
  }
}

export function isDialogueLocked(): boolean {
  return progressionLocked;
}

async function loadAudioBuffer(
  ctx: AudioContext,
  src: string,
  cachedBytesGetter?: (url: string) => ArrayBuffer | null
): Promise<AudioBuffer | null> {
  if (!src || failedVoiceSrcs.has(src)) return null;
  if (isAssetKnownMissing(src)) {
    failedVoiceSrcs.add(src);
    return null;
  }
  const cached = bufferCache.get(src);
  if (cached) return cached;

  const existing = pendingVoiceLoads.get(src);
  if (existing) return existing;

  const loadPromise = (async (): Promise<AudioBuffer | null> => {
    try {
      let rawBytes = cachedBytesGetter?.(src) ?? getCachedAssetBytes(src);
      if (!rawBytes) {
        const res = await fetch(src);
        if (!res.ok) {
          failedVoiceSrcs.add(src);
          return null;
        }
        const contentType = res.headers.get('content-type') ?? '';
        if (contentType.includes('text/html')) {
          failedVoiceSrcs.add(src);
          return null;
        }
        rawBytes = await res.arrayBuffer();
      }
      // Guard against 0-byte or unrecorded placeholder files so reading-timer fallback handles them
      if (!rawBytes || rawBytes.byteLength < 128) {
        failedVoiceSrcs.add(src);
        return null;
      }
      if (rawBytes.byteLength >= SHORT_AUDIO_BYTE_LIMIT) {
        largeVoiceSrcs.add(src);
      }
      const decoded = await ctx.decodeAudioData(rawBytes.slice(0));
      if (!decoded || decoded.duration < 0.15) {
        failedVoiceSrcs.add(src);
        return null;
      }
      bufferCache.set(src, decoded);
      return decoded;
    } catch {
      if (ctx.state === 'running') {
        failedVoiceSrcs.add(src);
      }
      return null;
    } finally {
      pendingVoiceLoads.delete(src);
    }
  })();

  pendingVoiceLoads.set(src, loadPromise);
  return loadPromise;
}

/**
 * Mobile-safe upfront voice pre-decoder:
 * Only decodes short voice cues (< 400KB) into `AudioBuffer` cache up front for zero-latency trigger.
 * Longer voice monologues (>= 400KB) remain stored as compressed RAM bytes in `assetPreloader`
 * and are decoded on-demand when triggered and released immediately afterward.
 */
export async function preloadAllVoiceCues(
  cachedBytesGetter?: (url: string) => ArrayBuffer | null
): Promise<void> {
  const bus = ensureAudioBus();
  if (!bus || bus.ctx.state !== 'running') return;
  const entries = Object.values(VOICE_MANIFEST);
  const shortEntries = entries.filter((entry) => {
    if (!entry.src) return false;
    if (isAssetKnownMissing(entry.src)) {
      failedVoiceSrcs.add(entry.src);
      return false;
    }
    const byteSize = getCachedAssetSize(entry.src);
    if (byteSize >= SHORT_AUDIO_BYTE_LIMIT) {
      largeVoiceSrcs.add(entry.src);
      return false;
    }
    return true;
  });

  const queue = [...shortEntries];
  const workerCount = Math.min(2, queue.length);
  const runWorker = async (): Promise<void> => {
    while (queue.length > 0) {
      const next = queue.shift();
      if (!next) break;
      await loadAudioBuffer(bus.ctx, next.src, cachedBytesGetter);
    }
  };
  await Promise.allSettled(
    Array.from({ length: workerCount }, () => runWorker()),
  );
}

registerPreloadCompletionTask(() => preloadAllVoiceCues(getCachedAssetBytes));
soundManager.onAudioRunning(() => {
  void preloadAllVoiceCues(getCachedAssetBytes);
});

/**
 * Returns the exact decoded audio duration in seconds if available, or the automatic
 * reading-speed fallback duration in seconds if the cue is unrecorded.
 */
export function getVoiceCueDurationSec(cueId: VoiceCueId | string): number {
  const entry = VOICE_MANIFEST[cueId as VoiceCueId];
  if (!entry) return 3.2;
  if (entry.src) {
    const cached = bufferCache.get(entry.src);
    if (cached && cached.duration >= 0.15) {
      return cached.duration;
    }
  }
  const readingMs = Math.max(2500, entry.fa.length * 65);
  return Math.max(readingMs, entry.fallbackDurationMs ?? 0) / 1000;
}

function resolveWorldPosition(
  posOpt?: VoiceWorldPosition
): { x: number; y: number; z: number } | null {
  if (!posOpt) return null;
  if (typeof posOpt === 'function') {
    return posOpt();
  }
  return posOpt;
}

function applyPannerPosition(
  ctx: AudioContext,
  panner: PannerNode,
  pos: { x: number; y: number; z: number }
): void {
  const now = ctx.currentTime;
  if (panner.positionX && panner.positionY && panner.positionZ) {
    panner.positionX.setTargetAtTime(pos.x, now, 0.025);
    panner.positionY.setTargetAtTime(pos.y, now, 0.025);
    panner.positionZ.setTargetAtTime(pos.z, now, 0.025);
  } else {
    panner.setPosition(pos.x, pos.y, pos.z);
  }
}

function connectAcousticGraph(
  ctx: AudioContext,
  source: AudioNode,
  destination: AudioNode,
  mode: AcousticDeliveryMode
): void {
  if (mode === 'behind_door') {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 650;
    const g = ctx.createGain();
    g.gain.value = 0.68;
    source.connect(lp);
    lp.connect(g);
    g.connect(destination);
  } else if (mode === 'mind_echo') {
    source.connect(destination);
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.18;
    const fb = ctx.createGain();
    fb.gain.value = 0.28;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1750;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    source.connect(delay);
    delay.connect(lp);
    lp.connect(fb);
    fb.connect(delay);
    lp.connect(wet);
    wet.connect(destination);
  } else if (mode === 'whisper') {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 240;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3900;
    const g = ctx.createGain();
    g.gain.value = 0.94;
    source.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(destination);
  } else {
    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 2350;
    presence.Q.value = 0.85;
    presence.gain.value = 2.4;
    const g = ctx.createGain();
    g.gain.value = 1.12;
    source.connect(presence);
    presence.connect(g);
    g.connect(destination);
  }
}

async function executeSingleCue(
  cueId: VoiceCueId | string,
  options: PlayVoiceOptions = {}
): Promise<void> {
  // Graceful fallback even if an unknown cueId is passed (never returns early or soft-locks)
  const entry: VoiceManifestEntry = VOICE_MANIFEST[cueId as VoiceCueId] ?? {
    speaker: 'narrator',
    src: '',
    fa: String(cueId),
    en: String(cueId),
    sdh: String(cueId),
    delivery: 'normal',
  };

  const priority = options.priority ?? 1;
  if (activeCancelFn) {
    if (priority < activePriority) return;
    activeCancelFn();
  }

  const sessionAtCueStart = voiceSessionToken;
  const postDelayMs = options.postDelayMs ?? 600;
  const delivery = options.deliveryOverride ?? entry.delivery;
  const forceSubtitle = Boolean(
    options.forceSubtitle || entry.forceSubtitle || cueId === 'mom_act4_look_mirror',
  );
  const payload: SubtitlePayload = { ...entry, delivery, cueId, forceSubtitle };

  activePriority = priority;
  soundManager.setVoiceDialogueRainDucked(true);
  globalSubtitleStart?.(payload);
  options.onSubtitleStart?.(payload);
  globalTalkingHook?.(entry.speaker, true);

  const bus = ensureAudioBus();
  const buffer =
    bus && !busMuted && entry.src ? await loadAudioBuffer(bus.ctx, entry.src) : null;

  if (sessionAtCueStart !== voiceSessionToken) {
    soundManager.setVoiceDialogueRainDucked(false);
    globalTalkingHook?.(entry.speaker, false);
    globalSubtitleEnd?.(String(cueId));
    options.onSubtitleEnd?.(String(cueId));
    return;
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    let stage: 'playing' | 'post_delay' | 'done' = 'playing';
    let isCuePaused = false;
    let timerId: number | null = null;
    let safetyId: number | null = null;
    let postDelayId: number | null = null;
    let spatialFollowTimerId: number | null = null;
    let sourceNode: AudioBufferSourceNode | null = null;
    let pannerNode: PannerNode | null = null;

    const hasBuffer = Boolean(bus && buffer && !busMuted);
    let pausedOffset = 0; // Elapsed seconds into AudioBuffer
    let segmentStartWallMs = performance.now();
    let remainingFallbackMs = Math.max(
      2500,
      entry.fa.length * 65,
      entry.fallbackDurationMs ?? 0,
      options.minDurationMs ?? 0,
    );
    let remainingPostDelayMs = Math.max(0, postDelayMs);
    let postDelayStartWallMs = 0;

    if (hasBuffer && buffer) {
      options.onDurationKnown?.(buffer.duration);
    } else {
      options.onDurationKnown?.(remainingFallbackMs / 1000);
    }

    // Set up persistent 3D HRTF PannerNode (if applicable) for the duration of this cue
    // so paused/resumed AudioBufferSourceNodes route through the exact same spatial graph.
    let targetDestination: AudioNode | null = bus ? bus.master : null;
    if (hasBuffer && bus && buffer) {
      const is2DNonSpatial = entry.speaker === 'narrator' || delivery === 'mind_echo';
      const initialPos = !is2DNonSpatial ? resolveWorldPosition(options.worldPosition) : null;

      if (initialPos && typeof bus.ctx.createPanner === 'function') {
        pannerNode = bus.ctx.createPanner();
        pannerNode.panningModel = 'HRTF';
        pannerNode.distanceModel = 'inverse';
        pannerNode.refDistance = delivery === 'behind_door' ? 2.4 : 1.85;
        pannerNode.maxDistance = delivery === 'behind_door' ? 26.0 : 22.0;
        pannerNode.rolloffFactor = delivery === 'behind_door' ? 1.05 : 1.25;
        applyPannerPosition(bus.ctx, pannerNode, initialPos);
        pannerNode.connect(bus.master);
        targetDestination = pannerNode;

        if (typeof options.worldPosition === 'function') {
          const getter = options.worldPosition;
          spatialFollowTimerId = window.setInterval(() => {
            if (!pannerNode || settled || isCuePaused) return;
            const livePos = getter();
            if (livePos) {
              applyPannerPosition(bus.ctx, pannerNode, livePos);
            }
          }, 33);
        }
      }
    }

    const stopCurrentSourceCleanly = () => {
      if (sourceNode) {
        sourceNode.onended = null;
        try {
          sourceNode.stop();
        } catch {
          /* already stopped */
        }
        try {
          sourceNode.disconnect();
        } catch {
          /* ignore */
        }
        sourceNode = null;
      }
    };

    const clearAllTimers = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (safetyId !== null) {
        window.clearTimeout(safetyId);
        safetyId = null;
      }
      if (postDelayId !== null) {
        window.clearTimeout(postDelayId);
        postDelayId = null;
      }
    };

    const finalize = () => {
      if (settled) return;
      settled = true;
      stage = 'done';
      clearAllTimers();
      if (spatialFollowTimerId !== null) {
        window.clearInterval(spatialFollowTimerId);
        spatialFollowTimerId = null;
      }
      stopCurrentSourceCleanly();
      if (pannerNode) {
        try {
          pannerNode.disconnect();
        } catch {
          /* ignore */
        }
        pannerNode = null;
      }
      if (activeCancelFn === cancelNow) {
        soundManager.setVoiceDialogueRainDucked(false);
        activeCancelFn = null;
        activePauseFn = null;
        activeResumeFn = null;
        activePriority = -1;
      }
      // Mobile-safe RAM management: release on-demand decoded AudioBuffers for large voice lines (>= 400KB)
      if (entry.src && largeVoiceSrcs.has(entry.src)) {
        bufferCache.delete(entry.src);
      }
      globalTalkingHook?.(entry.speaker, false);
      globalSubtitleEnd?.(String(cueId));
      options.onSubtitleEnd?.(String(cueId));
      resolve();
    };

    const enterPostDelay = (skipPostDelay = false) => {
      if (settled || stage !== 'playing') return;
      clearAllTimers();
      if (spatialFollowTimerId !== null) {
        window.clearInterval(spatialFollowTimerId);
        spatialFollowTimerId = null;
      }
      stopCurrentSourceCleanly();
      if (pannerNode) {
        try {
          pannerNode.disconnect();
        } catch {
          /* ignore */
        }
        pannerNode = null;
      }
      if (activeCancelFn === cancelNow) {
        soundManager.setVoiceDialogueRainDucked(false);
      }
      globalTalkingHook?.(entry.speaker, false);

      if (!skipPostDelay && sessionAtCueStart === voiceSessionToken) {
        options.onAudioEnded?.(String(cueId));
      }

      if (skipPostDelay || remainingPostDelayMs <= 0) {
        finalize();
        return;
      }

      stage = 'post_delay';
      if (isCuePaused || voicePaused) {
        isCuePaused = true;
        return;
      }
      postDelayStartWallMs = performance.now();
      postDelayId = window.setTimeout(finalize, remainingPostDelayMs);
    };

    const startBufferFromOffset = (offsetSec: number) => {
      if (settled || stage !== 'playing' || !bus || !buffer || !targetDestination) {
        return;
      }
      const clampedOffset = Math.max(0, Math.min(buffer.duration, offsetSec));
      const remainingSec = buffer.duration - clampedOffset;
      if (remainingSec <= 0.02) {
        enterPostDelay(false);
        return;
      }

      stopCurrentSourceCleanly();
      if (safetyId !== null) {
        window.clearTimeout(safetyId);
        safetyId = null;
      }

      const nextSource = bus.ctx.createBufferSource();
      nextSource.buffer = buffer;
      connectAcousticGraph(bus.ctx, nextSource, targetDestination, delivery);
      nextSource.onended = () => {
        if (sourceNode !== nextSource || isCuePaused || settled || stage !== 'playing') {
          return;
        }
        enterPostDelay(false);
      };

      sourceNode = nextSource;
      pausedOffset = clampedOffset;
      segmentStartWallMs = performance.now();
      soundManager.setVoiceDialogueRainDucked(true);
      globalTalkingHook?.(entry.speaker, true);
      nextSource.start(0, clampedOffset);

      const remainingSafetyMs = Math.ceil(remainingSec * 1000) + 2500;
      safetyId = window.setTimeout(() => {
        if (!isCuePaused && !settled && stage === 'playing') {
          enterPostDelay(false);
        }
      }, remainingSafetyMs);
    };

    const startFallbackReadingTimer = () => {
      if (settled || stage !== 'playing') return;
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      segmentStartWallMs = performance.now();
      soundManager.setVoiceDialogueRainDucked(true);
      globalTalkingHook?.(entry.speaker, true);
      timerId = window.setTimeout(() => {
        if (!isCuePaused && !settled && stage === 'playing') {
          enterPostDelay(false);
        }
      }, Math.max(16, remainingFallbackMs));
    };

    const pauseCue = () => {
      if (settled || isCuePaused) return;
      isCuePaused = true;
      const nowMs = performance.now();

      if (stage === 'playing') {
        if (hasBuffer && buffer) {
          const elapsedSec = Math.max(0, (nowMs - segmentStartWallMs) / 1000);
          pausedOffset = Math.min(buffer.duration, pausedOffset + elapsedSec);
          if (safetyId !== null) {
            window.clearTimeout(safetyId);
            safetyId = null;
          }
          stopCurrentSourceCleanly();
        } else {
          const elapsedMs = Math.max(0, nowMs - segmentStartWallMs);
          remainingFallbackMs = Math.max(16, remainingFallbackMs - elapsedMs);
          if (timerId !== null) {
            window.clearTimeout(timerId);
            timerId = null;
          }
        }
        globalTalkingHook?.(entry.speaker, false);
      } else if (stage === 'post_delay') {
        const elapsedMs = Math.max(0, nowMs - postDelayStartWallMs);
        remainingPostDelayMs = Math.max(16, remainingPostDelayMs - elapsedMs);
        if (postDelayId !== null) {
          window.clearTimeout(postDelayId);
          postDelayId = null;
        }
      }
    };

    const resumeCue = () => {
      if (settled || !isCuePaused) return;
      isCuePaused = false;

      if (bus && bus.ctx.state === 'suspended') {
        void bus.ctx.resume().catch(() => {});
      }

      if (stage === 'playing') {
        if (hasBuffer && buffer) {
          startBufferFromOffset(pausedOffset);
        } else {
          startFallbackReadingTimer();
        }
      } else if (stage === 'post_delay') {
        postDelayStartWallMs = performance.now();
        postDelayId = window.setTimeout(finalize, Math.max(16, remainingPostDelayMs));
      }
    };

    const cancelNow = () => enterPostDelay(true);
    activeCancelFn = cancelNow;
    activePauseFn = pauseCue;
    activeResumeFn = resumeCue;

    if (voicePaused) {
      isCuePaused = true;
      globalTalkingHook?.(entry.speaker, false);
      return;
    }

    if (hasBuffer && buffer) {
      startBufferFromOffset(0);
    } else {
      startFallbackReadingTimer();
    }
  });
}

export function playVoiceCue(
  cueId: VoiceCueId | string,
  options: PlayVoiceOptions = {}
): Promise<void> {
  const sessionAtCall = voiceSessionToken;
  if (options.queue) {
    queueChain = queueChain
      .then(() => {
        if (sessionAtCall !== voiceSessionToken) return;
        return executeSingleCue(cueId, options);
      })
      .catch(() => {});
    return queueChain;
  }
  return executeSingleCue(cueId, options);
}

export function pauseActiveVoice(): void {
  voicePaused = true;
  activePauseFn?.();
}

export function resumeActiveVoice(): void {
  voicePaused = false;
  ensureAudioBus();
  activeResumeFn?.();
}

export function isVoicePaused(): boolean {
  return voicePaused;
}

export function stopActiveVoice(): void {
  voiceSessionToken += 1;
  voicePaused = false;
  progressionLocked = false;
  queueChain = Promise.resolve();
  activeCancelFn?.();
  soundManager.setVoiceDialogueRainDucked(false);
}

export async function runLockedSequence(
  steps: DialogueStep[],
  onLockChange?: (locked: boolean) => void
): Promise<void> {
  const sessionAtStart = voiceSessionToken;
  progressionLocked = true;
  onLockChange?.(true);
  try {
    for (const step of steps) {
      if (sessionAtStart !== voiceSessionToken) break;
      step.onStepStart?.();
      await playVoiceCue(step.cueId, {
        postDelayMs: step.postDelayMs,
        deliveryOverride: step.deliveryOverride,
        worldPosition: step.worldPosition,
        forceSubtitle: step.forceSubtitle,
        minDurationMs: step.minDurationMs,
      });
      if (sessionAtStart !== voiceSessionToken) break;
      step.onStepEnd?.();
    }
  } finally {
    if (sessionAtStart === voiceSessionToken) {
      progressionLocked = false;
      onLockChange?.(false);
    }
  }
}
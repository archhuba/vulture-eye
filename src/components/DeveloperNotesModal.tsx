import React, { useEffect } from 'react';
import type { Language } from '../game/types';

export interface DeveloperNoteBullet {
  label: string;
  detail: string;
}

export interface DeveloperNoteSection {
  id: string;
  heading?: string;
  paragraphs?: string[];
  bullets?: DeveloperNoteBullet[];
}

export interface DeveloperNotesLocaleContent {
  title: string;
  subtitle: string;
  authorLine: string;
  closeLabel: string;
  sections: DeveloperNoteSection[];
}

export const DEVELOPER_NOTES_CONTENT: Record<Language, DeveloperNotesLocaleContent> = {
  fa: {
    title: 'یادداشت سازنده',
    subtitle: 'چشمِ کرکس — یادداشت‌های پشت صحنه و ساخت',
    authorLine: 'آرش گودرزوند چگینی',
    closeLabel: 'بستن',
    sections: [
      {
        id: 'intro',
        paragraphs: [
          'درود؛\nخیلی خوشحالم که اینجا هستید و این تجربه را با من شریک می‌شوید.',
          'این بازی حاصل ۵ روز تلاش بی‌وقفه است؛ ۵ روزی که نه آفتاب دیدم و نه مهتاب، و حتی در مسیر مترو و زیر باران هم با گوشی در حال کدنویسی، طراحی و پیش بردن جزئیات آن بودم. با وجود زمان بسیار محدود، تمام تلاشم را کردم تا ایده‌هایم را به بهترین شکل ممکن پیاده کنم. اگر در طول بازی با باگ یا نقص کوچکی روبه‌رو شدید، پیشاپیش به بزرگی خودتان ببخشید.',
        ],
      },
      {
        id: 'story-and-process',
        heading: 'درباره داستان و فرآیند ساخت:',
        paragraphs: [
          'تمامی داستان، دیالوگ‌ها، طراحی معماها، ساختار محیط‌ها و مکانیزم‌های گیم‌پلی حاصل ایده و طراحی شخصی خودم بوده و برای پیاده‌سازی و کدنویسی آن‌ها از توان مدل‌های مختلف Gemini (Neon, Argon, Hydrogen) بهره برده‌ام.',
        ],
      },
      {
        id: 'architecture-and-features',
        heading: 'امکانات، معماری و جزئیات ساخته‌شده در این پروژه:',
        bullets: [
          {
            label: 'موتور بازی سه‌بعدی تحت وب (Three.js + React + TypeScript):',
            detail:
              'طراحی و پیاده‌سازی کامل محیط‌های سه‌بعدی، نورپردازی اتمسفریک و کنترل اول‌شخص.',
          },
          {
            label: 'سیستم بررسی اشیا در نمای ۳۶۰ درجه (360° Inspection & Interaction):',
            detail:
              'امکان برداشتن، چرخاندن و بررسی دقیق سرنخ‌ها و اشیا (مثل کتاب بازشونده، کاغذها و کلیدها) در فضای سه‌بعدی.',
          },
          {
            label: 'معماهای چندلایه و روایت‌محور:',
            detail:
              'طراحی مکانیزم‌های اختصاصی از جمله پازل چرخش لوح‌های سنگی باستانی، رمزگشایی کد مورس روی رادیو، تنظیم ساعت دیواری، باز کردن درهای قفل‌شده و سیستم بازجویی نهایی.',
          },
          {
            label: 'سیستم صوتی سه‌بعدی و فضایی (3D Positional Audio):',
            detail:
              'پردازش دقیق افکت‌های صوتی و پخش جهت‌دار صداها در محیط بر اساس فاصله و زاویه دید بازیکن.',
          },
          {
            label: 'دوبله اختصاصی و موسیقی شخصی‌سازی‌شده (بدون دخالت AI):',
            detail:
              'صداگذاری و اجرای دیالوگ‌ها، همراه با انتخاب و تنظیم موسیقی متن کاملاً انسانی و متناسب با اتمسفر بازی.',
          },
          {
            label: 'مدل‌سازی و ساخت اختصاصی دارایی‌های سه‌بعدی:',
            detail: 'طراحی و افزودن مدل‌های سه‌بعدی مجزا به صحنه‌های بازی.',
          },
          {
            label: 'استودیو اختصاصی بررسی مدل‌های سه‌بعدی (3D Asset Studio):',
            detail:
              'توسعه یک محیط ابزار داخلی برای تست، بررسی زوایا و کالیبره کردن مدل‌های سه‌بعدی پیش از ورود به صحنه اصلی.',
          },
          {
            label: 'سیستم دفترچه یادداشت، اینونتوری و ذخیره خودکار:',
            detail:
              'مدیریت سرنخ‌ها، مدارک، وضعیت پیشرفت مراحل و پشتیبانی کامل از دو زبان فارسی و انگلیسی.',
          },
          {
            label: 'اتصال به پردازش لبه و هوش مصنوعی ابر آروان (Edge & AIaaS):',
            detail:
              'تحلیل هوشمند پرونده و عملکرد بازیکن در پایان بازی بر بستر لبه شبکه.',
          },
        ],
      },
      {
        id: 'thanks-and-closing',
        paragraphs: [
          'تشکر ویژه از امیررضا دلاوری برای خلق و تنظیم تمامی موسیقی‌ها و فضاسازی صوتی بازی.',
          'سپاس از اینکه وقت گذاشتید و بازی را تجربه کردید.',
        ],
      },
    ],
  },
  en: {
    title: "Creator's Note",
    subtitle: "The Vulture's Eye — Behind the Scenes & Creation Notes",
    authorLine: 'Arash Goodarzvand Chegini',
    closeLabel: 'Close',
    sections: [
      {
        id: 'intro',
        paragraphs: [
          'Hello,\nI am truly glad you are here and sharing this experience with me.',
          'This game is the result of 5 days of relentless work—five days without seeing sunlight or moonlight, even coding, designing, and refining details on my phone on the subway and in the rain. Despite the extremely tight schedule, I gave everything I had to bring my ideas to life as faithfully as possible. If you happen to run into any minor bug or imperfection along the way, please accept my apologies in advance.',
        ],
      },
      {
        id: 'story-and-process',
        heading: 'About the Story & Development Process:',
        paragraphs: [
          'The entire story, dialogue, puzzle design, environmental layout, and gameplay mechanics are my own original ideas and design; to implement and code them, I leveraged the capabilities of different Gemini models (Neon, Argon, Hydrogen).',
        ],
      },
      {
        id: 'architecture-and-features',
        heading: 'Features, Architecture & Details Built in This Project:',
        bullets: [
          {
            label: 'Web 3D Game Engine (Three.js + React + TypeScript):',
            detail:
              'End-to-end design and implementation of 3D environments, atmospheric lighting, and first-person controls.',
          },
          {
            label: '360° Object Inspection & Interaction System:',
            detail:
              'Pick up, rotate, and closely inspect clues and items (such as the openable book, notes, and keys) in 3D space.',
          },
          {
            label: 'Multi-Layered Narrative Puzzles:',
            detail:
              'Custom mechanics including the rotating ancient stone medallion puzzle, radio Morse code decoding, grandfather clock alignment, locked doors, and the final interrogation sequence.',
          },
          {
            label: '3D Positional Spatial Audio System:',
            detail:
              'Accurate spatial sound processing and directional audio playback across rooms based on player distance and facing angle.',
          },
          {
            label: 'Original Voice Acting & Bespoke Music (No AI):',
            detail:
              'Full human voice performances alongside carefully composed and arranged music crafted specifically for the game’s atmosphere.',
          },
          {
            label: 'Custom 3D Asset Modeling:',
            detail:
              'Designing and integrating bespoke 3D models into the game scenes.',
          },
          {
            label: 'Dedicated 3D Asset Studio:',
            detail:
              'An internal tool environment built to test, inspect angles, and calibrate 3D models before bringing them into the main scenes.',
          },
          {
            label: 'Notebook, Inventory & Autosave System:',
            detail:
              'Clue and document management, chapter progress persistence, and full bilingual Persian & English support.',
          },
          {
            label: 'ArvanCloud Edge & AI Integration (Edge & AIaaS):',
            detail:
              'AI-powered case and player performance evaluation at the end of the game powered over the network edge.',
          },
        ],
      },
      {
        id: 'thanks-and-closing',
        paragraphs: [
          'Special thanks to AmirReza Delavari for composing and arranging all of the music and soundscapes for the game.',
          'Thank you for taking the time to play and experience this story.',
        ],
      },
    ],
  },
};

export interface DeveloperNotesModalProps {
  isOpen: boolean;
  language: Language;
  onClose: () => void;
}

export const DeveloperNotesModal: React.FC<DeveloperNotesModalProps> = ({
  isOpen,
  language,
  onClose,
}) => {
  const isFa = language === 'fa';
  const content = DEVELOPER_NOTES_CONTENT[language];

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="developer-notes-title"
      dir={isFa ? 'rtl' : 'ltr'}
      onClick={onClose}
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
      }}
      className={`pointer-events-auto fixed inset-0 z-[70] flex h-[100dvh] items-center justify-center bg-[#020306]/86 p-4 sm:p-6 [@media(max-height:520px)]:p-2.5 ${
        isFa ? 'font-persian' : 'font-ui-en'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-[92vw] flex-col border border-[#8fa9c2]/24 bg-[#07090E]/98 shadow-[0_28px_80px_rgba(0,0,0,0.95)] sm:max-w-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-6 border-b border-[#E2D6C2]/12 px-6 py-5 sm:px-8 [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-2.5">
          <div className="min-w-0">
            <h2
              id="developer-notes-title"
              className={`text-balance text-xl font-bold tracking-tight text-[#F3EDE2] sm:text-2xl [@media(max-height:520px)]:text-base ${
                isFa ? 'font-persian' : 'font-display-en'
              }`}
            >
              {content.title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#9DA6B4] [@media(max-height:520px)]:mt-0.5 [@media(max-height:520px)]:text-[11px]">
              {content.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap border border-[#8fa9c2]/30 bg-white/[0.03] px-4 py-2 text-xs font-medium text-[#D8D1C4] transition-colors duration-200 hover:border-[#E5B878]/65 hover:bg-white/[0.07] hover:text-[#FAF6EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B878] [@media(max-height:520px)]:min-h-[30px] [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-1"
          >
            {content.closeLabel}
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-6 text-start sm:px-8 sm:py-7 [@media(max-height:520px)]:space-y-4 [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-3">
          {content.sections.map((section, index) => (
            <section
              key={section.id}
              className={
                index > 0
                  ? 'border-t border-[#E2D6C2]/10 pt-5 [@media(max-height:520px)]:pt-3'
                  : undefined
              }
            >
              {section.heading && (
                <h3 className="text-sm font-semibold tracking-wide text-[#E5B878] sm:text-base [@media(max-height:520px)]:text-xs">
                  {section.heading}
                </h3>
              )}

              {section.paragraphs && section.paragraphs.length > 0 && (
                <div
                  className={`${section.heading ? 'mt-3 [@media(max-height:520px)]:mt-1.5' : ''} space-y-3.5 [@media(max-height:520px)]:space-y-2`}
                >
                  {section.paragraphs.map((paragraph, pIdx) => (
                    <p
                      key={pIdx}
                      className={`whitespace-pre-line text-sm leading-[2] text-[#D8D1C5] sm:text-[15px] [@media(max-height:520px)]:text-xs [@media(max-height:520px)]:leading-relaxed ${
                        isFa ? 'tracking-[0.01em]' : 'leading-relaxed'
                      } ${
                        section.id === 'thanks-and-closing' && pIdx === 0
                          ? 'font-medium text-[#EFE6D6]'
                          : ''
                      }`}
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>
              )}

              {section.bullets && section.bullets.length > 0 && (
                <ul className="mt-3.5 space-y-3 [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:space-y-2">
                  {section.bullets.map((item, bIdx) => (
                    <li
                      key={bIdx}
                      className={`flex items-start gap-2.5 text-sm leading-[1.95] text-[#D8D1C5] sm:text-[15px] [@media(max-height:520px)]:text-xs [@media(max-height:520px)]:leading-relaxed ${
                        isFa ? 'tracking-[0.01em]' : 'leading-relaxed'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="mt-0.5 shrink-0 font-bold text-[#E5B878]"
                      >
                        •
                      </span>
                      <span>
                        <strong className="font-semibold text-[#F3EDE2]">
                          {item.label}
                        </strong>{' '}
                        {item.detail}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-[#E2D6C2]/12 px-6 py-4 sm:px-8 [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-2">
          <span className="text-xs text-[#8E96A4]">{content.authorLine}</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap border border-[#E5B878]/45 bg-[#10141C] px-5 py-2 text-xs font-semibold text-[#F3EDE2] transition-colors duration-200 hover:border-[#F3CA8E] hover:bg-[#E5B878] hover:text-[#080A0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3CA8E] [@media(max-height:520px)]:min-h-[30px] [@media(max-height:520px)]:px-3.5 [@media(max-height:520px)]:py-1"
          >
            {content.closeLabel}
          </button>
        </footer>
      </div>
    </div>
  );
};

export default DeveloperNotesModal;

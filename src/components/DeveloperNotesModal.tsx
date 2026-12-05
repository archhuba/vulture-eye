import React, { useEffect } from 'react';
import type { Language } from '../game/types';

export interface DeveloperNoteSection {
  id: string;
  heading: string;
  paragraphs: string[];
}

export interface DeveloperNotesLocaleContent {
  title: string;
  subtitle: string;
  authorLine: string;
  closeLabel: string;
  sections: DeveloperNoteSection[];
}

/**
 * Editable single-source placeholder content for the Developer's Note modal.
 * Replace the placeholder strings below with your final write-up at any time.
 */
export const DEVELOPER_NOTES_CONTENT: Record<Language, DeveloperNotesLocaleContent> = {
  fa: {
    title: 'یادداشت سازنده',
    subtitle: 'چشمِ کرکس — یادداشت‌های پشت صحنه و ساخت',
    authorLine: 'آرش گودرزوند چگینی',
    closeLabel: 'بستن',
    sections: [
      {
        id: 'development-story',
        heading: '۰۱. داستان ساخت',
        paragraphs: [
          '[متن یادداشت سازنده به‌زودی اضافه می‌شود...]',
        ],
      },
      {
        id: 'music-atmosphere',
        heading: '۰۲. موسیقی و فضاسازی',
        paragraphs: [
          '[متن یادداشت سازنده به‌زودی اضافه می‌شود...]',
        ],
      },
      {
        id: 'technical-notes',
        heading: '۰۳. چالش‌های فنی',
        paragraphs: [
          '[متن یادداشت سازنده به‌زودی اضافه می‌شود...]',
        ],
      },
    ],
  },
  en: {
    title: "Developer's Note",
    subtitle: "The Vulture's Eye — Behind the Scenes & Creation Notes",
    authorLine: 'Arash Goodarzvand Chegini',
    closeLabel: 'Close',
    sections: [
      {
        id: 'development-story',
        heading: '01. Development Story',
        paragraphs: [
          "[Developer's note on the development story will be added soon...]",
        ],
      },
      {
        id: 'music-atmosphere',
        heading: '02. Music & Atmosphere',
        paragraphs: [
          "[Developer's note on music and atmosphere will be added soon...]",
        ],
      },
      {
        id: 'technical-notes',
        heading: '03. Technical Notes',
        paragraphs: [
          "[Developer's note on technical challenges will be added soon...]",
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

        <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-6 py-6 sm:px-8 sm:py-7 [@media(max-height:520px)]:space-y-4 [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-3">
          {content.sections.map((section, index) => (
            <section
              key={section.id}
              className={
                index > 0
                  ? 'border-t border-[#E2D6C2]/10 pt-6 [@media(max-height:520px)]:pt-3'
                  : undefined
              }
            >
              <h3 className="text-sm font-semibold tracking-wide text-[#E5B878] sm:text-base [@media(max-height:520px)]:text-xs">
                {section.heading}
              </h3>
              <div className="mt-3 space-y-3 [@media(max-height:520px)]:mt-1.5 [@media(max-height:520px)]:space-y-2">
                {section.paragraphs.map((paragraph, pIdx) => (
                  <p
                    key={pIdx}
                    className={`text-sm leading-[2] text-[#D8D1C5] sm:text-[15px] [@media(max-height:520px)]:text-xs [@media(max-height:520px)]:leading-relaxed ${
                      isFa ? 'tracking-[0.01em]' : 'leading-relaxed'
                    }`}
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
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

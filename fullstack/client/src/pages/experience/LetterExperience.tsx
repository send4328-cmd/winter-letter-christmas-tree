import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDown } from 'lucide-react';

import {
  LETTER_RECIPIENT_LABELS,
  type LetterContent,
} from '@shared/api.interface';

import { formatLetterBody } from './letter-defaults';

interface LetterExperienceProps {
  letter: LetterContent;
  onAccept: () => void;
}

const GOLD_DUST = [
  { x: -132, y: -74, delay: 0, size: 3 },
  { x: -96, y: 26, delay: 0.12, size: 2 },
  { x: -64, y: -96, delay: 0.26, size: 2.5 },
  { x: -28, y: 54, delay: 0.08, size: 2 },
  { x: 12, y: -88, delay: 0.34, size: 3 },
  { x: 46, y: 42, delay: 0.18, size: 2 },
  { x: 84, y: -64, delay: 0.42, size: 2.5 },
  { x: 118, y: 18, delay: 0.06, size: 2 },
  { x: 138, y: -100, delay: 0.3, size: 3 },
  { x: -118, y: 84, delay: 0.22, size: 2 },
  { x: 66, y: 96, delay: 0.38, size: 2.5 },
  { x: -6, y: 112, delay: 0.48, size: 2 },
];

const formatToday = (): string => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}.${month}.${day}`;
};

const PineSprig = ({ className }: { className?: string }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 64 64"
    fill="none"
    className={className}
    stroke="currentColor"
    strokeWidth="1"
    strokeLinecap="round"
  >
    <path d="M8 56C20 46 34 34 46 18" opacity="0.9" />
    <path d="M17 47c6-1 11-4 14-9-6 1-11 4-14 9Z" />
    <path d="M25 39c6-1 11-4 14-9-6 1-11 4-14 9Z" />
    <path d="M33 31c6-1 11-4 14-9-6 1-11 4-14 9Z" />
    <path d="M22 43c-6-1-10-4-12-9 6 1 10 4 12 9Z" />
    <path d="M30 35c-6-1-10-4-12-9 6 1 10 4 12 9Z" />
    <path d="M38 27c-6-1-10-4-12-9 6 1 10 4 12 9Z" />
    <path d="M46 18c-4-2-6-5-6-9 4 2 6 5 6 9Z" />
  </svg>
);

const LetterExperience = ({ letter, onAccept }: LetterExperienceProps) => {
  const [opened, setOpened] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [dateLabel] = useState(formatToday);

  useEffect(() => {
    const openTimer = window.setTimeout(() => setOpened(true), 340);
    const revealTimer = window.setTimeout(() => setRevealed(true), 1900);
    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(revealTimer);
    };
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onAccept, 680);
    return () => window.clearTimeout(timer);
  }, [leaving, onAccept]);

  return (
    <motion.section
      aria-label="冬日来信"
      className="fixed inset-0 z-[45] flex flex-col overflow-hidden bg-[var(--noel-ink)] px-4 py-6 text-[var(--noel-ivory)] sm:px-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: leaving ? 0.6 : 0.9, ease: 'easeInOut' }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_16%,rgba(216_180_119_0.16),transparent_48%),radial-gradient(circle_at_50%_92%,rgba(158_179_165_0.10),transparent_58%)]"
      />

      <div className="relative mx-auto flex min-h-0 w-full max-w-[34rem] flex-1 flex-col items-center justify-center">
        <motion.header
          className="mb-5 text-center"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: revealed ? 0 : 1, y: revealed ? -6 : 0 }}
          transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
        >
          <p className="noel-eyebrow">A LETTER IN THE AURORA</p>
          <h2 className="noel-title mt-2 text-[19px] tracking-[0.14em] text-[var(--noel-gold-hi)] sm:text-[21px]">
            一封冬日来信
          </h2>
        </motion.header>

        <div className="relative flex w-full items-center justify-center">
          {/* 信封 */}
          <motion.div
            aria-hidden="true"
            className="relative w-[min(86vw,26rem)]"
            initial={false}
            animate={{
              opacity: revealed ? 0 : 1,
              scale: revealed ? 0.92 : 1,
              y: revealed ? 26 : 0,
            }}
            transition={{ duration: 0.9, ease: [0.23, 1, 0.32, 1] }}
          >
            <div className="relative aspect-[3/2]">
              <div className="absolute inset-0 rounded-[12px] border border-[rgba(216_180_119_0.62)] bg-[linear-gradient(158deg,#f9f1dd,#ecdfc0_52%,#dccdaa)] shadow-[0_30px_70px_rgba(0_0_0_0.62),inset_0_0_0_1px_rgba(255_255_255_0.5),inset_0_1px_0_rgba(255_255_255_0.86)]" />

              <div className="pointer-events-none absolute inset-0 rounded-[12px] bg-[repeating-linear-gradient(0deg,rgba(120_96_62_0.045)_0px,rgba(120_96_62_0.045)_1px,transparent_1px,transparent_3px)]" />

              <svg
                aria-hidden="true"
                viewBox="0 0 300 200"
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full text-[rgba(126_100_62_0.42)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              >
                <path d="M0 6 L150 108 L300 6" />
                <path d="M0 194 L150 112 L300 194" opacity="0.68" />
              </svg>

              <PineSprig className="absolute bottom-2 left-2 h-12 w-12 text-[rgba(74_92_60_0.72)]" />
              <span className="noel-paper-serif absolute bottom-[13%] left-1/2 -translate-x-1/2 text-[8.5px] tracking-[0.36em] text-[rgba(126_100_62_0.46)]">
                OPEN ME
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 40 40"
                className="absolute bottom-3 right-3 h-7 w-7 text-[rgba(120_96_62_0.42)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
                strokeLinecap="round"
              >
                <path d="M20 5v30M5 20h30M10 10l20 20M30 10 10 30" />
              </svg>

              {/* 封盖：沿上折线 3D 翻开 */}
              <motion.div
                className="absolute inset-x-0 top-0 h-1/2 origin-top overflow-hidden rounded-t-[10px] bg-[linear-gradient(180deg,#fbf4e3,#ecdfc0)] shadow-[0_10px_22px_rgba(60_44_20_0.22)]"
                style={{
                  clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
                  transformPerspective: 1100,
                  transformStyle: 'preserve-3d',
                }}
                initial={{ rotateX: 0 }}
                animate={{ rotateX: opened ? -178 : 0 }}
                transition={{ duration: 0.95, delay: 0.2, ease: [0.42, 0, 0.2, 1] }}
              >
                <div className="absolute inset-x-0 top-0 h-[1px] bg-[rgba(255_255_255_0.7)]" />
              </motion.div>

              {/* 火漆印：裂成两半移开 */}
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 [filter:drop-shadow(0_6px_12px_rgba(0_0_0_0.45))]">
                {[
                  { side: 'left' as const, clip: 'inset(0 50% 0 0)', x: -16, r: -14 },
                  { side: 'right' as const, clip: 'inset(0 0 0 50%)', x: 16, r: 14 },
                ].map(half => (
                  <motion.div
                    key={half.side}
                    className="absolute inset-0 rounded-full border border-[rgba(230_207_164_0.55)] bg-[radial-gradient(circle_at_34%_28%,#a8494e,#7d2f36_58%,#5b2127)] shadow-[inset_0_1px_2px_rgba(255_255_255_0.26),inset_0_-2px_6px_rgba(0_0_0_0.35)]"
                    style={{ clipPath: half.clip }}
                    initial={false}
                    animate={{
                      opacity: opened ? 0 : 1,
                      x: opened ? half.x : 0,
                      rotate: opened ? half.r : 0,
                      scale: opened ? 0.9 : 1,
                    }}
                    transition={{ duration: 0.7, delay: opened ? 0.18 : 0, ease: 'easeOut' }}
                  />
                ))}
                <span className="absolute inset-0 grid place-items-center">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-6 w-6 text-[rgba(240_220_186_0.72)] drop-shadow-[0_0_6px_rgba(216_180_119_0.35)]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1"
                    strokeLinecap="round"
                  >
                    <path d="M12 4.5v15M4.5 12h15M6.8 6.8l10.4 10.4M17.2 6.8 6.8 17.2" />
                  </svg>
                </span>
              </div>
            </div>

            {/* 金屑 / 星屑 */}
            <div className="pointer-events-none absolute left-1/2 top-1/2">
              {GOLD_DUST.map((dust, index) => (
                <motion.span
                  key={index}
                  className="absolute rounded-full bg-[var(--noel-gold-hi)]"
                  style={{
                    width: dust.size,
                    height: dust.size,
                    boxShadow: '0 0 8px rgba(230,207,164,0.85)',
                  }}
                  initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
                  animate={{
                    opacity: opened ? [0, 0.9, 0] : 0,
                    x: opened ? dust.x : 0,
                    y: opened ? dust.y : 0,
                    scale: opened ? [0.4, 1, 0.5] : 0.4,
                  }}
                  transition={{
                    duration: 1.7,
                    delay: opened ? 0.55 + dust.delay : 0,
                    ease: 'easeOut',
                  }}
                />
              ))}
            </div>
          </motion.div>

          {/* 信纸 */}
          <motion.div
            className="absolute inset-x-0 z-10 mx-auto w-full"
            initial={false}
            animate={{
              y: opened ? 0 : 88,
              opacity: opened ? 1 : 0,
              scale: opened ? 1 : 0.84,
            }}
            transition={{
              y: { duration: 1.05, delay: opened ? 0.72 : 0, ease: [0.22, 1, 0.36, 1] },
              scale: { duration: 1.05, delay: opened ? 0.72 : 0, ease: [0.22, 1, 0.36, 1] },
              opacity: { duration: 0.32, delay: opened ? 0.72 : 0, ease: 'easeOut' },
            }}
          >
            <article className="noel-paper mx-auto flex max-h-[min(64vh,34rem)] w-full flex-col overflow-hidden rounded-[6px]">
              <div className="flex items-center justify-between gap-3 px-5 pt-5 text-[9.5px] tracking-[0.26em] text-[rgba(43_36_25_0.42)] sm:px-8 sm:pt-6">
                <span className="h-[1px] flex-1 bg-[rgba(120_96_62_0.22)]" />
                <span className="noel-paper-serif whitespace-nowrap">
                  A LETTER FOR YOU
                </span>
                <span className="h-[1px] flex-1 bg-[rgba(120_96_62_0.22)]" />
              </div>

              <div className="noel-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-4 sm:px-8 sm:pt-5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="noel-paper-serif text-[clamp(18px,4.6vw,21px)] leading-[1.6] tracking-[0.04em] text-[var(--noel-paper-ink)]">
                    {letter.salutation}
                  </p>
                  <span className="shrink-0 text-[9.5px] tracking-[0.22em] text-[rgba(43_36_25_0.34)]">
                    {LETTER_RECIPIENT_LABELS[letter.recipient]}
                  </span>
                </div>

                <p className="mt-5 whitespace-pre-wrap break-words noel-paper-body text-[clamp(14px,3.7vw,15.5px)] leading-[1.95] text-[rgba(43_36_25_0.86)]">
                  {formatLetterBody(letter.body)}
                </p>

                <p className="mt-8 whitespace-pre-wrap break-words text-right noel-paper-body text-[clamp(14px,3.7vw,15.5px)] leading-[1.8] text-[rgba(43_36_25_0.78)]">
                  {letter.signature}
                </p>

                <p className="mt-3 text-right noel-paper-serif text-[10px] tracking-[0.22em] text-[rgba(43_36_25_0.36)]">
                  {dateLabel}
                </p>
              </div>
            </article>
          </motion.div>
        </div>
      </div>

      <motion.div
        className="relative mx-auto w-full max-w-[34rem] pt-5"
        initial={false}
        animate={{ opacity: revealed ? 1 : 0, y: revealed ? 0 : 8 }}
        transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
        style={{ pointerEvents: revealed ? 'auto' : 'none' }}
      >
        <p className="mb-3 text-center text-[11px] leading-relaxed tracking-[0.08em] text-[var(--noel-mint-faint)]">
          收下这封信，让名字落进今夜的极光。
        </p>
        <button
          type="button"
          disabled={leaving}
          aria-label="收下这封信"
          onClick={() => setLeaving(true)}
          className="group mx-auto flex h-11 min-w-[11.5rem] items-center justify-center gap-2 rounded-full border border-[var(--noel-gold-line-strong)] bg-[rgba(216_180_119_0.05)] px-9 text-[12.5px] tracking-[0.22em] text-[var(--noel-gold-hi)] transition-[background,border-color,color,box-shadow] duration-[240ms] ease-[var(--noel-ease)] hover:border-[var(--noel-gold)] hover:bg-[rgba(216_180_119_0.16)] hover:text-[var(--noel-ivory)] hover:shadow-[0_10px_26px_rgba(0_0_0_0.35)] disabled:opacity-55"
        >
          {leaving ? (
            '正在收下…'
          ) : (
            <>
              收下
              <ArrowDown className="h-3.5 w-3.5 transition-transform duration-[240ms] group-hover:translate-y-0.5" />
            </>
          )}
        </button>
      </motion.div>
    </motion.section>
  );
};

export default LetterExperience;

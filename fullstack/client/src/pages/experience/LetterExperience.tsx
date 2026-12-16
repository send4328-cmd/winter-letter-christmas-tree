import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDown } from 'lucide-react';

import {
  LETTER_RECIPIENT_LABELS,
  type LetterContent,
} from '@shared/api.interface';

import { formatLetterBody } from './letter-defaults';
import { LetterStickerLayer } from './letter-stickers';

interface LetterExperienceProps {
  letter: LetterContent;
  onAccept: () => void;
}

// 20 颗金屑：大小 1.5~4px，各自带一点横向摆幅，出现与消散都不齐平。
const GOLD_DUST = [
  { x: -138, y: -78, delay: 0, size: 2.4, sway: 10 },
  { x: -112, y: 8, delay: 0.1, size: 3.6, sway: -8 },
  { x: -88, y: -98, delay: 0.22, size: 1.8, sway: 12 },
  { x: -62, y: 40, delay: 0.06, size: 2.2, sway: -10 },
  { x: -36, y: -86, delay: 0.3, size: 2.8, sway: 9 },
  { x: -14, y: 62, delay: 0.16, size: 1.6, sway: -7 },
  { x: 10, y: -104, delay: 0.38, size: 2, sway: 11 },
  { x: 32, y: 22, delay: 0.04, size: 3.2, sway: -12 },
  { x: 56, y: -72, delay: 0.26, size: 2.6, sway: 8 },
  { x: 74, y: 58, delay: 0.44, size: 1.7, sway: -9 },
  { x: 96, y: -96, delay: 0.12, size: 3.8, sway: 10 },
  { x: 118, y: 12, delay: 0.34, size: 2.1, sway: -11 },
  { x: 140, y: -62, delay: 0.2, size: 2.9, sway: 7 },
  { x: 128, y: 84, delay: 0.48, size: 1.9, sway: -8 },
  { x: 88, y: 104, delay: 0.28, size: 2.5, sway: 9 },
  { x: 44, y: 96, delay: 0.42, size: 1.5, sway: -6 },
  { x: 4, y: 116, delay: 0.08, size: 2.3, sway: 8 },
  { x: -42, y: 108, delay: 0.36, size: 1.6, sway: -10 },
  { x: -96, y: 96, delay: 0.24, size: 2.7, sway: 9 },
  { x: -142, y: 46, delay: 0.18, size: 2, sway: -7 },
];

// 蜡封外缘：20 个点近似手工压出的不规则圆，避免正圆的塑料感。
const WAX_BLOB =
  'polygon(50% 1%, 63% 4%, 74% 2%, 84% 12%, 93% 22%, 97% 36%, 93% 47%, ' +
  '99% 57%, 94% 69%, 85% 78%, 73% 89%, 61% 96%, 48% 99%, 35% 94%, ' +
  '24% 90%, 15% 79%, 7% 69%, 2% 57%, 4% 45%, 1% 33%, 9% 21%, 20% 11%, ' +
  '33% 5%, 43% 3%)';

// 裂开的两半沿同一道锯齿分界，拼起来仍是一枚完整的蜡封。
const WAX_SPLIT = {
  left:
    'polygon(0 0, 54% 0, 47% 14%, 55% 27%, 46% 40%, 54% 53%, 46% 66%, ' +
    '55% 79%, 47% 92%, 53% 100%, 0 100%)',
  right:
    'polygon(54% 0, 100% 0, 100% 100%, 53% 100%, 47% 92%, 55% 79%, ' +
    '46% 66%, 54% 53%, 46% 40%, 55% 27%, 47% 14%)',
};

// 两半先各自翘起一点，再向两侧滑落；右半延后 70ms，避免像一整块被推开。
const WAX_HALVES = [
  {
    side: 'left' as const,
    clip: WAX_SPLIT.left,
    x: -26,
    y: -16,
    r: -19,
    tilt: 13,
    delay: 0,
  },
  {
    side: 'right' as const,
    clip: WAX_SPLIT.right,
    x: 26,
    y: -11,
    r: 17,
    tilt: -11,
    delay: 0.08,
  },
];

const formatToday = (): string => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}.${month}.${day}`;
};

const PINE_NEEDLES = [0, 1, 2, 3, 4];

// 卡纸四角角花：只在四个转角补一小段 L 形短线，比整圈双线更轻。
const FRAME_CORNERS = [
  'left-1 top-1 rounded-tl-[2px] border-l border-t',
  'right-1 top-1 rounded-tr-[2px] border-r border-t',
  'left-1 bottom-1 rounded-bl-[2px] border-l border-b',
  'right-1 bottom-1 rounded-br-[2px] border-r border-b',
];

const PineSprig = ({ className }: { className?: string }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 64 64"
    fill="none"
    className={className}
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M13 51C25 41 37 29 50 13" />
    {PINE_NEEDLES.map(index => {
      const from = 18 + index * 7;
      const at = 46 - index * 7;
      return (
        <g key={index} opacity={0.95 - index * 0.1}>
          <path d={`M${from} ${at}l-9-4`} />
          <path d={`M${from} ${at}l-5-9`} />
          <path d={`M${from + 3} ${at - 3}l8-3`} />
        </g>
      );
    })}
  </svg>
);

const SmallStar = ({ className }: { className?: string }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    fill="none"
    className={className}
    stroke="currentColor"
    strokeWidth="0.8"
    strokeLinecap="round"
  >
    <path d="M8 1.4v13.2M1.4 8h13.2" />
    <path d="M3.4 3.4l3.1 3.1M9.5 9.5l3.1 3.1M12.6 3.4L9.5 6.5M6.5 9.5l-3.1 3.1" opacity="0.55" />
  </svg>
);

// 火漆中心压印：六瓣雪花，主臂穿过中心连成一朵，臂上再分短枝。
// 浮雕感全用 SVG 自身描边表达（暗底 + 亮面两层），不在动画节点上挂 CSS 滤镜。
const WaxArms = ({ deep }: { deep?: boolean }) =>
  [0, 60, 120].map(angle => (
    <g key={angle} transform={`rotate(${angle} 20 20)`}>
      <path
        d="M20 5.4v29.2"
        stroke={deep ? 'rgba(38,8,10,0.5)' : 'rgba(255,240,222,0.95)'}
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d="M20 11.2l-3.5 3.5M20 11.2l3.5 3.5M20 28.8l-3.5-3.5M20 28.8l3.5 3.5"
        stroke={deep ? 'rgba(38,8,10,0.42)' : 'rgba(255,242,228,0.84)'}
        strokeWidth="0.85"
        strokeLinecap="round"
      />
      <path
        d="M20 17.4l-2.2 2.2M20 17.4l2.2 2.2"
        stroke={deep ? 'rgba(38,8,10,0.32)' : 'rgba(255,246,232,0.6)'}
        strokeWidth="0.7"
        strokeLinecap="round"
      />
    </g>
  ));

const WaxSnowflake = ({ className }: { className?: string }) => (
  <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
    <g transform="translate(0 0.9)" opacity="0.85">
      <WaxArms deep />
    </g>
    <WaxArms />
    <circle cx="20" cy="20" r="2.4" stroke="rgba(255,246,232,0.88)" strokeWidth="0.85" />
    <circle cx="20" cy="20" r="0.95" fill="rgba(255,246,232,0.82)" />
  </svg>
);

// 一小枝冬青：两片尖叶 + 三颗果，线色与松枝同源。
const HollySprig = ({ className }: { className?: string }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 48 48"
    fill="none"
    className={className}
    stroke="currentColor"
    strokeWidth="1.15"
    strokeLinejoin="round"
    strokeLinecap="round"
  >
    <path d="M23.4 25.6C17.6 24.4 13 20.4 11 13.6c6.2-.6 11.2 2 13.4 8 2.2-6 7.2-8.6 13.4-8-2 6.8-6.6 10.8-12.4 12" />
    <path d="M23.4 25.6c.4 4.2-1.2 7.4-4.8 9.6.6-4 2.4-7.2 4.8-9.6" opacity="0.72" />
    <circle cx="17.4" cy="31.2" r="2.5" fill="currentColor" stroke="none" />
    <circle cx="24.6" cy="33.6" r="2.1" fill="currentColor" stroke="none" opacity="0.92" />
    <circle cx="30.2" cy="29.4" r="1.8" fill="currentColor" stroke="none" opacity="0.84" />
  </svg>
);

// 标题行两侧的迷你冬青：墨绿叶 + 暗红果，高约 11px，只做点缀。
const MiniHolly = ({ className }: { className?: string }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    stroke="currentColor"
    strokeWidth="1.05"
    strokeLinejoin="round"
    strokeLinecap="round"
  >
    <path
      d="M12 12.2C9.4 12.6 6.4 11.2 4.6 8.4c1.9-2.3 5.1-2 6.5.4.6 1.1 1 2.2.9 3.4z"
      fill="currentColor"
      stroke="none"
      opacity="0.92"
    />
    <path
      d="M12 12.2c2.6.4 5.6-1 7.4-3.8-1.9-2.3-5.1-2-6.5.4-.6 1.1-1 2.2-.9 3.4z"
      fill="currentColor"
      stroke="none"
      opacity="0.76"
    />
    <circle cx="9.8" cy="16.8" r="1.5" fill="var(--noel-wax)" stroke="none" />
    <circle cx="13.6" cy="17.8" r="1.1" fill="var(--noel-wax)" stroke="none" opacity="0.88" />
  </svg>
);

// 标题行右侧的迷你松枝：一根斜上的主枝配三四根短针。
const MiniPine = ({ className }: { className?: string }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    stroke="currentColor"
    strokeWidth="1"
    strokeLinecap="round"
  >
    <path d="M4.6 19.8C9.4 16.6 14.4 11.6 18.4 5.4" />
    <path d="M9.2 16.2l-3.1-1.1M12.6 12.8l-2.8-1M15.8 9.4l-2.4-.9" opacity="0.9" />
    <path d="M11.4 13.8l2.2-.4M14.6 10.4l2-.4" opacity="0.68" />
  </svg>
);

// 信纸角落的水印雪花：六条主臂 + 三对侧枝，只用细线，透明度压在 .1 左右。
const SnowWatermark = ({ className }: { className?: string }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 120 120"
    fill="none"
    className={className}
    stroke="currentColor"
    strokeWidth="0.7"
    strokeLinecap="round"
  >
    {[0, 60, 120].map(angle => (
      <g key={angle} transform={`rotate(${angle} 60 60)`}>
        <path d="M60 8v104" />
        <path d="M60 26l-9 9M60 26l9 9M60 42l-7 7M60 42l7 7M60 58l-5 5M60 58l5 5" />
        <path d="M60 94l-9-9M60 94l9-9M60 78l-7-7M60 78l7-7" />
      </g>
    ))}
  </svg>
);

const LetterExperience = ({ letter, onAccept }: LetterExperienceProps) => {
  const [opened, setOpened] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [dateLabel] = useState(formatToday);

  useEffect(() => {
    const openTimer = window.setTimeout(() => setOpened(true), 420);
    const revealTimer = window.setTimeout(() => setRevealed(true), 2600);
    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(revealTimer);
    };
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onAccept, 260);
    return () => window.clearTimeout(timer);
  }, [leaving, onAccept]);

  return (
    <motion.section
      aria-label="冬日来信"
      className="fixed inset-0 z-[45] flex items-center justify-center px-4 py-6 text-[var(--noel-ivory)]"
      style={{ willChange: 'opacity' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
    >
      {/* 柔和暗化 + 景深：圣诞树与极光仍透在背后，不做不透明墨绿底 */}
      <div aria-hidden="true" className="noel-scrim absolute inset-0" />
      <div
        aria-hidden="true"
        className="noel-vignette pointer-events-none absolute inset-0"
      />

      <div className="relative z-10 flex w-full max-w-[min(92vw,35rem)] flex-col items-center">
        <motion.header
          className="mb-4 text-center sm:mb-5"
          style={{ willChange: 'transform, opacity' }}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: revealed ? 0 : 1, y: revealed ? -6 : 0 }}
          transition={{ duration: 0.7, ease: [0.23, 1, 0.32, 1] }}
        >
          <p className="noel-eyebrow">A LETTER IN THE AURORA</p>
          <h2 className="noel-title mt-2 text-[clamp(15.5px,3.9vw,18.5px)] tracking-[0.14em] text-[var(--noel-gold-hi)]">
            一封冬日来信
          </h2>
        </motion.header>

        <div className="relative flex w-full items-center justify-center">
          {/* 信封 */}
          <motion.div
            aria-hidden="true"
            className="relative w-full"
            style={{ willChange: 'transform, opacity' }}
            initial={{ opacity: 0, y: 10 }}
            animate={
              opened ? { opacity: 0, y: 18 } : { opacity: 1, y: 0 }
            }
            transition={
              opened
                ? {
                    opacity: { duration: 0.9, delay: 0.7, ease: 'easeInOut' },
                    y: { duration: 0.9, delay: 0.7, ease: [0.23, 1, 0.32, 1] },
                  }
                : { duration: 0.4, ease: [0.23, 1, 0.32, 1] }
            }
          >
            <div className="relative aspect-[3/2]">
              <div className="absolute inset-0 rounded-[12px] border border-[var(--c-216-180-119-62)] bg-[linear-gradient(158deg,#f7eddb,#eadfc4_52%,#d8caa9)] shadow-[0_30px_70px_var(--c-0-0-0-62),inset_0_0_0_1px_var(--c-255-255-255-50),inset_0_1px_0_var(--c-255-255-255-86)]" />

              {/* 内缩 3px 的烫金细线，像卡纸压出的一道暖金边 */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-[3px] rounded-[10px] border border-[var(--c-216-180-119-46)]"
              />

              <div className="pointer-events-none absolute inset-0 rounded-[12px] bg-[repeating-linear-gradient(0deg,var(--c-120-96-62-2)_0px,var(--c-120-96-62-2)_1px,transparent_1px,transparent_5px)]" />

              <svg
                aria-hidden="true"
                viewBox="0 0 300 200"
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full text-[var(--c-126-100-62-26)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.7"
              >
                <path d="M0 6 L150 108 L300 6" />
                <path d="M0 194 L150 112 L300 194" opacity="0.68" />
              </svg>

              {/* 角落松枝与细线星雪，克制的金线装饰 */}
              <PineSprig className="absolute bottom-1 left-1 h-[70px] w-[70px] rotate-[4deg] text-[var(--noel-gold-emboss)] opacity-[.62]" />
              <PineSprig className="absolute right-1 top-1 h-[58px] w-[58px] rotate-[184deg] text-[var(--noel-gold-emboss)] opacity-[.46]" />
              <SmallStar className="absolute right-4 top-[36%] h-3.5 w-3.5 text-[var(--noel-gold-emboss)] opacity-[.5]" />
              <SnowWatermark className="absolute bottom-3 right-3 h-10 w-10 text-[var(--noel-gold-emboss)] opacity-[.3]" />
              <SmallStar className="absolute bottom-[30%] left-4 h-3 w-3 text-[var(--noel-gold-emboss)] opacity-[.42]" />
              <HollySprig className="pointer-events-none absolute left-1/2 top-1/2 h-[32px] w-[32px] translate-x-[38px] translate-y-[28px] rotate-[8deg] text-[var(--noel-gold-emboss)] opacity-[.92]" />

              <span className="noel-paper-serif absolute bottom-[11.5%] left-1/2 -translate-x-1/2 pl-[0.44em] text-[8px] tracking-[0.44em] text-[var(--c-126-100-62-48)]">
                OPEN ME
              </span>

              {/* 封盖：沿上折线 3D 翻开 */}
              <motion.div
                className="absolute inset-x-0 top-0 h-1/2 origin-top overflow-hidden rounded-t-[10px] bg-[linear-gradient(180deg,#f9f1e0,#e9ddc1)] shadow-[0_10px_22px_var(--c-60-44-20-22)]"
                style={{
                  clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
                  transformPerspective: 1100,
                  transformStyle: 'preserve-3d',
                  backfaceVisibility: 'hidden',
                  willChange: 'transform',
                }}
                initial={{ rotateX: 0 }}
                animate={{ rotateX: opened ? -180 : 0 }}
                transition={{ duration: 1.25, delay: 0.05, ease: [0.45, 0, 0.2, 1] }}
              >
                <div className="absolute inset-x-0 top-0 h-[1px] bg-[var(--c-255-255-255-70)]" />
                <svg
                  aria-hidden="true"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full"
                >
                  <path
                    d="M0.4 0.4L50 99.2L99.6 0.4"
                    fill="none"
                    stroke="rgba(148,118,72,0.34)"
                    strokeWidth="0.5"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </motion.div>

              {/* 火漆印：真蜡质感 + 锯齿裂缝 + 浮雕雪花，开启时裂成两半散开。
                  投影单独一枚静态椭圆（随开启淡出），避免滤镜包住动画子树逐帧重栅格化 */}
              <motion.div
                aria-hidden="true"
                className="noel-wax-shadow pointer-events-none absolute left-1/2 top-1/2 h-[64px] w-[88px] -translate-x-1/2 -translate-y-1/2"
                initial={false}
                animate={{ opacity: opened ? 0 : 1 }}
                transition={{ duration: 0.58, delay: opened ? 0.04 : 0, ease: 'easeInOut' }}
              />
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-[88px] w-[88px] -translate-x-1/2 -translate-y-1/2">
                {WAX_HALVES.map(half => (
                  <motion.div
                    key={half.side}
                    className="absolute inset-0"
                    style={{ clipPath: half.clip, transformPerspective: 900, willChange: 'transform, opacity' }}
                    initial={false}
                    animate={{
                      opacity: opened ? [1, 1, 0] : 1,
                      rotateX: opened ? [0, half.tilt, half.tilt * 0.35] : 0,
                      x: opened ? [0, half.x * 0.16, half.x] : 0,
                      y: opened ? [0, -5, half.y] : 0,
                      rotate: opened ? [0, half.r * 0.3, half.r] : 0,
                      scale: opened ? [1, 1.03, 0.92] : 1,
                    }}
                    transition={{
                      rotateX: { duration: 1.35, delay: opened ? half.delay : 0, times: [0, 0.25, 1], ease: [0.32, 0.72, 0.24, 1] },
                      x: { duration: 1.35, delay: opened ? half.delay : 0, times: [0, 0.25, 1], ease: [0.32, 0.72, 0.24, 1] },
                      y: { duration: 1.35, delay: opened ? half.delay : 0, times: [0, 0.25, 1], ease: [0.32, 0.72, 0.24, 1] },
                      rotate: { duration: 1.35, delay: opened ? half.delay : 0, times: [0, 0.25, 1], ease: [0.32, 0.72, 0.24, 1] },
                      scale: { duration: 1.35, delay: opened ? half.delay : 0, times: [0, 0.25, 1], ease: [0.32, 0.72, 0.24, 1] },
                      opacity: { duration: 1.35, delay: opened ? half.delay : 0, times: [0, 0.7, 1], ease: 'easeIn' },
                    }}
                  >
                    <div
                      className="absolute inset-0"
                      style={{
                        clipPath: WAX_BLOB,
                        background:
                          'repeating-conic-gradient(from 12deg at 46% 52%, rgba(255,214,190,0.042) 0deg 4deg, rgba(24,6,8,0.05) 4deg 9deg), radial-gradient(circle at 36% 26%, #ab4a4a 0%, #8c3338 22%, #6b2529 54%, #481619 82%, #341013 100%)',
                        boxShadow:
                          'inset 0 1px 2px rgba(255,226,196,0.22), inset 0 -5px 11px rgba(0,0,0,0.42), inset 0 0 0 1px rgba(48,12,14,0.26)',
                      }}
                    >
                      {/* 蜡面起伏：外圈一道亮边 + 左上一点油光，边缘才有熔蜡厚度 */}
                      <span
                        aria-hidden="true"
                        className="absolute inset-[6%] rounded-full"
                        style={{
                          background:
                            'radial-gradient(circle at 42% 30%, rgba(255,206,184,0.10), rgba(255,206,184,0) 62%)',
                          boxShadow:
                            'inset 0 0 0 1px rgba(255,206,178,0.18), inset 0 2px 8px rgba(255,188,158,0.10), inset 0 -3px 9px rgba(0,0,0,0.22)',
                        }}
                      />
                      {/* 中心压印：六瓣雪花浮雕，亮面朝上、暗面朝下（浮雕在 SVG 内完成） */}
                      <span className="absolute inset-0 grid place-items-center">
                        <WaxSnowflake className="h-[38px] w-[38px]" />
                      </span>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* 金屑 / 星屑 */}
            <div className="pointer-events-none absolute left-1/2 top-1/2">
              {GOLD_DUST.map((dust, index) => (
                <motion.span
                  key={index}
                  className="noel-dust absolute rounded-full"
                  style={{
                    width: dust.size * 3.2,
                    height: dust.size * 3.2,
                    willChange: 'transform, opacity',
                  }}
                  initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
                  animate={{
                    opacity: opened ? [0, 0.88, 0] : 0,
                    x: opened ? [0, dust.sway + dust.x * 0.3, dust.x] : 0,
                    y: opened ? [0, dust.y * 0.55, dust.y] : 0,
                    scale: opened ? [0.5, 1, 0.55] : 0.4,
                  }}
                  transition={{
                    duration: 1.8,
                    delay: opened ? 0.55 + dust.delay : 0,
                    times: [0, 0.42, 1],
                    ease: 'easeOut',
                  }}
                />
              ))}
            </div>
          </motion.div>

          {/* 信纸：居中弹层，长信在纸面内部滚动 */}
          <motion.div
            className="absolute inset-0 z-10 flex items-center justify-center"
            style={{ willChange: 'transform, opacity' }}
            initial={false}
            animate={{
              y: opened ? 0 : 120,
              opacity: opened ? 1 : 0,
              scale: opened ? 1 : 0.93,
            }}
            transition={{
              y: { duration: 1.3, delay: opened ? 0.95 : 0, ease: [0.16, 1, 0.3, 1] },
              scale: { duration: 1.3, delay: opened ? 0.95 : 0, ease: [0.16, 1, 0.3, 1] },
              opacity: { duration: 0.35, delay: opened ? 0.95 : 0, ease: 'easeOut' },
            }}
          >
            {/* 外层不裁剪，贴纸可以粘在纸边、露出半截；内部滚动区仍由 article 裁剪 */}
            <div className="relative w-full">
              <article className="noel-paper relative flex max-h-[min(82svh,38rem)] w-full flex-col overflow-hidden rounded-[7px]">
              <SnowWatermark className="pointer-events-none absolute -bottom-[74px] -right-[62px] h-40 w-40 text-[var(--noel-paper-ink)] opacity-[.105]" />
              {revealed ? <LetterStickerLayer layer="inner" revealed /> : null}
              <SnowWatermark className="pointer-events-none absolute -left-16 -top-16 h-36 w-36 text-[var(--noel-paper-ink)] opacity-[.085]" />

              {/* 卡纸细边与四角角花：压深金棕细线，压在纸纹之上、文字之下 */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[1] rounded-[7px]"
              >
                <span className="absolute inset-[9px] rounded-[4px] border border-[var(--c-176-138-78-30)]" />
                {FRAME_CORNERS.map(corner => (
                  <span
                    key={corner}
                    className={`absolute h-4 w-4 border-[var(--c-176-138-78-50)] ${corner}`}
                  />
                ))}
              </div>

              <div className="relative z-[2] flex items-center justify-center gap-2.5 px-5 pt-5 sm:px-8 sm:pt-6">
                <span className="h-[1px] w-7 bg-[linear-gradient(90deg,transparent,var(--c-216-180-119-62))]" />
                <SmallStar className="h-2 w-2 shrink-0 text-[var(--c-176-140-88-72)]" />
                <MiniHolly className="h-[11px] w-[11px] shrink-0 text-[var(--noel-paper-pine)]" />
                  <span className="noel-paper-serif whitespace-nowrap text-[9px] tracking-[0.34em] text-[var(--c-120-96-62-68)]">
                  A LETTER FOR YOU
                </span>
                <MiniPine className="h-[11px] w-[11px] shrink-0 text-[var(--noel-gold-emboss)] opacity-[.82]" />
                <SmallStar className="h-2 w-2 shrink-0 text-[var(--c-176-140-88-72)]" />
                <span className="h-[1px] w-7 bg-[linear-gradient(270deg,transparent,var(--c-216-180-119-62))]" />
              </div>
              <span
                aria-hidden="true"
                className="relative z-[2] mx-6 mt-3 h-[1px] bg-[linear-gradient(90deg,transparent,var(--c-216-180-119-42),transparent)] sm:mx-8"
              />

              <div className="noel-scroll relative z-[2] min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-4 sm:px-8 sm:pt-5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="noel-paper-serif break-words text-[clamp(17px,4.4vw,21px)] leading-[1.6] tracking-[0.04em] text-[var(--noel-paper-ink)]">
                    {letter.salutation}
                  </p>
                  <span className="shrink-0 text-[9.5px] tracking-[0.22em] text-[var(--c-43-36-25-34)]">
                    {LETTER_RECIPIENT_LABELS[letter.recipient]}
                  </span>
                </div>

                <p className="noel-paper-body mt-5 whitespace-pre-wrap break-words text-[clamp(13.5px,3.7vw,15.5px)] leading-[1.95] text-[var(--c-43-36-25-86)]">
                  {formatLetterBody(letter.body)}
                </p>

                <p className="noel-paper-body mt-8 whitespace-pre-wrap break-words text-right text-[clamp(13.5px,3.7vw,15.5px)] leading-[1.8] text-[var(--c-43-36-25-78)]">
                  {letter.signature}
                </p>

                <div className="mt-3 flex items-end justify-end gap-1.5">
                  <MiniHolly className="h-[9px] w-[9px] shrink-0 text-[var(--noel-paper-pine)] opacity-90" />
                  <p className="noel-paper-serif text-right text-[10px] tracking-[0.22em] text-[var(--c-43-36-25-36)]">
                    {dateLabel}
                  </p>
                </div>
              </div>
              </article>
              {revealed ? <LetterStickerLayer layer="outer" revealed /> : null}
            </div>
          </motion.div>
        </div>

        <motion.div
          className="relative mt-5 w-full max-w-[min(90vw,34rem)]"
          initial={false}
          animate={{ opacity: revealed ? 1 : 0, y: revealed ? 0 : 8 }}
          transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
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
            className="group mx-auto flex h-11 min-w-[11.5rem] items-center justify-center gap-2 rounded-full border border-[var(--noel-gold-line-strong)] bg-[var(--c-216-180-119-4)] px-9 text-[12.5px] tracking-[0.22em] text-[var(--noel-gold-hi)] transition-[background,border-color,color,box-shadow] duration-[260ms] ease-[var(--noel-ease)] hover:border-[var(--noel-gold)] hover:bg-[var(--c-216-180-119-13)] hover:text-[var(--noel-ivory)] hover:shadow-[0_10px_26px_var(--c-0-0-0-35)] disabled:opacity-55"
          >
            {leaving ? (
              '正在收下…'
            ) : (
              <>
                收下
                <ArrowDown className="h-3.5 w-3.5 transition-transform duration-[260ms] group-hover:translate-y-0.5" />
              </>
            )}
          </button>
        </motion.div>
      </div>
    </motion.section>
  );
};

export default LetterExperience;

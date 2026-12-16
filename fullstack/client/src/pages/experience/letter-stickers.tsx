import { useEffect, useId, useState } from 'react';
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export type StickerType =
  | 'tree'
  | 'bell'
  | 'snowA'
  | 'snowB'
  | 'snowC'
  | 'hat'
  | 'sock'
  | 'ginger'
  | 'reindeer'
  | 'santa'
  | 'star5'
  | 'star4';

type StickerTone = 'cream' | 'gold';

interface StickerArtProps {
  className?: string;
  tone?: StickerTone;
}

interface Placement {
  key: string;
  type: StickerType;
  size: number;
  rotate: number;
  opacity: number;
  style: CSSProperties;
  delay: number;
}

// 模切白边：把整枚图形的 alpha 外扩一圈纸白色，再叠回原图，
// 得到干净的 2px 白边（贴纸贴在米白信纸上时仍能看出边缘）。
// 投影也在这条滤镜链里完成，动画节点上不再挂 CSS filter。
// 每个实例的 filter id 必须唯一，否则同类贴纸共用同一份滤镜会让合成器重复计算。
const StickerBase = ({
  cutId,
  className,
  children,
}: {
  cutId: string;
  className?: string;
  children: ReactNode;
}) => {
  const rawId = useId();
  const filterId = `${cutId}-${rawId.replace(/[^a-zA-Z0-9]/gu, '')}`;

  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <defs>
        <filter
          id={filterId}
          x="-30%"
          y="-30%"
          width="160%"
          height="168%"
          colorInterpolationFilters="sRGB"
        >
          <feMorphology
            in="SourceAlpha"
            operator="dilate"
            radius="2.6"
            result="dilated"
          />
          <feFlood floodColor="var(--noel-paper)" result="paperColor" />
          <feComposite
            in="paperColor"
            in2="dilated"
            operator="in"
            result="cutShape"
          />
          <feMerge result="sticker">
            <feMergeNode in="cutShape" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
          <feDropShadow
            in="sticker"
            dx="0"
            dy="1.4"
            stdDeviation="1.1"
            floodColor="rgba(60,44,20,0.24)"
            floodOpacity="1"
          />
        </filter>
      </defs>
      <g filter={`url(#${filterId})`}>{children}</g>
    </svg>
  );
};

const TREE_TIERS = [
  'M32 13 41.7 27.2c.9 1.5.1 3.1-1.7 3.1H24c-1.8 0-2.6-1.6-1.7-3.1z',
  'M32 24.6 45.9 40.4c1 1.5.2 3.1-1.7 3.1H19.8c-1.9 0-2.7-1.6-1.7-3.1z',
  'M32 36.2 50.3 54c1 1.5.2 3.1-1.7 3.1H15.4c-1.9 0-2.7-1.6-1.7-3.1z',
];

const TREE_GARLAND = [
  { cx: 32, cy: 21.4, r: 1.4 },
  { cx: 26.6, cy: 26.6, r: 1.2 },
  { cx: 37.4, cy: 27.2, r: 1.2 },
  { cx: 32, cy: 33.4, r: 1.4 },
  { cx: 24.4, cy: 39.6, r: 1.2 },
  { cx: 40, cy: 40.2, r: 1.2 },
  { cx: 32, cy: 45.6, r: 1.3 },
];

const TreeSticker = ({ className }: StickerArtProps) => (
  <StickerBase cutId="noel-cut-tree" className={className}>
    <path
      d="M29.4 54.2h5.2v6.2c0 1.3-.7 2.1-2 2.1h-1.2c-1.3 0-2-.8-2-2.1z"
      fill="var(--noel-sticker-gold-deep)"
    />
    {TREE_TIERS.map(d => (
      <path
        key={d}
        d={d}
        fill="var(--noel-paper-pine)"
        stroke="var(--noel-sticker-pine-deep)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    ))}
    <path
      d="M32 2.4l2.3 4.6 4.9.7-3.6 3.4.9 4.8-4.5-2.5-4.5 2.5.9-4.8-3.6-3.4 4.9-.7z"
      fill="var(--noel-gold-emboss)"
      stroke="var(--noel-sticker-gold-deep)"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <g fill="var(--noel-paper)" opacity="0.8">
      {TREE_GARLAND.map(dot => (
        <circle key={`${dot.cx}-${dot.cy}`} cx={dot.cx} cy={dot.cy} r={dot.r} />
      ))}
    </g>
  </StickerBase>
);

const BELL_BODY =
  'M0-8.6c3.5 0 6.2 2.7 6.2 7.2v1.2c0 4.7 1.2 8.8 3.2 12.6H-9.4' +
  'c2-3.8 3.2-7.9 3.2-12.6v-1.2c0-4.5 2.7-7.2 6.2-7.2z';

const BellBody = ({ transform }: { transform: string }) => (
  <g transform={transform}>
    <path
      d={BELL_BODY}
      fill="var(--noel-gold-emboss)"
      stroke="var(--noel-sticker-gold-deep)"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M-8.4 11.8h16.8"
      stroke="var(--noel-sticker-gold-deep)"
      strokeWidth="1"
      opacity="0.5"
    />
    <circle cx="0" cy="14.4" r="2" fill="var(--noel-sticker-gold-deep)" />
  </g>
);

const BellSticker = ({ className }: StickerArtProps) => (
  <StickerBase cutId="noel-cut-bell" className={className}>
    <BellBody transform="translate(23.4 31.6)" />
    <BellBody transform="translate(41.6 34.4) scale(0.86) rotate(7)" />
    <g
      fill="var(--noel-wax)"
      stroke="var(--noel-sticker-red-deep)"
      strokeWidth="1.1"
      strokeLinejoin="round"
    >
      <path d="M32.6 18.2c-2.6-3.4-8.6-3.8-9.6.2-.9 3.6 4.4 5.2 9.6.8z" />
      <path d="M32.6 18.2c2.6-3.4 8.6-3.8 9.6.2.9 3.6-4.4 5.2-9.6.8z" />
      <path d="M29.4 21l-4.6 6.4 4 .8 1.6-5.4z" />
      <path d="M35.8 21l4.6 6.4-4 .8-1.6-5.4z" />
    </g>
    <circle cx="32.6" cy="19.2" r="2.3" fill="var(--noel-sticker-red-deep)" />
  </StickerBase>
);

const snowTone = (tone?: StickerTone) =>
  tone === 'gold' ? 'var(--noel-sticker-gold-light)' : 'var(--noel-paper)';

// 雪花 A：六条主臂带端部斜枝，金棕描边、奶白填充，读起来是经典的枝状雪花
const SnowflakeA = ({ className, tone }: StickerArtProps) => {
  const fill = snowTone(tone);
  return (
    <StickerBase cutId="noel-cut-snow-a" className={className}>
      {[0, 60, 120, 180, 240, 300].map(angle => (
        <g key={angle} transform={`rotate(${angle} 32 32)`}>
          <path
            d="M32 9.6v44.8M32 14.6l-7 7M32 14.6l7 7"
            stroke="var(--noel-gold-emboss)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M32 9.6v44.8M32 14.6l-7 7M32 14.6l7 7"
            stroke={fill}
            strokeWidth="1"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      ))}
      <circle
        cx="32"
        cy="32"
        r="3"
        fill={fill}
        stroke="var(--noel-gold-emboss)"
        strokeWidth="1.5"
      />
    </StickerBase>
  );
};

// 雪花 B：六枚尖瓣，像压扁的星芒，适合小尺寸下也认得出
const SnowflakeB = ({ className, tone }: StickerArtProps) => (
  <StickerBase cutId="noel-cut-snow-b" className={className}>
    {[0, 60, 120, 180, 240, 300].map(angle => (
      <g key={angle} transform={`rotate(${angle} 32 32)`}>
        <path
          d="M32 5.6l4.4 18.6-4.4 6-4.4-6z"
          fill={snowTone(tone)}
          stroke="var(--noel-gold-emboss)"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </g>
    ))}
    <circle
      cx="32"
      cy="32"
      r="2.6"
      fill="var(--noel-gold-emboss)"
    />
  </StickerBase>
);

// 雪花 C：六条细臂带端点小球，做最轻的一层背景纹理
const SnowflakeC = ({ className, tone }: StickerArtProps) => {
  const fill = snowTone(tone);
  return (
    <StickerBase cutId="noel-cut-snow-c" className={className}>
      {[0, 60, 120, 180, 240, 300].map(angle => (
        <g key={angle} transform={`rotate(${angle} 32 32)`}>
          <path
            d="M32 32V8.4"
            stroke="var(--noel-gold-emboss)"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <path
            d="M32 32V8.4"
            stroke={fill}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="32" cy="7" r="2.6" fill={fill} stroke="var(--noel-gold-emboss)" strokeWidth="1.4" />
        </g>
      ))}
      <circle cx="32" cy="32" r="3.2" fill={fill} stroke="var(--noel-gold-emboss)" strokeWidth="1.4" />
    </StickerBase>
  );
};

const HatSticker = ({ className }: StickerArtProps) => (
  <StickerBase cutId="noel-cut-hat" className={className}>
    <path
      d="M25.4 13.4c5.6 10 14 22.2 20.4 31.2H16.4c3.6-10.6 6.2-20.4 9-31.2z"
      fill="var(--noel-wax)"
      stroke="var(--noel-sticker-red-deep)"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M21.6 33.6c6.4 3 14.2 3.2 21.8 1.2"
      stroke="var(--noel-sticker-red-deep)"
      strokeWidth="1.1"
      opacity="0.4"
      fill="none"
      strokeLinecap="round"
    />
    <rect
      x="10.4"
      y="41.6"
      width="43"
      height="9.8"
      rx="4.9"
      fill="var(--noel-paper)"
      stroke="var(--noel-paper-shade)"
      strokeWidth="1.6"
    />
    <circle
      cx="23"
      cy="12"
      r="5.2"
      fill="var(--noel-paper)"
      stroke="var(--noel-paper-shade)"
      strokeWidth="1.6"
    />
  </StickerBase>
);

const SockSticker = ({ className }: StickerArtProps) => (
  <StickerBase cutId="noel-cut-sock" className={className}>
    <path
      d="M31.6 6.2V3"
      stroke="var(--noel-gold-emboss)"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M25.4 9.6h13v23.2c0 3.4-1.4 5.8-4 8l-7.4 6c-3.5 2.8-8.6.3-9-3.9-.4-4.4 3.1-7.9 7.8-7.9h-.4z"
      fill="var(--noel-wax)"
      stroke="var(--noel-sticker-red-deep)"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M14.6 44.4c-.6-3.6 2.4-6.8 6.4-7.2"
      stroke="var(--noel-paper)"
      strokeWidth="3.6"
      strokeLinecap="round"
      fill="none"
    />
    <rect
      x="24"
      y="6.8"
      width="15.8"
      height="6.4"
      rx="3.2"
      fill="var(--noel-paper)"
      stroke="var(--noel-paper-shade)"
      strokeWidth="1.4"
    />
    {[17, 24, 31].map(y => (
      <path
        key={y}
        d={`M25.6 ${y}h12.6`}
        stroke="var(--noel-paper)"
        strokeWidth="2.2"
        opacity="0.72"
        strokeLinecap="round"
      />
    ))}
  </StickerBase>
);

const GingerbreadSticker = ({ className }: StickerArtProps) => (
  <StickerBase cutId="noel-cut-ginger" className={className}>
    <g
      fill="var(--noel-sticker-ginger)"
      stroke="var(--noel-sticker-ginger-deep)"
      strokeWidth="1.4"
      strokeLinejoin="round"
    >
      <rect
        x="9.6"
        y="24.6"
        width="13.4"
        height="6.4"
        rx="3.2"
        transform="rotate(-22 16.3 27.8)"
      />
      <rect
        x="41"
        y="24.6"
        width="13.4"
        height="6.4"
        rx="3.2"
        transform="rotate(22 47.7 27.8)"
      />
      <rect
        x="23.4"
        y="35.4"
        width="6.8"
        height="15.6"
        rx="3.4"
        transform="rotate(8 26.8 43.2)"
      />
      <rect
        x="33.8"
        y="35.4"
        width="6.8"
        height="15.6"
        rx="3.4"
        transform="rotate(-8 37.2 43.2)"
      />
      <rect x="25.4" y="21.8" width="13.2" height="15.2" rx="3.4" />
      <circle cx="32" cy="15.8" r="7.2" />
    </g>
    <g fill="var(--noel-paper)">
      <circle cx="29.2" cy="14.4" r="1.15" />
      <circle cx="34.8" cy="14.4" r="1.15" />
      <circle cx="32" cy="28.4" r="1.35" />
      <circle cx="32" cy="33" r="1.35" />
    </g>
    <path
      d="M28.6 18.4c1.6 1.8 5.2 1.8 6.8 0"
      stroke="var(--noel-paper)"
      strokeWidth="1.2"
      strokeLinecap="round"
      fill="none"
    />
    <path
      d="M12.4 29.6c2.4-1.8 4.6-3 6.8-3.8M51.6 29.6c-2.4-1.8-4.6-3-6.8-3.8"
      stroke="var(--noel-paper)"
      strokeWidth="1.1"
      strokeLinecap="round"
      opacity="0.8"
      fill="none"
    />
  </StickerBase>
);

const ReindeerSticker = ({ className }: StickerArtProps) => (
  <StickerBase cutId="noel-cut-reindeer" className={className}>
    <g
      fill="none"
      stroke="var(--noel-gold-emboss)"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M23.2 22.8C19.4 20 17.2 15.6 17.6 10.6c3.2.6 5.6 2.8 6.4 6" />
      <path d="M19.6 14.6l-5.8-2.8M22 10.4l-.4-6" />
      <path d="M40.8 22.8c3.8-2.8 6-7.2 5.6-12.2-3.2.6-5.6 2.8-6.4 6" />
      <path d="M44.4 14.6l5.8-2.8M42 10.4l.4-6" />
    </g>
    <ellipse
      cx="18.2"
      cy="28"
      rx="4.4"
      ry="2.6"
      transform="rotate(-26 18.2 28)"
      fill="var(--noel-sticker-ginger)"
      stroke="var(--noel-sticker-ginger-deep)"
      strokeWidth="1.2"
    />
    <ellipse
      cx="45.8"
      cy="28"
      rx="4.4"
      ry="2.6"
      transform="rotate(26 45.8 28)"
      fill="var(--noel-sticker-ginger)"
      stroke="var(--noel-sticker-ginger-deep)"
      strokeWidth="1.2"
    />
    <path
      d="M32 22.6c7 0 12.2 5.2 12.2 12 0 8.4-5.4 15.2-12.2 15.2s-12.2-6.8-12.2-15.2c0-6.8 5.2-12 12.2-12z"
      fill="var(--noel-sticker-ginger)"
      stroke="var(--noel-sticker-ginger-deep)"
      strokeWidth="1.4"
    />
    <ellipse
      cx="32"
      cy="42.6"
      rx="7.4"
      ry="5.4"
      fill="var(--noel-paper-shade)"
      stroke="var(--noel-sticker-ginger-deep)"
      strokeWidth="1.1"
    />
    <circle
      cx="32"
      cy="44"
      r="3.4"
      fill="var(--noel-wax)"
      stroke="var(--noel-sticker-red-deep)"
      strokeWidth="1.1"
    />
    <circle cx="27.2" cy="33.4" r="1.5" fill="var(--noel-sticker-ginger-deep)" />
    <circle cx="36.8" cy="33.4" r="1.5" fill="var(--noel-sticker-ginger-deep)" />
  </StickerBase>
);

const SantaSticker = ({ className }: StickerArtProps) => (
  <StickerBase cutId="noel-cut-santa" className={className}>
    <path
      d="M21 37.2c0 9.6 4.9 16.8 11 16.8s11-7.2 11-16.8c0-2.4-4.9-4-11-4s-11 1.6-11 4z"
      fill="var(--noel-paper)"
      stroke="var(--noel-paper-shade)"
      strokeWidth="1.6"
    />
    <circle
      cx="32"
      cy="34"
      r="9.2"
      fill="var(--noel-paper-shade)"
      stroke="var(--noel-paper-shade)"
      strokeWidth="1.4"
    />
    <path
      d="M21.6 27.4c0-8.6 4.6-14.6 10.4-14.6s10.2 5.8 10.8 14.6z"
      fill="var(--noel-wax)"
      stroke="var(--noel-sticker-red-deep)"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M41.8 13.6c3.6-2.2 6.8-.8 6.8 2 0 2.8-3 4.6-6.6 4.2z"
      fill="var(--noel-wax)"
      stroke="var(--noel-sticker-red-deep)"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <circle
      cx="47.4"
      cy="10.4"
      r="4.2"
      fill="var(--noel-paper)"
      stroke="var(--noel-paper-shade)"
      strokeWidth="1.5"
    />
    <rect
      x="19.6"
      y="24.2"
      width="25"
      height="6.6"
      rx="3.3"
      fill="var(--noel-paper)"
      stroke="var(--noel-paper-shade)"
      strokeWidth="1.5"
    />
    <circle cx="28.6" cy="32.4" r="1.25" fill="var(--noel-sticker-gold-deep)" />
    <circle cx="35.4" cy="32.4" r="1.25" fill="var(--noel-sticker-gold-deep)" />
    <circle cx="32" cy="35.6" r="2.5" fill="var(--noel-wax)" />
  </StickerBase>
);

const Star5Sticker = ({ className, tone }: StickerArtProps) => (
  <StickerBase cutId="noel-cut-star5" className={className}>
    <path
      d="M32 6.6l6.5 17.1 18.2.9-14.2 11.4 4.8 17.6L32 43.6 16.7 53.6l4.8-17.6L7.3 24.6l18.2-.9z"
      fill={tone === 'gold' ? 'var(--noel-sticker-gold-light)' : 'var(--noel-gold-emboss)'}
      stroke="var(--noel-sticker-gold-deep)"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </StickerBase>
);

const Star4Sticker = ({ className, tone }: StickerArtProps) => (
  <StickerBase cutId="noel-cut-star4" className={className}>
    <path
      d="M32 4c1.9 12.8 6.6 19.6 19.4 22.6C38.6 29.6 33.9 36.4 32 49.2 30.1 36.4 25.4 29.6 12.6 26.6 25.4 23.6 30.1 16.8 32 4z"
      fill={tone === 'gold' ? 'var(--noel-sticker-gold-light)' : 'var(--noel-gold-emboss)'}
      stroke="var(--noel-sticker-gold-deep)"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="26.6" r="2.2" fill="var(--noel-paper)" opacity="0.9" />
  </StickerBase>
);

const STICKER_ART: Record<
  StickerType,
  (props: StickerArtProps) => ReactElement
> = {
  tree: TreeSticker,
  bell: BellSticker,
  snowA: SnowflakeA,
  snowB: SnowflakeB,
  snowC: SnowflakeC,
  hat: HatSticker,
  sock: SockSticker,
  ginger: GingerbreadSticker,
  reindeer: ReindeerSticker,
  santa: SantaSticker,
  star5: Star5Sticker,
  star4: Star4Sticker,
};

const DESKTOP_OUTER: Placement[] = [
  {
    key: 'tree',
    type: 'tree',
    size: 52,
    rotate: 9,
    opacity: 0.9,
    style: { top: -18, right: -20 },
    delay: 0,
  },
  {
    key: 'snowA',
    type: 'snowA',
    size: 30,
    rotate: -13,
    opacity: 0.9,
    style: { top: -13, left: -13 },
    delay: 0.07,
  },
  {
    key: 'star5',
    type: 'star5',
    size: 20,
    rotate: 12,
    opacity: 0.9,
    style: { top: -11, right: '27%' },
    delay: 0.14,
  },
  {
    key: 'hat',
    type: 'hat',
    size: 42,
    rotate: -11,
    opacity: 0.9,
    style: { top: '17%', left: -19 },
    delay: 0.21,
  },
  {
    key: 'bell',
    type: 'bell',
    size: 38,
    rotate: 7,
    opacity: 0.9,
    style: { top: '38%', right: -19 },
    delay: 0.28,
  },
  {
    key: 'santa',
    type: 'santa',
    size: 38,
    rotate: -8,
    opacity: 0.9,
    style: { bottom: '17%', left: -17 },
    delay: 0.35,
  },
  {
    key: 'ginger',
    type: 'ginger',
    size: 44,
    rotate: 8,
    opacity: 0.9,
    style: { bottom: -26, right: '12%' },
    delay: 0.42,
  },
];

const DESKTOP_INNER: Placement[] = [
  {
    key: 'in-snow-tl',
    type: 'snowB',
    size: 26,
    rotate: -14,
    opacity: 0.86,
    style: { top: 6, left: 30 },
    delay: 0.04,
  },
  {
    key: 'in-ginger-tl',
    type: 'ginger',
    size: 32,
    rotate: -7,
    opacity: 0.84,
    style: { top: 13, left: 86 },
    delay: 0.11,
  },
  {
    key: 'in-tree-tr',
    type: 'tree',
    size: 34,
    rotate: 8,
    opacity: 0.84,
    style: { top: 1, right: 92 },
    delay: 0.18,
  },
  {
    key: 'in-bell-r',
    type: 'bell',
    size: 22,
    rotate: 7,
    opacity: 0.8,
    style: { top: 46, right: 6 },
    delay: 0.25,
  },
  {
    key: 'in-snow-l',
    type: 'snowC',
    size: 20,
    rotate: 10,
    opacity: 0.8,
    style: { top: 64, left: 5 },
    delay: 0.32,
  },
  {
    key: 'in-sock-bl',
    type: 'sock',
    size: 26,
    rotate: -10,
    opacity: 0.8,
    style: { bottom: 6, left: 3 },
    delay: 0.39,
  },
  {
    key: 'in-reindeer-br',
    type: 'reindeer',
    size: 30,
    rotate: -3,
    opacity: 0.82,
    style: { bottom: 2, right: 0 },
    delay: 0.46,
  },
  {
    key: 'in-star-b1',
    type: 'star5',
    size: 13,
    rotate: 12,
    opacity: 0.78,
    style: { bottom: 42, left: 6 },
    delay: 0.53,
  },
  {
    key: 'in-star-b2',
    type: 'star4',
    size: 13,
    rotate: -8,
    opacity: 0.82,
    style: { bottom: 44, right: 6 },
    delay: 0.6,
  },
];

const COMPACT_OUTER: Placement[] = [
  {
    key: 'c-tree',
    type: 'tree',
    size: 44,
    rotate: 8,
    opacity: 0.9,
    style: { top: -11, right: -8 },
    delay: 0,
  },
];

const COMPACT_INNER: Placement[] = [
  {
    key: 'ci-snow-tl',
    type: 'snowB',
    size: 18,
    rotate: -12,
    opacity: 0.86,
    style: { top: 4, left: 2 },
    delay: 0.04,
  },
  {
    key: 'ci-bell-r',
    type: 'bell',
    size: 16,
    rotate: 8,
    opacity: 0.8,
    style: { top: 40, right: 2 },
    delay: 0.12,
  },
  {
    key: 'ci-ginger-bl',
    type: 'ginger',
    size: 16,
    rotate: -8,
    opacity: 0.78,
    style: { bottom: 40, left: 1 },
    delay: 0.2,
  },
  {
    key: 'ci-star-b',
    type: 'star5',
    size: 14,
    rotate: 12,
    opacity: 0.82,
    style: { bottom: 40, right: 3 },
    delay: 0.28,
  },
];

const COMPACT_QUERY = '(max-width: 699px)';

const useCompactPaper = (): boolean => {
  const [compact, setCompact] = useState(
    () => window.matchMedia(COMPACT_QUERY).matches,
  );

  useEffect(() => {
    const query = window.matchMedia(COMPACT_QUERY);
    const onChange = (event: MediaQueryListEvent) => setCompact(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return compact;
};

const Sticker = ({ type, tone }: { type: StickerType; tone: StickerTone }) => {
  const Art = STICKER_ART[type];
  return <Art className="h-full w-full" tone={tone} />;
};

interface StickerLayerProps {
  layer: 'inner' | 'outer';
  revealed: boolean;
}

export const LetterStickerLayer = ({ layer, revealed }: StickerLayerProps) => {
  const compact = useCompactPaper();
  const reduced = useReducedMotion();

  const placements =
    layer === 'inner'
      ? compact
        ? COMPACT_INNER
        : DESKTOP_INNER
      : compact
        ? COMPACT_OUTER
        : DESKTOP_OUTER;
  const tone: StickerTone = layer === 'inner' ? 'gold' : 'cream';
  // 只有外侧一圈贴纸保留慢呼吸；内侧静态，减少同时运行的无限动画
  const breathe = layer === 'outer' && !reduced;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${
        layer === 'inner' ? 'z-[1]' : 'z-[3]'
      }`}
    >
      {placements.map((item, index) => (
        <motion.span
          key={item.key}
          className="absolute block"
          style={{
            ...item.style,
            width: item.size,
            height: item.size,
            willChange: 'transform, opacity',
          }}
          initial={
            reduced
              ? false
              : { opacity: 0, scale: 0.8, rotate: item.rotate }
          }
          animate={
            revealed
              ? { opacity: item.opacity, scale: 1, rotate: item.rotate }
              : { opacity: 0, scale: 0.8, rotate: item.rotate }
          }
          transition={{
            duration: 0.3,
            delay: revealed ? item.delay : 0,
            ease: [0.34, 1.4, 0.52, 1],
          }}
        >
          <motion.span
            className="block h-full w-full"
            style={breathe ? { willChange: 'transform' } : undefined}
            initial={false}
            animate={breathe ? { rotate: [-1.3, 1.3, -1.3] } : { rotate: 0 }}
            transition={
              breathe
                ? {
                    duration: 6.4 + (index % 4) * 0.9,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: item.delay + 1.2,
                  }
                : undefined
            }
          >
            <Sticker type={item.type} tone={tone} />
          </motion.span>
        </motion.span>
      ))}
    </div>
  );
};

import type { PortraitAttributes } from './portraits';

/**
 * Rendert ein prozedurales Katzen-Portrait aus einem Attribut-Vektor
 * (reines CSS/Emoji, keine Bild-Assets) — für die Discrimination-Übungen.
 */

const FUR_COLORS = ['#f0a94e', '#8b5e3c', '#6b6f76', '#ece3cf', '#c96b6b', '#7a9e7e'];
const EYE_COLORS = ['#2e7d32', '#1565c0', '#f9a825', '#6a1b9a', '#00838f', '#455a64'];
const PATTERN_MARKS = ['', '〜', '●', '◆', '❥'];
const ACCESSORY_EMOJI = ['', '🎀', '⭐', '🌸', '🕶️', '🎩'];

export interface PortraitProps {
  attrs: PortraitAttributes;
  size?: number;
  className?: string;
}

export default function Portrait({ attrs, size, className = '' }: PortraitProps) {
  const fur = FUR_COLORS[attrs.furColor % FUR_COLORS.length];
  const eye = EYE_COLORS[attrs.eyeColor % EYE_COLORS.length];
  const mark = PATTERN_MARKS[attrs.pattern % PATTERN_MARKS.length];
  const accessory = ACCESSORY_EMOJI[attrs.accessory % ACCESSORY_EMOJI.length];
  const resolvedSize = size ?? (className ? undefined : 96);

  return (
    <div
      className={`relative rounded-full border-2 border-white shadow-sm ${className}`}
      style={{
        ...(resolvedSize !== undefined ? { width: resolvedSize, height: resolvedSize } : {}),
        backgroundColor: fur,
        containerType: 'inline-size',
      }}
    >
      <div
        className="absolute rotate-45"
        style={{ top: '-8%', left: '12%', width: '22%', height: '22%', backgroundColor: fur }}
      />
      <div
        className="absolute rotate-45"
        style={{ top: '-8%', right: '12%', width: '22%', height: '22%', backgroundColor: fur }}
      />
      <div
        className="absolute flex items-center justify-center gap-[10%]"
        style={{ top: '38%', left: 0, right: 0 }}
      >
        <div className="rounded-full w-[13%] aspect-square" style={{ backgroundColor: eye }} />
        <div className="rounded-full w-[13%] aspect-square" style={{ backgroundColor: eye }} />
      </div>
      {mark && (
        <div
          className="absolute flex items-center justify-center text-slate-700/70"
          style={{ top: '60%', left: 0, right: 0, fontSize: '16cqw' }}
        >
          {mark}
        </div>
      )}
      {accessory && (
        <span className="absolute -top-[10%] left-1/2 -translate-x-1/2" style={{ fontSize: '32cqw' }}>
          {accessory}
        </span>
      )}
    </div>
  );
}

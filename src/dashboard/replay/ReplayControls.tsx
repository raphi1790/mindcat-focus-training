import type { ReactNode } from 'react';
import { REPLAY_SPEEDS, type ReplaySpeed } from './types';

interface ReplayControlsProps {
  playing: boolean;
  speed: ReplaySpeed;
  currentIndex: number;
  totalCount: number;
  itemLabel?: string;
  onTogglePlay: () => void;
  onSpeedChange: (speed: ReplaySpeed) => void;
  onPrev: () => void;
  onNext: () => void;
  onScrub: (index: number) => void;
  extraActions?: ReactNode;
}

export default function ReplayControls({
  playing,
  speed,
  currentIndex,
  totalCount,
  itemLabel = 'Trial',
  onTogglePlay,
  onSpeedChange,
  onPrev,
  onNext,
  onScrub,
  extraActions,
}: ReplayControlsProps) {
  const safeTotal = Math.max(0, totalCount);
  const disabled = safeTotal === 0;

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={disabled || currentIndex <= 0}
            onClick={onPrev}
            aria-label={`Vorheriger ${itemLabel}`}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            ◀ Zurück
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onTogglePlay}
            aria-label={playing ? 'Pause' : 'Abspielen'}
            className="px-3.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed min-w-24"
          >
            {playing ? '⏸ Pause' : '▶ Play'}
          </button>
          <button
            type="button"
            disabled={disabled || currentIndex >= safeTotal - 1}
            onClick={onNext}
            aria-label={`Nächster ${itemLabel}`}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Weiter ▶
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
            {REPLAY_SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={speed === s}
                onClick={() => onSpeedChange(s)}
                className={`px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  speed === s
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {s}×
              </button>
            ))}
          </div>
          {extraActions}
        </div>
      </div>

      {safeTotal > 0 && (
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-slate-600 tabular-nums shrink-0">
            {itemLabel} {currentIndex + 1} / {safeTotal}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, safeTotal - 1)}
            value={Math.min(currentIndex, Math.max(0, safeTotal - 1))}
            onChange={(e) => onScrub(Number(e.target.value))}
            aria-label={`${itemLabel}-Scrubber`}
            className="w-full accent-purple-600 cursor-pointer"
          />
        </div>
      )}
    </div>
  );
}

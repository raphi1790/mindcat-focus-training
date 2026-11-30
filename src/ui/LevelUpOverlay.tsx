import ParticleBurst from './ParticleBurst';

/**
 * Level-Up-Feier (Plan §6.3 „Level-Up-Belohnungen"): kompaktes, nicht-
 * verdeckendes Top-Banner (pointer-events-none) oberhalb der zentralen
 * Stimulus-/Arena-Fläche — verdeckt weder Farmer/Discrimination-Stimuli noch
 * die ArenaWorld und blockiert weder Eingabe noch Trial-Ablauf.
 */
export interface LevelUpOverlayProps {
  level: number;
  visible: boolean;
}

export default function LevelUpOverlay({ level, visible }: LevelUpOverlayProps) {
  if (!visible) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-16 sm:top-20 z-[60] flex justify-center px-4"
    >
      <div className="relative animate-pop bg-white/90 backdrop-blur-sm rounded-full px-6 py-2.5 shadow-lg border-2 border-amber-300 flex items-center gap-3">
        <ParticleBurst className="absolute inset-0" count={10} radius={90} />
        <span className="text-2xl" aria-hidden="true">
          🎉
        </span>
        <span className="text-xl font-extrabold text-amber-500 whitespace-nowrap">
          Level {level}!
        </span>
        <span className="text-sm text-slate-500 font-semibold whitespace-nowrap">Weiter so!</span>
      </div>
    </div>
  );
}

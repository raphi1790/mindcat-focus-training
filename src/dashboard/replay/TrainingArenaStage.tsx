import type { ExerciseId, PathPoint } from '../../data/schema';
import {
  CAT_SHORE_Y,
  INVISIBLE_VISIBLE_PROGRESS_LIMIT,
  SHORE_TOP_Y,
  duckPositionAt,
  isDuckVisibleInPond,
} from '../../training/exercises/anticipation/anticipationEngine';
import { UMBRELLA_SIZE } from '../../training/exercises/chase/collision';
import { getMazeArenaLayout } from '../../training/exercises/maze/maps';
import { getSideLayout } from '../../training/exercises/side/maps';
import { reconstructAnticipationTrajectory, reconstructChaseSpawn } from './reconstructStimulus';
import {
  interpolatePointPath,
  interpolateScalarPath,
  type NormalizedTrialEvent,
} from './types';

interface TrainingArenaStageProps {
  exerciseId: ExerciseId;
  exerciseSeed: string;
  event: NormalizedTrialEvent;
  progress: number;
}

function pointsToSvg(points: readonly PathPoint[]): string {
  return points.map(([x, y]) => `${x},${y}`).join(' ');
}

function ResultChip({ result }: { result: NormalizedTrialEvent['result'] }) {
  if (result === 'correct') {
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
        ✓ Korrekt
      </span>
    );
  }
  if (result === 'missed') {
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
        ⏱ Timeout
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800">
      ✗ Fehler
    </span>
  );
}

function SideArenaBody({ level }: { level: number }) {
  const layout = getSideLayout(level);
  return (
    <>
      {layout.mud.map((r, i) => (
        <div
          key={`mud-${i}`}
          className="absolute bg-[#8b5a2b]/85"
          style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.width}%`, height: `${r.height}%` }}
        />
      ))}
      {layout.puddles.map((r, i) => (
        <div
          key={`puddle-${i}`}
          className="absolute rounded-xl bg-[#7a4a1f]/90 border border-[#5c3514]/50 flex items-center justify-center text-xs"
          style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.width}%`, height: `${r.height}%` }}
        >
          💧
        </div>
      ))}
      {layout.grass.map((r, i) => (
        <div
          key={`grass-${i}`}
          className="absolute bg-emerald-500/85 flex items-center justify-center text-sm"
          style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.width}%`, height: `${r.height}%` }}
        >
          🌿
        </div>
      ))}
    </>
  );
}

function MazeArenaBody({ level, bumps }: { level: number; bumps: NormalizedTrialEvent['wallBumps'] }) {
  const layout = getMazeArenaLayout(level);
  return (
    <>
      {layout.walls.map((w, i) => (
        <div
          key={i}
          className="absolute bg-[#8b5a2b] border border-amber-950/20"
          style={{ left: `${w.x}%`, top: `${w.y}%`, width: `${w.width}%`, height: `${w.height}%` }}
        />
      ))}
      <div
        className="absolute flex items-center justify-center rounded-md bg-emerald-500 text-sm"
        style={{
          left: `${layout.goalPos.x}%`,
          top: `${layout.goalPos.y}%`,
          width: `${layout.tileSize}%`,
          height: `${layout.tileSize}%`,
          transform: 'translate(-50%, -50%)',
        }}
      >
        🌿
      </div>
      {bumps.map((b, i) => (
        <span
          key={i}
          title={`Wand-Kontakt (${b.x}%, ${b.y}%)`}
          data-testid="replay-wall-bump"
          className="absolute w-3.5 h-3.5 rounded-full bg-red-500 border-2 border-white shadow -translate-x-1/2 -translate-y-1/2 z-20"
          style={{ left: `${b.x}%`, top: `${b.y}%` }}
        />
      ))}
    </>
  );
}

export default function TrainingArenaStage({
  exerciseId,
  exerciseSeed,
  event,
  progress,
}: TrainingArenaStageProps) {
  const isAnticipation =
    exerciseId === 'anticipation-visible' || exerciseId === 'anticipation-invisible';
  const isVisible = exerciseId === 'anticipation-visible';

  const chaseSpawn =
    exerciseId === 'chase'
      ? reconstructChaseSpawn(exerciseSeed, event.trialIndex, event.level)
      : null;

  const catPoint: PathPoint = isAnticipation
    ? [
        event.catXPath
          ? interpolateScalarPath(event.catXPath, progress)
          : typeof event.raw.catX === 'number'
            ? event.raw.catX
            : 50,
        CAT_SHORE_Y,
      ]
    : event.catPath
      ? interpolatePointPath(event.catPath, progress)
      : typeof event.raw.x === 'number' && typeof event.raw.y === 'number'
        ? [event.raw.x, event.raw.y]
        : [50, 50];

  const targetPoint: PathPoint | null =
    exerciseId === 'chase'
      ? event.targetPath
        ? interpolatePointPath(event.targetPath, progress)
        : chaseSpawn
          ? [chaseSpawn.target.x, chaseSpawn.target.y]
          : null
      : null;

  const initCatX = typeof event.raw.initCatX === 'number' ? event.raw.initCatX : 50;
  const duckTrajectory = isAnticipation
    ? reconstructAnticipationTrajectory(exerciseSeed, event.trialIndex, initCatX)
    : null;
  const duckPos = duckTrajectory ? duckPositionAt(duckTrajectory, Math.min(1, progress / 0.85)) : null;
  const duckPhase = progress >= 0.85 ? 'catchable' : 'approaching';
  const duckVisible = isAnticipation
    ? isDuckVisibleInPond(isVisible ? 'visible' : 'invisible', duckPhase, Math.min(1, progress / 0.85))
    : false;

  const arenaBg = isAnticipation ? 'bg-amber-100' : 'bg-slate-200';
  const hasPath = Boolean(event.catPath || event.catXPath || event.targetPath);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-slate-800">Level {event.level}</span>
          <ResultChip result={event.result} />
          {event.levelUpAfter && (
            <span className="px-2 py-0.5 rounded-full font-bold bg-purple-100 text-purple-800">
              ⭐ Level Up!
            </span>
          )}
          {event.wallBumps.length > 0 && (
            <span className="px-2 py-0.5 rounded-full font-semibold bg-rose-100 text-rose-700">
              {event.wallBumps.length}× Wandkontakt
            </span>
          )}
        </div>
        <span className="tabular-nums text-slate-500">
          {event.durationMs ? `${(event.durationMs / 1000).toFixed(2)} s` : '—'}
          {!hasPath && ' · (kein Pfad gespeichert)'}
        </span>
      </div>

      <div
        data-testid="training-arena-stage"
        className={`relative w-full max-w-md mx-auto aspect-square rounded-2xl border-2 border-slate-300 overflow-hidden shadow-inner ${arenaBg}`}
      >
        {exerciseId === 'side' && <SideArenaBody level={event.level} />}
        {exerciseId === 'maze' && <MazeArenaBody level={event.level} bumps={event.wallBumps} />}

        {isAnticipation && (
          <>
            <div
              className="absolute inset-x-0 top-0 bg-gradient-to-b from-sky-200 via-sky-300 to-cyan-400"
              style={{ height: `${SHORE_TOP_Y}%` }}
            />
            {!isVisible && (
              <div
                className="absolute inset-x-0 bg-emerald-600/35 border-y border-emerald-400/50"
                style={{
                  top: `${INVISIBLE_VISIBLE_PROGRESS_LIMIT * 100}%`,
                  bottom: `${100 - SHORE_TOP_Y}%`,
                }}
              />
            )}
          </>
        )}

        {/* Aufgezeichnete Trajektorien als SVG-Overlay */}
        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none z-10">
          {event.catPath && event.catPath.length > 1 && (
            <polyline
              points={pointsToSvg(event.catPath)}
              fill="none"
              stroke="#7c3aed"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.65"
              strokeDasharray="2.5 1.5"
            />
          )}
          {event.targetPath && event.targetPath.length > 1 && (
            <polyline
              points={pointsToSvg(event.targetPath)}
              fill="none"
              stroke="#0284c7"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.6"
              strokeDasharray="2 2"
            />
          )}
          {duckTrajectory && (
            <line
              x1={duckTrajectory.start.x}
              y1={duckTrajectory.start.y}
              x2={duckTrajectory.target.x}
              y2={duckTrajectory.target.y}
              stroke="#0369a1"
              strokeWidth="1"
              strokeOpacity="0.45"
              strokeDasharray="2 2"
            />
          )}
        </svg>

        {duckPos && duckTrajectory && (
          <div
            className="absolute w-5 h-5 rounded-full border-2 border-emerald-600/70 bg-emerald-300/30 -translate-x-1/2 -translate-y-1/2 z-10"
            style={{ left: `${duckTrajectory.target.x}%`, top: `${duckTrajectory.target.y}%` }}
            title="Zielpunkt am Ufer"
          />
        )}

        {duckPos && (duckVisible || !isVisible) && (
          <span
            className={`absolute text-2xl -translate-x-1/2 -translate-y-1/2 z-20 ${
              duckVisible ? '' : 'opacity-30'
            }`}
            style={{ left: `${duckPos.x}%`, top: `${duckPos.y}%` }}
          >
            🦆
          </span>
        )}

        {targetPoint && (
          <span
            className="absolute flex items-center justify-center text-2xl -translate-x-1/2 -translate-y-1/2 z-20"
            style={{
              left: `${targetPoint[0]}%`,
              top: `${targetPoint[1]}%`,
              width: `${UMBRELLA_SIZE}%`,
              height: `${UMBRELLA_SIZE}%`,
            }}
          >
            🌂
          </span>
        )}

        <span
          data-testid="replay-cat-marker"
          className="absolute text-2xl leading-none -translate-x-1/2 -translate-y-1/2 z-30 drop-shadow"
          style={{ left: `${catPoint[0]}%`, top: `${catPoint[1]}%` }}
        >
          🐱
        </span>
      </div>

      {isAnticipation && !isVisible && (
        <p className="text-center text-xs text-slate-500">
          Halbtransparente Ente markiert die verdeckte Bahn unter der Teich-Abdeckung.
        </p>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import Fish from '../../assessment/ant/Fish';
import type { Assessment, Trial } from '../../data/schema';
import ReplayControls from './ReplayControls';
import { formatDisplayDate } from './types';
import { useReplayPlayback } from './useReplayPlayback';

type AssessmentFilter = 'all' | 'incongruent' | 'errors';
type ReplayPhase = 'fixation' | 'cue' | 'postcue' | 'target' | 'response';

const PHASE_LABELS: Record<ReplayPhase, string> = {
  fixation: 'Fixation (+)',
  cue: 'Cue',
  postcue: 'Post-Cue (+)',
  target: 'Zielreiz (5 Fische)',
  response: 'Antwort & Bewertung',
};

const PHASE_ORDER: readonly ReplayPhase[] = ['fixation', 'cue', 'postcue', 'target', 'response'];

function phaseLabelForAssessment(a: Assessment): string {
  const base =
    a.phase === 'baseline'
      ? 'Baseline — Tag 0'
      : a.phase === 'post'
        ? 'Post-Test — nach Tag 5'
        : 'Zwischentest (Interim)';
  const dateStr = formatDisplayDate(a.simulatedDayDate, a.timestamp);
  return `${base} (${dateStr})${a.quality.excluded ? ' [ausgeschlossen]' : ''}`;
}

function resolvePhase(trial: Trial, config: Assessment['config'], progress: number): ReplayPhase {
  const tFix = trial.fixationMs;
  const tCue = config.timings.cueMs;
  const tPostCue = config.timings.postCueFixationMs;
  const tTarget = trial.rt ?? config.timings.targetMaxMs;
  const tResp = 600;
  const total = tFix + tCue + tPostCue + tTarget + tResp;
  const ms = progress * total;

  if (ms < tFix) return 'fixation';
  if (ms < tFix + tCue) return 'cue';
  if (ms < tFix + tCue + tPostCue) return 'postcue';
  if (ms < tFix + tCue + tPostCue + tTarget) return 'target';
  return 'response';
}

function outcomeBadge(trial: Trial): { text: string; className: string } {
  if (trial.responseDir === null || trial.correct === null || trial.rt === null) {
    return { text: '⏱ Timeout', className: 'bg-amber-100 text-amber-800' };
  }
  if (trial.rt < 200) {
    return {
      text: `⚡ Antizipatorisch (< 200 ms) · ${trial.correct ? 'Korrekt' : 'Fehler'}`,
      className: 'bg-fuchsia-100 text-fuchsia-800',
    };
  }
  if (trial.correct) {
    return { text: '✓ Korrekt', className: 'bg-emerald-100 text-emerald-800' };
  }
  return { text: '✗ Fehler', className: 'bg-red-100 text-red-800' };
}

function FishRowPreview({ trial, showResult }: { trial: Trial; showResult: boolean }) {
  const flankerDir =
    trial.flanker === 'incongruent' ? (trial.targetDir === 'L' ? 'R' : 'L') : trial.targetDir;
  const centerStatus = showResult
    ? trial.correct === true
      ? 'success'
      : 'error'
    : 'neutral';

  if (trial.flanker === 'neutral') {
    return (
      <div className="flex items-center justify-center gap-1" data-testid="ant-replay-fish-row">
        <div className="w-12 sm:w-16" />
        <div className="w-12 sm:w-16" />
        <Fish direction={trial.targetDir} status={centerStatus} className="w-12 h-8 sm:w-16 sm:h-10" />
        <div className="w-12 sm:w-16" />
        <div className="w-12 sm:w-16" />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center gap-1" data-testid="ant-replay-fish-row">
      <Fish direction={flankerDir} className="w-12 h-8 sm:w-16 sm:h-10" />
      <Fish direction={flankerDir} className="w-12 h-8 sm:w-16 sm:h-10" />
      <Fish direction={trial.targetDir} status={centerStatus} className="w-12 h-8 sm:w-16 sm:h-10" />
      <Fish direction={flankerDir} className="w-12 h-8 sm:w-16 sm:h-10" />
      <Fish direction={flankerDir} className="w-12 h-8 sm:w-16 sm:h-10" />
    </div>
  );
}

interface AssessmentReplayPlayerProps {
  assessments: Assessment[];
}

export default function AssessmentReplayPlayer({ assessments }: AssessmentReplayPlayerProps) {
  const [selectedId, setSelectedId] = useState<string>(assessments[0]?.id ?? '');
  const [filter, setFilter] = useState<AssessmentFilter>('all');
  const [trialPos, setTrialPos] = useState(0);

  const activeAssessment =
    assessments.find((a) => a.id === selectedId) ?? assessments[0];

  const filteredTrials = useMemo(() => {
    if (!activeAssessment) return [];
    if (filter === 'incongruent') {
      return activeAssessment.rawTrials.filter((t) => t.flanker === 'incongruent');
    }
    if (filter === 'errors') {
      return activeAssessment.rawTrials.filter((t) => t.correct !== true);
    }
    return activeAssessment.rawTrials;
  }, [activeAssessment, filter]);

  const safePos = Math.min(trialPos, Math.max(0, filteredTrials.length - 1));
  const trial = filteredTrials[safePos];

  const totalTrialMs =
    activeAssessment && trial
      ? trial.fixationMs +
        activeAssessment.config.timings.cueMs +
        activeAssessment.config.timings.postCueFixationMs +
        (trial.rt ?? activeAssessment.config.timings.targetMaxMs) +
        600
      : 2000;

  const playback = useReplayPlayback({
    durationMs: totalTrialMs,
    resetKey: `${activeAssessment?.id ?? ''}-${filter}-${safePos}`,
    onEnded:
      safePos < filteredTrials.length - 1
        ? () => setTrialPos((p) => Math.min(filteredTrials.length - 1, p + 1))
        : undefined,
  });

  if (!activeAssessment) {
    return (
      <p className="text-sm text-slate-400">
        Noch keine Einschätzungstests (Child ANT) für ein Replay vorhanden.
      </p>
    );
  }

  // Bei Pause auf progress=0 direkt den Zielreiz+Antwort oder gewählte Phase zeigen
  const phase: ReplayPhase = trial
    ? playback.playing || playback.progress > 0
      ? resolvePhase(trial, activeAssessment.config, playback.progress)
      : 'response'
    : 'fixation';

  const badge = trial ? outcomeBadge(trial) : null;
  const showCueTop =
    trial && phase === 'cue' && (trial.cue === 'double' || (trial.cue === 'spatial' && trial.position === 'top'));
  const showCueBottom =
    trial && phase === 'cue' && (trial.cue === 'double' || (trial.cue === 'spatial' && trial.position === 'bottom'));
  const showFish = trial && (phase === 'target' || phase === 'response');

  const handleFilterChange = (next: AssessmentFilter) => {
    setFilter(next);
    setTrialPos(0);
    playback.setPlaying(false);
  };

  const handlePhaseClick = (p: ReplayPhase) => {
    if (!trial) return;
    const tFix = trial.fixationMs;
    const tCue = activeAssessment.config.timings.cueMs;
    const tPost = activeAssessment.config.timings.postCueFixationMs;
    const tTarget = trial.rt ?? activeAssessment.config.timings.targetMaxMs;
    const total = tFix + tCue + tPost + tTarget + 600;
    const offsets: Record<ReplayPhase, number> = {
      fixation: tFix * 0.5,
      cue: tFix + tCue * 0.5,
      postcue: tFix + tCue + tPost * 0.5,
      target: tFix + tCue + tPost + tTarget * 0.5,
      response: total,
    };
    playback.setPlaying(false);
    playback.seek(offsets[p] / total);
  };

  const counts = {
    all: activeAssessment.rawTrials.length,
    incongruent: activeAssessment.rawTrials.filter((t) => t.flanker === 'incongruent').length,
    errors: activeAssessment.rawTrials.filter((t) => t.correct !== true).length,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="text-xs font-semibold text-slate-600 flex flex-col gap-1">
          Testlauf auswählen
          <select
            aria-label="Testlauf auswählen"
            value={activeAssessment.id}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setTrialPos(0);
              playback.setPlaying(false);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
          >
            {assessments.map((a) => (
              <option key={a.id} value={a.id}>
                {phaseLabelForAssessment(a)}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Trial-Filter">
          {(
            [
              ['all', `Alle (${counts.all})`],
              ['incongruent', `Nur Inkongruent (${counts.incongruent})`],
              ['errors', `Nur Fehler (${counts.errors})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => handleFilterChange(key)}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                filter === key
                  ? 'bg-purple-600 border-purple-600 text-white'
                  : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeAssessment.quality.excluded && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
          ⚠️ Dieser Testlauf ist <strong>ausgeschlossen</strong> ({activeAssessment.quality.reason ?? 'Fehlerrate > 40 %'}).
        </div>
      )}

      {!trial ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
          {activeAssessment.rawTrials.length === 0
            ? 'Für diesen Testlauf wurden keine einzelnen Trials (rawTrials) gespeichert.'
            : 'Keine Trials entsprechen dem gewählten Filter.'}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-slate-800">
                Block {trial.block} · Trial #{trial.index + 1}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                Cue: {trial.cue}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                Flanker: {trial.flanker}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                Fix: {Math.round(trial.fixationMs)} ms
              </span>
              {badge && <span className={`px-2 py-0.5 rounded-full font-bold ${badge.className}`}>{badge.text}</span>}
            </div>
            <span className="tabular-nums text-slate-700 font-semibold">
              {trial.rt !== null ? `RT: ${Math.round(trial.rt)} ms` : 'RT: —'}
            </span>
          </div>

          <div
            data-testid="ant-replay-stage"
            className="relative w-full h-64 rounded-2xl border-2 border-sky-200 bg-sky-50 flex flex-col items-center justify-between py-4 px-2 select-none overflow-hidden"
          >
            <div className="h-16 flex items-center justify-center">
              {showCueTop && <span className="text-4xl">⭐</span>}
              {showFish && trial.position === 'top' && (
                <FishRowPreview trial={trial} showResult={phase === 'response'} />
              )}
            </div>

            <div className="h-10 flex items-center justify-center">
              {phase === 'cue' && trial.cue === 'central' ? (
                <span className="text-4xl">⭐</span>
              ) : (
                <span className="text-4xl font-light text-slate-800">+</span>
              )}
            </div>

            <div className="h-16 flex items-center justify-center">
              {showCueBottom && <span className="text-4xl">⭐</span>}
              {showFish && trial.position === 'bottom' && (
                <FishRowPreview trial={trial} showResult={phase === 'response'} />
              )}
            </div>

            <div className="absolute top-2.5 left-3 text-[11px] font-semibold text-slate-500 bg-white/80 px-2 py-0.5 rounded">
              Phase: {PHASE_LABELS[phase]}
            </div>

            {phase === 'response' && (
              <div className="absolute bottom-2.5 right-3 text-xs font-bold bg-white/95 border border-slate-200 px-2.5 py-1 rounded-lg shadow-xs text-slate-700">
                Antwort:{' '}
                {trial.responseDir === 'L'
                  ? '← Links'
                  : trial.responseDir === 'R'
                    ? '→ Rechts'
                    : '⏱ Keine (Timeout)'}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 justify-center">
            {PHASE_ORDER.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handlePhaseClick(p)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                  phase === p
                    ? 'bg-sky-600 border-sky-600 text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {PHASE_LABELS[p]}
              </button>
            ))}
          </div>

          <ReplayControls
            playing={playback.playing}
            speed={playback.speed}
            currentIndex={safePos}
            totalCount={filteredTrials.length}
            onTogglePlay={playback.togglePlay}
            onSpeedChange={playback.setSpeed}
            onPrev={() => setTrialPos((p) => Math.max(0, p - 1))}
            onNext={() => setTrialPos((p) => Math.min(filteredTrials.length - 1, p + 1))}
            onScrub={setTrialPos}
          />
        </>
      )}
    </div>
  );
}

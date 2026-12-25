import { useState } from 'react';
import type { Assessment, TrainingSession } from '../../data/schema';
import AssessmentReplayPlayer from './AssessmentReplayPlayer';
import TrainingReplayPlayer from './TrainingReplayPlayer';

type ReplayMode = 'assessment' | 'training';

interface ReplaySectionProps {
  assessments: Assessment[];
  sessions: TrainingSession[];
}

export default function ReplaySection({ assessments, sessions }: ReplaySectionProps) {
  const defaultMode: ReplayMode = assessments.length > 0 ? 'assessment' : 'training';
  const [mode, setMode] = useState<ReplayMode>(defaultMode);

  return (
    <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-700">
            🎬 Replay: Einschätzungstests &amp; 5-Tage-Training
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Phasengetreue Wiedergabe der Child-ANT-Trials sowie aller Trainingstage (Arena-Pfade &amp;
            deterministische Rekonstruktion).
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            aria-pressed={mode === 'assessment'}
            onClick={() => setMode('assessment')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              mode === 'assessment'
                ? 'bg-white text-purple-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            Einschätzungstest (Child ANT)
          </button>
          <button
            type="button"
            aria-pressed={mode === 'training'}
            onClick={() => setMode('training')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              mode === 'training'
                ? 'bg-white text-purple-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            5-Tage-Training
          </button>
        </div>
      </div>

      {mode === 'assessment' ? (
        <AssessmentReplayPlayer assessments={assessments} />
      ) : (
        <TrainingReplayPlayer sessions={sessions} />
      )}
    </section>
  );
}

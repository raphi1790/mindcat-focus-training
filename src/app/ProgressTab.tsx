import { lazy, Suspense } from 'react';
import { nextStepLabel } from '../children/progressLabel';
import type { ChildProgress } from '../data/progress';
import type { Child } from '../data/schema';

const ChildDashboard = lazy(() => import('../dashboard/ChildDashboard'));

interface ProgressTabProps {
  uid: string;
  child: Child;
  childProgress?: ChildProgress;
  onReset: () => void;
}

export default function ProgressTab({
  uid,
  child,
  childProgress,
  onReset,
}: ProgressTabProps) {
  const isControl = child.studyGroup === 'control';

  return (
    <div className="space-y-6">
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-100">
        {!childProgress ? (
          <p className="text-slate-400">Lade Fortschritt…</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div className="p-4 rounded-xl bg-slate-50">
              <div className="text-xs uppercase text-slate-400 font-bold mb-1">Eingangstest</div>
              <div className="text-lg font-bold text-slate-700">
                {childProgress.baselineDone ? 'Erledigt' : 'Offen'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50">
              <div className="text-xs uppercase text-slate-400 font-bold mb-1">Trainingstage</div>
              <div className="text-lg font-bold text-slate-700">
                {isControl ? 'Kontrollgruppe' : `${childProgress.completedDays} / 5`}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50">
              <div className="text-xs uppercase text-slate-400 font-bold mb-1">Abschlusstest</div>
              <div className="text-lg font-bold text-slate-700">
                {childProgress.postDone ? 'Erledigt' : 'Offen'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50">
              <div className="text-xs uppercase text-slate-400 font-bold mb-1">Nächster Schritt</div>
              <div className="text-lg font-bold text-purple-700">
                {nextStepLabel(childProgress)}
              </div>
            </div>
          </div>
        )}
      </div>

      <Suspense fallback={<p className="text-slate-400">Auswertung wird geladen…</p>}>
        <ChildDashboard uid={uid} child={child} onReset={onReset} />
      </Suspense>
    </div>
  );
}

import { useMemo } from 'react';
import { isStudyMode, type ChildProgress } from '../data/progress';
import type { Child, ExerciseId } from '../data/schema';
import { useConfirmInput } from '../platform/input';
import {
  CHILD_ANT_CATALOG_ENTRY,
  EXERCISE_CATALOG,
  NETWORK_META,
} from '../training/catalog';
import { buildTrainingPlan } from '../training/scheduler';

interface TrainingPlanTabProps {
  child: Child;
  childProgress?: ChildProgress;
  exerciseSet: readonly ExerciseId[];
  confirmEnabled?: boolean;
  onStartSession: () => void;
}

function startButtonLabel(progress?: ChildProgress): string {
  if (!progress) return 'Lade Fortschritt…';
  if (progress.blockedUntilNextCalendarDay) return 'Für heute geschafft — morgen weiter';
  switch (progress.nextStep) {
    case 'baseline':
      return 'Eingangstest starten';
    case 'training':
      return `Trainingstag ${progress.nextSessionDay} von 5 starten`;
    case 'post':
      return 'Abschlusstest starten';
    case 'done':
      return 'Programm abgeschlossen';
  }
}

export default function TrainingPlanTab({
  child,
  childProgress,
  exerciseSet,
  confirmEnabled = true,
  onStartSession,
}: TrainingPlanTabProps) {
  const isControl = child.studyGroup === 'control';
  const studyMode = isStudyMode(child.studyGroup);
  const blockedToday = childProgress?.blockedUntilNextCalendarDay ?? false;
  const startDisabled =
    !childProgress ||
    childProgress.nextStep === 'done' ||
    blockedToday ||
    (isControl && childProgress.nextStep === 'training');

  const trainingPlan = useMemo(() => buildTrainingPlan(child.ageGroup), [child.ageGroup]);
  const nextStep = childProgress?.nextStep;
  const nextDay = childProgress?.nextSessionDay ?? 1;
  const upcomingExercises = nextStep === 'training' ? (trainingPlan[nextDay - 1] ?? []) : [];

  useConfirmInput(onStartSession, {
    enabled: !startDisabled && confirmEnabled,
    ignoreWhenDialogOpen: true,
    requireReleaseOnEnable: true,
    ignoreInteractiveElements: true,
  });

  const modeBadge =
    child.studyGroup === 'trained'
      ? 'Studie — Trainingsgruppe'
      : child.studyGroup === 'control'
        ? 'Studie — Kontrollgruppe'
        : 'Freier Modus (ohne Studienprotokoll)';

  return (
    <div className="space-y-8">
      <div className="bg-gradient-to-br from-purple-500 to-indigo-600 p-8 rounded-3xl shadow-lg text-white">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="text-6xl">{isControl ? '🧪' : '🗓️'}</div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold tracking-wide ${
              studyMode ? 'bg-white/20 text-white' : 'bg-amber-300/25 text-amber-100'
            }`}
          >
            {modeBadge}
          </span>
        </div>

        <h3 className="text-3xl font-bold mb-4">
          {isControl ? 'Kontrollgruppen-Protokoll (Rueda 2005)' : 'Das Rueda (2005) Protokoll'}
        </h3>

        <p className="text-purple-100 mb-6 text-lg max-w-2xl">
          {isControl
            ? `Für ${child.displayName} gilt der Kontrollgruppen-Ablauf: Eingangstest (Baseline-ANT) → Kontrollphase ohne Aufmerksamkeitstraining → Abschlusstest (Post-ANT). Trainingstage sind in der Kontrollgruppe gesperrt.`
            : `Eingangstest (Baseline-ANT) vor Tag 1, fünf Trainingstage, Abschlusstest (Post-ANT) nach Tag 5. Die App bestimmt automatisch den nächsten Schritt für ${child.displayName}.`}
        </p>

        {blockedToday && (
          <div
            role="status"
            className="mb-6 bg-white/15 border border-white/30 rounded-2xl px-5 py-4 text-sm text-white max-w-2xl"
          >
            <p className="font-bold text-base">Für heute geschafft — weiter geht es morgen!</p>
            <p className="text-purple-100 mt-1">
              Im Studien-Modus ist höchstens ein Trainingstag pro Kalendertag freigeschaltet.
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-4 items-center">
          <button
            type="button"
            onClick={onStartSession}
            disabled={startDisabled}
            className="bg-white text-purple-700 font-bold py-4 px-8 rounded-2xl hover:bg-purple-50 transition-colors text-xl shadow-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/80"
          >
            {startButtonLabel(childProgress)}
          </button>
          {!startDisabled && (
            <span className="text-sm font-medium text-purple-100/90">
              ⏎ / Leertaste / Arcade-Button zum Starten
            </span>
          )}
        </div>
      </div>

      {/* Vorschau des anstehenden Schritts (Test oder Trainingstag) */}
      {(nextStep === 'baseline' || nextStep === 'post') && (
        <section className="bg-white p-6 rounded-2xl shadow-sm border border-purple-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-slate-800 text-lg">
              {CHILD_ANT_CATALOG_ENTRY.icon} Als Nächstes:{' '}
              {nextStep === 'baseline' ? 'Eingangstest' : 'Abschlusstest'} (Child ANT)
            </h3>
            <span className="px-2.5 py-1 rounded-full border text-[11px] font-bold bg-indigo-50 text-indigo-700 border-indigo-200">
              {CHILD_ANT_CATALOG_ENTRY.networkBadge}
            </span>
          </div>
          <p className="text-sm text-slate-600">
            <strong className="text-slate-700">Was wird mit den Fischen gemacht?</strong>{' '}
            {CHILD_ANT_CATALOG_ENTRY.childTask}
          </p>
          <p className="text-sm text-slate-600">
            <strong className="text-slate-700">Was wird gemessen?</strong>{' '}
            {CHILD_ANT_CATALOG_ENTRY.scienceSummary}
          </p>
          <p className="text-xs text-slate-500">{CHILD_ANT_CATALOG_ENTRY.assessmentNote}</p>
        </section>
      )}

      {!isControl && upcomingExercises.length > 0 && (
        <section className="bg-white p-6 rounded-2xl shadow-sm border border-purple-100 space-y-4">
          <div>
            <h3 className="font-bold text-slate-800 text-lg">
              Vorschau auf Trainingstag {nextDay} von 5
            </h3>
            <p className="text-sm text-slate-500 mt-0.5">
              Diese Kernübungen starten zuerst; danach rotiert die App durch das Übungsset, bis
              das Sitzungs-Zeitbudget (~35 Min.) erreicht ist.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {upcomingExercises.map((id) => {
              const entry = EXERCISE_CATALOG[id];
              const networkMeta = NETWORK_META[entry.network];
              return (
                <div
                  key={id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-slate-800">
                      <span className="text-2xl" aria-hidden="true">
                        {entry.icon}
                      </span>
                      <span>{entry.label}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[11px] font-bold shrink-0 ${networkMeta.toneClass}`}
                    >
                      {entry.networkBadge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    <strong className="text-slate-700">Was tun?</strong> {entry.childTask}
                  </p>
                  <p className="text-xs text-slate-600">
                    <strong className="text-slate-700">Trainingsziel:</strong>{' '}
                    {entry.cognitiveFunction} — {entry.scienceSummary}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {isControl ? (
        <div className="bg-amber-50 border border-amber-200 p-6 rounded-2xl text-amber-900 text-sm">
          <h4 className="font-bold mb-1">Keine Trainings-Intervention in der Kontrollgruppe</h4>
          <p>
            Kinder in der Kontrollgruppe absolvieren ausschließlich den Eingangs- und den
            Abschlusstest (Child ANT). Dadurch bleibt der wissenschaftliche Gruppenvergleich
            unverfälscht.
          </p>
        </div>
      ) : (
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <h3 className="font-bold text-slate-700 mb-3">
            Übungsset für Altersgruppe {child.ageGroup}
          </h3>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-slate-600">
            {exerciseSet.map((id) => {
              const entry = EXERCISE_CATALOG[id];
              const networkMeta = NETWORK_META[entry.network];
              return (
                <li
                  key={id}
                  className="flex flex-col gap-1 rounded-xl border border-slate-100 bg-slate-50/50 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold text-slate-700">
                      <span aria-hidden="true">{entry.icon}</span>
                      {entry.label}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${networkMeta.toneClass}`}
                    >
                      {entry.networkBadge}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500">{entry.cognitiveFunction}</span>
                  <span className="text-xs text-slate-600">{entry.childTask}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

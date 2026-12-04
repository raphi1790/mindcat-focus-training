import { isStudyMode } from '../data/progress';
import type { Child, ExerciseId } from '../data/schema';
import { EXERCISE_ICONS, EXERCISE_LABELS } from '../training/labels';

interface StandaloneTestsTabProps {
  child: Child;
  exerciseSet: readonly ExerciseId[];
  startError: string | null;
  onStartInterimAnt: () => void;
  onStartExercise: (id: ExerciseId) => void;
}

export default function StandaloneTestsTab({
  child,
  exerciseSet,
  startError,
  onStartInterimAnt,
  onStartExercise,
}: StandaloneTestsTabProps) {
  if (isStudyMode(child.studyGroup)) {
    const groupLabel =
      child.studyGroup === 'control' ? 'Studie — Kontrollgruppe' : 'Studie — Trainingsgruppe';
    return (
      <div
        role="status"
        className="bg-amber-50 border border-amber-200 rounded-2xl p-8 max-w-2xl space-y-3"
      >
        <div className="flex items-center gap-3 text-amber-900">
          <span className="text-3xl" aria-hidden="true">
            🔒
          </span>
          <h3 className="text-xl font-bold">Einzeltests im Studien-Modus gesperrt</h3>
        </div>
        <p className="text-sm text-amber-800 leading-relaxed">
          <strong>{child.displayName}</strong> ist als Studienkind ({groupLabel}) registriert.
          Freie Einzelübungen und Interim-ANT-Läufe sind gesperrt, um Übungs- und Retest-Effekte
          außerhalb des Rueda-Protokolls zu verhindern.
        </p>
        <p className="text-xs text-amber-700">
          Für Demos oder freies Üben kann in der Kinder-Verwaltung ein Profil im Modus „Freies
          Training (kein Studienprotokoll)" angelegt werden.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {startError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium"
        >
          {startError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-100 flex flex-col">
          <div className="text-5xl mb-4">🐟</div>
          <h3 className="text-2xl font-bold mb-2">Child ANT</h3>
          <p className="text-slate-600 mb-6 flex-1 text-sm">
            Klassischer Flanker-Test zur Messung der exekutiven Aufmerksamkeit. Läuft hier als
            Interim-Messung (zählt nicht als Baseline/Post).
          </p>
          <button
            onClick={onStartInterimAnt}
            className="w-full bg-purple-600 text-white font-bold py-3 rounded-xl hover:bg-purple-700 transition-colors"
          >
            Starten
          </button>
        </div>

        {exerciseSet.map((id) => (
          <div
            key={id}
            className="bg-white p-8 rounded-2xl shadow-sm border border-slate-100 flex flex-col"
          >
            <div className="text-5xl mb-4">{EXERCISE_ICONS[id]}</div>
            <h3 className="text-2xl font-bold mb-2">{EXERCISE_LABELS[id]}</h3>
            <p className="text-slate-600 mb-6 flex-1 text-sm">
              Freies Üben außerhalb des Studienablaufs — wird nicht als Trainingstag gespeichert.
            </p>
            <button
              onClick={() => onStartExercise(id)}
              className="w-full bg-green-500 text-white font-bold py-3 rounded-xl hover:bg-green-600 transition-colors"
            >
              Starten
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { childInputSchema, type AgeGroup, type ChildInput } from '../data/schema';

/**
 * Anlegen/Bearbeiten eines Kindes — Teil der (sachlichen) Betreuer-Verwaltung.
 * Validiert vor dem Absenden gegen childInputSchema (gleiche Regeln wie an
 * der Firestore-Grenze), damit Fehler früh und verständlich erscheinen.
 */

interface ChildFormProps {
  initial?: Partial<ChildInput>;
  /**
   * True, sobald für das Kind bereits ein gültiges Baseline-Assessment vorliegt.
   * Sperrt `ageGroup` und `studyGroup`, um die wissenschaftliche Studienzuordnung
   * im Nachhinein nicht zu verfälschen.
   */
  hasBaseline?: boolean;
  submitLabel: string;
  onSubmit: (input: ChildInput) => Promise<void>;
  onCancel: () => void;
}

type SexOption = '' | 'm' | 'f' | 'x';
type StudyGroupOption = '' | 'trained' | 'control';

export default function ChildForm({
  initial,
  hasBaseline = false,
  submitLabel,
  onSubmit,
  onCancel,
}: ChildFormProps) {
  const [displayName, setDisplayName] = useState(initial?.displayName ?? '');
  const [ageGroup, setAgeGroup] = useState<AgeGroup | ''>(initial?.ageGroup ?? '');
  const [sex, setSex] = useState<SexOption>(initial?.sex ?? '');
  const [studyGroup, setStudyGroup] = useState<StudyGroupOption>(initial?.studyGroup ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const effectiveAgeGroup = hasBaseline && initial?.ageGroup ? initial.ageGroup : ageGroup;
  const effectiveStudyGroup: StudyGroupOption = hasBaseline
    ? (initial?.studyGroup ?? '')
    : studyGroup;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const candidate = {
      displayName,
      ageGroup: effectiveAgeGroup === '' ? undefined : effectiveAgeGroup,
      sex: sex === '' ? undefined : sex,
      studyGroup: effectiveStudyGroup === '' ? undefined : effectiveStudyGroup,
    };

    const result = childInputSchema.safeParse(candidate);
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Eingabe ungültig.');
      return;
    }

    setSubmitting(true);
    try {
      // Explizite Keys für optionale Felder beibehalten, damit `updateChild`
      // zurückgesetzte Auswahlwerte ("Freies Training") per Firestore `deleteField()` löscht.
      await onSubmit({
        ...result.data,
        sex: sex === '' ? undefined : result.data.sex,
        studyGroup: effectiveStudyGroup === '' ? undefined : result.data.studyGroup,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Speichern fehlgeschlagen.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="bg-red-50 text-red-700 text-sm px-4 py-3 rounded-lg border border-red-200">
          {error}
        </div>
      )}

      <div>
        <label className="block text-sm font-semibold text-slate-700 mb-1" htmlFor="displayName">
          Anzeigename / Pseudonym
        </label>
        <input
          id="displayName"
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={60}
          className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-400"
          placeholder="z. B. Kleiner Fuchs"
          autoFocus
        />
        <p className="text-xs text-slate-500 mt-1">
          Datenschutz-Tipp: Verwende ein Pseudonym oder einen Spitznamen statt des echten Namens.
        </p>
      </div>

      <div>
        <span className="block text-sm font-semibold text-slate-700 mb-1">Altersgruppe</span>
        <div className="flex gap-3">
          {([4, 6] as const).map((age) => (
            <label
              key={age}
              className={`flex-1 text-center px-4 py-2 rounded-lg border font-medium ${
                hasBaseline ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
              } ${
                effectiveAgeGroup === age
                  ? 'bg-purple-600 text-white border-purple-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:border-purple-300'
              }`}
            >
              <input
                type="radio"
                name="ageGroup"
                value={age}
                checked={effectiveAgeGroup === age}
                disabled={hasBaseline}
                onChange={() => setAgeGroup(age)}
                className="sr-only"
              />
              {age} Jahre
            </label>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1" htmlFor="sex">
            Geschlecht (optional)
          </label>
          <select
            id="sex"
            value={sex}
            onChange={(e) => setSex(e.target.value as SexOption)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-400"
          >
            <option value="">Keine Angabe</option>
            <option value="m">männlich</option>
            <option value="f">weiblich</option>
            <option value="x">divers</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1" htmlFor="studyGroup">
            Modus / Studiengruppe
          </label>
          <select
            id="studyGroup"
            value={effectiveStudyGroup}
            disabled={hasBaseline}
            onChange={(e) => setStudyGroup(e.target.value as StudyGroupOption)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-400 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
          >
            <option value="">Freies Training (kein Studienprotokoll)</option>
            <option value="trained">Studie — Trainingsgruppe</option>
            <option value="control">Studie — Kontrollgruppe</option>
          </select>
        </div>
      </div>

      {hasBaseline && (
        <p
          role="note"
          className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2"
        >
          Altersgruppe und Studiengruppe sind nach abgeschlossenem Eingangstest (Baseline) gesperrt,
          um die wissenschaftliche Zuordnung nicht zu verfälschen.
        </p>
      )}

      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 px-4 py-2 rounded-lg border border-slate-300 text-slate-600 font-medium hover:bg-slate-50"
        >
          Abbrechen
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 px-4 py-2 rounded-lg bg-purple-600 text-white font-semibold hover:bg-purple-700 disabled:opacity-50"
        >
          {submitting ? 'Speichern…' : submitLabel}
        </button>
      </div>
    </form>
  );
}

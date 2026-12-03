import { useCallback, useEffect, useState } from "react";
import { addAssessment } from "../data/firestore";
import {
  clearPendingAssessment,
  downloadEmergencyBackup,
  loadPendingAssessment,
  savePendingAssessment,
  useBeforeUnloadWarning,
} from "../data/localBackup";
import type { AgeGroup, AssessmentInput, AssessmentPhase } from "../data/schema";
import { useConfirmInput } from "../platform/input";
import { generateSeed } from "../platform/rng";
import { ParticleBurst, soundManager } from "../ui";
import { ChildAnt, type AntRunResult } from "./ant";

/**
 * Baseline/Post-Orchestrierung (Plan §5.2): führt einen Child-ANT-Lauf für
 * die gegebene Phase aus und persistiert ihn als eigenes `assessments`-
 * Dokument (inkl. Seed, Config, Scores, Quality, rawTrials).
 *
 * Datenverlust-Resilienz (Issue #69): Vor dem Firestore-Write wird das
 * vollständige Payload in `localStorage` gepuffert und erst nach erfolgreichem
 * Speichern bereinigt. Schlägt das Speichern fehl, stehen Retry, lokaler
 * JSON-Notfall-Download und ein bestätigter Rückweg zum Dashboard bereit;
 * beim nächsten Start wird ein offenes Backup automatisch erkannt.
 *
 * Nach erfolgreichem Speichern zeigt der Child-Screen eine kindgerechte,
 * motivierende Siegeransicht (Katze, Sterne, Lob) — klinische RT-Tabellen
 * gehören ausschließlich ins Betreuer-Dashboard.
 */

interface AssessmentRunnerProps {
  uid: string;
  childId: string;
  ageGroup: AgeGroup;
  phase: AssessmentPhase;
  /** Aufgerufen, nachdem gespeichert und die Ergebnisansicht bestätigt wurde. */
  onFinished: () => void;
  /** Abbruch während des Tests (nichts gespeichert). */
  onCancel: () => void;
}

type RunnerState =
  | { step: "recovery"; input: AssessmentInput; savedAt: string }
  | { step: "running" }
  | { step: "saving"; input: AssessmentInput }
  | { step: "saveError"; input: AssessmentInput; message: string }
  | { step: "done" };

export default function AssessmentRunner({
  uid,
  childId,
  ageGroup,
  phase,
  onFinished,
  onCancel,
}: AssessmentRunnerProps) {
  // Ein Seed pro Lauf, bei Mount fixiert und mit dem Assessment persistiert.
  const [seed] = useState(() => generateSeed());
  const [state, setState] = useState<RunnerState>(() => {
    const pending = loadPendingAssessment(uid, childId);
    return pending
      ? { step: "recovery", input: pending.input, savedAt: pending.savedAt }
      : { step: "running" };
  });

  useBeforeUnloadWarning(
    state.step === "running" || state.step === "saving" || state.step === "saveError",
  );

  const saveInput = useCallback(
    async (input: AssessmentInput) => {
      savePendingAssessment(uid, childId, input);
      setState({ step: "saving", input });
      try {
        await addAssessment(uid, childId, input);
        clearPendingAssessment(uid, childId);
        setState({ step: "done" });
      } catch (err) {
        console.error("Assessment konnte nicht gespeichert werden", err);
        setState({
          step: "saveError",
          input,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [uid, childId],
  );

  const handleComplete = useCallback(
    (result: AntRunResult) => {
      const input: AssessmentInput = {
        phase,
        ageGroupAtTest: ageGroup,
        rngSeed: result.rngSeed,
        config: result.config,
        scores: result.scores,
        quality: result.quality,
        rawTrials: result.rawTrials,
      };
      void saveInput(input);
    },
    [ageGroup, phase, saveInput],
  );

  const handleDownloadBackup = useCallback(
    (input: AssessmentInput) => {
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadEmergencyBackup(`mindcat-ant-${input.phase}-${dateStamp}.json`, {
        exportedAt: new Date().toISOString(),
        childId,
        assessment: input,
      });
    },
    [childId],
  );

  if (state.step === "recovery") {
    return (
      <AssessmentRecovery
        input={state.input}
        savedAt={state.savedAt}
        onSave={() => void saveInput(state.input)}
        onDownload={() => handleDownloadBackup(state.input)}
        onDiscard={() => {
          clearPendingAssessment(uid, childId);
          setState({ step: "running" });
        }}
        onCancel={onCancel}
      />
    );
  }

  if (state.step === "running") {
    return (
      <ChildAnt
        seed={seed}
        ageGroup={ageGroup}
        onComplete={handleComplete}
        onCancel={onCancel}
      />
    );
  }

  if (state.step === "saving") {
    return (
      <ScreenFrame>
        <div className="text-6xl mb-6 animate-pulse">💾</div>
        <h2 className="text-3xl font-bold text-slate-800 mb-2">Ergebnis wird gespeichert…</h2>
        <p className="text-slate-500">Einen Moment bitte.</p>
      </ScreenFrame>
    );
  }

  if (state.step === "saveError") {
    return (
      <AssessmentSaveError
        message={state.message}
        onRetry={() => void saveInput(state.input)}
        onDownload={() => handleDownloadBackup(state.input)}
        onExit={onCancel}
      />
    );
  }

  return <AssessmentDone onFinished={onFinished} />;
}

/** Wiederherstellung eines lokal gepufferten, noch ungespeicherten Child-ANT-Laufs. */
function AssessmentRecovery({
  input,
  savedAt,
  onSave,
  onDownload,
  onDiscard,
  onCancel,
}: {
  input: AssessmentInput;
  savedAt: string;
  onSave: () => void;
  onDownload: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}) {
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  useConfirmInput(onSave, { enabled: !confirmingDiscard });

  return (
    <ScreenFrame>
      <div className="text-6xl mb-4">💾</div>
      <h2 className="text-3xl font-bold text-slate-800 mb-3">Ungespeichertes Ergebnis gefunden</h2>
      <p className="text-slate-600 mb-2">
        Für dieses Kind liegt ein lokal gesicherter Testlauf ({input.phase},{" "}
        {input.rawTrials.length} Trials) vor.
      </p>
      <p className="text-xs text-slate-400 mb-6">Lokal gepuffert: {savedAt}</p>

      <div className="space-y-3">
        <button
          onClick={onSave}
          className="w-full bg-purple-600 hover:bg-purple-700 active:scale-95 text-white font-bold py-4 rounded-2xl transition-all text-xl shadow-md cursor-pointer"
        >
          Jetzt in Datenbank speichern
        </button>
        <button
          type="button"
          onClick={onDownload}
          className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 rounded-xl transition-colors cursor-pointer"
        >
          Notfall-Backup als JSON herunterladen
        </button>

        {confirmingDiscard ? (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 space-y-3">
            <p>Ungespeichertes Backup wirklich verwerfen und einen neuen Test starten?</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onDiscard}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-semibold py-2 rounded-lg cursor-pointer"
              >
                Ja, verwerfen & neu starten
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDiscard(false)}
                className="flex-1 border border-slate-300 bg-white text-slate-700 font-medium py-2 rounded-lg cursor-pointer"
              >
                Abbrechen
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 border border-slate-300 text-slate-600 font-medium py-2.5 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              Zurück zum Dashboard
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDiscard(true)}
              className="flex-1 border border-red-200 text-red-600 font-medium py-2.5 rounded-xl hover:bg-red-50 cursor-pointer"
            >
              Verwerfen & neu starten
            </button>
          </div>
        )}
      </div>
      <p className="text-xs text-slate-400 mt-3">Arcade-Button oder Enter drücken zum Speichern</p>
    </ScreenFrame>
  );
}

/** Fehleransicht beim Speichern mit Retry, JSON-Notfall-Download & sicherem Ausstieg. */
function AssessmentSaveError({
  message,
  onRetry,
  onDownload,
  onExit,
}: {
  message: string;
  onRetry: () => void;
  onDownload: () => void;
  onExit: () => void;
}) {
  const [confirmingExit, setConfirmingExit] = useState(false);
  useConfirmInput(onRetry, { enabled: !confirmingExit });

  return (
    <ScreenFrame>
      <div className="text-6xl mb-6">⚠️</div>
      <h2 className="text-3xl font-bold text-slate-800 mb-4">Speichern fehlgeschlagen</h2>
      <p className="text-slate-600 mb-2">
        Das Testergebnis wurde lokal im Browser zwischengespeichert und kann zusätzlich als
        Notfall-Backup heruntergeladen werden.
      </p>
      <p className="text-sm text-slate-400 mb-6 break-words">{message}</p>

      <div className="space-y-3">
        <button
          onClick={onRetry}
          className="w-full bg-purple-600 hover:bg-purple-700 active:scale-95 text-white font-bold py-4 rounded-2xl transition-all text-xl shadow-md cursor-pointer"
        >
          Erneut versuchen
        </button>

        <button
          type="button"
          onClick={onDownload}
          className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 rounded-xl transition-colors cursor-pointer"
        >
          Notfall-Backup als JSON herunterladen
        </button>

        {confirmingExit ? (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 space-y-3">
            <p>
              Wirklich zum Dashboard zurückkehren? Das lokale Backup bleibt für den nächsten Start
              erhalten.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onExit}
                className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold py-2 rounded-lg cursor-pointer"
              >
                Ja, zurück zum Dashboard
              </button>
              <button
                type="button"
                onClick={() => setConfirmingExit(false)}
                className="flex-1 border border-slate-300 bg-white text-slate-700 font-medium py-2 rounded-lg cursor-pointer"
              >
                Hier bleiben
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingExit(true)}
            className="w-full border border-slate-300 text-slate-600 font-medium py-2.5 rounded-xl hover:bg-slate-50 cursor-pointer"
          >
            Abbrechen / Zurück zum Dashboard
          </button>
        )}
      </div>
      <p className="text-xs text-slate-400 mt-3">Arcade-Button oder Enter drücken für Retry</p>
    </ScreenFrame>
  );
}

/** Kindgerechte Siegeransicht bei Test-Abschluss */
function AssessmentDone({ onFinished }: { onFinished: () => void }) {
  useEffect(() => {
    soundManager.play("fanfare");
  }, []);

  useConfirmInput(onFinished);

  return (
    <ScreenFrame>
      <ParticleBurst className="absolute inset-0" count={16} radius={180} />

      <div
        className="text-7xl mb-3 animate-pop select-none"
        data-testid="celebration-cat"
      >
        🐱
      </div>

      <div
        className="flex justify-center gap-3 mb-6"
        aria-label="3 von 3 Sternen"
        data-testid="stars-container"
      >
        <span className="text-5xl sm:text-6xl animate-pop">⭐</span>
        <span className="text-5xl sm:text-6xl animate-pop">⭐</span>
        <span className="text-5xl sm:text-6xl animate-pop">⭐</span>
      </div>

      <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-800 mb-2">
        Großartig gemacht!
      </h2>
      <p className="text-lg text-slate-600 mb-8 font-medium">
        Du hast den Fisch-Test erfolgreich gemeistert!
      </p>

      <button
        onClick={onFinished}
        className="w-full bg-purple-600 hover:bg-purple-700 active:scale-95 text-white font-bold py-4 rounded-2xl transition-all text-xl shadow-md flex items-center justify-center gap-2 cursor-pointer"
      >
        <span>Zurück zum Dashboard 🐱</span>
      </button>
      <p className="text-xs text-slate-400 mt-3">Arcade-Button oder Enter drücken</p>
    </ScreenFrame>
  );
}

function ScreenFrame({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-40 bg-sky-50 flex items-center justify-center overflow-auto">
      <div
        className={`relative text-center p-10 bg-white rounded-3xl shadow-sm border border-slate-100 mx-4 my-8 ${wide ? "max-w-2xl w-full" : "max-w-xl"}`}
      >
        {children}
      </div>
    </div>
  );
}

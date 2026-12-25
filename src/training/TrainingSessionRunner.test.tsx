// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as firestore from "../data/firestore";
import type { ExerciseResult, TrainingSession } from "../data/schema";
import { soundManager } from "../ui";
import type { ExerciseProps } from "./types";
import TrainingSessionRunner from "./TrainingSessionRunner";

const exerciseCaptures: { id: string; props: ExerciseProps }[] = [];

vi.mock("../data/firestore", () => ({
  findInProgressSession: vi.fn(),
  listTrainingSessions: vi.fn(),
  startTrainingSession: vi.fn(),
  updateTrainingSessionProgress: vi.fn(),
  completeTrainingSession: vi.fn(),
}));

vi.mock("./exercises", () => {
  const makeStub = (id: string) => {
    return function StubExercise(props: ExerciseProps) {
      exerciseCaptures.push({ id, props });
      const startLevel = props.initialState?.level ?? 1;
      return (
        <div data-testid={`stub-${id}`} data-start-level={startLevel} data-seed={props.seed}>
          <button
            type="button"
            onClick={() =>
              props.onComplete({
                exerciseId: id as ExerciseResult["exerciseId"],
                levelsCompleted: 1,
                highestLevel: Math.min(7, startLevel + 1),
                trials: 21,
                correct: 21,
                errors: 0,
                missed: 0,
                trialToAdvanceRate: 21,
                durationMs: 15 * 60 * 1000,
                perLevel: [{ level: startLevel, trials: 21, correct: 21, errors: 0 }],
              })
            }
          >
            Finish {id}
          </button>
        </div>
      );
    };
  };

  return {
    EXERCISE_COMPONENTS: {
      side: makeStub("side"),
      chase: makeStub("chase"),
      maze: makeStub("maze"),
      "anticipation-visible": makeStub("anticipation-visible"),
      "anticipation-invisible": makeStub("anticipation-invisible"),
      discrimination: makeStub("discrimination"),
      "discrimination-delay": makeStub("discrimination-delay"),
      number: makeStub("number"),
      "number-stroop": makeStub("number-stroop"),
      farmer: makeStub("farmer"),
    },
  };
});

const sampleExerciseResult: ExerciseResult = {
  exerciseId: "side",
  levelsCompleted: 7,
  highestLevel: 7,
  trials: 21,
  correct: 21,
  errors: 0,
  missed: 0,
  trialToAdvanceRate: 3,
  durationMs: 30000,
  perLevel: [{ level: 1, trials: 3, correct: 3, errors: 0 }],
};

describe("TrainingSessionRunner — Eingabebestätigung, Carry-Over & Zeitbudget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exerciseCaptures.length = 0;
    localStorage.clear();
    vi.spyOn(soundManager, "play").mockImplementation(() => {});
    vi.mocked(firestore.listTrainingSessions).mockResolvedValue([]);
    vi.mocked(firestore.updateTrainingSessionProgress).mockResolvedValue(undefined);
  });

  afterEach(() => {
    localStorage.clear();
    cleanup();
    vi.restoreAllMocks();
  });

  it("SessionCelebration: Tastatur- & Arcade-Bestätigung (Enter/Space) ruft onFinished auf", async () => {
    const onFinished = vi.fn();
    const onCancel = vi.fn();

    const existingSession: TrainingSession = {
      id: "sess-1",
      sessionDay: 1,
      ageGroupAtTest: 4,
      status: "in-progress",
      rngSeed: "seed-1",
      exercises: [sampleExerciseResult],
      timestamp: new Date(),
    };

    vi.mocked(firestore.findInProgressSession).mockResolvedValue(existingSession);
    vi.mocked(firestore.completeTrainingSession).mockResolvedValue(undefined);

    render(
      <TrainingSessionRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        sessionDay={1}
        exerciseIds={["side"]}
        targetDurationMs={0}
        onFinished={onFinished}
        onCancel={onCancel}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText("Trainingstag 1 geschafft!")).toBeDefined();

    fireEvent.keyDown(window, { key: "Enter" });
    expect(onFinished).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: " " });
    expect(onFinished).toHaveBeenCalledTimes(2);
  });

  it("SessionSaveError: Tastatur- & Arcade-Bestätigung (Enter) versucht erneutes Speichern", async () => {
    const onFinished = vi.fn();
    const onCancel = vi.fn();

    const existingSession: TrainingSession = {
      id: "sess-1",
      sessionDay: 1,
      ageGroupAtTest: 4,
      status: "in-progress",
      rngSeed: "seed-1",
      exercises: [sampleExerciseResult],
      timestamp: new Date(),
    };

    vi.mocked(firestore.findInProgressSession).mockResolvedValue(existingSession);
    vi.mocked(firestore.completeTrainingSession).mockRejectedValueOnce(
      new Error("Speicher-Timeout bei Sitzungsabschluss"),
    );

    render(
      <TrainingSessionRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        sessionDay={1}
        exerciseIds={["side"]}
        targetDurationMs={0}
        onFinished={onFinished}
        onCancel={onCancel}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText("Speichern fehlgeschlagen")).toBeDefined();
    expect(screen.getByText("Speicher-Timeout bei Sitzungsabschluss")).toBeDefined();

    vi.mocked(firestore.completeTrainingSession).mockResolvedValueOnce(undefined);

    await act(async () => {
      fireEvent.keyDown(window, { key: "Enter" });
    });

    expect(screen.getByText("Trainingstag 1 geschafft!")).toBeDefined();
  });

  it("SessionInitError: Tastatur- & Arcade-Bestätigung (Enter) kehrt zum Dashboard zurück", async () => {
    const onFinished = vi.fn();
    const onCancel = vi.fn();

    vi.mocked(firestore.findInProgressSession).mockRejectedValueOnce(new Error("Netzwerk offline"));

    render(
      <TrainingSessionRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        sessionDay={1}
        exerciseIds={["side"]}
        targetDurationMs={0}
        onFinished={onFinished}
        onCancel={onCancel}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText("Start fehlgeschlagen")).toBeDefined();
    expect(screen.getByText("Netzwerk offline")).toBeDefined();

    fireEvent.keyDown(window, { key: "Enter" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("SessionSaveError: bietet JSON-Notfall-Download, lokalen Puffer und Ausstieg mit Bestätigung", async () => {
    const onFinished = vi.fn();
    const onCancel = vi.fn();
    const createObjectURLSpy = vi.fn(() => "blob:training-mock");
    const revokeObjectURLSpy = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: createObjectURLSpy,
      revokeObjectURL: revokeObjectURLSpy,
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const existingSession: TrainingSession = {
      id: "sess-1",
      sessionDay: 2,
      ageGroupAtTest: 4,
      status: "in-progress",
      rngSeed: "seed-2",
      exercises: [sampleExerciseResult],
      timestamp: new Date(),
    };

    vi.mocked(firestore.findInProgressSession).mockResolvedValue(existingSession);
    vi.mocked(firestore.completeTrainingSession).mockRejectedValueOnce(new Error("Offline"));

    render(
      <TrainingSessionRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        sessionDay={2}
        exerciseIds={["side"]}
        targetDurationMs={0}
        onFinished={onFinished}
        onCancel={onCancel}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText("Speichern fehlgeschlagen")).toBeDefined();
    expect(localStorage.getItem("mindcat:pending-training:u1:c1:day2")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Notfall-Backup als JSON herunterladen/i }));
    expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLSpy).toHaveBeenCalledWith("blob:training-mock");

    fireEvent.click(screen.getByRole("button", { name: /Abbrechen \/ Zurück zum Dashboard/i }));
    expect(onCancel).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Ja, zurück zum Dashboard/i }));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
  });

  it("Zeitbudget & Level-Carry-Over (Issue #70): übernimmt Vortages-Levels und rotiert bis targetDurationMs erreicht ist", async () => {
    const priorDay1: TrainingSession = {
      id: "day-1",
      sessionDay: 1,
      mode: "training",
      ageGroupAtTest: 4,
      status: "completed",
      rngSeed: "mindcat-v1:day1",
      exercises: [
        { ...sampleExerciseResult, exerciseId: "side", highestLevel: 4 },
        { ...sampleExerciseResult, exerciseId: "chase", highestLevel: 7 },
      ],
      timestamp: new Date(),
    };
    const ignoredStandalone: TrainingSession = {
      id: "solo-1",
      sessionDay: 0,
      mode: "standalone",
      ageGroupAtTest: 4,
      status: "completed",
      rngSeed: "solo",
      exercises: [{ ...sampleExerciseResult, exerciseId: "side", highestLevel: 7 }],
      timestamp: new Date(),
    };

    vi.mocked(firestore.findInProgressSession).mockResolvedValue(null);
    vi.mocked(firestore.listTrainingSessions).mockResolvedValue([priorDay1, ignoredStandalone]);
    vi.mocked(firestore.startTrainingSession).mockResolvedValue("sess-day-2");
    vi.mocked(firestore.completeTrainingSession).mockResolvedValue(undefined);

    // Zielzeitbudget 30 Min., jede Stub-Übung dauert 15 Min. → core ['side'] + Rotation ['chase']
    render(
      <TrainingSessionRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        sessionDay={2}
        exerciseIds={["side"]}
        targetDurationMs={30 * 60 * 1000}
        onFinished={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });

    // Übung 1 (side): Intro-Karte erscheint zuerst, Stub ist noch NICHT gemountet
    expect(screen.getByTestId("exercise-intro-side")).toBeDefined();
    expect(screen.queryByTestId("stub-side")).toBeNull();
    expect(screen.getByText("Startet auf Level 4")).toBeDefined();

    // Intro bestätigen → side startet dank Tag-1-Carry-Over auf Level 4 (nicht 7 aus Standalone!)
    fireEvent.click(screen.getByRole("button", { name: /Los geht's!/i }));
    const sideEl = screen.getByTestId("stub-side");
    expect(sideEl.getAttribute("data-start-level")).toBe("4");

    // Side abschließen (15 / 30 Min.) → RewardScreen zeigt Fortsetzung statt Tagesabschluss
    fireEvent.click(screen.getByRole("button", { name: "Finish side" }));
    expect(screen.getByText(/Weiter geht’s!/)).toBeDefined();
    expect(screen.getByText(/15 \/ 30 Min\./)).toBeDefined();

    // Weiter zur rotierten nächsten Curriculum-Übung (chase): erst Intro-Karte, dann Start
    fireEvent.click(screen.getByRole("button", { name: /Weiter geht’s!/ }));
    expect(screen.getByTestId("exercise-intro-chase")).toBeDefined();
    expect(screen.queryByTestId("stub-chase")).toBeNull();
    expect(screen.getByText("Startet auf Level 6")).toBeDefined();

    // Intro bestätigen → chase startet nach maxLevel 7 auf Konsolidierungs-Level 6
    fireEvent.keyDown(window, { key: "Enter" });
    const chaseEl = screen.getByTestId("stub-chase");
    expect(chaseEl.getAttribute("data-start-level")).toBe("6");

    // Chase abschließen (30 / 30 Min.) → Zeitbudget erreicht, RewardScreen bietet Tagesabschluss
    fireEvent.click(screen.getByRole("button", { name: "Finish chase" }));
    expect(screen.getByText(/Zum Tagesabschluss/)).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Zum Tagesabschluss/ }));
      await Promise.resolve();
    });

    expect(firestore.completeTrainingSession).toHaveBeenCalledTimes(1);
    const savedExercises = vi.mocked(firestore.completeTrainingSession).mock.calls[0]?.[3] ?? [];
    expect(savedExercises.map((e) => e.exerciseId)).toEqual(["side", "chase"]);
    expect(screen.getByText("Trainingstag 2 geschafft!")).toBeDefined();
  });

  it("pausiert die Sitzungs-Zeitbudget-Uhr während ExerciseIntroCard offen ist", async () => {
    let fakeNowMs = 1_000;
    const perfSpy = vi.spyOn(performance, "now").mockImplementation(() => fakeNowMs);

    vi.mocked(firestore.findInProgressSession).mockResolvedValue(null);
    vi.mocked(firestore.startTrainingSession).mockResolvedValue("sess-intro-pause");

    render(
      <TrainingSessionRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        sessionDay={1}
        exerciseIds={["side"]}
        targetDurationMs={30 * 60 * 1000}
        onFinished={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });

    // 25 Minuten auf der Intro-Karte verweilen (Erklärung vorlesen)
    expect(screen.getByTestId("exercise-intro-side")).toBeDefined();
    fakeNowMs += 25 * 60 * 1000;

    // Erst jetzt bestätigen → die 25 Minuten dürfen NICHT ins 30-Min.-Zeitbudget zählen
    fireEvent.click(screen.getByRole("button", { name: /Los geht's!/i }));
    expect(screen.getByTestId("stub-side")).toBeDefined();

    // Stub-Übung meldet 15 Min. durationMs → 15 / 30 Min., NICHT 40 / 30 Min.!
    fireEvent.click(screen.getByRole("button", { name: "Finish side" }));
    expect(screen.getByText(/Weiter geht’s!/)).toBeDefined();
    expect(screen.getByText(/15 \/ 30 Min\./)).toBeDefined();

    perfSpy.mockRestore();
  });
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as firestore from "../data/firestore";
import type { AgeGroup } from "../data/schema";
import { soundManager } from "../ui";
import { getAntConfigForAge, type AntRunResult } from "./ant";
import AssessmentRunner from "./AssessmentRunner";

vi.mock("../data/firestore", () => ({
  addAssessment: vi.fn(),
}));

let mockComplete: ((result: AntRunResult) => void) | null = null;
let mockCancel: (() => void) | null = null;
let mockAgeGroup: AgeGroup | undefined;

vi.mock("./ant", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./ant")>();
  return {
    ...actual,
    ChildAnt: ({
      ageGroup,
      onComplete,
      onCancel,
    }: {
      ageGroup?: AgeGroup;
      onComplete: (r: AntRunResult) => void;
      onCancel: () => void;
    }) => {
      mockAgeGroup = ageGroup;
      mockComplete = onComplete;
      mockCancel = onCancel;
      return <div data-testid="child-ant">Child ANT Running</div>;
    },
  };
});

const sampleResult: AntRunResult = {
  rngSeed: "test-seed-123",
  config: getAntConfigForAge(4),
  scores: {
    overallRT: 1420,
    conflictRT: 180,
    alertingRT: 45,
    orientingRT: 55,
    overallErrorRate: 4.2,
    accuracyByCondition: {},
  },
  quality: {
    validTrialCount: 72,
    excluded: false,
  },
  rawTrials: [],
};

describe("AssessmentRunner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.spyOn(soundManager, "play").mockImplementation(() => {});
    vi.mocked(firestore.addAssessment).mockResolvedValue("doc-id-123" as never);
    mockComplete = null;
    mockCancel = null;
    mockAgeGroup = undefined;
  });

  afterEach(() => {
    localStorage.clear();
    cleanup();
    vi.restoreAllMocks();
  });

  it("rendert während des Tests den ChildAnt-Screen und leitet ageGroup weiter", () => {
    const onFinished = vi.fn();
    const onCancel = vi.fn();

    render(
      <AssessmentRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        phase="baseline"
        onFinished={onFinished}
        onCancel={onCancel}
      />
    );

    expect(screen.getByTestId("child-ant")).toBeDefined();
    expect(mockAgeGroup).toBe(4);
  });

  it("leitet onCancel an ChildAnt weiter", () => {
    const onFinished = vi.fn();
    const onCancel = vi.fn();

    render(
      <AssessmentRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        phase="baseline"
        onFinished={onFinished}
        onCancel={onCancel}
      />
    );

    expect(mockCancel).not.toBeNull();
    mockCancel!();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("speichert das Ergebnis und zeigt die kindgerechte Siegeransicht (Katze, Sterne, Lob) ohne klinische Tabelle", async () => {
    const onFinished = vi.fn();
    const onCancel = vi.fn();

    render(
      <AssessmentRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        phase="baseline"
        onFinished={onFinished}
        onCancel={onCancel}
      />
    );

    // Test abschließen
    await act(async () => {
      mockComplete!(sampleResult);
    });

    // Firestore-Speicherung verifizieren (inkl. persistierter Config)
    expect(firestore.addAssessment).toHaveBeenCalledWith(
      "u1",
      "c1",
      expect.objectContaining({
        phase: "baseline",
        ageGroupAtTest: 4,
        rngSeed: "test-seed-123",
        config: getAntConfigForAge(4),
      })
    );

    // Sound-Fanfare abgespielt
    expect(soundManager.play).toHaveBeenCalledWith("fanfare");

    // Kindgerechte Elemente: Katze, 3 Sterne, Lob
    expect(screen.getByTestId("celebration-cat").textContent).toBe("🐱");
    expect(screen.getByTestId("stars-container")).toBeDefined();
    expect(screen.getByText("Großartig gemacht!")).toBeDefined();
    expect(
      screen.getByText("Du hast den Fisch-Test erfolgreich gemeistert!")
    ).toBeDefined();

    // WICHTIG: Keine klinische RT-Tabelle im Kinderscreen!
    expect(screen.queryByText(/Overall-RT/i)).toBeNull();
    expect(screen.queryByText(/Conflict-Score/i)).toBeNull();
    expect(screen.queryByText(/Alerting-Score/i)).toBeNull();
    expect(screen.queryByText(/Orienting-Score/i)).toBeNull();
    expect(screen.queryByText(/Lauf ausgeschlossen/i)).toBeNull();

    // Button vorhanden
    const finishBtn = screen.getByRole("button", {
      name: /Zurück zum Dashboard 🐱/i,
    });
    expect(finishBtn).toBeDefined();

    // Klick auf Button schließt ab
    fireEvent.click(finishBtn);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it("unterstützt useConfirmInput (Enter & Space) auf dem Done-Screen", async () => {
    const onFinished = vi.fn();
    const onCancel = vi.fn();

    render(
      <AssessmentRunner
        uid="u1"
        childId="c1"
        ageGroup={6}
        phase="post"
        onFinished={onFinished}
        onCancel={onCancel}
      />
    );

    await act(async () => {
      mockComplete!(sampleResult);
    });

    // Enter drückt "Zurück zum Dashboard"
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onFinished).toHaveBeenCalledTimes(1);

    // Leertaste drückt "Zurück zum Dashboard"
    fireEvent.keyDown(window, { key: " " });
    expect(onFinished).toHaveBeenCalledTimes(2);
  });

  it("zeigt SaveError-Screen bei Speicherfehler und erlaubt Retry via useConfirmInput", async () => {
    const onFinished = vi.fn();
    const onCancel = vi.fn();

    vi.mocked(firestore.addAssessment).mockRejectedValueOnce(
      new Error("Verbindungsfehler zur Datenbank")
    );

    render(
      <AssessmentRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        phase="baseline"
        onFinished={onFinished}
        onCancel={onCancel}
      />
    );

    await act(async () => {
      mockComplete!(sampleResult);
    });

    // Fehler-Screen sichtbar
    expect(screen.getByText("Speichern fehlgeschlagen")).toBeDefined();
    expect(screen.getByText("Verbindungsfehler zur Datenbank")).toBeDefined();

    // Nächster Versuch gelingt
    vi.mocked(firestore.addAssessment).mockResolvedValueOnce(
      "doc-retry-123" as never
    );

    // Retry per Enter (useConfirmInput)
    await act(async () => {
      fireEvent.keyDown(window, { key: "Enter" });
    });

    // Jetzt im Done-Screen und lokales Backup bereinigt
    expect(screen.getByText("Großartig gemacht!")).toBeDefined();
    expect(localStorage.getItem("mindcat:pending-assessment:u1:c1")).toBeNull();
  });

  it("puffert Ergebnis in localStorage, bietet JSON-Notfall-Download, Ausstieg mit Bestätigung und Recovery bei erneutem Mount", async () => {
    const onFinished = vi.fn();
    const onCancel = vi.fn();
    const createObjectURLSpy = vi.fn(() => "blob:mock");
    const revokeObjectURLSpy = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: createObjectURLSpy,
      revokeObjectURL: revokeObjectURLSpy,
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    vi.mocked(firestore.addAssessment).mockRejectedValueOnce(new Error("Offline"));

    const { unmount } = render(
      <AssessmentRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        phase="baseline"
        onFinished={onFinished}
        onCancel={onCancel}
      />,
    );

    await act(async () => {
      mockComplete!(sampleResult);
    });

    // Lokales Backup in localStorage vorhanden
    expect(localStorage.getItem("mindcat:pending-assessment:u1:c1")).not.toBeNull();

    // (a) JSON-Notfall-Download auslösbar
    fireEvent.click(screen.getByRole("button", { name: /Notfall-Backup als JSON herunterladen/i }));
    expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLSpy).toHaveBeenCalledWith("blob:mock");

    // (b) Sekundärer Ausweg mit Bestätigung
    fireEvent.click(screen.getByRole("button", { name: /Abbrechen \/ Zurück zum Dashboard/i }));
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Ja, zurück zum Dashboard/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    unmount();

    // Nächster Mount erkennt das offene Backup und bietet Wiederherstellung an
    vi.mocked(firestore.addAssessment).mockResolvedValueOnce("recovered-doc-id" as never);
    render(
      <AssessmentRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        phase="baseline"
        onFinished={onFinished}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText("Ungespeichertes Ergebnis gefunden")).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Jetzt in Datenbank speichern/i }));
    });

    expect(firestore.addAssessment).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Großartig gemacht!")).toBeDefined();
    expect(localStorage.getItem("mindcat:pending-assessment:u1:c1")).toBeNull();

    vi.unstubAllGlobals();
  });

  it("registriert beforeunload-Warnung während aktivem Lauf und räumt sie nach Abschluss auf", async () => {
    render(
      <AssessmentRunner
        uid="u1"
        childId="c1"
        ageGroup={4}
        phase="baseline"
        onFinished={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const runningEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(runningEvent);
    expect(runningEvent.defaultPrevented).toBe(true);

    await act(async () => {
      mockComplete!(sampleResult);
    });

    const doneEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(doneEvent);
    expect(doneEvent.defaultPrevented).toBe(false);
  });
});

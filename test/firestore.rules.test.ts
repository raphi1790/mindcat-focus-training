import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

/**
 * Verifiziert `firestore.rules` gegen den Firestore-Emulator (Issues #26, #62).
 * Kinderdaten sind sensibel — die Rules erzwingen Betreuer-Bindung,
 * Feld-/Typ-/Größenlimits sowie Immutability für wissenschaftliche Messdaten.
 *
 * Ausführen über `npm run test:rules` (startet den Emulator via
 * `firebase emulators:exec`). Ohne laufenden Emulator wird die Datei nicht
 * ausgeführt (nicht Teil von `npm test`).
 */

const rulesPath = fileURLToPath(new URL('../firestore.rules', import.meta.url));

const ALICE = 'alice-uid';
const BOB = 'bob-uid';
const CHILD = 'child-1';

let env: RulesTestEnvironment;

const validChildCreate = {
  displayName: 'Fuchs',
  ageGroup: 6,
  birthMonth: '2020-05',
  sex: 'f',
  studyGroup: 'trained',
  createdAt: serverTimestamp(),
  archived: false,
};

const seededChild = {
  displayName: 'Fuchs',
  ageGroup: 6,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  archived: false,
};

const validAssessment = {
  phase: 'baseline',
  ageGroupAtTest: 6,
  rngSeed: 'seed-1',
  config: {
    practiceTrials: 24,
    testBlocks: 3,
    trialsPerBlock: 48,
    timings: {
      fixationMinMs: 400,
      fixationMaxMs: 1600,
      cueMs: 150,
      postCueFixationMs: 450,
      targetMaxMs: 1700,
    },
  },
  scores: {
    overallRT: 900,
    conflictRT: 80,
    alertingRT: 50,
    orientingRT: 40,
    overallErrorRate: 5,
    accuracyByCondition: {},
  },
  quality: {
    excluded: false,
    validTrialCount: 144,
  },
  rawTrials: [],
  timestamp: serverTimestamp(),
};

const seededSessionBase = {
  sessionDay: 1,
  ageGroupAtTest: 6,
  rngSeed: 's',
  timestamp: new Date('2026-01-01T00:00:00Z'),
  exercises: [],
};

const seededInProgress = { ...seededSessionBase, status: 'in-progress' };
const seededCompleted = {
  ...seededSessionBase,
  status: 'completed',
  completedAt: new Date('2026-01-01T01:00:00Z'),
};

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'mindcat-focus-training',
    firestore: {
      rules: readFileSync(rulesPath, 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

/** Firestore-Handle eines eingeloggten Betreuers. */
function asUser(uid: string) {
  return env.authenticatedContext(uid).firestore();
}

/** Dokument unter Umgehung der Rules seeden (reines Test-Setup). */
async function seed(path: string, data: Record<string, unknown>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), path), data);
  });
}

describe('firestore.rules — Betreuer-Root & Bindung', () => {
  it('Betreuer darf eigenes Root-Dokument lesen, aber nicht beliebig beschreiben', async () => {
    await seed(`users/${ALICE}`, { role: 'supervisor' });
    const db = asUser(ALICE);
    await assertSucceeds(getDoc(doc(db, `users/${ALICE}`)));
    await assertFails(setDoc(doc(db, `users/${ALICE}`), { spam: 'x'.repeat(100) }));
    await assertFails(deleteDoc(doc(db, `users/${ALICE}`)));
  });

  it('Fremder Betreuer darf das Kind weder lesen noch schreiben', async () => {
    await seed(`users/${ALICE}/children/${CHILD}`, seededChild);
    const bob = asUser(BOB);
    const ref = doc(bob, `users/${ALICE}/children/${CHILD}`);
    await assertFails(getDoc(ref));
    await assertFails(setDoc(ref, validChildCreate));
    await assertFails(updateDoc(ref, { archived: true }));
    await assertFails(deleteDoc(ref));
  });

  it('Nicht eingeloggt: kein Zugriff', async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, `users/${ALICE}/children/${CHILD}`)));
    await assertFails(setDoc(doc(anon, `users/${ALICE}/children/${CHILD}`), validChildCreate));
  });
});

describe('firestore.rules — Children (Schema, Immutability & kein Hard-Delete)', () => {
  it('Betreuer darf ein valides Kind anlegen, lesen, aktualisieren und archivieren', async () => {
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}`);
    await assertSucceeds(setDoc(ref, validChildCreate));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(updateDoc(ref, { displayName: 'Fuchs 2', studyGroup: 'control' }));
    await assertSucceeds(updateDoc(ref, { archived: true }));
  });

  it('Physisches Löschen (Hard-Delete) eines Kindes ist verboten', async () => {
    await seed(`users/${ALICE}/children/${CHILD}`, seededChild);
    const db = asUser(ALICE);
    await assertFails(deleteDoc(doc(db, `users/${ALICE}/children/${CHILD}`)));
  });

  it('Create ohne Server-Timestamp createdAt oder mit Client-Datum schlägt fehl', async () => {
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}`);
    await assertFails(setDoc(ref, { displayName: 'Fuchs', ageGroup: 6, archived: false }));
    await assertFails(setDoc(ref, { ...validChildCreate, createdAt: new Date() }));
  });

  it('Ändern von createdAt beim Update schlägt fehl', async () => {
    await seed(`users/${ALICE}/children/${CHILD}`, seededChild);
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}`);
    await assertFails(updateDoc(ref, { createdAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { createdAt: new Date('2026-02-01T00:00:00Z') }));
  });

  it('Ungültige Feldwerte, überlange Namen oder unbekannte Felder werden blockiert', async () => {
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}`);
    await assertFails(setDoc(ref, { ...validChildCreate, displayName: '' }));
    await assertFails(setDoc(ref, { ...validChildCreate, displayName: 'a'.repeat(61) }));
    await assertFails(setDoc(ref, { ...validChildCreate, ageGroup: 5 }));
    await assertFails(setDoc(ref, { ...validChildCreate, archived: 'false' }));
    await assertFails(setDoc(ref, { ...validChildCreate, birthMonth: '2020-13' }));
    await assertFails(setDoc(ref, { ...validChildCreate, sex: 'invalid' }));
    await assertFails(setDoc(ref, { ...validChildCreate, studyGroup: 'other' }));
    await assertFails(setDoc(ref, { ...validChildCreate, unexpectedField: 'dos' }));
  });
});

describe('firestore.rules — Assessments (append-only, Schema & Größenlimits)', () => {
  it('Betreuer darf ein valides Assessment mit Server-Timestamp anlegen und lesen', async () => {
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}/assessments/a1`);
    await assertSucceeds(setDoc(ref, validAssessment));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(
      getDocs(collection(db, `users/${ALICE}/children/${CHILD}/assessments`)),
    );
  });

  it('Erstellen ohne timestamp oder mit createdAt statt timestamp schlägt fehl', async () => {
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}/assessments/a1`);
    const { timestamp: _omitted, ...withoutTs } = validAssessment;
    void _omitted;
    await assertFails(setDoc(ref, withoutTs));
    await assertFails(setDoc(ref, { ...withoutTs, createdAt: serverTimestamp() }));
    await assertFails(setDoc(ref, { ...validAssessment, timestamp: new Date() }));
  });

  it('Ungültige Typen, fehlende Pflichtfelder oder > 200 rawTrials werden blockiert', async () => {
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}/assessments/a1`);
    await assertFails(setDoc(ref, { ...validAssessment, phase: 'practice' }));
    await assertFails(setDoc(ref, { ...validAssessment, ageGroupAtTest: 5 }));
    await assertFails(setDoc(ref, { ...validAssessment, rngSeed: '' }));
    await assertFails(setDoc(ref, { ...validAssessment, rngSeed: 'x'.repeat(129) }));
    await assertFails(setDoc(ref, { ...validAssessment, scores: 'not-a-map' }));
    await assertFails(setDoc(ref, { ...validAssessment, quality: null }));
    await assertFails(setDoc(ref, { ...validAssessment, config: [] }));
    await assertFails(
      setDoc(ref, { ...validAssessment, rawTrials: Array.from({ length: 201 }, () => ({})) }),
    );
    await assertFails(setDoc(ref, { ...validAssessment, extraField: true }));
  });

  it('Assessments sind unveränderlich: Update und Löschen sind verboten', async () => {
    await seed(`users/${ALICE}/children/${CHILD}/assessments/a1`, {
      ...validAssessment,
      timestamp: new Date(),
    });
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}/assessments/a1`);
    await assertFails(setDoc(ref, { ...validAssessment, rngSeed: 'tampered' }));
    await assertFails(updateDoc(ref, { rngSeed: 'tampered' }));
    await assertFails(deleteDoc(ref));
  });

  it('Fremder darf Assessments nicht lesen oder löschen', async () => {
    await seed(`users/${ALICE}/children/${CHILD}/assessments/a1`, {
      ...validAssessment,
      timestamp: new Date(),
    });
    const bob = asUser(BOB);
    const ref = doc(bob, `users/${ALICE}/children/${CHILD}/assessments/a1`);
    await assertFails(getDoc(ref));
    await assertFails(deleteDoc(ref));
  });
});

describe('firestore.rules — TrainingSessions (Lifecycle, Schema & Größenlimits)', () => {
  it('Betreuer darf eine in-progress Trainingssitzung (Protokoll & Standalone) anlegen und lesen', async () => {
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}/trainingSessions/t1`);
    await assertSucceeds(setDoc(ref, { ...seededInProgress, timestamp: serverTimestamp() }));
    await assertSucceeds(getDoc(ref));

    const standaloneRef = doc(db, `users/${ALICE}/children/${CHILD}/trainingSessions/t2`);
    await assertSucceeds(
      setDoc(standaloneRef, {
        sessionDay: 0,
        mode: 'standalone',
        ageGroupAtTest: 4,
        rngSeed: 'standalone-seed',
        exercises: [],
        checkpoint: { exerciseIndex: 0, exerciseId: 'side', engineState: {} },
        status: 'in-progress',
        timestamp: serverTimestamp(),
      }),
    );
  });

  it('Direktes Erstellen mit status completed oder ohne Server-Timestamp schlägt fehl', async () => {
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}/trainingSessions/t1`);
    await assertFails(
      setDoc(ref, {
        ...seededInProgress,
        status: 'completed',
        timestamp: serverTimestamp(),
        completedAt: serverTimestamp(),
      }),
    );
    await assertFails(setDoc(ref, seededInProgress));
    const { timestamp: _omitted, ...withoutTs } = seededInProgress;
    void _omitted;
    await assertFails(setDoc(ref, { ...withoutTs, createdAt: serverTimestamp() }));
  });

  it('Create mit ungültigen Feldern, > 30 Übungen oder überlangem Seed schlägt fehl', async () => {
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}/trainingSessions/t1`);
    const base = { ...seededInProgress, timestamp: serverTimestamp() };
    await assertFails(setDoc(ref, { ...base, sessionDay: -1 }));
    await assertFails(setDoc(ref, { ...base, sessionDay: 6 }));
    await assertFails(setDoc(ref, { ...base, ageGroupAtTest: 5 }));
    await assertFails(setDoc(ref, { ...base, rngSeed: 'x'.repeat(129) }));
    await assertFails(setDoc(ref, { ...base, mode: 'hacked' }));
    await assertFails(
      setDoc(ref, { ...base, exercises: Array.from({ length: 31 }, () => ({})) }),
    );
    await assertFails(setDoc(ref, { ...base, extraField: 'dos' }));
  });

  it('laufende Sitzung (in-progress) darf inkrementell aktualisiert werden', async () => {
    await seed(`users/${ALICE}/children/${CHILD}/trainingSessions/t1`, seededInProgress);
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}/trainingSessions/t1`);
    await assertSucceeds(updateDoc(ref, { exercises: [{ exerciseId: 'side' }] }));
    await assertSucceeds(
      updateDoc(ref, {
        checkpoint: { exerciseIndex: 1, exerciseId: 'chase', engineState: {} },
      }),
    );
  });

  it('Abschluss-Übergang (in-progress → completed) erfordert completedAt Server-Timestamp', async () => {
    await seed(`users/${ALICE}/children/${CHILD}/trainingSessions/t1`, {
      ...seededInProgress,
      checkpoint: { exerciseIndex: 0, exerciseId: 'side', engineState: {} },
    });
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}/trainingSessions/t1`);
    await assertFails(updateDoc(ref, { status: 'completed' }));
    await assertFails(updateDoc(ref, { status: 'completed', completedAt: new Date() }));
    await assertSucceeds(
      updateDoc(ref, {
        status: 'completed',
        checkpoint: deleteField(),
        completedAt: serverTimestamp(),
      }),
    );
  });

  it('Update mit > 30 Übungen, unbekannten Feldern oder completedAt während in-progress schlägt fehl', async () => {
    await seed(`users/${ALICE}/children/${CHILD}/trainingSessions/t1`, seededInProgress);
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}/trainingSessions/t1`);
    await assertFails(
      updateDoc(ref, { exercises: Array.from({ length: 31 }, () => ({ exerciseId: 'side' })) }),
    );
    await assertFails(updateDoc(ref, { completedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { unexpectedField: 'dos' }));
  });

  it('Ändern von Metadaten oder ungültiger Status-Übergang bei laufenden Sitzungen schlägt fehl', async () => {
    await seed(`users/${ALICE}/children/${CHILD}/trainingSessions/t1`, {
      ...seededInProgress,
      mode: 'training',
    });
    const db = asUser(ALICE);
    const ref = doc(db, `users/${ALICE}/children/${CHILD}/trainingSessions/t1`);
    await assertFails(updateDoc(ref, { sessionDay: 2 }));
    await assertFails(updateDoc(ref, { ageGroupAtTest: 4 }));
    await assertFails(updateDoc(ref, { rngSeed: 'tampered-seed' }));
    await assertFails(updateDoc(ref, { timestamp: serverTimestamp() }));
    await assertFails(updateDoc(ref, { mode: 'standalone' }));
    await assertFails(updateDoc(ref, { status: 'cancelled' }));
    await assertFails(updateDoc(ref, { status: 'archived' }));
  });

  it('abgeschlossene Sitzung und Alt-Dokument ohne status-Feld sind unveränderlich', async () => {
    await seed(`users/${ALICE}/children/${CHILD}/trainingSessions/t1`, seededCompleted);
    await seed(`users/${ALICE}/children/${CHILD}/trainingSessions/t2`, seededSessionBase);
    const db = asUser(ALICE);
    await assertFails(
      updateDoc(doc(db, `users/${ALICE}/children/${CHILD}/trainingSessions/t1`), {
        exercises: [{ exerciseId: 'maze' }],
      }),
    );
    await assertFails(
      updateDoc(doc(db, `users/${ALICE}/children/${CHILD}/trainingSessions/t2`), {
        sessionDay: 2,
      }),
    );
  });

  it('Besitzer darf Trainingssitzungen löschen (Spielstand-Reset), Fremder nicht', async () => {
    await seed(`users/${ALICE}/children/${CHILD}/trainingSessions/t1`, seededInProgress);
    const bob = asUser(BOB);
    await assertFails(deleteDoc(doc(bob, `users/${ALICE}/children/${CHILD}/trainingSessions/t1`)));
    const alice = asUser(ALICE);
    await assertSucceeds(
      deleteDoc(doc(alice, `users/${ALICE}/children/${CHILD}/trainingSessions/t1`)),
    );
  });
});

describe('firestore.rules — Legacy & Fremdpfade gesperrt', () => {
  it('Legacy testResults-Collection ist komplett gesperrt', async () => {
    const db = asUser(ALICE);
    await assertFails(getDoc(doc(db, 'testResults/x')));
    await assertFails(setDoc(doc(db, 'testResults/x'), { foo: 'bar' }));
  });

  it('Betreuer darf nicht in den Teilbaum eines anderen uid schreiben', async () => {
    const db = asUser(ALICE);
    await assertFails(setDoc(doc(db, `users/${BOB}/children/${CHILD}`), validChildCreate));
  });
});

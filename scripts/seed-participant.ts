#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

// 1. Load env/.env before initializing Firebase
const scriptDir = path.dirname(new URL(import.meta.url).pathname);
for (const envPath of [
  path.resolve(process.cwd(), 'env/.env'),
  path.resolve(process.cwd(), '../../env/.env'),
  path.resolve(scriptDir, '../env/.env'),
  path.resolve(scriptDir, '../../../env/.env'),
]) {
  if (fs.existsSync(envPath)) {
    try {
      process.loadEnvFile(envPath);
      break;
    } catch {
      // ignore
    }
  }
}

import type { AgeGroup, StudyGroup } from '../src/data/schema';

const PRODUCTION_PROJECT_ID = 'mindcat-focus-training';
const EMULATOR_DEFAULT_EMAIL = 'test-supervisor@mindcat.local';
const EMULATOR_DEFAULT_PASSWORD = 'Test123456!';

function printHelp(): void {
  console.log(`
Mindcat Focus Training — Participant Seeder (Option 1)

Wissenschaftlich valide Simulation eines vollständigen Probanden
(Child ANT Baseline → Trainingstage → Post-Test) mit direkter
Persistenz in Firestore (Qual/Dev/Emulator).

Verwendung:
  npm run seed:participant [Optionen]

Optionen:
  -a, --age <4|6>       Altersgruppe des Kindes (Default: 6)
  -n, --name <string>   Anzeigename / Pseudonym des Kindes
  -g, --group <group>   Studiengruppe: 'trained' | 'control' (Default: 'trained')
  -d, --days <0-5>      Anzahl der Trainingstage (Default: 5)
      --no-post         Post-Assessment überspringen (Default: false)
  -s, --seed <string>   RNG-Seed für deterministische Simulation
  -e, --email <email>   E-Mail des Betreuers (nur im Emulator mit Default)
  -p, --password <pw>   Passwort des Betreuers (nur im Emulator mit Default)
      --emulator        Verbindung zu lokalem Firebase-Emulator herstellen
      --allow-remote    Explizite Freigabe für Remote-Qual-/Dev-Projekte
                        (erfordert --email/--password oder SEED_USER_*;
                         Produktion '${PRODUCTION_PROJECT_ID}' bleibt gesperrt)
  -h, --help            Hilfe anzeigen
`);
}

function resolveCredentialsAndGuard(params: {
  useEmulator: boolean;
  allowRemote: boolean;
  projectId: string;
  emailArg?: string;
  passwordArg?: string;
}): { email: string; password: string } {
  const explicitEmail = params.emailArg || process.env.SEED_USER_EMAIL;
  const explicitPassword = params.passwordArg || process.env.SEED_USER_PASSWORD;

  if (params.useEmulator) {
    return {
      email: explicitEmail || EMULATOR_DEFAULT_EMAIL,
      password: explicitPassword || EMULATOR_DEFAULT_PASSWORD,
    };
  }

  const projectId = params.projectId.trim();
  if (projectId === PRODUCTION_PROJECT_ID) {
    console.error(
      `❌ Abbruch: Seeding gegen das Produktionsprojekt "${PRODUCTION_PROJECT_ID}" ist strikt verboten! ` +
        'Nutze --emulator oder ein separates Qual-/Dev-Projekt.',
    );
    process.exit(1);
  }
  if (!projectId) {
    console.error(
      '❌ Abbruch: VITE_FIREBASE_PROJECT_ID ist nicht gesetzt. Für lokale Tests --emulator verwenden.',
    );
    process.exit(1);
  }
  if (!params.allowRemote) {
    console.error(
      `❌ Abbruch: Remote-Zugriff auf Projekt "${projectId}" erfordert explizit --allow-remote ` +
        '(oder --emulator für lokale Läufe).',
    );
    process.exit(1);
  }
  if (!explicitEmail || !explicitPassword) {
    console.error(
      '❌ Abbruch: Remote-Seeding (--allow-remote) verlangt explizite Zugangsdaten ' +
        '(--email / SEED_USER_EMAIL und --password / SEED_USER_PASSWORD).',
    );
    process.exit(1);
  }
  if (explicitPassword === EMULATOR_DEFAULT_PASSWORD) {
    console.error(
      '❌ Abbruch: Das Emulator-Standardpasswort darf nicht gegen ein Remote-Firebase-Projekt verwendet werden.',
    );
    process.exit(1);
  }

  return { email: explicitEmail, password: explicitPassword };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      age: { type: 'string', short: 'a', default: '6' },
      name: { type: 'string', short: 'n' },
      group: { type: 'string', short: 'g', default: 'trained' },
      days: { type: 'string', short: 'd', default: '5' },
      'no-post': { type: 'boolean', default: false },
      seed: { type: 'string', short: 's' },
      email: { type: 'string', short: 'e' },
      password: { type: 'string', short: 'p' },
      emulator: { type: 'boolean', default: false },
      'allow-remote': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    allowPositionals: false,
  });

  if (values.help) {
    printHelp();
    process.exit(0);
  }

  const ageNum = parseInt(values.age ?? '6', 10);
  if (ageNum !== 4 && ageNum !== 6) {
    console.error('❌ Ungültige Altersgruppe:', values.age, '(nur 4 oder 6 erlaubt)');
    process.exit(1);
  }
  const ageGroup: AgeGroup = ageNum as AgeGroup;

  const daysNum = parseInt(values.days ?? '5', 10);
  if (isNaN(daysNum) || daysNum < 0 || daysNum > 5) {
    console.error('❌ Ungültige Trainingstage:', values.days, '(nur 0 bis 5 erlaubt)');
    process.exit(1);
  }

  const studyGroup = (values.group ?? 'trained') as StudyGroup;
  if (studyGroup !== 'trained' && studyGroup !== 'control') {
    console.error('❌ Ungültige Studiengruppe:', values.group, "(nur 'trained' oder 'control' erlaubt)");
    process.exit(1);
  }

  const useEmulator = Boolean(values.emulator) || Boolean(process.env.FIRESTORE_EMULATOR_HOST);
  const { email, password } = resolveCredentialsAndGuard({
    useEmulator,
    allowRemote: Boolean(values['allow-remote']),
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || '',
    emailArg: values.email,
    passwordArg: values.password,
  });
  const withPost = !values['no-post'] && daysNum === 5;

  // 2. Dynamically import Firebase and app modules after guard checks pass
  const {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    connectAuthEmulator,
  } = await import('firebase/auth');
  const { connectFirestoreEmulator } = await import('firebase/firestore');
  const { auth, db } = await import('../src/services/firebase');
  const { seedParticipant } = await import('../src/validation/seedParticipant');

  // Double-check configured Firebase app projectId when running remotely
  if (!useEmulator && db.app.options.projectId === PRODUCTION_PROJECT_ID) {
    console.error(
      `❌ Abbruch: Seeding gegen das Produktionsprojekt "${PRODUCTION_PROJECT_ID}" ist strikt verboten!`,
    );
    process.exit(1);
  }

  // Emulator-Support
  if (useEmulator) {
    const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
    const [host = '127.0.0.1', portStr = '8080'] = firestoreHost.split(':');
    connectFirestoreEmulator(db, host, parseInt(portStr || '8080', 10));

    const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
    connectAuthEmulator(auth, authHost.startsWith('http') ? authHost : `http://${authHost}`);
    console.log(`🔧 Verbunden mit lokalem Firebase Emulator (${firestoreHost} / ${authHost})`);
  }

  console.log(`🔐 Authentifiziere als Betreuer: ${email}...`);

  let uid: string;
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    uid = cred.user.uid;
  } catch (signInErr: unknown) {
    const errCode = (signInErr as { code?: string })?.code;
    if (
      errCode === 'auth/user-not-found' ||
      errCode === 'auth/invalid-credential' ||
      errCode === 'auth/invalid-login-credentials'
    ) {
      try {
        console.log(`ℹ️ Betreuer existiert noch nicht — erstelle neuen Account: ${email}...`);
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        uid = cred.user.uid;
      } catch (createErr: unknown) {
        const msg = createErr instanceof Error ? createErr.message : String(createErr);
        console.error(`❌ Fehler bei der Erstellung des Betreuers (${email}):`, msg);
        process.exit(1);
      }
    } else {
      const msg = signInErr instanceof Error ? signInErr.message : String(signInErr);
      console.error(`❌ Authentifizierungsfehler (${email}):`, msg);
      process.exit(1);
    }
  }

  console.log(`✅ Authentifiziert! Betreuer-UID: ${uid}`);
  console.log(`🚀 Starte Probanden-Generierung...`);

  try {
    const result = await seedParticipant({
      uid,
      ageGroup,
      displayName: values.name,
      studyGroup,
      days: daysNum,
      withPost,
      seed: values.seed,
    });

    console.log('\n============================================================');
    console.log('🎉 Proband erfolgreich generiert & in Firestore gespeichert!');
    console.log('============================================================');
    console.log(`👤 Betreuer       : ${email} (UID: ${uid})`);
    console.log(`🧒 Kind           : ${result.displayName} (Alter: ${result.ageGroup} Jahre, ID: ${result.childId})`);
    console.log(`📊 Studiengruppe  : ${result.studyGroup}`);
    console.log(`📋 Baseline ANT   : ID: ${result.baselineId}`);
    console.log(`                    Conflict Effect : ${result.baselineScores.conflict} ms`);
    console.log(`                    Alerting Effect : ${result.baselineScores.alerting} ms`);
    console.log(`                    Orienting Effect: ${result.baselineScores.orienting} ms`);
    console.log(`                    Genauigkeit     : ${(100 - result.baselineScores.errorRate).toFixed(1)} %`);
    console.log(`🏋️ Trainingstage  : ${result.sessionIds.length} Sitzungen abgeschlossen`);

    if (result.postId && result.postScores) {
      const conflictImprovement = result.baselineScores.conflict - result.postScores.conflict;
      console.log(`📋 Post-Test ANT  : ID: ${result.postId}`);
      console.log(`                    Conflict Effect : ${result.postScores.conflict} ms (Gain: ${conflictImprovement > 0 ? '+' : ''}${conflictImprovement} ms)`);
      console.log(`                    Alerting Effect : ${result.postScores.alerting} ms`);
      console.log(`                    Orienting Effect: ${result.postScores.orienting} ms`);
      console.log(`                    Genauigkeit     : ${(100 - result.postScores.errorRate).toFixed(1)} %`);
    }

    console.log('============================================================');
    console.log('👉 Das Kind ist sofort im Betreuer-Dashboard verfügbar.');
    console.log(`   Melde dich im Webinterface (${email}) an, um alle Charts zu sehen!`);
    console.log('============================================================\n');
    process.exit(0);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('❌ Fehler beim Erstellen der Probandendaten:', msg);
    process.exit(1);
  }
}

main();

# Setup: Firebase & lokale Entwicklung

## 1. Voraussetzungen

- Node.js ≥ 22, npm
- Firebase-CLI: `npm install -g firebase-tools`
- Java 21 (nur für lokale Firestore-Emulator-Tests)

## 2. Firebase-Projekt einrichten (einmalig)

1. [Firebase Console](https://console.firebase.google.com) → Projekt erstellen (z. B. `mindcat-focus-training-qual` / `mindcat-focus-training`).
2. **Authentication** aktivieren: Build → Authentication → Sign-in method → **E-Mail/Passwort** und **Google** aktivieren.
3. **Firestore** anlegen: Build → Firestore Database → Datenbank erstellen (Region z. B. `europe-west6`, Produktionsmodus — die Rules kommen aus diesem Repo).
4. **Web-App registrieren:** Projekteinstellungen → Allgemein → Meine Apps → Web-App hinzufügen. Die angezeigte SDK-Konfiguration liefert die Werte für `env/.env`.

## 3. Lokale Konfiguration

Vite lädt Umgebungsvariablen aus dem Verzeichnis `env/` (`envDir: 'env'` in der Vite-Konfiguration).

```bash
cp env/.env.example env/.env   # dann die VITE_FIREBASE_*-Werte aus der Console eintragen
npm install
npm run dev
```

Ohne ausgefüllte `env/.env` (bzw. `env/.env.qual` / `env/.env.production` für Mode-Builds) verbindet die App nicht mit Firebase (Login schlägt fehl).

## 4. Security Rules deployen

`.firebaserc` ist bereits für `qual` (`mindcat-focus-training-qual`, Default) und `production` (`mindcat-focus-training`) vorkonfiguriert:

```bash
firebase login
firebase use qual                    # oder: firebase use production
firebase deploy --only firestore:rules
```

Die Rules (`firestore.rules`) binden alle Daten strikt an den eingeloggten Betreuer (`users/{uid}/**`):
- **`assessments`**: strikt append-only (Server-Timestamp bei Create, kein Update/Delete).
- **`trainingSessions`**: Server-Timestamp bei Create; Updates ausschließlich im Status `in-progress` (für Level-Checkpointing) bei unveränderlichen Metadaten (`sessionDay`, `ageGroupAtTest`, `rngSeed`, Zeitstempel); Löschen durch den Betreuer für Spielstand-Resets erlaubt.
- **Sonstige Pfade (inkl. Legacy `testResults`)**: vollständig gesperrt.

## 5. Emulator (empfohlen für Entwicklung & Rules-Tests)

```bash
firebase emulators:start
```

- Firestore: `localhost:8080`, Auth: `localhost:9099`, UI: `localhost:4000`

Die automatisierten Security-Rules- und E2E-Tests starten den Firestore-Emulator automatisch:

```bash
npm run test:rules   # Firestore Security Rules Tests
npm run test:e2e     # E2E-Datenbank-Lifecycle-Tests
```

Für manuelle App-Läufe gegen den Emulator können `connectFirestoreEmulator` / `connectAuthEmulator` in `src/services/firebase.ts` hinter `import.meta.env.DEV` eingebunden werden.

## 6. Qualitäts-Checks

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # ESLint
npm test            # Vitest (Scoring-, RNG-, Schema- & Komponenten-Tests)
npm run pilot       # Längsschnitt-Pilottest (5-Tage-Simulation)
npm run build       # Produktions-Build
```

## 7. GitHub Actions CI/CD & Deployment

Die automatisierte CI/CD-Pipeline (`.github/workflows/deploy.yml`) führt bei jedem Push und Pull Request automatische Quality-Checks aus und deployt Hosting sowie Firestore Security Rules atomar auf Firebase.

### Pipeline-Übersicht

1. **Quality Gates (`test`)**:
   - Läuft auf allen Branches, PRs und Tags.
   - Führt `typecheck`, `lint`, `test`, `pilot`, `test:rules` und `test:e2e` aus.
   - Nutzt Node.js 22 LTS und Java 21 Temurin mit zwischengespeicherten Firebase-Emulatoren.
2. **Staging / Qual (`deploy-qual`)**:
   - Automatisches Deployment bei Push auf `main` (oder manuell via `workflow_dispatch`).
   - Deployt Hosting & Firestore Security Rules auf die Staging-Umgebung (`qual`).
3. **Produktion (`deploy-prod`)**:
   - Automatisches Deployment bei Push von Versions-Tags (`v*`, z. B. `v1.0.0`) (oder manuell via `workflow_dispatch`).
   - Deployt Hosting & Firestore Security Rules auf die Produktivumgebung (`production`).

### Ausführliche Dokumentation

Eine vollständige Anleitung zu CI/CD, GitHub Environments, Secrets, Google Cloud Service Account IAM-Rollen, manuellem Deployment und Troubleshooting finden Sie in:

👉 **[docs/DEPLOYMENT.md](DEPLOYMENT.md)**



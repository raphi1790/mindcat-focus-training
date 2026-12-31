# Mindcat Focus Training

Wissenschaftlich fundierte Web-Implementierung des Aufmerksamkeitstrainings für Kinder im Alter von 4 und 6 Jahren nach **Rueda et al. (2005, PNAS)** mit integriertem **Child Attention Network Test (Child ANT)**, Betreuer-Dashboard und Firebase/Firestore-Persistenz.

---

## Wissenschaftlicher Hintergrund & Scope

- **Diagnostik (Child ANT)**: Visuell minimaler, reaktionszeit-reiner Attention Network Test (Baseline vor Tag 1, Post-Test nach Tag 5) mit onset-genauer RT-Messung (`performance.now()` + `requestAnimationFrame`), reproduzierbarem Seeded RNG, Median-RT-Scoring und Studien-Exclusion bei Fehlerrate > 40 %.
- **Training (5 Tage, 8 Rueda-Übungstypen)**: Side, Chase, Maze, Anticipation (×2), Discrimination (×2), Number, Number-Stroop sowie Farmer (**nur für 6-Jährige**) mit exakten Level-Advancement-Parametern (`a`/`b`/`c` gemäß [ADR 0004](docs/adr/0004-scientific-rueda-exercise-and-ant-specifications.md)).
- **Grundprinzip**: Tests bleiben visuell clean und frei von RT-verzerrenden Effekten; das Training darf spielerisch motivieren.

---

## Architektur & Stack

- **Frontend**: React 19 · Vite 8 (`envDir: 'env'`) · Tailwind CSS 4 (`@tailwindcss/vite`) · TypeScript
- **Persistenz & Auth**: Firebase Authentication (E-Mail/Passwort, Google) & Cloud Firestore mit Zod-Validierung an der Datenbankgrenze (`src/data/schema/`). Alle Kinderdaten liegen betreuer-isoliert unter `users/{uid}/children/{childId}/{assessments,trainingSessions}`.
- **Eingabe**: Einheitliche Abstraktion in `src/platform/input/` für Tastatur und Arcade-Hardware (Joystick + Arcade-Buttons).
- **Testing**: Vitest (Unit-, Komponenten-, Schema- und 5-Tage-Pilottest) sowie Firestore-Emulator-Tests für Security Rules und E2E-Lifecycle.

---

## Schnellstart

Voraussetzungen: **Node.js ≥ 22**, npm und (für Emulator-Tests) Java 21 + Firebase CLI.

```bash
# 1. Firebase-Umgebungsvariablen anlegen und ausfüllen
cp env/.env.example env/.env

# 2. Abhängigkeiten installieren
npm install

# 3. Entwicklungsserver starten
npm run dev
```

Ohne konfigurierte `env/.env` kann die App keine Verbindung zu Firebase herstellen. Details zur Einrichtung finden sich in [docs/SETUP.md](docs/SETUP.md).

---

## Wichtige Befehle

```bash
npm run dev          # Lokalen Vite-Dev-Server starten
npm run build        # Produktions-Build erstellen
npm run typecheck    # TypeScript-Typprüfung (tsc --noEmit)
npm run lint         # ESLint prüfen
npm test             # Vitest Unit- & Integrationstests
npm run pilot        # Längsschnitt-Pilottest (5-Tage-Simulation 4J/6J)
npm run test:rules       # Firestore Security Rules Tests (Emulator)
npm run test:e2e         # E2E-Lifecycle-Tests (Emulator)
npm run record:walkthrough # Live-Trainingsdurchlauf als Video aufzeichnen (Emulator)
```

---

## Walkthrough-Video (Live-Trainingsdurchlauf)

Ein aufgezeichneter Echtlauf von Trainingstag 1 (6-Jahre-Kohorte: Dashboard → Einführungskarten → Live-Gameplay mit Levelwechseln & Fehler-Feedback → Belohnungsbildschirme) liegt inklusive Zeitstempel-Übersicht im Repository:

- **Video:** [docs/walkthrough/walkthrough-day1.webm](docs/walkthrough/walkthrough-day1.webm) *(am besten in Chrome/Firefox/VLC öffnen)*
- **Kapitel- & Fehlerprotokoll:** [docs/walkthrough/walkthrough-day1.md](docs/walkthrough/walkthrough-day1.md)

### Eigenen Walkthrough aufzeichnen

Das Skript startet lokale Firebase Auth- & Firestore-Emulatoren, legt eine Demo-Probandin mit abgeschlossenem Baseline-ANT an, spielt Tag 1 automatisiert über echte Tastatureingaben im headless Browser durch und speichert das komprimierte Video samt Kapitel-Protokoll unter `docs/walkthrough/`.

```bash
# Einmalig: Playwright-FFmpeg-Binary für Video-Aufzeichnung installieren
npx playwright-core install ffmpeg

# Live-Durchlauf aufzeichnen (benötigt lokalen Chrome/Chromium + Firebase CLI + Java)
npm run record:walkthrough
```

Optional lassen sich Zeitbudget und Ausgabeverzeichnis direkt an das Skript übergeben (z. B. `firebase emulators:exec --only auth,firestore "tsx scripts/record-walkthrough.ts --budget-ms 120000 --out-dir docs/walkthrough"`).

---

## Weiterführende Dokumentation

- **[AGENTS.md](AGENTS.md)** — Entwickler- und Agenten-Richtlinien, Workflow & Konventionen
- **[docs/SETUP.md](docs/SETUP.md)** — Firebase-Setup, lokale Umgebung (`env/.env`) und Emulator
- **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** — CI/CD-Pipeline (`.github/workflows/deploy.yml`), Umgebungen (`qual`/`production`) & Release-Checkliste
- **[docs/standards/coding-standards.md](docs/standards/coding-standards.md)** — Clean-Code-Standards & Quality Gates
- **[docs/adr/](docs/adr/)** — Architecture Decision Records (insbesondere [ADR 0002](docs/adr/0002-firebase-and-firestore-persistence.md) und [ADR 0004](docs/adr/0004-scientific-rueda-exercise-and-ant-specifications.md))

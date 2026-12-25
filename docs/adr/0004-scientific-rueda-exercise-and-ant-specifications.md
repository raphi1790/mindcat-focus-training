# 4. Wissenschaftliche Spezifikation der Rueda-Übungen & Child ANT

* Status: accepted
* Datum: 2026-10-13

## Kontext und Problemstellung

Die wissenschaftliche Grundlage des Projekts basiert auf **Rueda et al. (2005, PNAS)** (*"Training, maturation, and genetic influences on the development of executive attention"*) sowie dem kanonischen **Child ANT (Rueda et al., 2004, Neuropsychologia)**.
Um wissenschaftlich belastbare, reproduzierbare und vergleichbare Daten zu erheben, müssen Stimuli, Timing, Scoring-Regeln, Schwierigkeitsprogressionen und Kohorten-Zugehörigkeiten verbindlich festgehalten werden.

## Entscheidung

### 1. Scope & Kohorten
* **Alter**: Kohorten 4 und 6 Jahre. 6-Jährige absolvieren zusätzlich die Farmer-Übung (Inhibitionskontrolle).
* **Testbatterie**: Ausschließlich der **Child ANT** (Prä vor Tag 1, Post nach Tag 5).
* **Wissenschaftliche Grundregel**: Tests (ANT) bleiben minimalistisch, standardisiert und reaktionszeit-rein (keine RT-beeinflussenden Sounds/Animationen, Feedback nur im Übungsblock). Das Training ist motivierend und verspielt gestaltet.

### 2. Child ANT Spezifikation
* **Struktur**: 5 Fische horizontal, Stimulus oberhalb oder unterhalb der Fixation.
  * Cues: none, center, double, spatial.
  * Flanker: neutral, congruent, incongruent.
  * Blöcke: 1 Übungsblock (24 Trials mit Feedback) + 3 Testblöcke (je 48 = 144 Trials ohne Per-Trial-Feedback).
* **Geometrie & Exzentrizität (`ANT_GEOMETRY`)**: Bei ~55–60 cm Sitzabstand auf Standard-Desktop-Displays (~96–110 CSS ppi) werden die 5 Fische (`96 × 64 px`, `8 px` Lücke, Reihenbreite `512 px`) mit `±76 px` Zentrum-zu-Zentrum-Abstand zur Fixation (`+`) dargestellt (Verhältnis `76 / 512 ≈ 0.148`, angenähert an Rueda 2004: `1.0° / 8.84° ≈ 0.113`). Spatial-Cue (`*`) und Ziel-Fischreihe teilen exakt dasselbe vertikale Zentrum.
* **Timing & Präzision**:
  * Fixation: 400–1600 ms variabel. Cue: 150 ms. Post-Cue-Fixation: 450 ms (Cue-Target-SOA: 600 ms, Paint-synchronisiert via `nextPaint` + `deadlineAfter`).
  * Target-Antwortfenster (`targetMaxMs`) & Gesamt-Trial-Dauer (`totalTrialMs`) kohorten-spezifisch (`getAntConfigForAge`):
    * **Kohorte 6 Jahre**: `targetMaxMs = 1700 ms`, `totalTrialMs = 4050 ms` (kanonisch nach Rueda et al., 2004; Worst Case 3900 ms → Post-Target-ITI ≥ 150 ms).
    * **Kohorte 4 Jahre**: `targetMaxMs = 2500 ms`, `totalTrialMs = 4850 ms` (Rueda et al., 2005, Tabelle 1: normative Overall-RT 1500–1900 ms, inkongruent > 1800 ms; Worst Case 4700 ms → Post-Target-ITI ≥ 150 ms).
  * RT-Messung: Onset-genau nach tatsächlichem Paint via `requestAnimationFrame` + `performance.now()`.
* **Scoring & Ausschluss**:
  * Median-RT valider korrekter Trials (`rt >= 200 ms`) je Bedingung. Antizipatorische Antworten (`rt < 200 ms`) gelten weder in RT-Medianen noch in `accuracyByCondition` als korrekte Treffer und zählen in `overallErrorRate` als ungültig/fehlerhaft.
  * Conflict: $RT_{incongruent} - RT_{congruent}$; Alerting: $RT_{no-cue} - RT_{double-cue}$; Orienting: $RT_{center-cue} - RT_{spatial-cue}$.
  * **Exclusion**: Fehlerrate > 40 % führt zum Ausschluss (`quality.excluded = true`).

### 3. Trainingsübungen & Level-Advancement (Rueda-Parameter)
Parameter: `a` = Anzahl Level, `b` = Mindest-Trials zum Abschluss, `c` = Kriterium für Levelaufstieg (korrekte Trials in Folge), `maxTrials` = deterministische Obergrenze je Durchlauf (`3 × b`) gegen Endlosschleifen.

| # | Übung | a | b | c | maxTrials | Spezifikation & Mechanik |
|---|---|---|---|---|---|---|
| 1 | **Side** | 7 | 21 | 3 | 63 | Katze stufenlos in der offenen `ArenaWorld` auf Gras bewegen, Schlamm meiden; Gras schrumpft monoton bis Level 7. |
| 2 | **Chase** | 7 | 21 | 3 | 63 | Verfolgung: Katze per stufenloser 8-Wege-Bewegung unter einen vektor-gesteuerten Regenschirm führen. |
| 3 | **Maze** | 6 | 6 | 1 | 18 | Stufenlose Labyrinth-Steuerung mit Wand-Sliding & Corner-Assist. Wände blockieren ohne Bestrafung (`wallBump` als `rawEvents`, ~300 ms Cooldown). |
| 4 | **Anticipation** | 7 | 21 | 3 | 63 | Auftauchpunkt einer geradlinig im Winkel über den Teich schwimmenden Ente am Ufer vorhersagen (`ArenaWorld`). Varianten: durchgehend sichtbar vs. nach ~35 % unter Wasser verdeckt. |
| 5 | **Discrimination**| 7 | 21 | 3 | 63 | Multiattribut-Portrait merken. In der Delay-Variante verschwindet die Vorlage vollständig während der Auswahl. |
| 6 | **Number** | 5 | 45 | 9 | 135 | Arabische Ziffern aus zwei Mengen zuordnen (Symbol-Matching). |
| 7 | **Number-Stroop** | 6 | 18 | 3 (inkongr.) | 54 | Größere Menge wählen; Konflikt zwischen Anzahl und Ziffernwert. Frühe Level mit Früchten, spätere mit Ziffern. |
| 8 | **Farmer** | 7 | 66 | 6 (≥1 No-Go)| 198 | Go/No-Go Inhibitionskontrolle: Schaf = Go, Wolf = No-Go. **Nur Kohorte 6 Jahre**. |

* **Max-Level-Streak-Latch (`masteredMaxLevel`)**: Sobald auf dem Maximallevel `a` einmal `streak >= c` (inkl. etwaigem Qualifier wie ≥ 1 No-Go bei Farmer) erreicht wurde, bleibt `masteredMaxLevel = true` gelatcht, sodass spätere Fehler beim Auffüllen auf `b` (`minTrials`) die bereits erreichte Meisterung nicht löschen.
* **Endlosschleifen-Schutz (`maxTrials`)**: Erreicht ein Kind `totalTrials >= maxTrials` (`3 × b`), endet die Übung regulär und motivierend mit `done = true`; `highestLevel` dokumentiert real das erreichte Level (`1..a`).
* **Sitzungs-Zeitbudget (~30–45 Min., Rueda et al., 2005)**: Jeder der 5 Trainingstage absolviert zuerst seine Tages-Kernübungen und rotiert anschließend geordnet durch das altersgerechte Curriculum (`buildSessionRotation`), bis das konfigurierbare Zeitbudget (`SESSION_TARGET_DURATION_MS = 35 Min.`) erreicht ist (sauberer Abschluss stets nach Übungsende, niemals mitten im Trial; harte Sicherheitsgrenze `MAX_EXERCISES_PER_SESSION = 25` unterhalb des Firestore-Rules-Limits von 30).
* **Tagübergreifendes Level-Carry-Over (`computeCarryOverLevels`)**: Beim Erstkontakt startet eine Übung auf Level 1. An Folgetagen (und bei Wiederholungen innerhalb einer Sitzung) setzt das Kind auf dem zuvor erreichten `highestLevel` fort; wurde `maxLevel` bereits erreicht, erfolgt der Wiedereinstieg auf `max(1, maxLevel - 1)` zur Konsolidierung. Standalone- und unvollständige Sitzungen fließen nicht in den Protokoll-Carry-Over ein.

### 4. Deterministische Sequenzen & Persistenz
* **Seeded RNG**: Feste Tages-Seeds (`mindcat-v1:day{n}:{exerciseId}`, bei Wiederholung im selben Tag `:r{k}`) sorgen dafür, dass alle Kinder identische Bedingungen erhalten. Sub-RNG pro Trial garantiert Unabhängigkeit von vorherigen Zügen und StrictMode-Resilienz.
* **Checkpointing**: Trainingssitzungen starten als `in-progress`. Nach jedem Level-Aufstieg wird ein Checkpoint geschrieben (inkl. `masteredMaxLevel` und `rawEvents`). Bei Abbruch/Reload wird am Checkpoint fortgesetzt. Erst nach dem Tag wird der Status `completed`.

## Konsequenzen
* Alle Implementierungen und künftigen Tickets müssen diese Parameter und Toleranzen zwingend einhalten.
* Verifikation der Logik erfolgt über automatisierte Vitest-Tests.

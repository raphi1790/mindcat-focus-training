import type { ExerciseId } from '../data/schema';
import type { LevelConfig } from './engine';
import { EXERCISE_CONFIGS } from './exerciseConfigs';

/**
 * Zentrale Single Source of Truth für alle Rueda-Trainingsübungen und den
 * Child ANT (Issue #87, ADR 0004): kindgerechte Aufgabenbeschreibung
 * („Was muss ich tun?"), Steuerungssymbole und verständliche wissenschaftliche
 * Wirkungs-Erklärung („Was bewirkt das?") inkl. adaptiver Steigerungslogik.
 */

export type CatalogId = ExerciseId | 'child-ant';

export type AttentionNetwork =
  | 'executive'
  | 'orienting'
  | 'alerting'
  | 'working-memory'
  | 'visuomotor';

export type ControlScheme =
  | 'move-8way'
  | 'move-horizontal'
  | 'choice-lr'
  | 'select-confirm'
  | 'go-no-go';

export interface ControlBadge {
  icon: string;
  label: string;
  keyboard: string;
  arcade: string;
}

export interface AdaptiveProgression extends LevelConfig {
  streakNote?: string;
  harderByLevel: string;
}

interface CatalogEntryBase {
  label: string;
  shortTitle: string;
  icon: string;
  minAge: 4 | 6;
  network: AttentionNetwork;
  networkBadge: string;
  controlScheme: ControlScheme;
  controlLabel: string;
  controls: readonly ControlBadge[];
  childTask: string;
  childGoal: string;
  childAvoid?: string;
  cognitiveFunction: string;
  scienceSummary: string;
  everydayRelevance: string;
}

export interface ExerciseCatalogEntry extends CatalogEntryBase {
  id: ExerciseId;
  isAssessment: false;
  progression: AdaptiveProgression;
}

export interface ChildAntCatalogEntry extends CatalogEntryBase {
  id: 'child-ant';
  isAssessment: true;
  progression: null;
  assessmentNote: string;
}

export type CatalogEntry = ExerciseCatalogEntry | ChildAntCatalogEntry;

export const NETWORK_META: Record<
  AttentionNetwork,
  { label: string; badge: string; toneClass: string }
> = {
  executive: {
    label: 'Exekutive Kontrolle',
    badge: '🎯 Exekutive Kontrolle',
    toneClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  orienting: {
    label: 'Orienting & Antizipation',
    badge: '🧭 Orienting & Antizipation',
    toneClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  alerting: {
    label: 'Alerting & Daueraufmerksamkeit',
    badge: '⚡ Daueraufmerksamkeit',
    toneClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  'working-memory': {
    label: 'Arbeitsgedächtnis',
    badge: '🧠 Arbeitsgedächtnis',
    toneClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  visuomotor: {
    label: 'Visuomotorik & Planung',
    badge: '🐾 Visuomotorik & Planung',
    toneClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

export const CONTROL_SCHEME_META: Record<
  ControlScheme,
  { label: string; badges: readonly ControlBadge[] }
> = {
  'move-8way': {
    label: 'Joystick / Pfeiltasten 8-Wege',
    badges: [
      {
        icon: '🕹️',
        label: '8-Wege bewegen',
        keyboard: 'Pfeiltasten / WASD',
        arcade: 'Joystick (alle Richtungen)',
      },
    ],
  },
  'move-horizontal': {
    label: 'Links / Rechts bewegen',
    badges: [
      {
        icon: '↔️',
        label: 'Links / Rechts',
        keyboard: '← / → (oder A / D)',
        arcade: 'Joystick links / rechts',
      },
    ],
  },
  'choice-lr': {
    label: 'Links / Rechts wählen',
    badges: [
      {
        icon: '👈👉',
        label: 'Seite wählen',
        keyboard: '← / →',
        arcade: 'Joystick oder Arcade-Buttons links / rechts',
      },
    ],
  },
  'select-confirm': {
    label: 'Auswählen + Bestätigen',
    badges: [
      {
        icon: '↔️',
        label: 'Auswahl wechseln',
        keyboard: '← / →',
        arcade: 'Joystick links / rechts',
      },
      {
        icon: '🔘',
        label: 'Bestätigen',
        keyboard: 'Enter / Leertaste',
        arcade: 'Arcade-Button',
      },
    ],
  },
  'go-no-go': {
    label: 'Schnell drücken / Stillhalten',
    badges: [
      {
        icon: '🔘',
        label: 'Beim Schaf drücken',
        keyboard: 'Enter / Leertaste',
        arcade: 'Arcade-Button',
      },
      {
        icon: '✋',
        label: 'Beim Wolf stoppen',
        keyboard: 'Nichts drücken',
        arcade: 'Hände weg',
      },
    ],
  },
};

export const EXERCISE_CATALOG: Record<ExerciseId, ExerciseCatalogEntry> = {
  side: {
    id: 'side',
    isAssessment: false,
    label: 'Side (Motorische Kontrolle)',
    shortTitle: 'Gras statt Schlamm',
    icon: '🐱',
    minAge: 4,
    network: 'visuomotor',
    networkBadge: NETWORK_META.visuomotor.badge,
    controlScheme: 'move-8way',
    controlLabel: CONTROL_SCHEME_META['move-8way'].label,
    controls: CONTROL_SCHEME_META['move-8way'].badges,
    childTask:
      'Steuere die Katze sicher zum grünen Gras am Rand. Pass auf den braunen Schlamm und die Pfützen auf!',
    childGoal: 'Grünes Gras erreichen',
    childAvoid: 'Schlamm & Pfützen',
    cognitiveFunction: 'Visuomotorische Präzision & Umwegplanung',
    scienceSummary:
      'Trainiert die feinmotorische Steuerung und gezielte Richtungswechsel. Das Kind lernt, Bewegungen vorausschauend anzupassen und Hindernisse aktiv zu umgehen.',
    everydayRelevance:
      'Hilft beim Malen innerhalb von Linien, beim Geschicklichkeitsspiel und beim sicheren Bewegen in engen Räumen.',
    progression: {
      ...EXERCISE_CONFIGS.side,
      harderByLevel:
        'Die Grasfläche schrumpft von allen 4 Seiten bis auf ein schmales Zielfeld; ab Level 3 versperren zusätzliche Schlammpfützen den direkten Weg.',
    },
  },
  chase: {
    id: 'chase',
    isAssessment: false,
    label: 'Chase (Verfolgung)',
    shortTitle: 'Fang den Schirm!',
    icon: '🌂',
    minAge: 4,
    network: 'alerting',
    networkBadge: NETWORK_META.alerting.badge,
    controlScheme: 'move-8way',
    controlLabel: CONTROL_SCHEME_META['move-8way'].label,
    controls: CONTROL_SCHEME_META['move-8way'].badges,
    childTask:
      'Der Regenschirm saust davon! Lenke die Katze schnell hinterher und fang ihn ein, bevor die Zeit abläuft.',
    childGoal: 'Regenschirm einfangen',
    childAvoid: 'Zeitablauf',
    cognitiveFunction: 'Objektverfolgung & Daueraufmerksamkeit (Sustained Attention)',
    scienceSummary:
      'Fördert anhaltende Aufmerksamkeit und dynamisches Reagieren auf bewegte Ziele. Das Kind muss seinen Fokus unter Zeitdruck konstant am Zielobjekt halten.',
    everydayRelevance:
      'Unterstützt konzentriertes Dranbleiben bei längeren Aufgaben und schnelle Blick-Hand-Koordination beim Spielen.',
    progression: {
      ...EXERCISE_CONFIGS.chase,
      harderByLevel:
        'Der Schirm bewegt sich schneller, wechselt öfter die Richtung, weicht häufiger vor der Katze aus und das Zeitlimit pro Durchlauf sinkt.',
    },
  },
  maze: {
    id: 'maze',
    isAssessment: false,
    label: 'Maze (Antizipation/Planung)',
    shortTitle: 'Weg durchs Labyrinth',
    icon: '🧩',
    minAge: 4,
    network: 'visuomotor',
    networkBadge: NETWORK_META.visuomotor.badge,
    controlScheme: 'move-8way',
    controlLabel: CONTROL_SCHEME_META['move-8way'].label,
    controls: CONTROL_SCHEME_META['move-8way'].badges,
    childTask:
      'Finde mit der Katze den Weg durch das Labyrinth bis zum grünen Gras. Keine Sorge: Wände halten dich nur kurz auf.',
    childGoal: 'Gras am Ausgang finden',
    cognitiveFunction: 'Räumliche Vorausplanung & Handlungssteuerung',
    scienceSummary:
      'Trainiert vorausschauendes Denken: Vor dem Lossteuern wird der Weg mit den Augen abgesucht, Sackgassen werden erkannt und Umwege flexibel geplant.',
    everydayRelevance:
      'Stärkt planvolles Vorgehen beim Puzzeln, Bauen oder Lösen von mehrstufigen Alltagsaufgaben.',
    progression: {
      ...EXERCISE_CONFIGS.maze,
      harderByLevel:
        'Das Raster wächst von übersichtlichen 7×7-Labyrinthen (Level 1–2) über 9×9 (Level 3–4) bis zu verzweigten 11×11-Wegen (Level 5–6).',
    },
  },
  'anticipation-visible': {
    id: 'anticipation-visible',
    isAssessment: false,
    label: 'Anticipation – sichtbar',
    shortTitle: 'Ente fangen',
    icon: '🦆',
    minAge: 4,
    network: 'orienting',
    networkBadge: NETWORK_META.orienting.badge,
    controlScheme: 'move-horizontal',
    controlLabel: CONTROL_SCHEME_META['move-horizontal'].label,
    controls: CONTROL_SCHEME_META['move-horizontal'].badges,
    childTask:
      'Schau gut hin, wohin die Ente über den Teich schwimmt. Lauf am Ufer schon dorthin, wo sie ankommen wird!',
    childGoal: 'Am Landepunkt warten',
    childAvoid: 'Zu spät ankommen',
    cognitiveFunction: 'Vektor-Antizipation & räumliches Orienting',
    scienceSummary:
      'Übt die visuelle Aufmerksamkeitsausrichtung (Orienting) und zeitliche Vorhersage. Das Kind liest die Schwimmrichtung der Ente ab und bewegt sich vorausschauend zum Zielpunkt.',
    everydayRelevance:
      'Hilft beim Fangen eines Balls, beim Einschätzen von Bewegungen im Straßenverkehr und beim vorausschauenden Reagieren.',
    progression: {
      ...EXERCISE_CONFIGS['anticipation-visible'],
      harderByLevel:
        'Die Ente überquert den Teich schneller und das Fangfenster am Ufer wird kürzer.',
    },
  },
  'anticipation-invisible': {
    id: 'anticipation-invisible',
    isAssessment: false,
    label: 'Anticipation – unsichtbar',
    shortTitle: 'Tauch-Ente finden',
    icon: '🌊',
    minAge: 4,
    network: 'orienting',
    networkBadge: NETWORK_META.orienting.badge,
    controlScheme: 'move-horizontal',
    controlLabel: CONTROL_SCHEME_META['move-horizontal'].label,
    controls: CONTROL_SCHEME_META['move-horizontal'].badges,
    childTask:
      'Die Ente taucht unter den Seerosen ab! Stell dir ihren Weg weiter vor und warte am richtigen Punkt am Ufer.',
    childGoal: 'Unsichtbaren Zielpunkt erahnen',
    childAvoid: 'Falscher Uferabschnitt',
    cognitiveFunction: 'Mentale Bahn-Extrapolation & räumliches Arbeitsgedächtnis',
    scienceSummary:
      'Erweitert die Antizipation um ein Gedächtnis-Element: Nachdem die Ente nach etwa einem Drittel der Strecke abtaucht, muss ihre Richtung im Kopf weitergedacht werden.',
    everydayRelevance:
      'Fördert innere Vorstellungskraft, Konzentration ohne dauerhaften Blickkontakt und zeitliche Planung.',
    progression: {
      ...EXERCISE_CONFIGS['anticipation-invisible'],
      harderByLevel:
        'Die Ente taucht immer hinter der Abdeckung ab; mit jedem Level steigt ihre Geschwindigkeit und das Fangfenster wird enger.',
    },
  },
  discrimination: {
    id: 'discrimination',
    isAssessment: false,
    label: 'Discrimination',
    shortTitle: 'Welches Kätzchen passt?',
    icon: '🐾',
    minAge: 4,
    network: 'working-memory',
    networkBadge: NETWORK_META['working-memory'].badge,
    controlScheme: 'select-confirm',
    controlLabel: CONTROL_SCHEME_META['select-confirm'].label,
    controls: CONTROL_SCHEME_META['select-confirm'].badges,
    childTask:
      'Schau dir das Kätzchen oben genau an. Such unten das eine Kätzchen heraus, das genau gleich aussieht!',
    childGoal: 'Exakten Zwilling wählen',
    childAvoid: 'Verwechseln bei kleinen Details',
    cognitiveFunction: 'Selektive Aufmerksamkeit & Detaildiskrimination',
    scienceSummary:
      'Trainiert das genaue Vergleichen mehrerer Merkmale (z. B. Farbe, Form, Zubehör). Das Kind lernt, unwichtige Ähnlichkeiten zu ignorieren und gezielt auf Unterschiede zu achten.',
    everydayRelevance:
      'Hilft beim Unterscheiden ähnlicher Buchstaben oder Zahlen (z. B. b/d, 6/9) und beim genauen Beobachten.',
    progression: {
      ...EXERCISE_CONFIGS.discrimination,
      harderByLevel:
        'Es stehen immer mehr Auswahl-Kätzchen bereit (3 bis 6), während sich Ablenker in immer weniger Merkmalen von der Vorlage unterscheiden (bis auf 1 Detail).',
    },
  },
  'discrimination-delay': {
    id: 'discrimination-delay',
    isAssessment: false,
    label: 'Discrimination – Delay',
    shortTitle: 'Kätzchen merken!',
    icon: '🧠',
    minAge: 4,
    network: 'working-memory',
    networkBadge: NETWORK_META['working-memory'].badge,
    controlScheme: 'select-confirm',
    controlLabel: CONTROL_SCHEME_META['select-confirm'].label,
    controls: CONTROL_SCHEME_META['select-confirm'].badges,
    childTask:
      'Merk dir das Kätzchen oben gut — gleich verschwindet es! Wähle danach unten das Kätzchen aus deinem Kopf aus.',
    childGoal: 'Vorlage im Kopf behalten',
    childAvoid: 'Raten ohne genaues Hinsehen',
    cognitiveFunction: 'Visuelles Arbeitsgedächtnis mit Verzögerung (Delay)',
    scienceSummary:
      'Kombiniert Detailvergleich mit echtem Kurzzeit-Behalten: Während der Pause zwischen Vorlage und Auswahl muss das Bild stabil im Arbeitsgedächtnis gespeichert bleiben.',
    everydayRelevance:
      'Stärkt das Merken von Anweisungen, Bilddetails oder Tafelabschriften im Kindergarten- und Schulalltag.',
    progression: {
      ...EXERCISE_CONFIGS['discrimination-delay'],
      harderByLevel:
        'Die Merkpause wächst pro Level um 150 ms (von 1,2 s bis 2,1 s), gleichzeitig steigen Kandidatenzahl (3 bis 6) und Ähnlichkeit der Ablenker.',
    },
  },
  number: {
    id: 'number',
    isAssessment: false,
    label: 'Number',
    shortTitle: 'Zähle die Sterne!',
    icon: '🔢',
    minAge: 4,
    network: 'executive',
    networkBadge: NETWORK_META.executive.badge,
    controlScheme: 'choice-lr',
    controlLabel: CONTROL_SCHEME_META['choice-lr'].label,
    controls: CONTROL_SCHEME_META['choice-lr'].badges,
    childTask:
      'Schau dir die Zahl oben an. Auf welcher Seite sind genau so viele Sterne? Wähle links oder rechts!',
    childGoal: 'Passende Stern-Menge wählen',
    cognitiveFunction: 'Symbol-Mengen-Zuordnung & selektives Vergleichen',
    scienceSummary:
      'Verknüpft arabische Ziffern mit echten Anzahlen. Das Kind hält die Zielzahl im Kopf, zählt oder erfasst beide Mengen und entscheidet sich zielsicher für die passende Seite.',
    everydayRelevance:
      'Legt wichtige Grundlagen für das frühe Mengenverständnis, Zählen und Rechnen.',
    progression: {
      ...EXERCISE_CONFIGS.number,
      harderByLevel:
        'Der Zahlenraum wächst von 1–4 bis 2–9, der Unterschied zwischen beiden Seiten sinkt bis auf 1 Stern und ab Level 4 sind die Sterne unregelmäßig gestreut.',
    },
  },
  'number-stroop': {
    id: 'number-stroop',
    isAssessment: false,
    label: 'Number-Stroop',
    shortTitle: 'Wo sind MEHR?',
    icon: '🍎',
    minAge: 4,
    network: 'executive',
    networkBadge: NETWORK_META.executive.badge,
    controlScheme: 'choice-lr',
    controlLabel: CONTROL_SCHEME_META['choice-lr'].label,
    controls: CONTROL_SCHEME_META['choice-lr'].badges,
    childTask:
      'Wähle die Seite mit MEHR Dingen! Achtung: Später stehen dort Ziffern — lass dich nicht von großen Zahlen täuschen.',
    childGoal: 'Größere Anzahl wählen',
    childAvoid: 'Vom Ziffernwert ablenken lassen',
    cognitiveFunction: 'Stroop-Konfliktlösung (Exekutive Kontrolle)',
    scienceSummary:
      'Trainiert gezielt das Unterdrücken störender Informationen: Wenn die kleinere Menge aus hohen Ziffern besteht (z. B. zwei 9en vs. vier 2en), muss das Kind den automatischen Impuls bremsen und nur die Anzahl beachten.',
    everydayRelevance:
      'Hilft Kindern, Regeln trotz Ablenkung einzuhalten und nicht voreilig auf das auffälligste Signal zu reagieren.',
    progression: {
      ...EXERCISE_CONFIGS['number-stroop'],
      streakNote: 'ab Ziffern-Leveln zählen nur inkongruente (Konflikt-)Trials',
      harderByLevel:
        'Level 1–2 starten neutral mit Äpfeln. Ab Level 3 wechseln die Bilder zu Ziffern mit steigendem Konfliktanteil (50 % bis 75 %) und immer kleinerem Mengenunterschied.',
    },
  },
  farmer: {
    id: 'farmer',
    isAssessment: false,
    label: 'Farmer (Go/No-Go)',
    shortTitle: 'Schaf drücken, Wolf stopp!',
    icon: '🐑',
    minAge: 6,
    network: 'executive',
    networkBadge: NETWORK_META.executive.badge,
    controlScheme: 'go-no-go',
    controlLabel: CONTROL_SCHEME_META['go-no-go'].label,
    controls: CONTROL_SCHEME_META['go-no-go'].badges,
    childTask:
      'Siehst du ein Schaf? Drück schnell den Knopf! Siehst du einen Wolf? Halt still — auch wenn ein Schaf sich plötzlich verwandelt!',
    childGoal: 'Beim Schaf schnell drücken',
    childAvoid: 'Beim Wolf drücken (Stopp!)',
    cognitiveFunction: 'Inhibitionskontrolle (Go / No-Go & Stop-Signal)',
    scienceSummary:
      'Stärkt die Selbstbremsung (Reaktionsinhibition): Auf häufige Go-Signale (Schaf) muss schnell reagiert, auf seltene No-Go-Signale (Wolf) dagegen sofort angehalten werden. Speziell für 6-Jährige.',
    everydayRelevance:
      'Unterstützt Impulskontrolle im Alltag — etwa abwarten können, nicht reinrufen und bei einem Stopp-Signal sofort reagieren.',
    progression: {
      ...EXERCISE_CONFIGS.farmer,
      streakNote: 'mindestens 1 erfolgreich gebremster Wolf (No-Go) im Streak nötig',
      harderByLevel:
        'Das Antwortfenster verkürzt sich von 2,0 s auf 0,9 s. Ab Level 3 kommen Morph-Trials hinzu, bei denen sich ein Schaf kurz nach dem Erscheinen in einen Wolf verwandelt.',
    },
  },
};

export const CHILD_ANT_CATALOG_ENTRY: ChildAntCatalogEntry = {
  id: 'child-ant',
  isAssessment: true,
  label: 'Child ANT',
  shortTitle: 'Fische beobachten',
  icon: '🐟',
  minAge: 4,
  // Der Child ANT misst alle drei Netzwerke (Alerting, Orienting, Executive);
  // die UI nutzt dafür das eigene `networkBadge` statt `NETWORK_META`.
  network: 'executive',
  networkBadge: '🔬 Standardisierte Messung',
  controlScheme: 'choice-lr',
  controlLabel: CONTROL_SCHEME_META['choice-lr'].label,
  controls: CONTROL_SCHEME_META['choice-lr'].badges,
  childTask:
    'Schau immer auf den mittleren Fisch. In welche Richtung schwimmt er? Drück links oder rechts — egal, wohin die anderen Fische schauen!',
  childGoal: 'Richtung des mittleren Fisches',
  childAvoid: 'Von Nachbarfischen ablenken lassen',
  cognitiveFunction: 'Messung von Alerting, Orienting & Exekutiver Kontrolle',
  scienceSummary:
    'Der Child ANT (Rueda et al., 2004) misst unabhängig vom Training drei Aufmerksamkeitsnetzwerke über Reaktionszeiten: Wachheit (Alerting durch Warnsignale), Ausrichtung (Orienting durch Orts-Hinweise) und Konfliktlösung (Executive Attention durch entgegen schwimmende Nachbarfische).',
  everydayRelevance:
    'Vorher-Nachher-Vergleich (Baseline vor Tag 1 vs. Post-Test nach Tag 5) macht objektive Veränderungen der Aufmerksamkeitsleistung sichtbar.',
  progression: null,
  assessmentNote:
    '1 Übungsblock (24 Durchläufe mit Rückmeldung) + 3 ruhige Testblöcke (je 48 Durchläufe ohne Feedback/Animationen für reine Reaktionszeitmessung). Ausschlusskriterium: > 40 % Fehler.',
};

export const FULL_CATALOG: Record<CatalogId, CatalogEntry> = {
  ...EXERCISE_CATALOG,
  'child-ant': CHILD_ANT_CATALOG_ENTRY,
};

export function getCatalogEntry(id: CatalogId): CatalogEntry {
  return FULL_CATALOG[id];
}

/** Kompakte deutsche Zusammenfassung der adaptiven a/b/c-Parameter für Betreuende. */
export function formatProgressionSummary(progression: AdaptiveProgression): string {
  const base = `${progression.levels} Level · mind. ${progression.minTrials} Durchläufe · Aufstieg nach ${progression.advanceStreak} Treffern in Folge`;
  return progression.streakNote ? `${base} (${progression.streakNote})` : base;
}

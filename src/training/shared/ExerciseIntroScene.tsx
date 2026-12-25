import type { ExerciseId } from '../../data/schema';

/**
 * Anschauliche Mini-SVG-Szenen des jeweiligen Spielprinzips für die
 * kindgerechte Startkarte (`ExerciseIntroCard`). Rein illustrativ —
 * enthält keinerlei Timer, Animationen oder Eingabelogik.
 */

function SideScene() {
  return (
    <svg viewBox="0 0 280 120" className="w-full h-full" role="img" aria-label="Katze läuft zum Gras und meidet Schlamm">
      <rect x="4" y="4" width="272" height="112" rx="18" fill="#cbd5e1" />
      {/* Grünes Gras rechts */}
      <rect x="218" y="4" width="58" height="112" rx="14" fill="#4ade80" />
      <text x="247" y="54" textAnchor="middle" fontSize="22">🌿</text>
      <circle cx="247" cy="84" r="11" fill="#16a34a" />
      <text x="247" y="89" textAnchor="middle" fontSize="13" fill="white" fontWeight="bold">✓</text>
      {/* Schlamm unten */}
      <rect x="4" y="82" width="150" height="34" rx="12" fill="#854d0e" />
      <text x="58" y="104" textAnchor="middle" fontSize="13" fill="#fef3c7" fontWeight="bold">Schlamm</text>
      <circle cx="122" cy="99" r="10" fill="#dc2626" />
      <text x="122" y="103" textAnchor="middle" fontSize="12" fill="white" fontWeight="bold">✗</text>
      {/* Pfütze in der Mitte */}
      <ellipse cx="148" cy="48" rx="22" ry="14" fill="#92400e" />
      <text x="148" y="53" textAnchor="middle" fontSize="14">💧</text>
      {/* Katze + gebogener Pfad um Pfütze */}
      <path d="M 60 54 Q 108 16 208 48" fill="none" stroke="#16a34a" strokeWidth="4" strokeDasharray="7 5" strokeLinecap="round" />
      <polygon points="212,49 200,40 202,54" fill="#16a34a" />
      <circle cx="48" cy="54" r="22" fill="white" opacity="0.9" />
      <text x="48" y="62" textAnchor="middle" fontSize="26">🐱</text>
    </svg>
  );
}

function ChaseScene() {
  return (
    <svg viewBox="0 0 280 120" className="w-full h-full" role="img" aria-label="Katze verfolgt einen wegfliegenden Regenschirm">
      <rect x="4" y="4" width="272" height="112" rx="18" fill="#dbeafe" />
      <path d="M 76 68 Q 130 40 184 56" fill="none" stroke="#2563eb" strokeWidth="4" strokeDasharray="8 6" strokeLinecap="round" />
      <polygon points="188,57 175,47 178,61" fill="#2563eb" />
      <circle cx="54" cy="70" r="24" fill="white" opacity="0.92" />
      <text x="54" y="79" textAnchor="middle" fontSize="28">🐱</text>
      {/* Schirm + Bewegungslinien */}
      <line x1="234" y1="36" x2="252" y2="30" stroke="#3b82f6" strokeWidth="3" strokeLinecap="round" />
      <line x1="238" y1="50" x2="258" y2="48" stroke="#3b82f6" strokeWidth="3" strokeLinecap="round" />
      <circle cx="212" cy="52" r="24" fill="#eff6ff" stroke="#60a5fa" strokeWidth="2.5" />
      <text x="212" y="61" textAnchor="middle" fontSize="28">🌂</text>
      <rect x="176" y="88" width="84" height="20" rx="10" fill="#f59e0b" />
      <text x="218" y="102" textAnchor="middle" fontSize="11" fill="white" fontWeight="bold">Schnell fangen!</text>
    </svg>
  );
}

function MazeScene() {
  return (
    <svg viewBox="0 0 280 120" className="w-full h-full" role="img" aria-label="Katze findet den Weg durch ein Labyrinth zum Gras">
      <rect x="4" y="4" width="272" height="112" rx="18" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
      {/* Labyrinth-Wände */}
      <rect x="92" y="4" width="16" height="72" rx="5" fill="#475569" />
      <rect x="164" y="44" width="16" height="72" rx="5" fill="#475569" />
      {/* Pfad durchs Labyrinth */}
      <path d="M 52 34 L 52 94 L 136 94 L 136 28 L 222 28 L 222 72" fill="none" stroke="#10b981" strokeWidth="4" strokeDasharray="6 5" strokeLinecap="round" strokeLinejoin="round" />
      <polygon points="222,76 214,65 230,65" fill="#10b981" />
      <circle cx="52" cy="34" r="20" fill="#ede9fe" stroke="#8b5cf6" strokeWidth="2" />
      <text x="52" y="42" textAnchor="middle" fontSize="23">🐱</text>
      <circle cx="226" cy="90" r="20" fill="#dcfce7" stroke="#22c55e" strokeWidth="2" />
      <text x="226" y="97" textAnchor="middle" fontSize="22">🌿</text>
    </svg>
  );
}

function AnticipationScene({ invisible }: { invisible: boolean }) {
  return (
    <svg
      viewBox="0 0 280 120"
      className="w-full h-full"
      role="img"
      aria-label={
        invisible
          ? 'Ente taucht unter Seerosen ab, Katze wartet am erwarteten Uferpunkt'
          : 'Ente schwimmt über den Teich, Katze läuft zum Landepunkt am Ufer'
      }
    >
      <rect x="4" y="4" width="272" height="76" rx="16" fill="#7dd3fc" />
      <rect x="4" y="76" width="272" height="40" rx="14" fill="#fde68a" />
      <line x1="8" y1="76" x2="272" y2="76" stroke="#f59e0b" strokeWidth="3" />
      {/* Flugbahn der Ente */}
      <path d="M 76 24 L 194 74" fill="none" stroke="#0369a1" strokeWidth="3.5" strokeDasharray="6 5" strokeLinecap="round" />
      <polygon points="198,76 185,76 191,64" fill="#0369a1" />
      {invisible && (
        <>
          <rect x="8" y="38" width="264" height="36" rx="8" fill="#059669" opacity="0.5" />
          <text x="64" y="61" textAnchor="middle" fontSize="18">🌿</text>
          <text x="136" y="61" textAnchor="middle" fontSize="18">🪷</text>
          <text x="218" y="61" textAnchor="middle" fontSize="18">🌿</text>
          <text x="108" y="36" textAnchor="middle" fontSize="13">🫧</text>
        </>
      )}
      <text x="72" y="32" textAnchor="middle" fontSize="26">🦆</text>
      {/* Katze bewegt sich am Ufer zum Ziel */}
      <circle cx="198" cy="84" r="11" fill="#4ade80" opacity="0.7" stroke="#16a34a" strokeWidth="2" />
      <path d="M 102 96 L 176 96" fill="none" stroke="#7c3aed" strokeWidth="3.5" strokeLinecap="round" />
      <polygon points="180,96 169,89 169,103" fill="#7c3aed" />
      <text x="82" y="103" textAnchor="middle" fontSize="24">🐱</text>
    </svg>
  );
}

function DiscriminationScene({ hasDelay }: { hasDelay: boolean }) {
  return (
    <svg
      viewBox="0 0 280 120"
      className="w-full h-full"
      role="img"
      aria-label={
        hasDelay
          ? 'Vorlage merken, dann verschwindet sie und das passende Kätzchen wird gewählt'
          : 'Vorlage oben mit drei Auswahl-Kätzchen unten vergleichen'
      }
    >
      <rect x="4" y="4" width="272" height="112" rx="18" fill="#f5f3ff" />
      {/* Vorlage oben */}
      <rect x="106" y="10" width="68" height="44" rx="12" fill="white" stroke="#a78bfa" strokeWidth="2.5" />
      <text x="140" y="39" textAnchor="middle" fontSize="24">🐱</text>
      {hasDelay && (
        <>
          <text x="192" y="38" textAnchor="middle" fontSize="18" fill="#7c3aed" fontWeight="bold">→</text>
          <rect x="208" y="14" width="38" height="36" rx="10" fill="#ede9fe" stroke="#8b5cf6" strokeDasharray="4 3" strokeWidth="2" />
          <text x="227" y="39" textAnchor="middle" fontSize="20">❓</text>
        </>
      )}
      {/* Kandidaten unten */}
      <rect x="34" y="66" width="58" height="42" rx="12" fill="white" stroke="#cbd5e1" strokeWidth="2" />
      <text x="63" y="94" textAnchor="middle" fontSize="22">🦊</text>
      <rect x="111" y="66" width="58" height="42" rx="12" fill="#dcfce7" stroke="#22c55e" strokeWidth="3" />
      <text x="140" y="94" textAnchor="middle" fontSize="22">🐱</text>
      <circle cx="164" cy="72" r="9" fill="#16a34a" />
      <text x="164" y="76" textAnchor="middle" fontSize="11" fill="white" fontWeight="bold">✓</text>
      <rect x="188" y="66" width="58" height="42" rx="12" fill="white" stroke="#cbd5e1" strokeWidth="2" />
      <text x="217" y="94" textAnchor="middle" fontSize="22">🐰</text>
    </svg>
  );
}

function NumberScene() {
  return (
    <svg viewBox="0 0 280 120" className="w-full h-full" role="img" aria-label="Zahl 3 oben mit linker Karte (3 Sterne) und rechter Karte (5 Sterne)">
      <rect x="4" y="4" width="272" height="112" rx="18" fill="#fffbeb" />
      {/* Zielziffer */}
      <rect x="116" y="8" width="48" height="40" rx="12" fill="#fef3c7" stroke="#f59e0b" strokeWidth="3" />
      <text x="140" y="36" textAnchor="middle" fontSize="26" fontWeight="bold" fill="#92400e">3</text>
      {/* Linke Karte (richtig: 3 Sterne) */}
      <rect x="26" y="56" width="96" height="52" rx="14" fill="#dcfce7" stroke="#22c55e" strokeWidth="3" />
      <text x="74" y="88" textAnchor="middle" fontSize="20">⭐ ⭐ ⭐</text>
      <circle cx="116" cy="60" r="9" fill="#16a34a" />
      <text x="116" y="64" textAnchor="middle" fontSize="11" fill="white" fontWeight="bold">✓</text>
      {/* Rechte Karte (5 Sterne) */}
      <rect x="158" y="56" width="96" height="52" rx="14" fill="white" stroke="#cbd5e1" strokeWidth="2.5" />
      <text x="206" y="79" textAnchor="middle" fontSize="15">⭐ ⭐ ⭐</text>
      <text x="206" y="98" textAnchor="middle" fontSize="15">⭐ ⭐</text>
    </svg>
  );
}

function NumberStroopScene() {
  return (
    <svg viewBox="0 0 280 120" className="w-full h-full" role="img" aria-label="Vier Zweien sind mehr Dinge als zwei Neunen">
      <rect x="4" y="4" width="272" height="112" rx="18" fill="#fef2f2" />
      <text x="140" y="26" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#9f1239">Wo sind MEHR Dinge?</text>
      {/* Links: 4× die Ziffer 2 (richtig!) */}
      <rect x="22" y="36" width="102" height="68" rx="14" fill="#dcfce7" stroke="#22c55e" strokeWidth="3" />
      <text x="73" y="67" textAnchor="middle" fontSize="22" fontWeight="bold" fill="#334155">2   2</text>
      <text x="73" y="93" textAnchor="middle" fontSize="22" fontWeight="bold" fill="#334155">2   2</text>
      <circle cx="118" cy="42" r="10" fill="#16a34a" />
      <text x="118" y="46" textAnchor="middle" fontSize="12" fill="white" fontWeight="bold">✓</text>
      <text x="140" y="75" textAnchor="middle" fontSize="14" fill="#64748b" fontWeight="bold">vs</text>
      {/* Rechts: 2× die Ziffer 9 (weniger!) */}
      <rect x="156" y="36" width="102" height="68" rx="14" fill="white" stroke="#cbd5e1" strokeWidth="2.5" />
      <text x="207" y="78" textAnchor="middle" fontSize="26" fontWeight="bold" fill="#334155">9   9</text>
      <text x="73" y="114" textAnchor="middle" fontSize="10" fill="#166534" fontWeight="bold">4 Stück</text>
      <text x="207" y="114" textAnchor="middle" fontSize="10" fill="#64748b">2 Stück</text>
    </svg>
  );
}

function FarmerScene() {
  return (
    <svg viewBox="0 0 280 120" className="w-full h-full" role="img" aria-label="Beim Schaf drücken, beim Wolf still halten">
      <rect x="4" y="4" width="272" height="112" rx="18" fill="#f0fdf4" />
      {/* Schaf = Go */}
      <circle cx="76" cy="54" r="36" fill="white" stroke="#22c55e" strokeWidth="4" />
      <text x="76" y="65" textAnchor="middle" fontSize="34">🐑</text>
      <rect x="34" y="92" width="84" height="21" rx="10" fill="#16a34a" />
      <text x="76" y="106" textAnchor="middle" fontSize="11" fill="white" fontWeight="bold">✓ Drücken!</text>
      {/* Wolf = No-Go */}
      <circle cx="204" cy="54" r="36" fill="white" stroke="#ef4444" strokeWidth="4" />
      <text x="204" y="65" textAnchor="middle" fontSize="34">🐺</text>
      <rect x="162" y="92" width="84" height="21" rx="10" fill="#dc2626" />
      <text x="204" y="106" textAnchor="middle" fontSize="11" fill="white" fontWeight="bold">✋ Stopp!</text>
    </svg>
  );
}

export function ExerciseIntroScene({ exerciseId }: { exerciseId: ExerciseId }) {
  switch (exerciseId) {
    case 'side':
      return <SideScene />;
    case 'chase':
      return <ChaseScene />;
    case 'maze':
      return <MazeScene />;
    case 'anticipation-visible':
      return <AnticipationScene invisible={false} />;
    case 'anticipation-invisible':
      return <AnticipationScene invisible={true} />;
    case 'discrimination':
      return <DiscriminationScene hasDelay={false} />;
    case 'discrimination-delay':
      return <DiscriminationScene hasDelay={true} />;
    case 'number':
      return <NumberScene />;
    case 'number-stroop':
      return <NumberStroopScene />;
    case 'farmer':
      return <FarmerScene />;
  }
}

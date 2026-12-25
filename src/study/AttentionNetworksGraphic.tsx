interface NetworkCard {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  everydayExample: string;
  measurementLabel: string;
  measurementFormula: string;
  badgeText?: string;
  cardBorder: string;
  accentBg: string;
  accentText: string;
  renderGraphic: () => React.JSX.Element;
}

function AlertingSvg() {
  return (
    <svg
      viewBox="0 0 240 120"
      role="img"
      aria-labelledby="svg-alerting-title"
      className="w-full h-auto"
    >
      <title id="svg-alerting-title">
        Alerting-Netzwerk: Warnsignal als Sternchen kündigt den nächsten Reiz an
      </title>
      <rect x="4" y="4" width="232" height="112" rx="14" fill="#fffbeb" stroke="#fde68a" strokeWidth="1.5" />
      <circle cx="72" cy="60" r="30" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="4 4" />
      <circle cx="72" cy="60" r="19" fill="#fde68a" />
      <text x="72" y="70" textAnchor="middle" fontSize="34" fontWeight="700" fill="#b45309">
        *
      </text>
      <line x1="112" y1="60" x2="152" y2="60" stroke="#d97706" strokeWidth="2.5" strokeLinecap="round" />
      <polygon points="152,54 164,60 152,66" fill="#d97706" />
      <text x="135" y="48" textAnchor="middle" fontSize="10" fontWeight="600" fill="#92400e">
        600 ms
      </text>
      <rect x="172" y="34" width="46" height="52" rx="10" fill="#ffffff" stroke="#fbbf24" strokeWidth="1.5" />
      <line x1="186" y1="60" x2="204" y2="60" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
      <line x1="195" y1="51" x2="195" y2="69" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
      <text x="72" y="106" textAnchor="middle" fontSize="10" fill="#78350f">
        Warnsignal (*)
      </text>
      <text x="195" y="106" textAnchor="middle" fontSize="10" fill="#78350f">
        Bereit!
      </text>
    </svg>
  );
}

function OrientingSvg() {
  return (
    <svg
      viewBox="0 0 240 120"
      role="img"
      aria-labelledby="svg-orienting-title"
      className="w-full h-auto"
    >
      <title id="svg-orienting-title">
        Orienting-Netzwerk: Räumlicher Hinweis lenkt den Fokus gezielt nach oben oder unten
      </title>
      <rect x="4" y="4" width="232" height="112" rx="14" fill="#f0f9ff" stroke="#bae6fd" strokeWidth="1.5" />
      <rect x="34" y="14" width="172" height="30" rx="8" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.5" strokeDasharray="5 3" />
      <text x="58" y="35" textAnchor="middle" fontSize="22" fontWeight="700" fill="#0369a1">
        *
      </text>
      <text x="134" y="34" textAnchor="middle" fontSize="11" fontWeight="600" fill="#075985">
        Relevanter Ort (oben)
      </text>
      <line x1="112" y1="67" x2="128" y2="67" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="120" y1="59" x2="120" y2="75" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
      <polygon points="120,62 72,46 168,46" fill="#38bdf8" fillOpacity="0.22" />
      <line x1="120" y1="58" x2="120" y2="51" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" />
      <polygon points="115,53 120,46 125,53" fill="#0284c7" />
      <rect x="34" y="80" width="172" height="24" rx="8" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
      <text x="120" y="96" textAnchor="middle" fontSize="10" fill="#94a3b8">
        Unbeachteter Bereich (unten)
      </text>
    </svg>
  );
}

function FishGlyph({
  x,
  y,
  direction,
  highlight = false,
}: {
  x: number;
  y: number;
  direction: 'left' | 'right';
  highlight?: boolean;
}) {
  const scaleX = direction === 'left' ? -1 : 1;
  const fill = highlight ? '#7c3aed' : '#94a3b8';
  const stroke = highlight ? '#5b21b6' : '#64748b';
  return (
    <g transform={`translate(${x}, ${y}) scale(${scaleX}, 1)`}>
      <polygon points="-18,-8 -10,0 -18,8" fill={fill} stroke={stroke} strokeWidth="1" />
      <ellipse cx="0" cy="0" rx="12" ry="7.5" fill={fill} stroke={stroke} strokeWidth="1" />
      <circle cx="6" cy="-2" r="1.4" fill="#ffffff" />
    </g>
  );
}

function ExecutiveSvg() {
  return (
    <svg
      viewBox="0 0 240 120"
      role="img"
      aria-labelledby="svg-executive-title"
      className="w-full h-auto"
    >
      <title id="svg-executive-title">
        Exekutive Aufmerksamkeit: Mittlerer Ziel-Fisch schwimmt nach rechts, Ablenk-Fische nach links
      </title>
      <rect x="4" y="4" width="232" height="112" rx="14" fill="#f5f3ff" stroke="#c4b5fd" strokeWidth="1.5" />
      <rect x="96" y="24" width="48" height="46" rx="10" fill="#ede9fe" stroke="#7c3aed" strokeWidth="1.8" strokeDasharray="4 3" />
      <FishGlyph x={34} y={47} direction="left" />
      <FishGlyph x={74} y={47} direction="left" />
      <FishGlyph x={120} y={47} direction="right" highlight />
      <FishGlyph x={166} y={47} direction="left" />
      <FishGlyph x={206} y={47} direction="left" />
      <text x="120" y="86" textAnchor="middle" fontSize="11" fontWeight="700" fill="#5b21b6">
        Ziel: mittlerer Fisch → rechts
      </text>
      <text x="120" y="102" textAnchor="middle" fontSize="10" fill="#6d28d9">
        Nachbarfische ausblenden (← links)
      </text>
    </svg>
  );
}

const NETWORK_CARDS: readonly NetworkCard[] = [
  {
    id: 'alerting',
    emoji: '🔔',
    title: 'Alerting',
    subtitle: 'Wachheit & Reaktionsbereitschaft',
    everydayExample:
      'Aufmerksam und bereit sein, wenn ein kurzes Warnsignal (*) ankündigt, dass gleich etwas passiert.',
    measurementLabel: 'Messprinzip im Child ANT',
    measurementFormula: 'RT ohne Cue − RT Doppel-Cue',
    cardBorder: 'border-amber-200',
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-800',
    renderGraphic: AlertingSvg,
  },
  {
    id: 'orienting',
    emoji: '🧭',
    title: 'Orienting',
    subtitle: 'Räumliche Aufmerksamkeitslenkung',
    everydayExample:
      'Den Blick und den inneren Fokus gezielt auf den wichtigen Ort (oben oder unten) richten.',
    measurementLabel: 'Messprinzip im Child ANT',
    measurementFormula: 'RT Mittel-Cue − RT räumlicher Cue',
    cardBorder: 'border-sky-200',
    accentBg: 'bg-sky-50',
    accentText: 'text-sky-800',
    renderGraphic: OrientingSvg,
  },
  {
    id: 'executive',
    emoji: '🎯',
    title: 'Executive Attention',
    subtitle: 'Exekutive Kontrolle & Konfliktlösung',
    everydayExample:
      'Ablenkungen ausblenden (z. B. wenn der Fischschwarm in die falsche Richtung schwimmt) und Impulse steuern.',
    measurementLabel: 'Messprinzip im Child ANT (Conflict-Score)',
    measurementFormula: 'RT inkongruent − RT kongruent',
    badgeText: 'Kernziel des 5-Tage-Trainings',
    cardBorder: 'border-purple-300 ring-2 ring-purple-100',
    accentBg: 'bg-purple-50',
    accentText: 'text-purple-800',
    renderGraphic: ExecutiveSvg,
  },
];

export default function AttentionNetworksGraphic({
  subHeadingTag = 'h3',
}: {
  subHeadingTag?: 'h3' | 'h4';
}) {
  const SubHeading = subHeadingTag;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {NETWORK_CARDS.map((card) => (
        <article
          key={card.id}
          className={`flex flex-col rounded-2xl bg-white p-5 border shadow-sm ${card.cardBorder}`}
        >
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl" aria-hidden="true">
                {card.emoji}
              </span>
              <div>
                <SubHeading className="font-bold text-slate-800 leading-tight">{card.title}</SubHeading>
                <p className="text-xs text-slate-500">{card.subtitle}</p>
              </div>
            </div>
          </div>

          {card.badgeText && (
            <span className="self-start mb-3 inline-flex items-center rounded-full bg-purple-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
              {card.badgeText}
            </span>
          )}

          <div className="mb-4">{card.renderGraphic()}</div>

          <p className="text-sm text-slate-600 leading-relaxed mb-4 flex-1">
            {card.everydayExample}
          </p>

          <div className={`rounded-xl px-3 py-2.5 ${card.accentBg}`}>
            <span className={`block text-[11px] font-semibold uppercase tracking-wide ${card.accentText}`}>
              {card.measurementLabel}
            </span>
            <span className="text-xs font-mono font-semibold text-slate-700">
              {card.measurementFormula}
            </span>
          </div>
        </article>
      ))}
    </div>
  );
}

export default function StudyTimelineGraphic({
  subHeadingTag = 'h3',
}: {
  subHeadingTag?: 'h3' | 'h4';
}) {
  const SubHeading = subHeadingTag;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm">
        <svg
          viewBox="0 0 820 210"
          role="img"
          aria-labelledby="svg-timeline-title"
          className="w-full h-auto"
        >
          <title id="svg-timeline-title">
            5-Tage-Studienablauf: Tag 0 Eingangstest (Baseline Child ANT), Tag 1 bis 5 adaptives Training mit etwa 35 Minuten pro Tag und Level-Carry-Over, danach Abschlusstest (Post Child ANT) und Prä-Post-Auswertung
          </title>

          {/* Hintergrund-Verbindungsachse */}
          <line x1="125" y1="88" x2="695" y2="88" stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" />
          <line x1="250" y1="88" x2="570" y2="88" stroke="#7c3aed" strokeWidth="4" strokeLinecap="round" />

          {/* Schritt 1: Tag 0 Baseline */}
          <g transform="translate(20, 22)">
            <rect x="0" y="0" width="210" height="132" rx="18" fill="#f8fafc" stroke="#94a3b8" strokeWidth="2" />
            <rect x="16" y="14" width="66" height="24" rx="12" fill="#334155" />
            <text x="49" y="30" textAnchor="middle" fontSize="11" fontWeight="700" fill="#ffffff">
              Tag 0
            </text>
            <text x="16" y="60" fontSize="15" fontWeight="700" fill="#1e293b">
              Eingangstest
            </text>
            <text x="16" y="80" fontSize="12" fill="#475569">
              Baseline Child ANT
            </text>
            <text x="16" y="102" fontSize="11" fill="#64748b">
              24 Übungs- + 144 Test-Trials
            </text>
            <text x="16" y="118" fontSize="11" fill="#64748b">
              Ohne Sound &amp; Belohnung
            </text>
          </g>

          {/* Pfeil 1 -> 2 */}
          <polygon points="242,80 256,88 242,96" fill="#7c3aed" />

          {/* Schritt 2: Tag 1–5 Training */}
          <g transform="translate(260, 12)">
            <rect x="0" y="0" width="300" height="152" rx="18" fill="#f5f3ff" stroke="#7c3aed" strokeWidth="2.5" />
            <rect x="16" y="14" width="110" height="24" rx="12" fill="#7c3aed" />
            <text x="71" y="30" textAnchor="middle" fontSize="11" fontWeight="700" fill="#ffffff">
              Tag 1 bis Tag 5
            </text>
            <text x="16" y="58" fontSize="15" fontWeight="700" fill="#4c1d95">
              Adaptives Spieltraining
            </text>
            <text x="16" y="77" fontSize="12" fill="#5b21b6">
              ca. 35 Min. / Tag · 1 Sitzung je Kalendertag
            </text>

            {/* 5 Tages-Badges */}
            {[1, 2, 3, 4, 5].map((day, idx) => (
              <g key={day} transform={`translate(${16 + idx * 54}, 92)`}>
                <rect x="0" y="0" width="46" height="26" rx="8" fill="#ffffff" stroke="#a78bfa" strokeWidth="1.5" />
                <text x="23" y="17" textAnchor="middle" fontSize="11" fontWeight="700" fill="#5b21b6">
                  Tag {day}
                </text>
              </g>
            ))}

            <text x="150" y="138" textAnchor="middle" fontSize="10.5" fill="#6d28d9">
              Level-Carry-Over &amp; deterministische Seeds
            </text>
          </g>

          {/* Pfeil 2 -> 3 */}
          <polygon points="572,80 586,88 572,96" fill="#7c3aed" />

          {/* Schritt 3: Post & Auswertung */}
          <g transform="translate(590, 22)">
            <rect x="0" y="0" width="210" height="132" rx="18" fill="#ecfdf5" stroke="#10b981" strokeWidth="2" />
            <rect x="16" y="14" width="90" height="24" rx="12" fill="#059669" />
            <text x="61" y="30" textAnchor="middle" fontSize="11" fontWeight="700" fill="#ffffff">
              Nach Tag 5
            </text>
            <text x="16" y="60" fontSize="15" fontWeight="700" fill="#065f46">
              Abschlusstest
            </text>
            <text x="16" y="80" fontSize="12" fill="#047857">
              Post Child ANT
            </text>
            <text x="16" y="102" fontSize="11" fill="#047857">
              Prä/Post-Vergleich (Median-RT)
            </text>
            <text x="16" y="118" fontSize="11" fill="#047857">
              Ausschluss bei Fehlerrate &gt; 40 %
            </text>
          </g>

          {/* Fußzeilen-Hinweis */}
          <text x="410" y="192" textAnchor="middle" fontSize="11.5" fill="#64748b">
            Kontrollgruppe im Studien-Modus: Tag 0 (Baseline) → Warte-/Kontrollphase ohne Training → Abschlusstest (Post)
          </text>
        </svg>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-indigo-200 p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center justify-center rounded-lg bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-800">
              4 Jahre
            </span>
            <SubHeading className="font-bold text-slate-800">Kohorte 4-Jährige</SubHeading>
          </div>
          <ul className="space-y-1.5 text-sm text-slate-600">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
              <span>
                <strong>7 Übungen</strong> (9 Module mit Varianten bei <em>Anticipation</em> &amp;{' '}
                <em>Discrimination</em>), noch ohne <em>Farmer (Go/No-Go)</em>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
              <span>
                <strong>Altersgerechte Zeitfenster im Child ANT:</strong> bis zu{' '}
                <code className="text-xs bg-slate-100 px-1 rounded">2500 ms</code> Antwortzeit
                (Gesamt-Trial <code className="text-xs bg-slate-100 px-1 rounded">4850 ms</code>).
              </span>
            </li>
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-purple-200 p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center justify-center rounded-lg bg-purple-100 px-2.5 py-1 text-xs font-bold text-purple-800">
              6 Jahre
            </span>
            <SubHeading className="font-bold text-slate-800">Kohorte 6-Jährige</SubHeading>
          </div>
          <ul className="space-y-1.5 text-sm text-slate-600">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-500" />
              <span>
                <strong>Alle 8 Übungen</strong> (10 Module) inklusive{' '}
                <strong>Farmer / Go-No-Go</strong> zur gezielten Inhibitionskontrolle.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-500" />
              <span>
                <strong>Kanonische Zeitfenster im Child ANT:</strong> bis zu{' '}
                <code className="text-xs bg-slate-100 px-1 rounded">1700 ms</code> Antwortzeit
                (Gesamt-Trial <code className="text-xs bg-slate-100 px-1 rounded">4050 ms</code>).
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

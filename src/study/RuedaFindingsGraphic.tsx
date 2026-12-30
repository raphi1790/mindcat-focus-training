interface NormRangeRow {
  label: string;
  unit: string;
  maxScale: number;
  fourYo: [number, number];
  sixYo: [number, number];
  note: string;
}

const NORM_RANGES: readonly NormRangeRow[] = [
  {
    label: 'Overall-RT',
    unit: 'ms',
    maxScale: 2100,
    fourYo: [1500, 1900],
    sixYo: [900, 1100],
    note: 'Median-RT korrekter Trials',
  },
  {
    label: 'Conflict-Score',
    unit: 'ms',
    maxScale: 300,
    fourYo: [130, 260],
    sixYo: [34, 86],
    note: 'Kleiner = weniger Interferenzkosten',
  },
  {
    label: 'Fehlerrate',
    unit: '%',
    maxScale: 45,
    fourYo: [12, 18],
    sixYo: [2, 3],
    note: 'Qualitäts-Ausschluss bei > 40 %',
  },
];

function RangeBarRow({ row, yOffset }: { row: NormRangeRow; yOffset: number }) {
  const barStartX = 240;
  const barWidth = 418;
  const xFor = (val: number) => barStartX + (val / row.maxScale) * barWidth;

  const fourX = xFor(row.fourYo[0]);
  const fourW = Math.max(8, xFor(row.fourYo[1]) - fourX);
  const sixX = xFor(row.sixYo[0]);
  const sixW = Math.max(8, xFor(row.sixYo[1]) - sixX);

  return (
    <g transform={`translate(0, ${yOffset})`}>
      <text x="16" y="20" fontSize="13" fontWeight="700" fill="#1e293b">
        {row.label}
      </text>
      <text x="16" y="36" fontSize="10.5" fill="#64748b">
        {row.note}
      </text>

      {/* Achsen-Track */}
      <rect x={barStartX} y="14" width={barWidth} height="18" rx="9" fill="#f1f5f9" />

      {/* 4 Jahre Bereich */}
      <rect x={fourX} y="14" width={fourW} height="18" rx="9" fill="#818cf8" />
      <text
        x={fourX + fourW / 2}
        y="9"
        textAnchor="middle"
        fontSize="10"
        fontWeight="700"
        fill="#4338ca"
      >
        {row.fourYo[0]}–{row.fourYo[1]} {row.unit}
      </text>

      {/* 6 Jahre Bereich */}
      <rect x={sixX} y="14" width={sixW} height="18" rx="9" fill="#7c3aed" />
      <text
        x={sixX + sixW / 2}
        y="44"
        textAnchor="middle"
        fontSize="10"
        fontWeight="700"
        fill="#5b21b6"
      >
        {row.sixYo[0]}–{row.sixYo[1]} {row.unit}
      </text>
    </g>
  );
}

export default function RuedaFindingsGraphic({
  subHeadingTag = 'h3',
}: {
  subHeadingTag?: 'h3' | 'h4';
}) {
  const SubHeading = subHeadingTag;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <SubHeading className="font-bold text-slate-800">
              Altersbezogene Referenzbereiche (Rueda et al., 2005, Tabelle 1)
            </SubHeading>
            <p className="text-xs text-slate-500 mt-0.5">
              Normwerte als Orientierung für den Child ANT — nicht als individuelle Note
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-400" />4 Jahre
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-purple-600" />6 Jahre
            </span>
          </div>
        </div>

        <svg
          viewBox="0 0 680 205"
          role="img"
          aria-labelledby="svg-findings-title"
          className="w-full h-auto"
        >
          <title id="svg-findings-title">
            Normative Referenzbereiche nach Rueda et al. (2005): Overall-RT 1500 bis 1900 Millisekunden bei 4-Jährigen und 900 bis 1100 Millisekunden bei 6-Jährigen; Conflict-Score 130 bis 260 versus 34 bis 86 Millisekunden; Fehlerrate 12 bis 18 Prozent versus 2 bis 3 Prozent.
          </title>
          {NORM_RANGES.map((row, idx) => (
            <RangeBarRow key={row.label} row={row} yOffset={16 + idx * 62} />
          ))}
        </svg>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-purple-50/70 rounded-2xl border border-purple-200 p-5">
          <SubHeading className="font-bold text-purple-900 mb-2">
            Was zeigte die Originalstudie (2005)?
          </SubHeading>
          <ul className="list-disc pl-5 space-y-2 text-sm text-slate-700 leading-relaxed">
            <li>
              <strong>Trainings- vs. Kontrollgruppe:</strong> Kinder erhielten 5 kompakte
              Trainingstage oder absolvierten als Kontrollgruppe vergleichbare Sitzungen ohne
              spezifisches Aufmerksamkeitstraining.
            </li>
            <li>
              <strong>Exekutive Aufmerksamkeit &amp; Konfliktverarbeitung:</strong> Nach 5 Tagen
              zeigten trainierte 4- und 6-Jährige Anzeichen einer schnelleren Reifung bzw.
              effizienteren Verarbeitung im exekutiven Aufmerksamkeitsnetzwerk (geringere
              Interferenzkosten im Konflikttest).
            </li>
            <li>
              <strong>Ehrliche Einordnung:</strong> Ergebnisse aus Gruppenstudien lassen sich nicht
              1:1 für jedes einzelne Kind vorhersagen. Mindcat macht individuelle Prä/Post-Verläufe
              transparent und wertet ausschließlich gültige Testläufe aus.
            </li>
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
          <div>
            <SubHeading className="font-bold text-slate-800 mb-2">Wissenschaftliche Quellen</SubHeading>
            <ol className="space-y-3 text-sm text-slate-600 leading-relaxed list-decimal list-inside">
              <li>
                <strong>Rueda, M. R., Rothbart, M. K., McCandliss, B. D., Saccomanno, L., &amp; Posner, M. I. (2005).</strong>{' '}
                Training, maturation, and genetic influences on the development of executive
                attention. <em>Proceedings of the National Academy of Sciences (PNAS)</em>,
                102(41), 14931–14936.
                <div className="mt-1">
                  <a
                    href="https://doi.org/10.1073/pnas.0506897102"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-purple-700 underline decoration-purple-300 underline-offset-2 hover:text-purple-900 hover:decoration-purple-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 rounded"
                  >
                    DOI: 10.1073/pnas.0506897102
                    <span aria-hidden="true">↗</span>
                    <span className="sr-only"> (öffnet in neuem Tab)</span>
                  </a>
                </div>
              </li>
              <li>
                <strong>Rueda, M. R., Fan, J., McCandliss, B. D., Halparin, J. D., Gruber, D. B., Lercari, L. P., &amp; Posner, M. I. (2004).</strong>{' '}
                Development of attentional networks in childhood. <em>Neuropsychologia</em>,
                42(8), 1029–1040.
                <div className="mt-1">
                  <a
                    href="https://doi.org/10.1016/j.neuropsychologia.2003.12.012"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-purple-700 underline decoration-purple-300 underline-offset-2 hover:text-purple-900 hover:decoration-purple-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 rounded"
                  >
                    DOI: 10.1016/j.neuropsychologia.2003.12.012
                    <span aria-hidden="true">↗</span>
                    <span className="sr-only"> (öffnet in neuem Tab)</span>
                  </a>
                </div>
              </li>
            </ol>
          </div>
          <p className="text-xs text-slate-500 mt-4 pt-3 border-t border-slate-100">
            Hinweis: K-BIT und CBQ aus der Originalstudie sind proprietäre Verfahren und daher
            nicht Teil dieser App. Mindcat erhebt ausschließlich den standardisierten Child ANT.
          </p>
        </div>
      </div>
    </div>
  );
}

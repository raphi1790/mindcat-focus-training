import AttentionNetworksGraphic from './AttentionNetworksGraphic';
import RuedaFindingsGraphic from './RuedaFindingsGraphic';
import StudyTimelineGraphic from './StudyTimelineGraphic';

interface StudyInfoPageProps {
  /** Wenn gesetzt (vor dem Login), erscheint oben und unten ein Zurück-/Start-Button. */
  onBack?: () => void;
  /** Beschriftung des Zurück-Buttons (Standard: „Zurück zur Anmeldung"). */
  backLabel?: string;
  /** True innerhalb des DashboardShell, damit die Überschriften-Hierarchie sauber bleibt. */
  embedded?: boolean;
}

export default function StudyInfoPage({
  onBack,
  backLabel = 'Zurück zur Anmeldung',
  embedded = false,
}: StudyInfoPageProps) {
  const HeroHeading = embedded ? 'h3' : 'h1';
  const SectionHeading = embedded ? 'h3' : 'h2';
  const subHeadingTag = embedded ? 'h4' : 'h3';

  const content = (
    <div className="space-y-10">
      {onBack && (
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <span aria-hidden="true">←</span> {backLabel}
          </button>
          <span className="hidden sm:inline text-xs font-medium text-slate-500">
            Mindcat Focus Training · Wissenschaftliche Grundlage
          </span>
        </div>
      )}

      {/* Hero-Sektion */}
      <section className="rounded-3xl bg-gradient-to-br from-purple-600 to-indigo-700 p-6 sm:p-10 text-white shadow-lg">
        <div className="max-w-3xl">
          <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-bold tracking-wide text-purple-100 mb-4">
            Nach Rueda et al. (2005, PNAS) · Kohorten 4 &amp; 6 Jahre
          </span>
          <HeroHeading className="text-2xl sm:text-4xl font-bold leading-tight mb-4">
            Spielerisches Aufmerksamkeitstraining — wissenschaftlich sauber gemessen
          </HeroHeading>
          <p className="text-purple-100 text-base sm:text-lg leading-relaxed mb-6">
            Mindcat Focus Training ist eine kindgerechte Reimplementierung des 5-Tage-Programms von{' '}
            <strong>Rueda, Rothbart, McCandliss, Saccomanno &amp; Posner (2005, PNAS)</strong>.
            Ziel ist es, die exekutive Aufmerksamkeit von 4- und 6-jährigen Kindern spielerisch zu
            stärken und mögliche Veränderungen mit dem standardisierten Child ANT objektiv zu
            erfassen.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white/10 border border-white/20 p-4">
              <div className="font-bold text-white mb-1">📏 Standardisierte Messung (Child ANT)</div>
              <p className="text-sm text-purple-100 leading-relaxed">
                Minimalistisch, ruhig und reaktionszeit-rein — ohne Sounds, Animationen oder
                Belohnungen im Testblock. Feedback erscheint nur im Übungsblock.
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/20 p-4">
              <div className="font-bold text-white mb-1">🎮 Kindgerechtes Spieltraining</div>
              <p className="text-sm text-purple-100 leading-relaxed">
                Abwechslungsreiche, adaptive Spiele mit Level-System und direktem Feedback, die
                Spaß machen und Schritt für Schritt anspruchsvoller werden.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Grafik 1: Die 3 Aufmerksamkeitsnetzwerke */}
      <section aria-labelledby="study-networks-heading" className="space-y-4">
        <div>
          <SectionHeading id="study-networks-heading" className="text-2xl font-bold text-slate-800">
            1. Die 3 Aufmerksamkeitsnetzwerke nach Posner &amp; Rueda
          </SectionHeading>
          <p className="text-slate-600 mt-1 max-w-3xl">
            Unser Gehirn nutzt drei zusammenarbeitende Netzwerke für Aufmerksamkeit. Der Child ANT
            misst alle drei über Reaktionszeit-Unterschiede (Median-RT korrekter Durchgänge).
          </p>
        </div>
        <AttentionNetworksGraphic subHeadingTag={subHeadingTag} />
      </section>

      {/* Grafik 2: 5-Tage-Studienablauf */}
      <section aria-labelledby="study-timeline-heading" className="space-y-4">
        <div>
          <SectionHeading id="study-timeline-heading" className="text-2xl font-bold text-slate-800">
            2. Der 5-Tage-Studienablauf &amp; Altersgruppen
          </SectionHeading>
          <p className="text-slate-600 mt-1 max-w-3xl">
            Alle Kinder starten mit einem Eingangstest, trainieren im Rahmen der Studie an fünf
            aufeinanderfolgenden Trainingstagen und schließen mit einem zweiten Child ANT ab.
          </p>
        </div>
        <StudyTimelineGraphic subHeadingTag={subHeadingTag} />
      </section>

      {/* Grafik 3: Erkenntnisse Rueda et al. (2005) */}
      <section aria-labelledby="study-findings-heading" className="space-y-4">
        <div>
          <SectionHeading id="study-findings-heading" className="text-2xl font-bold text-slate-800">
            3. Zentrale Erkenntnisse &amp; Referenzwerte (Rueda et al., 2005)
          </SectionHeading>
          <p className="text-slate-600 mt-1 max-w-3xl">
            Die Originalstudie untersuchte, wie fünf kompakte Trainingssitzungen die Entwicklung
            der exekutiven Aufmerksamkeit bei 4- und 6-Jährigen unterstützen.
          </p>
        </div>
        <RuedaFindingsGraphic subHeadingTag={subHeadingTag} />
      </section>

      {/* Studien-Modus vs. Freier Modus & Datenschutz */}
      <section aria-labelledby="study-modes-heading" className="space-y-4">
        <SectionHeading id="study-modes-heading" className="text-2xl font-bold text-slate-800">
          4. Studien-Modus vs. Freier Modus &amp; Datenschutz
        </SectionHeading>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-white border border-purple-200 p-6 shadow-sm">
            <div className="inline-flex items-center gap-2 rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-800 mb-3">
              🧪 Studien-Modus (Trainings- / Kontrollgruppe)
            </div>
            <ul className="list-disc pl-5 space-y-2 text-sm text-slate-600 leading-relaxed">
              <li>Höchstens <strong>1 Trainingstag pro Kalendertag</strong> freigeschaltet.</li>
              <li>Einzeltests und freies Üben sind gesperrt, damit keine Übungseffekte die Prä/Post-Messung verfälschen.</li>
              <li>Kein Zurücksetzen des Studienverlaufs im Dashboard.</li>
              <li>Kontrollgruppe absolviert ausschließlich Eingangs- und Abschlusstest.</li>
            </ul>
          </div>

          <div className="rounded-2xl bg-white border border-amber-200 p-6 shadow-sm">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 mb-3">
              ✨ Freier Modus
            </div>
            <ul className="list-disc pl-5 space-y-2 text-sm text-slate-600 leading-relaxed">
              <li>Flexibles Ausprobieren aller Spiele und Einzeltests ohne Tagessperre.</li>
              <li>Ideal zum Kennenlernen der Steuerung (Tastatur oder Arcade-Joystick).</li>
              <li>Zwischenmessungen und Trainingsfortschritt können jederzeit frei getestet werden.</li>
            </ul>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-5 flex items-start gap-3">
          <span className="text-2xl shrink-0" aria-hidden="true">
            🔒
          </span>
          <div className="text-sm text-slate-700 leading-relaxed">
            <strong className="text-slate-900 block mb-1">Datenschutz bei Kinderdaten</strong>
            Bitte verwende für Kinderprofile ausschließlich <strong>Pseudonyme</strong> (z. B.
            „Kleiner Fuchs" oder Studiencodes) statt Klarnamen. Alle Test- und Trainingsdaten sind
            streng dem jeweiligen Betreuer-Konto zugeordnet; es werden keine personenbezogenen Daten
            in URLs gespeichert.
          </div>
        </div>
      </section>

      {onBack && (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 pb-4">
          <button
            type="button"
            onClick={onBack}
            className="w-full sm:w-auto rounded-2xl bg-purple-600 px-8 py-3.5 text-base font-bold text-white shadow-md hover:bg-purple-700 transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2"
          >
            Jetzt starten ({backLabel})
          </button>
        </div>
      )}
    </div>
  );

  if (embedded) {
    return <div className="mx-auto max-w-5xl">{content}</div>;
  }

  return (
    <main className="min-h-screen w-full bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">{content}</div>
    </main>
  );
}

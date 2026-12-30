import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useChildContext } from '../children/ChildContext';
import { useChildrenProgress } from '../children/useChildrenProgress';
import { getExerciseSetForAge } from '../data/exerciseSet';
import { isStudyMode, type NextStep } from '../data/progress';
import type { AssessmentPhase } from '../data/schema';
import { buildTrainingPlan } from '../training/scheduler';
import StudyInfoPage from '../study/StudyInfoPage';
import ActiveModuleOverlay, { type ActiveModuleView } from './ActiveModuleOverlay';
import DashboardSidebar, { type DashboardTab } from './DashboardSidebar';
import ProgressTab from './ProgressTab';
import StandaloneTestsTab from './StandaloneTestsTab';
import TrainingPlanTab from './TrainingPlanTab';
import { useStandaloneSession } from './useStandaloneSession';

type ModuleView = 'DASHBOARD' | ActiveModuleView;

/** Kurzes Sperrfenster nach Rückkehr aus einem Modul, damit ein noch gedrückter Button keinen Neustart auslöst. */
export const POST_RETURN_CONFIRM_DEBOUNCE_MS = 350;

const TAB_HEADINGS: Record<DashboardTab, string> = {
  TRAINING_PLAN: 'Trainings-Programm',
  TESTS: 'Einzeltests & Freies Üben',
  PROGRESS: 'Fortschritt',
  STUDY_INFO: 'Studie & Ziel',
};

function getTabSubtitle(activeTab: DashboardTab, childName: string, studyMode: boolean): string {
  switch (activeTab) {
    case 'TRAINING_PLAN':
      return `Programm für ${childName}.`;
    case 'PROGRESS':
      return `Studienablauf von ${childName}.`;
    case 'STUDY_INFO':
      return 'Wissenschaftliche Grundlage nach Rueda et al. (2005) & die 3 Aufmerksamkeitsnetzwerke.';
    case 'TESTS':
      return studyMode
        ? 'Im Studien-Modus zum Schutz des Protokolls gesperrt.'
        : 'Führe Einzeltests oder Übungen frei durch.';
  }
}

function moduleForStep(nextStep: NextStep): ActiveModuleView | null {
  switch (nextStep) {
    case 'baseline':
    case 'post':
      return 'ASSESSMENT';
    case 'training':
      return 'TRAINING_SESSION';
    case 'done':
      return null;
  }
}

export default function DashboardShell() {
  const { currentUser, logout } = useAuth();
  const { activeChild, selectChild } = useChildContext();
  const uid = currentUser?.uid ?? '';

  const [view, setView] = useState<ModuleView>('DASHBOARD');
  const [activeTab, setActiveTab] = useState<DashboardTab>('TRAINING_PLAN');
  const [assessmentPhase, setAssessmentPhase] = useState<AssessmentPhase>('interim');
  const [confirmBlocked, setConfirmBlocked] = useState(false);
  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current !== null) clearTimeout(cooldownTimerRef.current);
    };
  }, []);

  const childId = activeChild?.id ?? null;
  const childIds = useMemo(() => (childId ? [childId] : []), [childId]);
  const studyGroups = useMemo(
    () => (activeChild ? { [activeChild.id]: activeChild.studyGroup } : undefined),
    [activeChild],
  );
  const { progress, refresh: refreshProgress } = useChildrenProgress(uid, childIds, studyGroups);
  const childProgress = childId ? progress[childId] : undefined;

  const exerciseSet = useMemo(
    () => (activeChild ? getExerciseSetForAge(activeChild.ageGroup) : []),
    [activeChild],
  );
  const trainingPlan = useMemo(
    () => (activeChild ? buildTrainingPlan(activeChild.ageGroup) : []),
    [activeChild],
  );

  const handleEnterStandalone = useCallback(() => setView('STANDALONE_EXERCISE'), []);
  const handleExitToDashboard = useCallback(() => {
    refreshProgress();
    setConfirmBlocked(true);
    if (cooldownTimerRef.current !== null) clearTimeout(cooldownTimerRef.current);
    cooldownTimerRef.current = setTimeout(() => {
      cooldownTimerRef.current = null;
      setConfirmBlocked(false);
    }, POST_RETURN_CONFIRM_DEBOUNCE_MS);
    setView('DASHBOARD');
  }, [refreshProgress]);

  const standalone = useStandaloneSession({
    uid,
    childId: activeChild?.id ?? '',
    ageGroup: activeChild?.ageGroup ?? 6,
    onEnterExercise: handleEnterStandalone,
    onExitToDashboard: handleExitToDashboard,
  });

  if (!activeChild) return null;

  const studyMode = isStudyMode(activeChild.studyGroup);

  const handleStartSession = () => {
    if (!childProgress || childProgress.blockedUntilNextCalendarDay) return;
    if (activeChild.studyGroup === 'control' && childProgress.nextStep === 'training') return;
    const moduleView = moduleForStep(childProgress.nextStep);
    if (!moduleView) return;
    if (childProgress.nextStep === 'baseline' || childProgress.nextStep === 'post') {
      setAssessmentPhase(childProgress.nextStep);
    }
    setView(moduleView);
  };

  if (view !== 'DASHBOARD') {
    const sessionDay = childProgress?.nextSessionDay ?? 1;
    return (
      <ActiveModuleOverlay
        view={view}
        uid={uid}
        child={activeChild}
        assessmentPhase={assessmentPhase}
        sessionDay={sessionDay}
        dayExercises={trainingPlan[sessionDay - 1] ?? []}
        standalone={standalone}
        onFinished={handleExitToDashboard}
      />
    );
  }

  const tabSubtitle = getTabSubtitle(activeTab, activeChild.displayName, studyMode);

  return (
    <div className="flex h-screen w-full bg-slate-50 text-slate-800">
      <DashboardSidebar
        child={activeChild}
        activeTab={activeTab}
        studyMode={studyMode}
        supervisorEmail={currentUser?.email}
        onSelectTab={setActiveTab}
        onChangeChild={() => selectChild(null)}
        onLogout={() => void logout()}
      />

      <main className="flex-1 overflow-auto p-12 relative">
        <header className={activeTab === 'STUDY_INFO' ? 'mx-auto max-w-5xl mb-12' : 'mb-12'}>
          <h2 className="text-4xl font-bold text-slate-800">{TAB_HEADINGS[activeTab]}</h2>
          <p className="text-slate-500 mt-2 text-lg">{tabSubtitle}</p>
        </header>

        {activeTab === 'TRAINING_PLAN' && (
          <TrainingPlanTab
            child={activeChild}
            childProgress={childProgress}
            exerciseSet={exerciseSet}
            confirmEnabled={!confirmBlocked}
            onStartSession={handleStartSession}
          />
        )}
        {activeTab === 'TESTS' && (
          <StandaloneTestsTab
            child={activeChild}
            exerciseSet={exerciseSet}
            startError={standalone.startError}
            confirmEnabled={!confirmBlocked}
            onStartInterimAnt={() => {
              if (studyMode) return;
              setAssessmentPhase('interim');
              setView('ASSESSMENT');
            }}
            onStartExercise={(id) => {
              if (!studyMode) void standalone.start(id);
            }}
          />
        )}
        {activeTab === 'PROGRESS' && (
          <ProgressTab
            uid={uid}
            child={activeChild}
            childProgress={childProgress}
            onReset={refreshProgress}
          />
        )}
        {activeTab === 'STUDY_INFO' && <StudyInfoPage embedded />}
      </main>
    </div>
  );
}

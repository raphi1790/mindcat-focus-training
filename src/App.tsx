import { lazy, Suspense, useState } from 'react';
import { useAuth } from './contexts/AuthContext';
import Login from './components/Login';
import { ChildProvider, useChildContext } from './children/ChildContext';
import ChildSelectionScreen from './children/ChildSelectionScreen';

const ChildManagement = lazy(() => import('./children/ChildManagement'));
const DashboardShell = lazy(() => import('./app/DashboardShell'));

function LoadingScreen() {
  return (
    <div className="min-h-screen w-full bg-slate-50 flex items-center justify-center text-slate-500">
      Ansicht wird geladen…
    </div>
  );
}

function AppShell() {
  const { currentUser, logout } = useAuth();
  const { activeChild, selectChild } = useChildContext();
  const [managing, setManaging] = useState(false);
  const uid = currentUser?.uid ?? '';

  if (managing) {
    return (
      <Suspense fallback={<LoadingScreen />}>
        <ChildManagement uid={uid} onBack={() => setManaging(false)} />
      </Suspense>
    );
  }

  if (!activeChild) {
    return (
      <ChildSelectionScreen
        uid={uid}
        onChildConfirmed={selectChild}
        onManage={() => setManaging(true)}
        supervisorEmail={currentUser?.email}
        onLogout={() => void logout()}
      />
    );
  }

  return (
    <Suspense fallback={<LoadingScreen />}>
      <DashboardShell />
    </Suspense>
  );
}

export default function App() {
  const { currentUser } = useAuth();

  if (!currentUser) {
    return <Login />;
  }

  return (
    <ChildProvider uid={currentUser.uid}>
      <AppShell />
    </ChildProvider>
  );
}

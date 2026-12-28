import { lazy, useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { MotionConfig } from 'motion/react';
import { useSession } from '@/stores/session';
import { useUI } from '@/stores/ui';
import { AppShell } from '@/components/layout/AppShell';
import { ConfirmHost, ErrorBoundary, Toaster } from '@/components/ui/feedback';
import { WelcomePage } from '@/pages/WelcomePage';
import { LockScreen } from '@/pages/LockScreen';
import { Splash } from './Splash';
import { UpdatePrompt } from './UpdatePrompt';
import { useMediaQuery, useReducedMotion } from '@/hooks/useAppData';

const HomePage = lazy(() => import('@/pages/HomePage'));
const ExplorePage = lazy(() => import('@/pages/ExplorePage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const GrowthPage = lazy(() => import('@/pages/GrowthPage'));
const DictionaryPage = lazy(() => import('@/pages/DictionaryPage'));
const FirstTimesPage = lazy(() => import('@/pages/FirstTimesPage'));
const OnThisDayPage = lazy(() => import('@/pages/OnThisDayPage'));
const TimeMachinePage = lazy(() => import('@/pages/TimeMachinePage'));
const ComparePage = lazy(() => import('@/pages/ComparePage'));
const PeoplePage = lazy(() => import('@/pages/PeoplePage'));
const PersonPage = lazy(() => import('@/pages/PersonPage'));
const MapPage = lazy(() => import('@/pages/MapPage'));
const RetrospectivePage = lazy(() => import('@/pages/RetrospectivePage'));
const LettersPage = lazy(() => import('@/pages/LettersPage'));
const StoriesPage = lazy(() => import('@/pages/StoriesPage'));
const PixelsPage = lazy(() => import('@/pages/PixelsPage'));
const EventFormPage = lazy(() => import('@/pages/EventFormPage'));
const DataPage = lazy(() => import('@/pages/DataPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));

function ThemeController() {
  const theme = useUI((s) => s.theme);
  const discreet = useUI((s) => s.discreet);
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const dark = theme === 'dark' || (theme === 'system' && prefersDark);
  const reduce = useReducedMotion();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.classList.toggle('reduce-motion', reduce);
    root.classList.toggle('discreet', discreet);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0d1625' : '#faf8f3');
  }, [dark, reduce, discreet]);
  return null;
}

function AppRoutes() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/explorar" element={<Navigate to="/explorar/vertical" replace />} />
        <Route path="/explorar/:mode" element={<ExplorePage />} />
        <Route path="/painel" element={<DashboardPage />} />
        <Route path="/crescimento" element={<GrowthPage />} />
        <Route path="/dicionario" element={<DictionaryPage />} />
        <Route path="/primeiras-vezes" element={<FirstTimesPage />} />
        <Route path="/neste-dia" element={<OnThisDayPage />} />
        <Route path="/maquina-do-tempo" element={<TimeMachinePage />} />
        <Route path="/comparar" element={<ComparePage />} />
        <Route path="/pessoas" element={<PeoplePage />} />
        <Route path="/pessoas/:id" element={<PersonPage />} />
        <Route path="/mapa" element={<MapPage />} />
        <Route path="/retrospectiva" element={<RetrospectivePage />} />
        <Route path="/retrospectiva/:year" element={<RetrospectivePage />} />
        <Route path="/cartas" element={<LettersPage />} />
        <Route path="/historias" element={<StoriesPage />} />
        <Route path="/pixels" element={<PixelsPage />} />
        <Route path="/memoria/nova" element={<EventFormPage />} />
        <Route path="/memoria/:id/editar" element={<EventFormPage />} />
        <Route path="/dados" element={<DataPage />} />
        <Route path="/configuracoes" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export function App() {
  const status = useSession((s) => s.status);
  const error = useSession((s) => s.error);
  const boot = useSession((s) => s.boot);
  const motion = useUI((s) => s.motion);

  useEffect(() => {
    void boot();
  }, [boot]);

  useEffect(() => {
    if (status !== 'booting') document.getElementById('boot-splash')?.remove();
  }, [status]);

  return (
    <MotionConfig reducedMotion={motion === 'reduce' ? 'always' : motion === 'full' ? 'never' : 'user'}>
      <ThemeController />
      <ErrorBoundary>
        <HashRouter>
          {status === 'booting' && <Splash />}
          {status === 'error' && <Splash error={error} />}
          {status === 'welcome' && <WelcomePage />}
          {status === 'locked' && <LockScreen />}
          {status === 'ready' && <AppRoutes />}
        </HashRouter>
      </ErrorBoundary>
      <Toaster />
      <ConfirmHost />
      <UpdatePrompt />
    </MotionConfig>
  );
}

import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { initPassport } from './lib/passport';
import { registerServiceWorker } from './service-worker-registration';
import { OverseerDialog } from './components/overseer/OverseerDialog';
import { HatcheryView } from './views/HatcheryView';
import { CampView } from './views/CampView';
import { NurseryView } from './views/NurseryView';
import { ExploreView } from './views/ExploreView';
import { EconomyView } from './views/EconomyView';
import { OverseerView } from './views/OverseerView';
import { ForgeView } from './views/ForgeView';
import { MapView } from './views/MapView';

const TrainingView = lazy(() => import('./views/TrainingView'));
const WorldView = lazy(() => import('./views/WorldView'));
import { LoginScreen } from './components/auth/LoginScreen';
import { AuthGuard } from './components/auth/AuthGuard';
import { CallbackPage } from './components/auth/CallbackPage';
import { useEffect } from 'react';
import './index.css';
import './theme/tokens.css';
import './theme/glass.css';

function App() {
  useEffect(() => {
    registerServiceWorker();
  }, []);

  useEffect(() => {
    const clientId = import.meta.env.VITE_CLIENT_ID;
    if (clientId) {
      initPassport(clientId, `${window.location.origin}/callback`);
    }
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginScreen />} />
        <Route path="/callback" element={<CallbackPage />} />
        <Route
          path="/"
          element={
            <AuthGuard>
              <AppShell />
            </AuthGuard>
          }
        >
          <Route index element={<MapView />} />
          <Route path="hatchery" element={<HatcheryView />} />
          <Route path="camp" element={<CampView />} />
          <Route path="nursery" element={<NurseryView />} />
          <Route
            path="training"
            element={(
              <Suspense fallback={<div className="training-view"><p className="bare-on-backdrop">Loading Training Grounds…</p></div>}>
                <TrainingView />
              </Suspense>
            )}
          />
          <Route path="explore" element={<ExploreView />} />
          <Route path="economy" element={<EconomyView />} />
          <Route path="forge" element={<ForgeView />} />
          <Route path="mining" element={<Navigate to="/world" replace />} />
          <Route
            path="world"
            element={(
              <Suspense fallback={<div className="world-view"><p className="bare-on-backdrop">Loading Stonecrest Edge…</p></div>}>
                <WorldView />
              </Suspense>
            )}
          />
          <Route path="overseer" element={<OverseerView />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <OverseerDialog />
    </BrowserRouter>
  );
}

export default App;

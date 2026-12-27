import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { initPassport } from './lib/passport';
import { registerServiceWorker } from './service-worker-registration';
import { OverseerDialog } from './components/overseer/OverseerDialog';
import { HatcheryHubView } from './views/HatcheryHubView';
import { CampHubView } from './views/CampHubView';
import { BiomeExpeditionView } from './views/BiomeExpeditionView';
import { EconomyHubView } from './views/EconomyHubView';
import { OverseerView } from './views/OverseerView';
import { MapView } from './views/MapView';
import { LEGACY_REDIRECTS } from './navigation/pillars';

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
          <Route path="hatchery" element={<HatcheryHubView />} />
          <Route path="camp" element={<CampHubView />} />
          <Route path="camp/expeditions/:biomeId" element={<BiomeExpeditionView />} />
          <Route path="nursery" element={<Navigate to={LEGACY_REDIRECTS['/nursery']} replace />} />
          <Route path="training" element={<Navigate to={LEGACY_REDIRECTS['/training']} replace />} />
          <Route path="explore" element={<Navigate to={LEGACY_REDIRECTS['/explore']} replace />} />
          <Route path="economy" element={<EconomyHubView />} />
          <Route path="forge" element={<Navigate to={LEGACY_REDIRECTS['/forge']} replace />} />
          <Route path="mining" element={<Navigate to={LEGACY_REDIRECTS['/mining']} replace />} />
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

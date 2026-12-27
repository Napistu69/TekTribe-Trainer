import { lazy, Suspense, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { resetAppContentScroll } from '../lib/scrollAppContent';
import { SegmentedTabs } from '../components/layout/SegmentedTabs';
import {
  CAMP_TABS,
  hubTabPath,
  resolveHubTab,
  type CampTab,
} from '../navigation/pillars';
import { CampView } from './CampView';

const TrainingView = lazy(() => import('./TrainingView'));
const ExpeditionsView = lazy(() => import('./ExploreView'));

const TABS = [
  { id: 'roster' as const, label: 'Roster & Care' },
  { id: 'training' as const, label: 'Training' },
  { id: 'expeditions' as const, label: 'Expeditions' },
];

export function CampHubView() {
  const location = useLocation();
  const navigate = useNavigate();
  const tab = resolveHubTab<CampTab>(location.search, CAMP_TABS, 'roster');

  useEffect(() => {
    if (tab === 'expeditions') {
      document.querySelector('.app-content')?.scrollTo({ top: 0 });
      window.scrollTo?.(0, 0);
      resetAppContentScroll();
    }
  }, [tab, location.pathname, location.search]);

  return (
    <div className="hub-view camp-hub">
      <SegmentedTabs
        tabs={TABS}
        active={tab}
        ariaLabel="Camp sections"
        onChange={(next) => navigate(hubTabPath('/camp', next, 'roster'))}
      />
      {tab === 'training' ? (
        <Suspense fallback={<div className="training-view is-embedded"><p className="bare-on-backdrop">Loading Training Grounds…</p></div>}>
          <TrainingView embedded />
        </Suspense>
      ) : tab === 'expeditions' ? (
        <Suspense fallback={<div className="explore-view is-embedded"><p className="bare-on-backdrop">Loading Expeditions…</p></div>}>
          <ExpeditionsView embedded />
        </Suspense>
      ) : (
        <CampView />
      )}
    </div>
  );
}

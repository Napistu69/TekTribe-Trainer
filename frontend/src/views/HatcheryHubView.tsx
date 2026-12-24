import { useLocation, useNavigate } from 'react-router-dom';
import { SegmentedTabs } from '../components/layout/SegmentedTabs';
import {
  HATCHERY_TABS,
  hubTabPath,
  resolveHubTab,
  type HatcheryTab,
} from '../navigation/pillars';
import { HatcheryView } from './HatcheryView';
import { NurseryView } from './NurseryView';

const TABS = [
  { id: 'incubator' as const, label: 'Incubator' },
  { id: 'nursery' as const, label: 'Nursery' },
];

export function HatcheryHubView() {
  const location = useLocation();
  const navigate = useNavigate();
  const tab = resolveHubTab<HatcheryTab>(location.search, HATCHERY_TABS, 'incubator');

  return (
    <div className="hub-view hatchery-hub">
      <SegmentedTabs
        tabs={TABS}
        active={tab}
        ariaLabel="Hatchery sections"
        onChange={(next) => navigate(hubTabPath('/hatchery', next, 'incubator'))}
      />
      {tab === 'nursery' ? <NurseryView embedded /> : <HatcheryView />}
    </div>
  );
}

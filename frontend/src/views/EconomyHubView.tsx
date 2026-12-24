import { useLocation, useNavigate } from 'react-router-dom';
import { SegmentedTabs } from '../components/layout/SegmentedTabs';
import { WalletPanel } from '../components/layout/WalletPanel';
import {
  SHOP_TABS,
  hubTabPath,
  resolveHubTab,
  type ShopTab,
} from '../navigation/pillars';
import { EconomyView } from './EconomyView';
import { ForgeView } from './ForgeView';

const TABS = [
  { id: 'shop' as const, label: 'Shop' },
  { id: 'forge' as const, label: 'Forge' },
  { id: 'wallet' as const, label: 'Wallet' },
];

export function EconomyHubView() {
  const location = useLocation();
  const navigate = useNavigate();
  const tab = resolveHubTab<ShopTab>(location.search, SHOP_TABS, 'shop');

  return (
    <div className="hub-view economy-hub">
      <SegmentedTabs
        tabs={TABS}
        active={tab}
        ariaLabel="Shop sections"
        onChange={(next) => navigate(hubTabPath('/economy', next, 'shop'))}
      />
      {tab === 'forge' && <ForgeView embedded />}
      {tab === 'wallet' && (
        <div className="wallet-hub-panel">
          <WalletPanel embedded initialTab="currencies" />
        </div>
      )}
      {tab === 'shop' && <EconomyView />}
    </div>
  );
}

import { WalletPanel, type WalletTab } from './WalletPanel';

export type { WalletTab };

interface WalletModalProps {
  onClose: () => void;
  initialTab?: WalletTab;
}

export function WalletModal({ onClose, initialTab = 'currencies' }: WalletModalProps) {
  return (
    <div className="wallet-overlay" onClick={onClose}>
      <div className="wallet-modal" onClick={(e) => e.stopPropagation()}>
        <WalletPanel initialTab={initialTab} onClose={onClose} />
      </div>
    </div>
  );
}

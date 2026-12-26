import { formatEggDestroyConfirm, type DestroyableEgg } from './destroyEgg';

export interface DestroyEggConfirmProps {
  egg: DestroyableEgg;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DestroyEggConfirm({ egg, loading, onCancel, onConfirm }: DestroyEggConfirmProps) {
  return (
    <div className="egg-destroy-confirm" data-destroy-egg-confirm="">
      <p>{formatEggDestroyConfirm(egg)}</p>
      <div className="egg-destroy-confirm-actions">
        <button
          className="btn-secondary"
          type="button"
          onClick={onCancel}
          disabled={loading}
        >
          Cancel
        </button>
        <button
          className="btn-danger"
          type="button"
          onClick={onConfirm}
          disabled={loading}
        >
          {loading ? 'Destroying...' : 'Confirm Destroy'}
        </button>
      </div>
    </div>
  );
}

import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { worldAudio } from '../../world/worldAudio';

interface SettingsModalProps {
  onClose: () => void;
}

export function SettingsModal({ onClose }: SettingsModalProps) {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);

  const handleLogout = async () => {
    // Clear local auth state first
    logout();
    onClose();
    
    // Try to logout from Passport (don't wait for it)
    try {
      const { logoutPassport } = await import('../../lib/passport');
      logoutPassport().catch(() => {});
    } catch {
      // Ignore errors
    }
    
    // Force clear localStorage and navigate
    localStorage.removeItem('tektribe-auth');
    navigate('/login');
  };

  const handleShowTutorials = () => {
    localStorage.removeItem('tutorial-done');
    localStorage.removeItem('tutorial-hatchery');
    localStorage.removeItem('tutorial-nursery');
    localStorage.removeItem('tutorial-camp');
    localStorage.removeItem('tutorial-training');
    localStorage.removeItem('tutorial-explore');
    localStorage.removeItem('tutorial-overseer');
    onClose();
    navigate('/');
  };

  return (
    <div className="modal-overlay">
      <div className="modal-card">
        <button className="modal-close" onClick={onClose}>
          ✕
        </button>
        <h2>Settings</h2>

        <div className="settings-section">
          <div className="setting-row">
            <span>Sound</span>
            <label className="toggle">
              <input
                type="checkbox"
                defaultChecked={!worldAudio.isMuted()}
                onChange={(event) => {
                  worldAudio.setMuted(!event.target.checked);
                }}
              />
              <span className="toggle-slider" />
            </label>
          </div>
          <div className="setting-row">
            <span>Notifications</span>
            <label className="toggle">
              <input type="checkbox" defaultChecked />
              <span className="toggle-slider" />
            </label>
          </div>
        </div>

        <div className="settings-section">
          <label>Language</label>
          <select disabled>
            <option>English</option>
            <option>Coming soon</option>
          </select>
        </div>

        <div className="settings-section">
          <button className="btn-secondary" onClick={handleShowTutorials}>
            Show Tutorials
          </button>
        </div>

        <div className="settings-section">
          <button className="btn-secondary" onClick={handleLogout}>
            Log Out
          </button>
        </div>
      </div>
    </div>
  );
}

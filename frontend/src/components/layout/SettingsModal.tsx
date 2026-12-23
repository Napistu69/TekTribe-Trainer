import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { SOUND_MUTE_EVENT, SOUND_VOLUME_EVENT, worldAudio } from '../../world/worldAudio';
import { applyTheme, readStoredTheme, THEME_PRESETS, type ThemeKey } from '../../theme/theme';

interface SettingsModalProps {
  onClose: () => void;
}

export function SettingsModal({ onClose }: SettingsModalProps) {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const [soundOn, setSoundOn] = useState(() => !worldAudio.isMuted());
  const [volumePct, setVolumePct] = useState(() => Math.round(worldAudio.getVolume() * 100));
  const [theme, setTheme] = useState<ThemeKey>(() => readStoredTheme());

  useEffect(() => {
    const sync = () => {
      setSoundOn(!worldAudio.isMuted());
      setVolumePct(Math.round(worldAudio.getVolume() * 100));
    };
    window.addEventListener(SOUND_MUTE_EVENT, sync);
    window.addEventListener(SOUND_VOLUME_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SOUND_MUTE_EVENT, sync);
      window.removeEventListener(SOUND_VOLUME_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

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
          <span className="theme-picker-label">Theme</span>
          <div className="theme-picker" role="radiogroup" aria-label="Theme">
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                role="radio"
                aria-checked={theme === preset.key}
                className={`theme-option${theme === preset.key ? ' is-active' : ''}`}
                onClick={() => {
                  applyTheme(preset.key);
                  setTheme(preset.key);
                }}
              >
                <span className="theme-swatch" style={{ background: preset.swatch }} />
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-section">
          <div className="setting-row">
            <span>Sound</span>
            <label className="toggle">
              <input
                type="checkbox"
                checked={soundOn}
                onChange={(event) => {
                  const nextOn = event.target.checked;
                  setSoundOn(nextOn);
                  worldAudio.setMuted(!nextOn);
                }}
              />
              <span className="toggle-slider" />
            </label>
          </div>
          <div className="setting-row volume-row">
            <span>Master Volume</span>
            <label className="volume-slider-wrap">
              <input
                className="volume-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={volumePct}
                aria-label="Master volume"
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setVolumePct(next);
                  worldAudio.setVolume(next / 100);
                }}
              />
              <span className="volume-slider-value">{volumePct}%</span>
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

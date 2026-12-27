import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { TutorialOverlay, useTutorial } from '../components/shared/TutorialOverlay';
import {
  MAX_EXPEDITION_PARTIES_PER_MAP,
  MAX_EXPEDITION_PARTY_SIZE,
} from '../lib/expeditionParty';
import {
  BIOMES,
  biomeExpeditionPath,
  biomeSquareSrc,
} from '../lib/expeditionCatalog';
import { resetAppContentScroll } from '../lib/scrollAppContent';
import { UiIcon } from '../components/shared/UiIcon';
import { getExpeditionBadgeIcon } from '../utils/uiIcons';
import { useExpeditions } from '../hooks/useExpeditions';

const TUTORIAL_STEPS = [
  { title: 'Expeditions', text: 'Dispatch Adult companions from Camp to explore biomes and gather resources.' },
  { title: 'Party rules', text: 'Each party takes up to 3 Adults. Each map can host 2 active parties until they are collected.' },
  { title: 'Countdown & Collect', text: 'Expeditions take time. When they return, click Collect to gather your rewards.' },
];

const MAX_PARTY_SIZE = MAX_EXPEDITION_PARTY_SIZE;
const MAX_PARTIES_PER_MAP = MAX_EXPEDITION_PARTIES_PER_MAP;

export function ExploreView({ embedded = false }: { embedded?: boolean } = {}) {
  const navigate = useNavigate();
  const { showTutorial, completeTutorial } = useTutorial('tutorial-explore');
  const {
    dispatchMsg,
    biomeProgress,
    activeCountFor,
    isBiomeUnlocked,
  } = useExpeditions();

  useEffect(() => {
    document.querySelector('.app-content')?.scrollTo({ top: 0 });
    window.scrollTo?.(0, 0);
    resetAppContentScroll();
  }, []);

  const viewClass = `explore-view${embedded ? ' is-embedded' : ''}`;

  return (
    <div className={viewClass}>
      {showTutorial && <TutorialOverlay steps={TUTORIAL_STEPS} storageKey="tutorial-explore" onComplete={completeTutorial} />}
      <h1>{embedded ? 'Expeditions' : 'Explore'}</h1>
      <p className="expeditions-lead">Adult parties only · max {MAX_PARTY_SIZE} companions · {MAX_PARTIES_PER_MAP} parties per map</p>
      {dispatchMsg && <div className="game-message">{dispatchMsg}</div>}

      <div className="biome-grid">
        {BIOMES.map((biome) => {
          const activeCount = activeCountFor(biome.zone_id);
          const progress = biomeProgress[biome.zone_id];
          const isUnlocked = isBiomeUnlocked(biome.zone_id, biome.in_phase1);
          const mapFull = activeCount >= MAX_PARTIES_PER_MAP;
          return (
            <div
              key={biome.zone_id}
              className={`biome-card ${!isUnlocked ? 'locked' : ''} ${mapFull ? 'parties-full' : ''}`}
              onClick={() => navigate(biomeExpeditionPath(biome.zone_id))}
            >
              <div className="biome-image-container">
                <img
                  src={biomeSquareSrc(biome.imagePrefix)}
                  alt={biome.name}
                  className="biome-card-image"
                  loading="lazy"
                  decoding="async"
                />
                <div className="active-expeditions-badge">{activeCount} / {MAX_PARTIES_PER_MAP}</div>
                {isUnlocked && (
                  <UiIcon
                    className="expedition-status-badge biome-unlock-badge"
                    src={getExpeditionBadgeIcon('unlocked')}
                    alt="Unlocked"
                    size={28}
                  />
                )}
              </div>
              <div className="biome-info">
                <h3>{biome.name}</h3>
                <p>{biome.description}</p>
                <div className="biome-resources">{biome.resources.map((resource) => <span key={resource} className="resource-tag">{resource}</span>)}</div>
                <div className="risk-meter"><span>Risk:</span><div className="meter small"><div className="meter-fill risk" style={{ width: `${biome.risk_level * 100}%` }} /></div></div>
                {mapFull && isUnlocked && <p className="biome-map-full">2 / 2 parties out</p>}
              </div>
              {!isUnlocked && (
                <div className="lock-overlay">
                  <div className="lock-icon">
                    <UiIcon
                      className="expedition-status-badge"
                      src={getExpeditionBadgeIcon('locked')}
                      alt="Locked"
                      size={28}
                    />
                  </div>
                  {biome.unlock_criteria && (
                    <div className="unlock-tooltip">
                      <span className="unlock-icon">{biome.unlock_criteria.icon}</span>
                      <span className="unlock-text">{biome.unlock_criteria.description}</span>
                      {progress && (
                        <div className="unlock-progress">
                          <div className="meter small">
                            <div className="meter-fill" style={{ width: `${progress.progress_percent}%` }} />
                          </div>
                          <span className="progress-text">{progress.current} / {progress.threshold}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default ExploreView;

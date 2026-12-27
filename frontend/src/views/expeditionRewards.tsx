import type { ExpeditionResult } from '../lib/expeditionCatalog';

const ITEM_EMOJI: Record<string, string> = {
  meat: '🥩', jerky: '🥓', berries: '🍒', crops: '🥕',
  imprint_elixir: '🧪', imprint_boost: '🧪',
};

const EGG_IMAGES: Record<string, string> = {
  'Common Egg': '/assets/Hatch System/Egg_Common.png',
  'Uncommon Egg': '/assets/Hatch System/Egg_Uncommon.png',
  'Rare Egg': '/assets/Hatch System/Egg_Rare.png',
  'Epic Egg': '/assets/Hatch System/Egg_Epic.png',
  'Ascendant Egg': '/assets/Hatch System/Egg_Ascendant.png',
};

export function formatRewards(rewards: Record<string, number>) {
  const parts: JSX.Element[] = [];
  if (rewards.dust) parts.push(<span key="dust"><img className="reward-icon" src="/assets/Currency & Resource/ELE_Dust_20.png" alt="" /> {rewards.dust} Dust</span>);
  if (rewards.shard) parts.push(<span key="shard"><img className="reward-icon" src="/assets/Currency & Resource/ELE_Shard_20.png" alt="" /> {rewards.shard} Shards</span>);
  if (rewards.cuboid) parts.push(<span key="cuboid"><img className="reward-icon" src="/assets/Currency & Resource/ELE_Cuboid_20.png" alt="Tek" /> {rewards.cuboid} Tek</span>);
  if (rewards.meat) parts.push(<span key="meat">{ITEM_EMOJI.meat} {rewards.meat} Meat</span>);
  if (rewards.jerky) parts.push(<span key="jerky">{ITEM_EMOJI.jerky} {rewards.jerky} Jerky</span>);
  if (rewards.berries) parts.push(<span key="berries">{ITEM_EMOJI.berries} {rewards.berries} Berries</span>);
  if (rewards.crops) parts.push(<span key="crops">{ITEM_EMOJI.crops} {rewards.crops} Crops</span>);
  if (rewards.imprint_elixir) parts.push(<span key="imprint_elixir">{ITEM_EMOJI.imprint_elixir} {rewards.imprint_elixir} Imprint Elixir</span>);
  if (rewards.imprint_boost) parts.push(<span key="imprint_boost">{ITEM_EMOJI.imprint_boost} {rewards.imprint_boost} Imprint Elixir</span>);
  if (rewards.common_egg) parts.push(<span key="common_egg"><img className="reward-icon" src={EGG_IMAGES['Common Egg']} alt="" /> {rewards.common_egg} Common Egg{rewards.common_egg > 1 ? 's' : ''}</span>);
  if (rewards.uncommon_egg) parts.push(<span key="uncommon_egg"><img className="reward-icon" src={EGG_IMAGES['Uncommon Egg']} alt="" /> {rewards.uncommon_egg} Uncommon Egg{rewards.uncommon_egg > 1 ? 's' : ''}</span>);
  if (rewards.rare_egg) parts.push(<span key="rare_egg"><img className="reward-icon" src={EGG_IMAGES['Rare Egg']} alt="" /> {rewards.rare_egg} Rare Egg{rewards.rare_egg > 1 ? 's' : ''}</span>);
  if (rewards.epic_egg) parts.push(<span key="epic_egg"><img className="reward-icon" src={EGG_IMAGES['Epic Egg']} alt="" /> {rewards.epic_egg} Epic Egg{rewards.epic_egg > 1 ? 's' : ''}</span>);
  if (rewards.ascendant_egg) parts.push(<span key="ascendant_egg"><img className="reward-icon" src={EGG_IMAGES['Ascendant Egg']} alt="" /> {rewards.ascendant_egg} Ascendant Egg{rewards.ascendant_egg > 1 ? 's' : ''}</span>);
  return parts;
}

export function historyRewardSummary(result?: ExpeditionResult) {
  if (result?.rewards) return formatRewards(result.rewards);
  const bits: string[] = [];
  if (result?.total_dust_gained) bits.push(`+${result.total_dust_gained} Dust`);
  if (result?.total_shards_gained) bits.push(`+${result.total_shards_gained} Shards`);
  if (result?.total_cuboids_gained) bits.push(`+${result.total_cuboids_gained} Tek`);
  if (result?.eggs_gained) bits.push(`+${result.eggs_gained} Egg${result.eggs_gained === 1 ? '' : 's'}`);
  return bits.length > 0 ? bits.join(' · ') : 'No rewards recorded';
}

export function getRewardIcon(reward: string): string | null {
  if (reward.startsWith('Dust')) return '/assets/Currency & Resource/ELE_Dust_20.png';
  if (reward.startsWith('Shards')) return '/assets/Currency & Resource/ELE_Shard_20.png';
  if (reward.startsWith('Tek')) return '/assets/Currency & Resource/ELE_Cuboid_20.png';
  if (reward.startsWith('Common Egg')) return '/assets/Hatch System/Egg_Common.png';
  if (reward.startsWith('Uncommon Egg')) return '/assets/Hatch System/Egg_Uncommon.png';
  if (reward.startsWith('Rare Egg')) return '/assets/Hatch System/Egg_Rare.png';
  if (reward.startsWith('Epic Egg')) return '/assets/Hatch System/Egg_Epic.png';
  if (reward.startsWith('Ascendant Egg')) return '/assets/Hatch System/Egg_Ascendant.png';
  return null;
}

export function getRewardEmoji(reward: string): string | null {
  if (reward.startsWith('Meat')) return '🥩';
  if (reward.startsWith('Berries')) return '🍒';
  if (reward.startsWith('Jerky')) return '🥓';
  if (reward.startsWith('Crops')) return '🥕';
  if (reward.startsWith('Imprint Boost')) return '💫';
  return null;
}

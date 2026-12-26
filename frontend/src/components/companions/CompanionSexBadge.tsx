import {
  companionSexSymbol,
  resolveCompanionSex,
} from '../../lib/companionAttributes';
import type { CollectibleCompanion } from './companionCollectible';

export function CompanionSexBadge({ companion }: { companion: CollectibleCompanion }) {
  const sex = resolveCompanionSex(companion);
  const male = sex === 'Male';
  return (
    <span
      className={`companion-sex-badge ${male ? 'is-male' : 'is-female'}`}
      aria-label={sex}
      title={sex}
      data-companion-sex={male ? 'male' : 'female'}
    >
      {companionSexSymbol(sex)}
    </span>
  );
}

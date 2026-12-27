import { getAssetIcon, type AssetIconSize } from '../../utils/assetIcons';

const SIZE_PX: Record<AssetIconSize, number> = {
  card: 56,
  compact: 28,
};

interface AssetIconProps {
  id?: string | null;
  src?: string | null;
  alt: string;
  size?: AssetIconSize;
  className?: string;
}

export function AssetIcon({
  id,
  src,
  alt,
  size = 'card',
  className,
}: AssetIconProps) {
  const resolved = src ?? getAssetIcon(id);
  if (!resolved) return null;
  const px = SIZE_PX[size];
  return (
    <img
      className={`asset-icon asset-icon-${size}${className ? ` ${className}` : ''}`}
      src={resolved}
      alt={alt}
      width={px}
      height={px}
      decoding="async"
    />
  );
}

interface UiIconProps {
  src: string;
  alt: string;
  size: number;
  className?: string;
}

export function UiIcon({ src, alt, size, className }: UiIconProps) {
  return (
    <img
      className={`ui-icon${className ? ` ${className}` : ''}`}
      src={src}
      alt={alt}
      width={size}
      height={size}
      decoding="async"
    />
  );
}

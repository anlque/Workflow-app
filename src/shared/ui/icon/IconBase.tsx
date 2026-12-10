import type { CSSProperties, PropsWithChildren } from 'react';

export type IconProps = Readonly<{
  size?: number | string;
  strokeWidth?: number;
  className?: string;
}>;

type IconStyle = CSSProperties & {
  '--icon-size': string;
};

type IconBaseProps = PropsWithChildren<IconProps>;

export function IconBase({
  children,
  size = 24,
  strokeWidth = 1,
  className,
}: IconBaseProps) {
  const style: IconStyle = {
    '--icon-size': typeof size === 'number' ? String(size) + 'px' : size,
  };

  // TODO: unify strokeWidth

  return (
    <svg
      aria-hidden="true"
      className={['icon', className].filter(Boolean).join(' ')}
      strokeWidth={strokeWidth}
      fill="none"
      focusable="false"
      style={style}
      viewBox="0 0 24 24"
    >
      {children}
    </svg>
  );
}

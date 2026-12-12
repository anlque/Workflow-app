import type { SVGProps } from 'react';

type LogoSpinnerProps = SVGProps<SVGSVGElement> & {
  size?: number | string;
};

export const LogoSpinner = ({
  size = 24,
  className,
  ...props
}: LogoSpinnerProps) => {
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      className={['logo-spinner', className].filter(Boolean).join(' ')}
      aria-hidden="true"
      {...props}
    >
      <circle className="logo-spinner__core" cx="20" cy="20" r="6" />
      <circle
        className="logo-spinner__ring"
        cx="20"
        cy="20"
        r="17"
        pathLength="100"
      />
    </svg>
  );
};

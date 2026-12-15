import { IconBase, type IconProps } from './IconBase';

export function LogoIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <g transform="scale(0.38)">
        <path
          fill="transparent"
          stroke="#000"
          strokeWidth="5"
          d="M32 8C45 8 56 18 56 31S46 55 32 56 8 46 8 32 18 9 32 8Z"
        />
        <path
          fill="none"
          stroke="#000"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray="34 10"
          d="M32 18c8 0 14 6 14 14s-6 14-14 14-14-6-14-14 6-14 14-14Z"
        />
        <circle cx="32" cy="32" r="5" fill="#000" />
      </g>
    </IconBase>
  );
}

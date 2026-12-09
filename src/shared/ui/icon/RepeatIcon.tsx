import { IconBase, type IconProps } from './IconBase';

export function RepeatIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path
        d="M22 12C22 18 17.61 22 12.194 22C7.792 22 4.24 19.665 3 16M2 12C2 6 6.39 2 11.807 2C16.208 2 19.758 4.335 21 8"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
      />
      <path
        d="M7 17L3 16L2 20M17 7L21 8L22 4"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
      />
    </IconBase>
  );
}

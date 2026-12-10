import { IconBase, type IconProps } from './IconBase';

export function ArrowDownIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path
        xmlns="http://www.w3.org/2000/svg"
        d="M4 8L12 16L20 8"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke="currentColor"
      />
    </IconBase>
  );
}

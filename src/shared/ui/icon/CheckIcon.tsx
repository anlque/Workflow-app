import { IconBase, type IconProps } from './IconBase';

export function CheckIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path
        xmlns="http://www.w3.org/2000/svg"
        d="M4 12L10 18L20 6"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke="currentColor"
      />
    </IconBase>
  );
}

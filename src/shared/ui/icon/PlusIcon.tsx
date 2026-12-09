import { IconBase, type IconProps } from './IconBase';

export function PlusIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path
        d="M12 20V12M12 12V4M12 12H20M12 12H4"
        strokeWidth={2}
        strokeLinecap="round"
        stroke="currentColor"
      />
    </IconBase>
  );
}

import { IconBase, type IconProps } from './IconBase';

export function EnterIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M2 13H9V17L15 12L9 7V11H2V13Z" fill="currentColor" />
      <path
        d="M13 19V21C17.96 21 22 16.96 22 12C22 7.04 17.96 3 13 3V5C16.86 5 20 8.14 20 12C20 15.86 16.86 19 13 19Z"
        fill="currentColor"
      />
    </IconBase>
  );
}

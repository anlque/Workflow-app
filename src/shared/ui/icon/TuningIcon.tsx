import { IconBase, type IconProps } from './IconBase';

export function TuningIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path
        d="M3 5.00003H7M21 5.00003H11M3 12H15M21 12H19M3 19H5M21 19H9"
        strokeWidth={2}
        strokeLinecap="round"
        stroke="currentColor"
      />
      <path
        d="M11 5C11 6.10457 10.1046 7 9 7C7.89543 7 7 6.10457 7 5C7 3.89543 7.89543 3 9 3C10.1046 3 11 3.89543 11 5Z"
        strokeWidth={2}
        strokeLinecap="round"
        stroke="currentColor"
      />
      <path
        d="M19 12C19 13.1045 18.1046 14 17 14C15.8954 14 15 13.1045 15 12C15 10.8954 15.8954 9.99997 17 9.99997C18.1046 9.99997 19 10.8954 19 12Z"
        strokeWidth={2}
        strokeLinecap="round"
        stroke="currentColor"
      />
      <path
        d="M9 19C9 20.1046 8.10457 21 7 21C5.89543 21 5 20.1046 5 19C5 17.8955 5.89543 17 7 17C8.10457 17 9 17.8955 9 19Z"
        strokeWidth={2}
        strokeLinecap="round"
        stroke="currentColor"
      />
    </IconBase>
  );
}

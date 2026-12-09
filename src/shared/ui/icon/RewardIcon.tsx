import { IconBase, type IconProps } from './IconBase';

export function RewardIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path
        d="M13.3 3.5L18.7 6.63C19.5667 7.13 20 7.88 20 8.88V15.13C20 16.13 19.5667 16.88 18.7 17.38L13.3 20.5C12.4333 21 11.5667 21 10.7 20.5L5.3 17.38C4.43333 16.88 4 16.13 4 15.13V8.88C4 7.88 4.43333 7.13 5.3 6.63L10.7 3.5C11.5667 3 12.4333 3 13.3 3.5Z"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
      />
      <path
        d="M12 7.5V3.5M7.24998 15.5L4.59998 17M16.75 15.5L19.4 17M12.38 8.14L16.37 14.86C16.6233 15.2867 16.5 15.5 16 15.5H7.99998C7.49998 15.5 7.37664 15.2867 7.62998 14.86L11.62 8.14C11.8733 7.71333 12.1266 7.71333 12.38 8.14Z"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
      />
    </IconBase>
  );
}

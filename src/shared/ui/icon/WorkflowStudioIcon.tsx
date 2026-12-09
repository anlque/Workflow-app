import { IconBase, type IconProps } from './IconBase';

export function WorkflowStudioIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path
        d="M5.25 5.25H18.75V18.75H5.25V5.25Z"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
      />
      <path
        d="M12 0.75H1.75C0.75 0.75 0.75 1.75 0.75 1.75V12M12 0.75H22.25C22.25 0.75 23.25 0.75 23.25 1.75V12M12 0.75V5.25M23.25 12V22.25C23.25 22.25 23.25 23.25 22.25 23.25H12M23.25 12H18.75M12 23.25H1.75C1.75 23.25 0.75 23.25 0.75 22.25V12M12 23.25V18.75M0.75 12H5.25"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
      />
    </IconBase>
  );
}

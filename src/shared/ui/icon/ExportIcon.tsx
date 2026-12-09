import { IconBase, type IconProps } from './IconBase';

export function ExportIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path
        d="M12 3V15M16 7L12 3L8 7M2 17L2.621 19.485C2.72915 19.9177 2.97882 20.3018 3.33033 20.5763C3.68184 20.8508 4.11501 20.9999 4.561 21H19.438C19.884 20.9999 20.3172 20.8508 20.6687 20.5763C21.0202 20.3018 21.2698 19.9177 21.378 19.485L22 17"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
      />
    </IconBase>
  );
}

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';

import {
  ArrowDownIcon,
  Button,
  CheckIcon,
  DetailedIcon,
  QuickIcon,
} from '@/shared';

export function WorkflowModeSwitcher({
  mode,
  onSelectQuick,
  onSelectDetailed,
  quickDisabledReason,
}: Readonly<{
  mode: 'quick' | 'detailed';
  onSelectQuick?(): void;
  onSelectDetailed?(): void;
  quickDisabledReason?: string;
}>) {
  const quickDisabled = onSelectQuick === undefined && mode !== 'quick';
  const ModeIcon = mode === 'quick' ? QuickIcon : DetailedIcon;

  return (
    <DropdownMenu.Root modal={false}>
      <div className="workflow-mode-switcher">
        <DropdownMenu.Trigger asChild>
          <Button variant="secondary" aria-label="Setup mode">
            <ModeIcon size={18} />
            {mode === 'quick' ? 'Quick setup' : 'Detailed setup'}
            <ArrowDownIcon size={14} />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            className="workflow-mode-switcher__menu"
            align="start"
            sideOffset={8}
            collisionPadding={8}
          >
            <DropdownMenu.RadioGroup
              value={mode}
              onValueChange={(value) => {
                if (value === 'quick') onSelectQuick?.();
                else onSelectDetailed?.();
              }}
            >
              <DropdownMenu.RadioItem
                className="workflow-mode-switcher__item"
                value="quick"
                aria-disabled={quickDisabled}
                aria-describedby={
                  quickDisabledReason === undefined
                    ? undefined
                    : 'quick-mode-disabled-reason'
                }
                onSelect={(event) => {
                  if (quickDisabled) event.preventDefault();
                }}
              >
                <QuickIcon size={17} /> Quick setup
                {mode === 'quick' ? <CheckIcon size={15} /> : null}
              </DropdownMenu.RadioItem>
              <DropdownMenu.RadioItem
                className="workflow-mode-switcher__item"
                value="detailed"
              >
                <DetailedIcon size={17} /> Detailed setup
                {mode === 'detailed' ? <CheckIcon size={15} /> : null}
              </DropdownMenu.RadioItem>
            </DropdownMenu.RadioGroup>
            {quickDisabledReason === undefined ? null : (
              <p id="quick-mode-disabled-reason">{quickDisabledReason}</p>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </div>
    </DropdownMenu.Root>
  );
}

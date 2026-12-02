import { parseQuickIntegerInRange } from './quickDraftParsing';
import { minutesToDurationSeconds } from './useWorkflowEditor';

export type QuickRhythmPresentationInput = Readonly<{
  cycleCount: string;
  focusDurationMinutes: string;
  shortBreakDurationMinutes: string;
  longBreak: Readonly<{
    enabled: boolean;
    frequency: string;
    durationMinutes: string;
  }>;
  reward: Readonly<{
    enabled: boolean;
    frequency: string;
  }>;
}>;

export type QuickRhythmGroup = Readonly<{
  count: number;
  focusDurationMinutes: string;
  breakType: 'Short break' | 'Long break';
  breakDurationMinutes: string;
}>;

export type QuickRhythmPresentation = Readonly<{
  groups: readonly QuickRhythmGroup[];
  rewardCycles: readonly number[];
}>;

export function createQuickRhythmPresentation(
  input: QuickRhythmPresentationInput,
): QuickRhythmPresentation | null {
  const cycleCount = parseQuickIntegerInRange(input.cycleCount, 1, 20);
  const longBreakFrequency = input.longBreak.enabled
    ? parseQuickIntegerInRange(input.longBreak.frequency, 1, cycleCount ?? 0)
    : null;
  const rewardFrequency = input.reward.enabled
    ? parseQuickIntegerInRange(input.reward.frequency, 1, cycleCount ?? 0)
    : null;
  if (
    cycleCount === null ||
    minutesToDurationSeconds(input.focusDurationMinutes) === null ||
    minutesToDurationSeconds(input.shortBreakDurationMinutes) === null ||
    (input.longBreak.enabled &&
      minutesToDurationSeconds(input.longBreak.durationMinutes) === null) ||
    (input.longBreak.enabled && longBreakFrequency === null) ||
    (input.reward.enabled && rewardFrequency === null)
  ) {
    return null;
  }

  const longBreakCount =
    longBreakFrequency === null
      ? 0
      : Math.floor(cycleCount / longBreakFrequency);
  const shortBreakCount = cycleCount - longBreakCount;
  return {
    groups: [
      ...(shortBreakCount === 0
        ? []
        : [
            {
              count: shortBreakCount,
              focusDurationMinutes: input.focusDurationMinutes,
              breakType: 'Short break' as const,
              breakDurationMinutes: input.shortBreakDurationMinutes,
            },
          ]),
      ...(longBreakCount === 0
        ? []
        : [
            {
              count: longBreakCount,
              focusDurationMinutes: input.focusDurationMinutes,
              breakType: 'Long break' as const,
              breakDurationMinutes: input.longBreak.durationMinutes,
            },
          ]),
    ],
    rewardCycles:
      rewardFrequency === null
        ? []
        : Array.from({ length: cycleCount }, (_, index) => index + 1).filter(
            (cycleNumber) => cycleNumber % rewardFrequency === 0,
          ),
  };
}

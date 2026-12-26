import {
  NO_SHOW_DEFAULT_ARRIVAL_MINUTES,
  NO_SHOW_MARGIN_MINUTES,
  QUOTE_ARRIVAL_MAX_MINUTES,
} from '@destrabe/shared';

export function noShowReportableFrom(input: {
  confirmedAt: Date;
  estimatedMinutes: number | null | undefined;
}): Date {
  const arrival = Math.min(
    input.estimatedMinutes ?? NO_SHOW_DEFAULT_ARRIVAL_MINUTES,
    QUOTE_ARRIVAL_MAX_MINUTES,
  );
  return new Date(
    input.confirmedAt.getTime() + (arrival + NO_SHOW_MARGIN_MINUTES) * 60_000,
  );
}

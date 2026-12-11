import {
  JobClock,
  PRICE_SWEEP_MAX_AGE_HOURS,
  WEEKLY_CRAWL_MAX_AGE_HOURS,
  isJobStale,
  isWeeklyRunDue,
  jobMaxAgeHours,
  jobSourceCode,
} from './job-health';

const NOW = Date.parse('2026-12-11T07:03:00Z');
const at = (iso: string) => new Date(iso);
const job = (key: string, over: Partial<JobClock> = {}): JobClock => ({
  key,
  isRunning: false,
  lastSuccessAt: null,
  finishedAt: null,
  ...over,
});

describe('jobSourceCode', () => {
  it('strips the job suffix, hyphenated codes kept', () => {
    expect(jobSourceCode('th-tools-prices')).toBe('th-tools');
    expect(jobSourceCode('tools-by-process')).toBe('tools-by');
    expect(jobSourceCode('th-tools-categories-refresh')).toBe('th-tools');
    expect(jobSourceCode('dukon-refresh')).toBe('dukon');
  });
});

describe('jobMaxAgeHours', () => {
  it('gives a price sweep its own window, not the 2 h batch one', () => {
    expect(jobMaxAgeHours('th-tools-prices', 2)).toBe(
      PRICE_SWEEP_MAX_AGE_HOURS,
    );
    expect(jobMaxAgeHours('dukon-process', 2)).toBe(2);
    expect(jobMaxAgeHours('tools-by-refresh', 2)).toBe(26);
    expect(jobMaxAgeHours('dukon-refresh', 2)).toBe(WEEKLY_CRAWL_MAX_AGE_HOURS);
    expect(jobMaxAgeHours('th-tools-revalidate', 2)).toBeNull();
  });
});

describe('isJobStale', () => {
  it('does not call a 4-hourly sweep stale 2.5 h after it ran (prod, 11.12)', () => {
    const sweep = job('th-tools-prices', {
      lastSuccessAt: at('2026-12-11T04:32:31Z'),
    });
    expect(isJobStale(sweep, [sweep], 2, NOW)).toBe(false);
  });

  it('still calls a sweep stale once it stops running', () => {
    const sweep = job('dukon-prices', {
      lastSuccessAt: at('2026-12-10T08:00:00Z'),
    });
    expect(isJobStale(sweep, [sweep], 2, NOW)).toBe(true);
  });

  it('does not call a batch stale while its source crawls', () => {
    const batch = job('tools-by-process', {
      lastSuccessAt: at('2026-12-11T04:16:05Z'),
    });
    const crawl = job('tools-by-refresh', { isRunning: true });
    expect(isJobStale(batch, [batch, crawl], 2, NOW)).toBe(false);
  });

  it('restarts the batch clock when the other job of its source finished', () => {
    const batch = job('dukon-process', {
      lastSuccessAt: at('2026-12-11T00:01:00Z'),
    });
    const sweep = job('dukon-prices', {
      lastSuccessAt: at('2026-12-11T06:30:00Z'),
      finishedAt: at('2026-12-11T06:30:00Z'),
    });
    expect(isJobStale(batch, [batch, sweep], 2, NOW)).toBe(false);
    expect(
      isJobStale(batch, [batch, sweep], 2, Date.parse('2026-12-11T09:00:00Z')),
    ).toBe(true);
  });

  it('ignores a short job of the same source', () => {
    const batch = job('dukon-process', {
      lastSuccessAt: at('2026-12-11T03:00:00Z'),
    });
    const revalidate = job('dukon-revalidate', {
      isRunning: true,
      finishedAt: at('2026-12-11T07:00:00Z'),
    });
    expect(isJobStale(batch, [batch, revalidate], 2, NOW)).toBe(true);
  });

  it('is not fooled by another source being busy', () => {
    const batch = job('dukon-process', {
      lastSuccessAt: at('2026-12-11T03:00:00Z'),
    });
    const other = job('tools-by-refresh', { isRunning: true });
    expect(isJobStale(batch, [batch, other], 2, NOW)).toBe(true);
  });
});

describe('isWeeklyRunDue', () => {
  const day = 24 * 3_600_000;
  const status = (successDaysAgo: number, errorDaysAgo?: number) => ({
    lastSuccessAt: new Date(NOW - successDaysAgo * day),
    lastErrorAt:
      errorDaysAgo === undefined ? null : new Date(NOW - errorDaysAgo * day),
  });

  it('runs a crawl that never ran or never succeeded', () => {
    expect(isWeeklyRunDue(null, NOW)).toBe(true);
    expect(
      isWeeklyRunDue({ lastSuccessAt: null, lastErrorAt: null }, NOW),
    ).toBe(true);
  });

  it('waits a week after a success, the daily slot drifting a little', () => {
    expect(isWeeklyRunDue(status(2), NOW)).toBe(false);
    expect(isWeeklyRunDue(status(6.99), NOW)).toBe(true);
    expect(isWeeklyRunDue(status(6.5), NOW)).toBe(false);
  });

  it('resumes the next day after a run that failed or was cut short', () => {
    // prod, 11.12: the crawl started 06:02, the deploy restarted the worker
    // at 07:13 — last success three days before.
    expect(isWeeklyRunDue(status(3, 0.05), NOW)).toBe(true);
    expect(isWeeklyRunDue(status(1, 2), NOW)).toBe(false);
  });
});

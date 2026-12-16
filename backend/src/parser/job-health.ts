/**
 * When a parser job counts as STALE — pure, so the watchdog's rules are
 * tested without a database (`parser-runtime-status.service.ts` applies them).
 */

/**
 * A price sweep (`<code>-prices`) runs every `cron.<code>.priceSweepHours`
 * (4 h for th-tool.by and tools.by, 8 h for dukon.by). Under the 2 h batch
 * window every sweep read STALE two hours after it finished, and the
 * watchdog sent a Telegram alert each cycle (2026-12-10/11). A sweep that
 * fails is ERROR at once through `lastError`; STALE only has to notice one
 * that stopped running — two missed dukon passes.
 */
export const PRICE_SWEEP_MAX_AGE_HOURS = 20;

/** A weekly crawl's window: a week plus a crawl that runs long. */
export const WEEKLY_CRAWL_MAX_AGE_HOURS = 7 * 24 + 36;

const JOB_SUFFIX =
  /-(process|refresh|revalidate|categories-refresh|categories|prices|normalize)$/;

/** `dukon-prices` → `dukon`; a key without a known suffix is its own code. */
export function jobSourceCode(key: string) {
  return key.replace(JOB_SUFFIX, '');
}

/** Hours without a success before a job is STALE; `null` = never ages. */
export function jobMaxAgeHours(key: string, batchHours: number) {
  // Operator actions without a cron schedule never age: TH-tools
  // revalidation, and the «Пополнить очередь категорий» button — its key
  // ends in `-refresh`, so one press used to read STALE (and the whole
  // health `ok: false`) for ever after 26 h.
  if (key === 'th-tools-revalidate' || key.endsWith('-categories-refresh')) {
    return null;
  }
  if (key.endsWith('-revalidate')) return 32 * 24;
  // dukon's crawl is weekly since the price sweep queues new URLs
  // (`sites/dukon.cron.ts`); a day and a half of slack after the week.
  if (key === 'dukon-refresh') return WEEKLY_CRAWL_MAX_AGE_HOURS;
  if (key.endsWith('-refresh')) return 26;
  // The catalogue normalizer runs nightly, so the batch-parser window would
  // report it STALE for 22 hours out of every 24.
  if (key.endsWith('-normalize')) return 26;
  if (key.endsWith('-prices')) return PRICE_SWEEP_MAX_AGE_HOURS;
  return batchHours;
}

export type JobClock = {
  key: string;
  isRunning: boolean;
  lastSuccessAt: Date | null;
  finishedAt: Date | null;
};

/** The jobs that keep a source's lock for hours: the crawl, the sweep. */
function holdsSourceForLong(key: string) {
  return (
    (key.endsWith('-refresh') && !key.endsWith('-categories-refresh')) ||
    key.endsWith('-prices')
  );
}

/**
 * Whether a job is STALE. A batch (`-process`) shares its source's lock with
 * the crawl and the price sweep, and its cron slots are skipped while they
 * run — dukon's daily crawl takes 2.5–7.5 h. So a batch is not stale while
 * another job of its source runs, and its clock starts again when that job
 * finished: the source was busy, not the batch broken.
 */
export function isJobStale(
  job: JobClock,
  all: JobClock[],
  batchHours: number,
  now: number,
) {
  const maxAge = jobMaxAgeHours(job.key, batchHours);
  if (maxAge === null) return false;

  let since = job.lastSuccessAt?.getTime();
  if (job.key.endsWith('-process')) {
    const code = jobSourceCode(job.key);
    for (const other of all) {
      if (other.key === job.key || jobSourceCode(other.key) !== code) continue;
      if (!holdsSourceForLong(other.key)) continue;
      if (other.isRunning) return false;
      const busyUntil = other.finishedAt?.getTime();
      if (
        busyUntil !== undefined &&
        (since === undefined || busyUntil > since)
      ) {
        since = busyUntil;
      }
    }
  }

  return since === undefined || now - since > maxAge * 3_600_000;
}

/**
 * Whether a weekly job's daily slot should run it: never succeeded, a week
 * (less an hour of slack for the slot's own drift) since the last success,
 * or the last run failed — a crawl a deploy or an OOM cut short resumes the
 * next day instead of the next week, and nobody has to press «Обойти».
 */
export function isWeeklyRunDue(
  status: { lastSuccessAt: Date | null; lastErrorAt: Date | null } | null,
  now: number,
) {
  const success = status?.lastSuccessAt?.getTime();
  if (success === undefined) return true;
  const error = status?.lastErrorAt?.getTime();
  if (error !== undefined && error > success) return true;
  return now - success >= 7 * 24 * 3_600_000 - 3_600_000;
}

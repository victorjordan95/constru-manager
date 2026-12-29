// Business dates (due dates, cash book days) are calendar days stored at UTC
// midnight. "Today" must follow the customer's clock, not UTC: after 21h in
// Brasília the UTC date is already tomorrow.
// ponytail: single timezone for every organization; add Organization.timezone
// when customers outside UTC-3 (Acre, Amazonas) need it.
const BUSINESS_TIME_ZONE = 'America/Sao_Paulo';

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Calendar day of `instant` in the business timezone, as a UTC-midnight Date. */
export function businessDay(instant: Date = new Date()): Date {
  return new Date(`${formatter.format(instant)}T00:00:00.000Z`);
}

const wallClock = new Intl.DateTimeFormat('en-US', {
  timeZone: BUSINESS_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Offset (ms) of the business timezone at `instant`: local wall clock minus UTC. */
function businessOffsetMs(instant: Date): number {
  const p = Object.fromEntries(wallClock.formatToParts(instant).map((x) => [x.type, x.value]));
  const wall = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return wall - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * Instant when the business day `day` (UTC-midnight Date, as from businessDay)
 * starts in the business timezone. Use it to filter real timestamps such as
 * Sale.createdAt by business day/month: 2026-12-01 starts at 03:00 UTC.
 */
export function businessDayStart(day: Date): Date {
  const guess = day.getTime() - businessOffsetMs(day);
  return new Date(day.getTime() - businessOffsetMs(new Date(guess)));
}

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

import { prisma } from '../../lib/prisma';

// Activation panel: read-only, aggregated counts only. No row carries a name,
// e-mail, id or quote content. Steps the database does not record come back in
// `notMeasured`, never as zero.

export const ACTIVATION_TZ = 'America/Sao_Paulo';
export const ACTIVATION_WEEKS_MAX = 26;
const DAY_MS = 86400000;
const TRIAL_DAYS = 7;

// Internal/test organizations stay out of the funnel. Extra ILIKE patterns can be
// added through METRICS_EXCLUDE_NAME_PATTERNS (comma separated).
export function excludedNamePatterns(): string[] {
  const extra = (process.env.METRICS_EXCLUDE_NAME_PATTERNS ?? '')
    .split(',').map(p => p.trim()).filter(Boolean);
  return ['%teste cortex%', ...extra];
}

export function isExcludedName(name: string): boolean {
  return excludedNamePatterns().some(pattern => {
    const escaped = pattern.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
    return new RegExp(`^${escaped}$`).test(name.toLowerCase());
  });
}

const NOT_MEASURED = {
  quoteSentWithoutLink: 'Orçamento enviado só em PDF ou WhatsApp, sem gerar link público, não fica registrado como enviado.',
  inviteSent: 'O convite em si não é registrado; conta o 2º usuário já criado na empresa.',
};

const LIMITATIONS = [
  'Só cadastros pelo site (empresa com customer na Stripe), como no funil por origem.',
  '1º orçamento enviado = 1º link público gerado (sentAt).',
  'Pagando = status atual da assinatura "active". Semanas com teste de 7 dias ainda aberto podem crescer (trialComplete = false).',
  'Obra ou orçamento excluído some da contagem.',
];

type Row = {
  week: Date;
  signups: number;
  first_work: number;
  sent_quote: number;
  second_user: number;
  paying: number;
  median_work_s: number | null;
  median_quote_s: number | null;
};

const hours = (seconds: number | null) => (seconds === null ? null : Math.round((Number(seconds) / 3600) * 10) / 10);

export async function activationByWeek(weeks: number, now = new Date()) {
  const patterns = excludedNamePatterns();
  const rows = await prisma.$queryRaw<Row[]>`
    WITH params AS (
      SELECT date_trunc('week', ${now}::timestamptz AT TIME ZONE ${ACTIVATION_TZ}) AS this_week,
             ${now}::timestamptz AT TIME ZONE ${ACTIVATION_TZ} AS now_local
    ),
    orgs AS (
      SELECT o.id, o."createdAt" AS created_at, o."subscriptionStatus" AS status, o.name,
             (o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${ACTIVATION_TZ} AS created_local
      FROM "Organization" o
      WHERE o."stripeCustomerId" IS NOT NULL
    ),
    base AS (
      SELECT o.id, o.created_at, o.status, date_trunc('week', o.created_local)::date AS week
      FROM orgs o, params p
      WHERE NOT (o.name ILIKE ANY(${patterns}::text[]))
        AND o.created_local >= p.this_week - (${weeks}::int - 1) * INTERVAL '1 week'
        AND o.created_local <= p.now_local
    ),
    first_work AS (
      SELECT w."organizationId" AS id, MIN(w."createdAt") AS at
      FROM "Work" w JOIN base b ON b.id = w."organizationId" GROUP BY 1
    ),
    first_sent AS (
      SELECT q."organizationId" AS id, MIN(l."sentAt") AS at
      FROM "QuotePublicLink" l
      JOIN "Quote" q ON q.id = l."quoteId"
      JOIN base b ON b.id = q."organizationId"
      GROUP BY 1
    ),
    second_user AS (
      SELECT u."organizationId" AS id
      FROM "User" u JOIN base b ON b.id = u."organizationId"
      GROUP BY 1 HAVING COUNT(*) >= 2
    ),
    weeks AS (
      SELECT generate_series(p.this_week - (${weeks}::int - 1) * INTERVAL '1 week', p.this_week, INTERVAL '1 week')::date AS week
      FROM params p
    )
    SELECT wk.week,
           COUNT(b.id)::int AS signups,
           COUNT(fw.id)::int AS first_work,
           COUNT(fs.id)::int AS sent_quote,
           COUNT(su.id)::int AS second_user,
           (COUNT(b.id) FILTER (WHERE b.status = 'active'))::int AS paying,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM fw.at - b.created_at))
             FILTER (WHERE fw.at IS NOT NULL) AS median_work_s,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM fs.at - b.created_at))
             FILTER (WHERE fs.at IS NOT NULL) AS median_quote_s
    FROM weeks wk
    LEFT JOIN base b ON b.week = wk.week
    LEFT JOIN first_work fw ON fw.id = b.id
    LEFT JOIN first_sent fs ON fs.id = b.id
    LEFT JOIN second_user su ON su.id = b.id
    GROUP BY wk.week
    ORDER BY wk.week`;

  const [excluded] = await prisma.$queryRaw<{ n: number }[]>`
    SELECT COUNT(*)::int AS n FROM "Organization" o
    WHERE o."stripeCustomerId" IS NOT NULL
      AND o.name ILIKE ANY(${patterns}::text[])
      AND (o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${ACTIVATION_TZ}
          >= date_trunc('week', ${now}::timestamptz AT TIME ZONE ${ACTIVATION_TZ}) - (${weeks}::int - 1) * INTERVAL '1 week'
      AND o."createdAt" <= ${now}`;

  return {
    weeks,
    timezone: ACTIVATION_TZ,
    cohorts: rows.map(row => {
      const week = row.week.toISOString().slice(0, 10);
      // Monday 00:00 in São Paulo is 03:00 UTC; the last signup of the week ends its trial 7 days later.
      const weekEnd = new Date(`${week}T03:00:00Z`).getTime() + 7 * DAY_MS;
      return {
        week,
        signups: row.signups,
        firstWork: row.first_work,
        sentQuote: row.sent_quote,
        secondUser: row.second_user,
        paying: row.paying,
        trialComplete: now.getTime() >= weekEnd + TRIAL_DAYS * DAY_MS,
        medianHoursToFirstWork: hours(row.median_work_s),
        medianHoursToFirstSentQuote: hours(row.median_quote_s),
      };
    }),
    excluded: { testAccounts: excluded.n },
    notMeasured: NOT_MEASURED,
    limitations: LIMITATIONS,
  };
}

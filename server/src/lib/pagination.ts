import { Response } from 'express';

// Paginação opcional das listas. Sem `limit` nem `offset` a rota devolve a
// lista completa, exatamente como antes, para não quebrar o frontend atual.

export const MAX_PAGE_SIZE = 200;

export type Page = { take: number; skip: number };

export type PageParseResult = { page: Page | null } | { error: string };

function parseNonNegativeInt(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return null;
  return Number(value.trim());
}

export function parsePage(query: Record<string, unknown>, maxLimit = MAX_PAGE_SIZE): PageParseResult {
  const hasLimit = query.limit !== undefined;
  const hasOffset = query.offset !== undefined;
  if (!hasLimit && !hasOffset) return { page: null };

  const limit = hasLimit ? parseNonNegativeInt(query.limit) : maxLimit;
  const offset = hasOffset ? parseNonNegativeInt(query.offset) : 0;
  if (limit === null || limit < 1) return { error: 'limit must be a positive integer' };
  if (offset === null) return { error: 'offset must be a non-negative integer' };

  return { page: { take: Math.min(limit, maxLimit), skip: offset } };
}

/**
 * Responde a lista. Com página, a resposta continua sendo o mesmo array e o
 * total vai no cabeçalho X-Total-Count.
 */
export async function sendList<T>(
  res: Response,
  query: Record<string, unknown>,
  list: (page: Page | null) => Promise<T[]>,
  count: () => Promise<number>,
): Promise<void> {
  const parsed = parsePage(query);
  if ('error' in parsed) {
    res.status(400).json({ error: parsed.error, code: 'VALIDATION_ERROR' });
    return;
  }
  const { page } = parsed;
  if (!page) {
    res.json(await list(null));
    return;
  }
  const [rows, total] = await Promise.all([list(page), count()]);
  res.setHeader('X-Total-Count', String(total));
  res.setHeader('X-Limit', String(page.take));
  res.setHeader('X-Offset', String(page.skip));
  res.json(rows);
}

/** take/skip + desempate por id (ordem estável entre páginas). Sem página, não muda nada. */
export function pageArgs<O>(page: Page | null | undefined, orderBy: O): { orderBy: O | Array<O | { id: 'asc' }>; take?: number; skip?: number } {
  if (!page) return { orderBy };
  return { orderBy: [orderBy, { id: 'asc' as const }], take: page.take, skip: page.skip };
}

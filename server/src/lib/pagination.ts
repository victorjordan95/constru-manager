import { Response } from 'express';
import { z } from 'zod';

// Paginação opcional das listas. Sem `limit` nem `offset` a rota devolve a
// lista completa, exatamente como antes, para não quebrar o frontend atual.

export const MAX_PAGE_SIZE = 200;

// Limites (pedido da revisão de segurança):
// - offset acima de MAX_OFFSET é recusado com 400 antes da consulta: um OFFSET
//   enorme obriga o banco a ler e descartar todas as linhas anteriores.
// - limit/offset só com dígitos e no máximo MAX_DIGITS caracteres. Isso barra
//   string gigante, sinal, decimal, notação científica, hexadecimal, espaços e
//   parâmetro repetido (?offset=1&offset=2 vira array) antes de converter.
export const MAX_OFFSET = 100000;
export const MAX_DIGITS = 10;

function isDigitString(value: unknown): value is string {
  // O tamanho é conferido antes da regex e da conversão.
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_DIGITS && /^\d+$/.test(value);
}

/** Mesmas regras em schema zod, para rotas que validam a query com zod. */
export const digitsQueryParam = z.unknown().refine(isDigitString).transform((value) => Number(value));

export type Page = { take: number; skip: number };

export type PageParseResult = { page: Page | null } | { error: string };

function parseNonNegativeInt(value: unknown): number | null {
  return isDigitString(value) ? Number(value) : null;
}

export function parsePage(query: Record<string, unknown>, maxLimit = MAX_PAGE_SIZE): PageParseResult {
  const hasLimit = query.limit !== undefined;
  const hasOffset = query.offset !== undefined;
  if (!hasLimit && !hasOffset) return { page: null };

  const limit = hasLimit ? parseNonNegativeInt(query.limit) : maxLimit;
  const offset = hasOffset ? parseNonNegativeInt(query.offset) : 0;
  if (limit === null || limit < 1) return { error: 'limit must be a positive integer' };
  if (offset === null) return { error: 'offset must be a non-negative integer' };
  if (offset > MAX_OFFSET) return { error: `offset must be at most ${MAX_OFFSET}` };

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

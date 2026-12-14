import { BadRequestException } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import {
  RESERVED_QUERY_PARAMS,
  FILTER_OPERATORS,
  type FilterOperator,
} from '@nexora/constants';

type SqlOperator = (typeof FILTER_OPERATORS)[FilterOperator];

export interface FilterClause {
  column: string;
  operator: SqlOperator;
  value: string;
}

export interface OrderClause {
  column: string;
  direction: 'ASC' | 'DESC';
}

export interface ParsedQuery {
  select: string[];
  filters: FilterClause[];
  orderBy: OrderClause | null;
  limit: number;
  offset: number;
}

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 1000;

export function assertSafeIdentifier(name: string, label: string): void {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new BadRequestException(`Invalid ${label}: ${name}`);
  }
}

function isFilterOperator(value: string): value is FilterOperator {
  return Object.prototype.hasOwnProperty.call(FILTER_OPERATORS, value);
}

/**
 * Parses PostgREST-like query params:
 *   ?select=id,name&order=created_at.desc&limit=10&offset=0&age=gte.18&name=ilike.%jo%
 */
export function parseQueryParams(
  params: Record<string, unknown>,
): ParsedQuery {
  const filters: FilterClause[] = [];
  let select: string[] = [];
  let orderBy: OrderClause | null = null;
  let limit = DEFAULT_LIMIT;
  let offset = 0;

  for (const [key, rawValue] of Object.entries(params)) {
    // Repeated params arrive as arrays; only the last one is used.
    const last: unknown = Array.isArray(rawValue)
      ? rawValue[rawValue.length - 1]
      : rawValue;
    if (typeof last !== 'string') {
      throw new BadRequestException(`Invalid value for query param "${key}"`);
    }
    const value = last;

    if (RESERVED_QUERY_PARAMS.has(key)) {
      switch (key) {
        case 'select':
          select = value
            .split(',')
            .map((c) => c.trim())
            .filter((c) => c.length > 0 && c !== '*');
          select.forEach((col) => assertSafeIdentifier(col, 'select column'));
          break;
        case 'order': {
          const [col, dir] = value.split('.');
          assertSafeIdentifier(col, 'order column');
          orderBy = {
            column: col,
            direction: dir?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC',
          };
          break;
        }
        case 'limit': {
          const parsed = parseInt(value, 10);
          limit = Number.isFinite(parsed)
            ? Math.min(Math.max(parsed, 1), MAX_LIMIT)
            : DEFAULT_LIMIT;
          break;
        }
        case 'offset': {
          const parsed = parseInt(value, 10);
          offset = Number.isFinite(parsed) ? Math.max(parsed, 0) : 0;
          break;
        }
      }
      continue;
    }

    assertSafeIdentifier(key, 'filter column');

    const dotIndex = value.indexOf('.');
    if (dotIndex === -1) {
      throw new BadRequestException(
        `Invalid filter for "${key}". Use <operator>.<value>, e.g. ${key}=eq.1`,
      );
    }

    const operator = value.slice(0, dotIndex);
    if (!isFilterOperator(operator)) {
      throw new BadRequestException(`Unknown filter operator: ${operator}`);
    }

    filters.push({
      column: key,
      operator: FILTER_OPERATORS[operator],
      value: value.slice(dotIndex + 1),
    });
  }

  return { select, filters, orderBy, limit, offset };
}

/** Builds a parameterised WHERE clause (values are never inlined into SQL). */
export function buildWhereClause(filters: FilterClause[]): SQL {
  if (filters.length === 0) return sql``;

  const clauses = filters.map(({ column, operator, value }) => {
    const col = sql.identifier(column);

    if (operator === 'IS') {
      return value.toLowerCase() === 'null'
        ? sql`${col} IS NULL`
        : sql`${col} IS NOT NULL`;
    }

    return sql`${col} ${sql.raw(operator)} ${value}`;
  });

  return sql`WHERE ${sql.join(clauses, sql` AND `)}`;
}

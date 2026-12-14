export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

type FilterOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'like'
  | 'ilike'
  | 'is';

interface FilterClause {
  column: string;
  operator: FilterOperator;
  value: string;
}

export interface QueryResult<T> {
  data: T | null;
  error: string | null;
}

/**
 * Builds requests for `<projectUrl>/rest/<table>`.
 * Filters are sent as `?column=<operator>.<value>` (one filter per column).
 */
export class QueryBuilder<T = Record<string, unknown>>
  implements PromiseLike<QueryResult<T | T[]>>
{
  private _method: HttpMethod = 'GET';
  private _body: Record<string, unknown> | null = null;
  private _filters: FilterClause[] = [];
  private _selectColumns: string[] = [];
  private _orderCol: string | null = null;
  private _orderDir: 'asc' | 'desc' = 'asc';
  private _limitVal: number | null = null;
  private _offsetVal: number | null = null;

  constructor(
    private projectUrl: string,
    private table: string,
    private token: string,
  ) {}

  select(columns = '*'): this {
    this._selectColumns =
      columns.trim() === '*'
        ? []
        : columns
            .split(',')
            .map((col) => col.trim())
            .filter(Boolean);
    return this;
  }

  private addFilter(column: string, operator: FilterOperator, value: unknown) {
    this._filters.push({ column, operator, value: String(value) });
    return this;
  }

  eq(column: string, value: unknown): this {
    return this.addFilter(column, 'eq', value);
  }

  neq(column: string, value: unknown): this {
    return this.addFilter(column, 'neq', value);
  }

  gt(column: string, value: unknown): this {
    return this.addFilter(column, 'gt', value);
  }

  gte(column: string, value: unknown): this {
    return this.addFilter(column, 'gte', value);
  }

  lt(column: string, value: unknown): this {
    return this.addFilter(column, 'lt', value);
  }

  lte(column: string, value: unknown): this {
    return this.addFilter(column, 'lte', value);
  }

  like(column: string, pattern: string): this {
    return this.addFilter(column, 'like', pattern);
  }

  ilike(column: string, pattern: string): this {
    return this.addFilter(column, 'ilike', pattern);
  }

  is(column: string, value: 'null' | 'not.null'): this {
    return this.addFilter(column, 'is', value);
  }

  order(column: string, direction: 'asc' | 'desc' = 'asc'): this {
    this._orderCol = column;
    this._orderDir = direction;
    return this;
  }

  limit(n: number): this {
    this._limitVal = n;
    return this;
  }

  offset(n: number): this {
    this._offsetVal = n;
    return this;
  }

  insert(data: Record<string, unknown>): this {
    this._method = 'POST';
    this._body = data;
    return this;
  }

  update(data: Record<string, unknown>): this {
    this._method = 'PATCH';
    this._body = data;
    return this;
  }

  delete(): this {
    this._method = 'DELETE';
    return this;
  }

  private getRowIdForMutation(): string {
    const idFilter = this._filters.find(
      (f) => f.column === 'id' && f.operator === 'eq',
    );
    if (!idFilter) {
      throw new Error(
        'Update/Delete operations require an "eq" filter on the "id" column.',
      );
    }
    return idFilter.value;
  }

  private buildUrl(): string {
    const base = `${this.projectUrl}/rest/${encodeURIComponent(this.table)}`;

    if (this._method === 'PATCH' || this._method === 'DELETE') {
      return `${base}/${encodeURIComponent(this.getRowIdForMutation())}`;
    }
    if (this._method === 'POST') return base;

    const params = new URLSearchParams();

    if (this._selectColumns.length > 0) {
      params.set('select', this._selectColumns.join(','));
    }

    for (const { column, operator, value } of this._filters) {
      params.set(column, `${operator}.${value}`);
    }

    if (this._orderCol) {
      params.set('order', `${this._orderCol}.${this._orderDir}`);
    }

    if (this._limitVal !== null) params.set('limit', String(this._limitVal));
    if (this._offsetVal !== null) params.set('offset', String(this._offsetVal));

    const query = params.toString();
    return query ? `${base}?${query}` : base;
  }

  async execute(): Promise<QueryResult<T | T[]>> {
    try {
      const res = await fetch(this.buildUrl(), {
        method: this._method,
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: this._body ? JSON.stringify(this._body) : undefined,
      });

      if (!res.ok) {
        const error = (await res.json().catch(() => ({}))) as {
          message?: string | string[];
        };
        const message = Array.isArray(error.message)
          ? error.message.join(', ')
          : error.message;
        return { data: null, error: message ?? `HTTP error: ${res.status}` };
      }

      if (res.status === 204) return { data: null, error: null };

      const data = (await res.json()) as T | T[];
      return { data, error: null };
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Network error occurred';
      return { data: null, error: message };
    }
  }

  then<TResult1 = QueryResult<T | T[]>, TResult2 = never>(
    onfulfilled?:
      | ((value: QueryResult<T | T[]>) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

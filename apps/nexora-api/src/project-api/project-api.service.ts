import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { eq, sql, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../database/drizzle.service';
import { projects } from '../database/schema';
import {
  assertSafeIdentifier,
  buildWhereClause,
  parseQueryParams,
} from './query-parser';

type Row = Record<string, unknown>;

/**
 * Public REST access to a project's tables, used by the nexora-js SDK.
 * Rows are addressed by their `id` column for update / delete.
 */
@Injectable()
export class ProjectApiService {
  constructor(private readonly drizzle: DrizzleService) {}

  /** Resolves the project's schema and checks the API key belongs to this project URL. */
  private async getProjectSchema(
    projectId: string,
    projectSlug: string,
  ): Promise<string> {
    const [project] = await this.drizzle.db
      .select({ slug: projects.slug, dbSchema: projects.dbSchema })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!project) throw new NotFoundException('Project not found');
    if (project.slug !== projectSlug) {
      throw new ForbiddenException('API key does not match this project URL');
    }

    assertSafeIdentifier(project.dbSchema, 'project schema');
    return project.dbSchema;
  }

  private tableRef(schema: string, table: string): SQL {
    assertSafeIdentifier(table, 'table name');
    return sql`${sql.identifier(schema)}.${sql.identifier(table)}`;
  }

  private assertBody(body: Row): [string, unknown][] {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('Request body must be a JSON object');
    }
    const entries = Object.entries(body);
    if (entries.length === 0) {
      throw new BadRequestException('Request body must not be empty');
    }
    entries.forEach(([col]) => assertSafeIdentifier(col, 'column name'));
    return entries;
  }

  private async run(query: SQL): Promise<Row[]> {
    try {
      const result = await this.drizzle.db.execute<Row>(query);
      return result.rows;
    } catch (err) {
      throw new BadRequestException(extractDbErrorMessage(err));
    }
  }

  async getRows(
    projectId: string,
    projectSlug: string,
    table: string,
    query: Record<string, unknown>,
  ) {
    const schema = await this.getProjectSchema(projectId, projectSlug);
    const parsed = parseQueryParams(query);

    const columns =
      parsed.select.length > 0
        ? sql.join(
            parsed.select.map((c) => sql.identifier(c)),
            sql`, `,
          )
        : sql.raw('*');

    const orderBy = parsed.orderBy
      ? sql`ORDER BY ${sql.identifier(parsed.orderBy.column)} ${sql.raw(parsed.orderBy.direction)}`
      : sql``;

    return this.run(sql`
      SELECT ${columns}
      FROM ${this.tableRef(schema, table)}
      ${buildWhereClause(parsed.filters)}
      ${orderBy}
      LIMIT ${parsed.limit} OFFSET ${parsed.offset}
    `);
  }

  async insertRow(
    projectId: string,
    projectSlug: string,
    table: string,
    body: Row,
  ) {
    const schema = await this.getProjectSchema(projectId, projectSlug);
    const entries = this.assertBody(body);

    const columns = sql.join(
      entries.map(([col]) => sql.identifier(col)),
      sql`, `,
    );
    const values = sql.join(
      entries.map(([, val]) => sql`${toDbValue(val)}`),
      sql`, `,
    );

    const rows = await this.run(sql`
      INSERT INTO ${this.tableRef(schema, table)} (${columns})
      VALUES (${values})
      RETURNING *
    `);
    return rows[0];
  }

  async updateRow(
    projectId: string,
    projectSlug: string,
    table: string,
    id: string,
    body: Row,
  ) {
    const schema = await this.getProjectSchema(projectId, projectSlug);
    const entries = this.assertBody(body);

    const set = sql.join(
      entries.map(([col, val]) => sql`${sql.identifier(col)} = ${toDbValue(val)}`),
      sql`, `,
    );

    const rows = await this.run(sql`
      UPDATE ${this.tableRef(schema, table)}
      SET ${set}
      WHERE "id" = ${id}
      RETURNING *
    `);

    if (rows.length === 0) throw new NotFoundException('Row not found');
    return rows[0];
  }

  async deleteRow(
    projectId: string,
    projectSlug: string,
    table: string,
    id: string,
  ) {
    const schema = await this.getProjectSchema(projectId, projectSlug);

    const rows = await this.run(sql`
      DELETE FROM ${this.tableRef(schema, table)}
      WHERE "id" = ${id}
      RETURNING *
    `);

    if (rows.length === 0) throw new NotFoundException('Row not found');
    return rows[0];
  }
}

/** Objects / arrays are stored as JSON (for jsonb columns). */
function toDbValue(value: unknown): unknown {
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    return JSON.stringify(value);
  }
  return value;
}

export function extractDbErrorMessage(err: unknown): string {
  if (err && typeof err === 'object') {
    const cause = (err as { cause?: unknown }).cause;
    if (cause instanceof Error && cause.message) return cause.message;
    if (err instanceof Error && err.message) return err.message;
  }
  return 'Query failed';
}

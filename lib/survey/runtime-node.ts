import { timingSafeEqual } from 'node:crypto';
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import { headers } from 'next/headers';

class PreparedStatement {
  constructor(private statement: StatementSync, private values: SQLInputValue[] = []) {}

  bind(...values: SQLInputValue[]) {
    return new PreparedStatement(this.statement, values);
  }

  all<T = unknown>() {
    return { results: this.statement.all(...this.values) as T[] };
  }

  first<T extends Record<string, unknown>>(): T | null;
  first<T>(column: string): T | null;
  first(column?: string) {
    const row = this.statement.get(...this.values);
    return column === undefined ? row ?? null : row?.[column] ?? null;
  }

  run() {
    return { meta: this.statement.run(...this.values) };
  }
}

let connection: DatabaseSync | undefined;

export function database() {
  const filename = process.env.SURVEY_DB_PATH;
  if (!filename) throw Error('数据库未连接');
  const db = connection ??= new DatabaseSync(filename, {readOnly: process.env.SURVEY_DB_READ_ONLY === '1'});
  return {
    prepare: (sql: string) => new PreparedStatement(db.prepare(sql)),
    batch(statements: PreparedStatement[]) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map(statement => statement.all());
        db.exec('COMMIT');
        return results;
      } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

export async function isAdmin() {
  const expected = process.env.SURVEY_ADMIN_TOKEN;
  const token = (await headers()).get('x-survey-admin');
  if (!expected || !token) return false;
  const actual = Buffer.from(token);
  const trusted = Buffer.from(expected);
  return actual.length === trusted.length && timingSafeEqual(actual, trusted);
}

export function requestOrigin(req: Request) {
  const url = new URL(req.url);
  // Next uses the container's listening address in req.url behind the proxy.
  const host = req.headers.get('host') ?? url.host;
  return new URL(`${url.protocol}//${host}`).origin;
}

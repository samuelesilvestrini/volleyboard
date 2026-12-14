import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { Pool } from "pg";

export type DbDialect = "postgresql" | "sqlite";

export interface QueryExecutor {
  dialect: DbDialect;
  query<T extends Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<{ lastInsertRowid?: number }>;
}

interface SqliteStatementLike {
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): { lastInsertRowid?: number | bigint };
}

interface SqliteDatabaseLike {
  prepare(sql: string): SqliteStatementLike;
}

let pgPool: Pool | null = null;
let sqliteDb: SqliteDatabaseLike | null = null;
let cachedSqlitePath: string | null = null;

const require = createRequire(import.meta.url);

function getConfiguredUrl(): string | undefined {
  return process.env.WEB_DATABASE_URL || process.env.DATABASE_URL;
}

export function isPostgresConfigured(): boolean {
  const url = getConfiguredUrl();
  return Boolean(
    url && (url.startsWith("postgres://") || url.startsWith("postgresql"))
  );
}

export function resolveSqliteFilePath(): string {
  if (process.env.SQLITE_DB_PATH) {
    return path.resolve(process.env.SQLITE_DB_PATH);
  }
  const url = getConfiguredUrl();
  if (url && url.startsWith("sqlite:///")) {
    return path.resolve(url.replace(/^sqlite:\/\/\//, ""));
  }
  const parentCandidate = path.resolve(process.cwd(), "..", "volleyboard_dev.db");
  if (fs.existsSync(parentCandidate)) {
    return parentCandidate;
  }
  const localCandidate = path.resolve(process.cwd(), "volleyboard_dev.db");
  if (fs.existsSync(localCandidate)) {
    return localCandidate;
  }
  return parentCandidate;
}

function getPgPool(): Pool {
  if (pgPool) return pgPool;
  const raw = getConfiguredUrl();
  if (!raw) {
    throw new Error("DATABASE_URL non configurata");
  }
  const connectionString = raw
    .replace(/^postgresql\+psycopg2?:\/\//, "postgresql://")
    .replace(/^postgres:\/\//, "postgresql://");
  const lower = connectionString.toLowerCase();
  const useSsl =
    process.env.DATABASE_SSL === "true" ||
    lower.includes("sslmode=require") ||
    lower.includes("sslmode=verify-full") ||
    lower.includes("sslmode=verify-ca");

  pgPool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  });
  return pgPool;
}

function getSqliteDb(): SqliteDatabaseLike {
  const targetPath = resolveSqliteFilePath();
  if (!fs.existsSync(targetPath)) {
    throw new Error(
      `Database SQLite locale non trovato in ${targetPath}. Esegui 'volleyboard-scraper seed' prima di avviare.`
    );
  }
  if (sqliteDb && cachedSqlitePath === targetPath) {
    return sqliteDb;
  }
  const sqliteModule = require("node:sqlite") as {
    DatabaseSync: new (
      filename: string,
      options?: { readOnly?: boolean }
    ) => SqliteDatabaseLike;
  };
  sqliteDb = new sqliteModule.DatabaseSync(targetPath);
  cachedSqlitePath = targetPath;
  return sqliteDb;
}

function adaptQueryForSqlite(
  sql: string,
  params: unknown[]
): { sql: string; params: unknown[] } {
  const orderedParams: unknown[] = [];
  const convertedSql = sql.replace(/\$(\d+)/g, (_, idxStr: string) => {
    const index = Number.parseInt(idxStr, 10) - 1;
    const val = params[index];
    if (val instanceof Date) {
      orderedParams.push(val.toISOString());
    } else if (typeof val === "boolean") {
      orderedParams.push(val ? 1 : 0);
    } else {
      orderedParams.push(val ?? null);
    }
    return "?";
  });
  return { sql: convertedSql, params: orderedParams };
}

export async function getDbClient(): Promise<QueryExecutor> {
  if (isPostgresConfigured()) {
    const pool = getPgPool();
    return {
      dialect: "postgresql",
      async query<T extends Record<string, unknown>>(
        sql: string,
        params: unknown[] = []
      ): Promise<T[]> {
        const res = await pool.query<T>(sql, params);
        return res.rows;
      },
      async execute(
        sql: string,
        params: unknown[] = []
      ): Promise<{ lastInsertRowid?: number }> {
        const res = await pool.query<{ id?: number }>(sql, params);
        const firstId = res.rows[0]?.id;
        return { lastInsertRowid: typeof firstId === "number" ? firstId : undefined };
      },
    };
  }

  const db = getSqliteDb();
  return {
    dialect: "sqlite",
    async query<T extends Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T[]> {
      const adapted = adaptQueryForSqlite(sql, params);
      const rows = db.prepare(adapted.sql).all(...adapted.params);
      return rows.map((row) => ({ ...(row as Record<string, unknown>) })) as T[];
    },
    async execute(
      sql: string,
      params: unknown[] = []
    ): Promise<{ lastInsertRowid?: number }> {
      const adapted = adaptQueryForSqlite(sql, params);
      const res = db.prepare(adapted.sql).run(...adapted.params);
      const id = res?.lastInsertRowid;
      return { lastInsertRowid: id !== undefined ? Number(id) : undefined };
    },
  };
}

export function getDbInfo(): {
  dialect: DbDialect;
  ready: boolean;
  location: string;
} {
  if (isPostgresConfigured()) {
    return {
      dialect: "postgresql",
      ready: true,
      location: "managed-postgres",
    };
  }
  const sqlitePath = resolveSqliteFilePath();
  return {
    dialect: "sqlite",
    ready: fs.existsSync(sqlitePath),
    location: sqlitePath,
  };
}

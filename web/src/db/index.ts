import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

let poolInstance: Pool | null = null;
let dbInstance: NodePgDatabase<typeof schema> | null = null;

function resolveDatabaseUrl(): string {
  const raw = process.env.WEB_DATABASE_URL || process.env.DATABASE_URL;
  if (!raw) {
    throw new Error(
      "WEB_DATABASE_URL o DATABASE_URL non configurata per l'accesso PostgreSQL."
    );
  }
  return raw.replace("postgresql+psycopg://", "postgresql://");
}

/**
 * Inizializzazione lazy del pool PostgreSQL: permette `next build` senza DB attivo.
 */
export function getDb(): NodePgDatabase<typeof schema> {
  if (dbInstance) {
    return dbInstance;
  }
  const connectionString = resolveDatabaseUrl();
  poolInstance = new Pool({
    connectionString,
    max: 10,
  });
  dbInstance = drizzle(poolInstance, { schema });
  return dbInstance;
}

export { schema };

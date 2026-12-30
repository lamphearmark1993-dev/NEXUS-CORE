import pg from "pg";
import { config } from "./config.js";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ...(config.databaseSsl ? { ssl: { rejectUnauthorized: true } } : {})
});

pool.on("error", (error) => {
  // Do not log connection strings or query parameters.
  console.error("Unexpected PostgreSQL pool error", { name: error.name });
});

export async function checkDatabase(): Promise<boolean> {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

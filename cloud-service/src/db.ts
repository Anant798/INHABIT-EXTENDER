import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool, type PoolClient } from "pg";

export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 12, connectionTimeoutMillis: 5000 });
export async function migrate(): Promise<void> {
  await pool.query("CREATE TABLE IF NOT EXISTS schema_migrations(version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  const applied=await pool.query("SELECT 1 FROM schema_migrations WHERE version=1");
  if(applied.rowCount)return;
  const sql=readFileSync(join(__dirname,"migrations","001_initial.sql"),"utf8");
  const client=await pool.connect();
  try{await client.query("BEGIN");await client.query(sql);await client.query("INSERT INTO schema_migrations(version) VALUES(1) ON CONFLICT DO NOTHING");await client.query("COMMIT");}
  catch(error){await client.query("ROLLBACK");throw error;}
  finally{client.release();}
}
export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try { await client.query("BEGIN"); const value = await fn(client); await client.query("COMMIT"); return value; }
  catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

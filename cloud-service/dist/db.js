"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pool = void 0;
exports.migrate = migrate;
exports.transaction = transaction;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const pg_1 = require("pg");
exports.pool = new pg_1.Pool({ connectionString: process.env.DATABASE_URL, max: 12, connectionTimeoutMillis: 5000 });
async function migrate() {
    await exports.pool.query("CREATE TABLE IF NOT EXISTS schema_migrations(version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const migrations = [
        { version: 1, file: "001_initial.sql" },
        { version: 2, file: "002_audit_template_delete.sql" },
        { version: 3, file: "003_public_templates.sql" },
    ];
    for (const migration of migrations) {
        const applied = await exports.pool.query("SELECT 1 FROM schema_migrations WHERE version=$1", [migration.version]);
        if (applied.rowCount)
            continue;
        const sql = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, "migrations", migration.file), "utf8");
        const client = await exports.pool.connect();
        try {
            await client.query("BEGIN");
            await client.query(sql);
            await client.query("INSERT INTO schema_migrations(version) VALUES($1) ON CONFLICT DO NOTHING", [migration.version]);
            await client.query("COMMIT");
        }
        catch (error) {
            await client.query("ROLLBACK");
            throw error;
        }
        finally {
            client.release();
        }
    }
}
async function transaction(fn) {
    const client = await exports.pool.connect();
    try {
        await client.query("BEGIN");
        const value = await fn(client);
        await client.query("COMMIT");
        return value;
    }
    catch (error) {
        await client.query("ROLLBACK");
        throw error;
    }
    finally {
        client.release();
    }
}

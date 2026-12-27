"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_crypto_1 = require("node:crypto");
const db_1 = require("./db");
async function main() { const showroomId = process.argv[2]; const name = process.argv[3] ?? "Inhabit showroom"; if (!showroomId || !/^[0-9a-f-]{36}$/i.test(showroomId)) {
    throw new Error("Usage: node dist/bootstrap-device.js <showroom-uuid> [showroom-name]");
} const token = (0, node_crypto_1.randomBytes)(32).toString("base64url"); const hash = (0, node_crypto_1.createHash)("sha256").update(token).digest("hex"); const client = await db_1.pool.connect(); try {
    await client.query("BEGIN");
    await client.query("INSERT INTO showrooms(id,name) VALUES($1,$2) ON CONFLICT(id) DO NOTHING", [showroomId, name]);
    await client.query("INSERT INTO showroom_devices(showroom_id,name,credential_hash) VALUES($1,'Inhabit control server',$2)", [showroomId, hash]);
    await client.query("COMMIT");
}
catch (error) {
    await client.query("ROLLBACK");
    throw error;
}
finally {
    client.release();
} process.stdout.write(`Showroom: ${showroomId}\nDevice credential (copy once into INHABIT_CUSTOMER_SYNC_DEVICE_TOKEN): ${token}\n`); await db_1.pool.end(); }
void main().catch(() => { console.error("Device registration failed."); process.exitCode = 1; });

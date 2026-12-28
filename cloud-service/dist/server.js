"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.app = void 0;
exports.startServer = startServer;
const express_1 = __importDefault(require("express"));
const node_crypto_1 = require("node:crypto");
const argon2_1 = __importDefault(require("argon2"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const nodemailer_1 = __importDefault(require("nodemailer"));
const db_1 = require("./db");
const public_templates_1 = require("./public-templates");
exports.app = (0, express_1.default)();
const port = Number(process.env.PORT ?? 8788);
const cookieSecure = process.env.SESSION_COOKIE_SECURE === "true";
const sameSite = process.env.COOKIE_SAME_SITE === "strict" ? "Strict" : "Lax";
const origin = process.env.PUBLIC_ORIGIN ?? "http://localhost:5174";
const mailer = process.env.SMTP_URL ? nodemailer_1.default.createTransport(process.env.SMTP_URL) : null;
const mailFrom = process.env.MAIL_FROM ?? "Inhabit Showcase <no-reply@localhost>";
const DUMMY_PASSWORD_HASH = argon2_1.default.hash((0, node_crypto_1.randomBytes)(32).toString("hex"), { type: argon2_1.default.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
const COOKIE = "inhabit_session";
const sha = (value) => (0, node_crypto_1.createHash)("sha256").update(value).digest();
const safeEqual = (a, b) => a.length === b.length && (0, node_crypto_1.timingSafeEqual)(a, b);
const cookie = (token, maxAge) => `${COOKIE}=${token}; HttpOnly; SameSite=${sameSite}; Path=/; Max-Age=${maxAge}${cookieSecure ? "; Secure" : ""}`;
exports.app.disable("x-powered-by");
exports.app.use(express_1.default.json({ limit: "128kb", strict: true }));
exports.app.get("/health", (_req, res) => res.json({ status: "ok" }));
exports.app.use((req, res, next) => { res.setHeader("Cache-Control", "no-store"); res.setHeader("X-Content-Type-Options", "nosniff"); if (req.method !== "GET" && req.method !== "HEAD" && req.path.startsWith("/auth/") && req.get("origin") !== origin) {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
} next(); });
exports.app.use(public_templates_1.publicTemplateRouter);
exports.app.use("/auth/login", (0, express_rate_limit_1.default)({ windowMs: 15 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false }));
exports.app.use("/auth/activate", (0, express_rate_limit_1.default)({ windowMs: 15 * 60_000, limit: 10, standardHeaders: true, legacyHeaders: false }));
async function getSession(req) { const raw = (req.headers.cookie ?? "").split(";").map(v => v.trim()).find(v => v.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1); if (!raw || !/^[A-Za-z0-9_-]{40,60}$/.test(raw))
    return null; const result = await db_1.pool.query("SELECT s.id,s.customer_id,s.csrf_hash,c.status,c.username,c.display_name,c.email,c.email_verified_at FROM auth_sessions s JOIN customers c ON c.id=s.customer_id WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now()", [sha(raw)]); return result.rows[0] ?? null; }
function requireCsrf(session, req) { const token = req.get("x-csrf-token") ?? ""; return token.length >= 40 && safeEqual(session.csrf_hash, sha(token)); }
async function sendMail(to, subject, text) { if (!mailer)
    throw new Error("Recovery email transport is not configured."); await mailer.sendMail({ from: mailFrom, to, subject, text }); }
function requireSession(handler) { return async (req, res, next) => { try {
    const session = await getSession(req);
    if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
    }
    if (req.method !== "GET" && !requireCsrf(session, req)) {
        res.status(403).json({ error: "CSRF validation failed." });
        return;
    }
    await handler(req, res, session);
}
catch (e) {
    next(e);
} }; }
exports.app.get("/auth/session", async (req, res, next) => { try {
    const session = await getSession(req);
    if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
    }
    const csrf = (0, node_crypto_1.randomBytes)(32).toString("base64url");
    await db_1.pool.query("UPDATE auth_sessions SET csrf_hash=$1,last_seen_at=now() WHERE id=$2", [sha(csrf), session.id]);
    res.json({ csrf_token: csrf, customer: { username: session.username, display_name: session.display_name, email: session.email, email_verified: Boolean(session.email_verified_at) } });
}
catch (e) {
    next(e);
} });
exports.app.post("/auth/activate", async (req, res, next) => { try {
    const { username, activation_credential, password } = req.body ?? {};
    if (typeof username !== "string" || typeof activation_credential !== "string" || typeof password !== "string" || password.length < 12 || password.length > 128) {
        res.status(400).json({ error: "Activation details are invalid." });
        return;
    }
    const hash = sha(activation_credential);
    const done = await (0, db_1.transaction)(async (c) => { const a = await c.query("SELECT a.id,a.customer_id,c.username_norm FROM account_activations a JOIN customers c ON c.id=a.customer_id WHERE a.token_hash=$1 AND a.consumed_at IS NULL AND a.expires_at>now() FOR UPDATE", [hash]); const row = a.rows[0]; if (!row || row.username_norm !== username.trim().toLowerCase())
        return false; const passwordHash = await argon2_1.default.hash(password, { type: argon2_1.default.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }); await c.query("UPDATE customers SET password_hash=$1,status='active',updated_at=now() WHERE id=$2", [passwordHash, row.customer_id]); await c.query("UPDATE account_activations SET consumed_at=now() WHERE id=$1", [row.id]); await c.query("INSERT INTO audit_events(customer_id,actor,action) VALUES($1,'customer','account.activated')", [row.customer_id]); return true; });
    if (!done) {
        res.status(400).json({ error: "Activation could not be completed." });
        return;
    }
    res.status(204).end();
}
catch (e) {
    next(e);
} });
exports.app.post("/auth/login", async (req, res, next) => { try {
    const { username, password } = req.body ?? {};
    if (typeof username !== "string" || typeof password !== "string" || username.length > 160 || password.length > 256) {
        res.status(400).json({ error: "Invalid username or password." });
        return;
    }
    const norm = username.trim().toLowerCase();
    const locked = await db_1.pool.query("SELECT locked_until FROM auth_attempts WHERE username_norm=$1", [norm]);
    if (locked.rows[0]?.locked_until && new Date(locked.rows[0].locked_until).getTime() > Date.now()) {
        res.status(401).json({ error: "Invalid username or password." });
        return;
    }
    const result = await db_1.pool.query("SELECT id,password_hash,status,username,display_name,email,email_verified_at FROM customers WHERE username_norm=$1", [norm]);
    const user = result.rows[0];
    const storedHash = typeof user?.password_hash === "string" ? user.password_hash : await DUMMY_PASSWORD_HASH;
    const verified = await argon2_1.default.verify(storedHash, password).catch(() => false);
    const ok = !!user && user.status === "active" && verified;
    if (!ok) {
        await db_1.pool.query("INSERT INTO auth_attempts(username_norm,failures,locked_until,updated_at) VALUES($1,1,NULL,now()) ON CONFLICT(username_norm) DO UPDATE SET failures=auth_attempts.failures+1,locked_until=CASE WHEN auth_attempts.failures+1>=5 THEN now()+interval '15 minutes' ELSE auth_attempts.locked_until END,updated_at=now()", [norm]);
        res.status(401).json({ error: "Invalid username or password." });
        return;
    }
    await db_1.pool.query("DELETE FROM auth_attempts WHERE username_norm=$1", [norm]);
    const token = (0, node_crypto_1.randomBytes)(32).toString("base64url"), csrf = (0, node_crypto_1.randomBytes)(32).toString("base64url"), expires = new Date(Date.now() + 7 * 86400_000);
    await db_1.pool.query("INSERT INTO auth_sessions(customer_id,token_hash,csrf_hash,expires_at) VALUES($1,$2,$3,$4)", [user.id, sha(token), sha(csrf), expires]);
    res.setHeader("Set-Cookie", cookie(token, 7 * 86400));
    res.json({ csrf_token: csrf, customer: { username: user.username, display_name: user.display_name, email: user.email, email_verified: Boolean(user.email_verified_at) } });
}
catch (e) {
    next(e);
} });
exports.app.post("/auth/logout", requireSession(async (_req, res, session) => { await db_1.pool.query("UPDATE auth_sessions SET revoked_at=now() WHERE id=$1", [session.id]); res.setHeader("Set-Cookie", cookie("", 0)); res.status(204).end(); }));
exports.app.get("/me", requireSession(async (_req, res, session) => { res.json({ username: session.username, display_name: session.display_name }); }));
exports.app.post("/me/showroom-claim", (0, express_rate_limit_1.default)({ windowMs: 10 * 60_000, limit: 5, standardHeaders: true, legacyHeaders: false }), requireSession(async (_req, res, session) => { const token = (0, node_crypto_1.randomBytes)(32).toString("base64url"); await db_1.pool.query("INSERT INTO customer_claims(customer_id,token_hash,expires_at) VALUES($1,$2,now()+interval '10 minutes')", [session.customer_id, sha(`claim:${token}`)]); res.status(201).json({ claim_token: token, expires_in: 600 }); }));
exports.app.get("/me/designs", requireSession(async (_req, res, session) => { const result = await db_1.pool.query("SELECT t.id,t.name,t.choices,t.product_snapshot,t.preview_images,t.created_at,t.updated_at,s.name AS origin_showroom FROM templates t JOIN showrooms s ON s.id=t.origin_showroom_id WHERE t.customer_id=$1 ORDER BY t.updated_at DESC", [session.customer_id]); res.json({ templates: result.rows }); }));
exports.app.get("/me/designs/:id", requireSession(async (req, res, session) => { const result = await db_1.pool.query("SELECT t.id,t.name,t.choices,t.product_snapshot,t.preview_images,t.created_at,t.updated_at,s.name AS origin_showroom FROM templates t JOIN showrooms s ON s.id=t.origin_showroom_id WHERE t.customer_id=$1 AND t.id=$2", [session.customer_id, req.params.id]); if (!result.rows[0]) {
    res.status(404).json({ error: "Design not found." });
    return;
} res.json(result.rows[0]); }));
exports.app.post("/auth/password/change", requireSession(async (req, res, session) => { const { current_password, new_password } = req.body ?? {}; if (typeof current_password !== "string" || typeof new_password !== "string" || new_password.length < 12 || new_password.length > 128) {
    res.status(400).json({ error: "Password does not meet the requirements." });
    return;
} const row = await db_1.pool.query("SELECT password_hash FROM customers WHERE id=$1", [session.customer_id]); if (!row.rows[0]?.password_hash || !await argon2_1.default.verify(row.rows[0].password_hash, current_password)) {
    res.status(401).json({ error: "Password change could not be completed." });
    return;
} const passwordHash = await argon2_1.default.hash(new_password, { type: argon2_1.default.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }); await (0, db_1.transaction)(async (c) => { await c.query("UPDATE customers SET password_hash=$1,updated_at=now() WHERE id=$2", [passwordHash, session.customer_id]); await c.query("UPDATE auth_sessions SET revoked_at=now() WHERE customer_id=$1", [session.customer_id]); await c.query("INSERT INTO audit_events(customer_id,actor,action) VALUES($1,'customer','password.changed')", [session.customer_id]); }); res.setHeader("Set-Cookie", cookie("", 0)); res.status(204).end(); }));
exports.app.post("/auth/contact/verify/request", requireSession(async (_req, res, session) => { const result = await db_1.pool.query("SELECT email,email_verified_at FROM customers WHERE id=$1", [session.customer_id]); const customer = result.rows[0]; if (typeof customer?.email === "string" && !customer.email_verified_at) {
    const token = (0, node_crypto_1.randomBytes)(32).toString("base64url");
    await db_1.pool.query("INSERT INTO contact_verifications(customer_id,token_hash,expires_at) VALUES($1,$2,now()+interval '30 minutes')", [session.customer_id, sha(`verify:${token}`)]);
    await sendMail(customer.email, "Verify your Inhabit Showcase email", `Open ${origin}/verify-contact#${token} to verify this address. This link expires in 30 minutes.`);
} res.status(204).end(); }));
exports.app.post("/auth/contact/verify", async (req, res, next) => { try {
    const token = req.body?.token;
    if (typeof token !== "string" || token.length !== 43) {
        res.status(400).json({ error: "Verification could not be completed." });
        return;
    }
    const verified = await (0, db_1.transaction)(async (c) => { const row = await c.query("SELECT id,customer_id FROM contact_verifications WHERE token_hash=$1 AND consumed_at IS NULL AND expires_at>now() FOR UPDATE", [sha(`verify:${token}`)]); if (!row.rows[0])
        return false; await c.query("UPDATE contact_verifications SET consumed_at=now() WHERE id=$1", [row.rows[0].id]); await c.query("UPDATE customers SET email_verified_at=now(),updated_at=now() WHERE id=$1", [row.rows[0].customer_id]); return true; });
    if (!verified) {
        res.status(400).json({ error: "Verification could not be completed." });
        return;
    }
    res.status(204).end();
}
catch (e) {
    next(e);
} });
exports.app.post("/auth/recovery/request", (0, express_rate_limit_1.default)({ windowMs: 15 * 60_000, limit: 8, standardHeaders: true, legacyHeaders: false }), async (req, res, next) => { try {
    const username = typeof req.body?.username === "string" ? req.body.username.trim().toLowerCase() : "";
    if (username.length <= 160) {
        const result = await db_1.pool.query("SELECT id,email FROM customers WHERE username_norm=$1 AND status='active' AND email_verified_at IS NOT NULL", [username]);
        const customer = result.rows[0];
        if (customer && typeof customer.email === "string") {
            const token = (0, node_crypto_1.randomBytes)(32).toString("base64url");
            await db_1.pool.query("INSERT INTO account_activations(customer_id,token_hash,expires_at) VALUES($1,$2,now()+interval '30 minutes')", [customer.id, sha(`recovery:${token}`)]);
            await sendMail(customer.email, "Reset your Inhabit Showcase password", `Open ${origin}/recover#${token} to choose a new password. This link expires in 30 minutes.`);
        }
    }
    res.json({ message: "If the account can be recovered, instructions will be sent to its verified contact." });
}
catch (e) {
    next(e);
} });
exports.app.post("/auth/recovery/complete", async (req, res, next) => { try {
    const { token, password } = req.body ?? {};
    if (typeof token !== "string" || token.length !== 43 || typeof password !== "string" || password.length < 12 || password.length > 128) {
        res.status(400).json({ error: "Password reset could not be completed." });
        return;
    }
    const passwordHash = await argon2_1.default.hash(password, { type: argon2_1.default.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
    const changed = await (0, db_1.transaction)(async (c) => { const row = await c.query("SELECT id,customer_id FROM account_activations WHERE token_hash=$1 AND consumed_at IS NULL AND expires_at>now() FOR UPDATE", [sha(`recovery:${token}`)]); if (!row.rows[0])
        return false; await c.query("UPDATE customers SET password_hash=$1,status='active',updated_at=now() WHERE id=$2", [passwordHash, row.rows[0].customer_id]); await c.query("UPDATE account_activations SET consumed_at=now() WHERE id=$1", [row.rows[0].id]); await c.query("UPDATE auth_sessions SET revoked_at=now() WHERE customer_id=$1 AND revoked_at IS NULL", [row.rows[0].customer_id]); await c.query("INSERT INTO audit_events(customer_id,actor,action) VALUES($1,'customer','password.recovered')", [row.rows[0].customer_id]); return true; });
    if (!changed) {
        res.status(400).json({ error: "Password reset could not be completed." });
        return;
    }
    res.status(204).end();
}
catch (e) {
    next(e);
} });
function isRecord(value) { return !!value && typeof value === "object" && !Array.isArray(value); }
exports.app.use("/v1/showrooms/:showroomId/sync/events", (req, res, next) => { const event = req.body; const payload = event?.payload; if (event?.type === "customer.created") {
    if (!isRecord(payload) || typeof payload.local_customer_id !== "string" || typeof payload.username !== "string" || typeof payload.display_name !== "string" || payload.username.length > 80 || payload.display_name.trim().length < 1 || payload.display_name.length > 160) {
        res.status(400).json({ error: "Sync event is invalid." });
        return;
    }
} if (event?.type === "template.upserted") {
    if (!isRecord(payload) || typeof payload.local_template_id !== "string" || typeof payload.template_id !== "string" || typeof payload.local_customer_id !== "string" || typeof payload.name !== "string" || payload.name.trim().length < 1 || payload.name.length > 120 || !isRecord(payload.choices) || !isRecord(payload.product_snapshot) || !Array.isArray(payload.preview_images) || payload.preview_images.length > 6 || payload.preview_images.some(image => typeof image !== "string" || image.length > 512 || (image !== "/tile-image" && !/^\/assets\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(image)))) {
        res.status(400).json({ error: "Sync event is invalid." });
        return;
    }
} next(); });
exports.app.post("/v1/showrooms/:showroomId/customer-claims/consume", async (req, res, next) => { try {
    const deviceToken = req.get("x-inhabit-device") ?? "";
    const found = await db_1.pool.query("SELECT d.id,d.showroom_id FROM showroom_devices d WHERE d.credential_hash=$1 AND d.revoked_at IS NULL AND d.showroom_id=$2", [sha(deviceToken).toString("hex"), req.params.showroomId]);
    const device = found.rows[0];
    if (!device) {
        res.status(401).json({ error: "Device authentication required." });
        return;
    }
    const claim = req.body?.claim_token;
    const localId = req.body?.local_customer_id;
    if (typeof claim !== "string" || claim.length !== 43 || typeof localId !== "string" || !/^[0-9a-f-]{36}$/i.test(localId)) {
        res.status(400).json({ error: "Customer claim is invalid." });
        return;
    }
    const customerId = await (0, db_1.transaction)(async (c) => { const row = await c.query("SELECT id,customer_id FROM customer_claims WHERE token_hash=$1 AND consumed_at IS NULL AND expires_at>now() FOR UPDATE", [sha(`claim:${claim}`)]); if (!row.rows[0])
        return null; await c.query("INSERT INTO customer_showroom_links(customer_id,showroom_id,local_customer_id,state,actor) VALUES($1,$2,$3,'linked',$4)", [row.rows[0].customer_id, device.showroom_id, localId, `trusted-store-device:${device.id}`]); await c.query("UPDATE customer_claims SET consumed_at=now() WHERE id=$1", [row.rows[0].id]); await c.query("INSERT INTO audit_events(showroom_id,customer_id,actor,action) VALUES($1,$2,$3,'customer.linked.by_claim')", [device.showroom_id, row.rows[0].customer_id, `trusted-store-device:${device.id}`]); return row.rows[0].customer_id; });
    if (!customerId) {
        res.status(404).json({ error: "Customer claim is unavailable." });
        return;
    }
    res.json({ customer_id: customerId, state: "linked" });
}
catch (e) {
    next(e);
} });
exports.app.post("/v1/showrooms/:showroomId/customers/:customerId/activation", async (req, res, next) => { try {
    const deviceToken = req.get("x-inhabit-device") ?? "";
    const found = await db_1.pool.query("SELECT d.id,d.showroom_id FROM showroom_devices d WHERE d.credential_hash=$1 AND d.revoked_at IS NULL AND d.showroom_id=$2", [sha(deviceToken).toString("hex"), req.params.showroomId]);
    const device = found.rows[0];
    if (!device) {
        res.status(401).json({ error: "Device authentication required." });
        return;
    }
    const token = (0, node_crypto_1.randomBytes)(32).toString("base64url");
    const issued = await (0, db_1.transaction)(async (c) => { const owner = await c.query("SELECT c.id,c.status FROM customers c JOIN customer_showroom_links l ON l.customer_id=c.id WHERE c.id=$1 AND l.showroom_id=$2 AND l.state='linked' FOR UPDATE", [req.params.customerId, device.showroom_id]); if (!owner.rows[0] || owner.rows[0].status !== "pending")
        return false; await c.query("UPDATE account_activations SET consumed_at=coalesce(consumed_at,now()) WHERE customer_id=$1 AND consumed_at IS NULL", [req.params.customerId]); await c.query("INSERT INTO account_activations(customer_id,token_hash,expires_at) VALUES($1,$2,now()+interval '48 hours')", [req.params.customerId, sha(token)]); await c.query("INSERT INTO audit_events(showroom_id,customer_id,actor,action) VALUES($1,$2,'trusted-store-operator','account.activation.issued')", [device.showroom_id, req.params.customerId]); return true; });
    if (!issued) {
        res.status(404).json({ error: "Customer account is unavailable for activation." });
        return;
    }
    res.status(201).json({ activation_credential: token, expires_in: 172800 });
}
catch (e) {
    next(e);
} });
exports.app.post("/v1/showrooms/:showroomId/sync/events", async (req, res, next) => { try {
    const deviceToken = req.get("x-inhabit-device") ?? "";
    if (deviceToken.length < 32) {
        res.status(401).json({ error: "Device authentication required." });
        return;
    }
    const found = await db_1.pool.query("SELECT d.id,d.showroom_id FROM showroom_devices d WHERE d.credential_hash=$1 AND d.revoked_at IS NULL AND d.showroom_id=$2", [sha(deviceToken).toString("hex"), req.params.showroomId]);
    const device = found.rows[0];
    if (!device) {
        res.status(401).json({ error: "Device authentication required." });
        return;
    }
    const { event_id, type, payload } = req.body ?? {};
    if (typeof event_id !== "string" || typeof type !== "string" || !payload || typeof payload !== "object" || Array.isArray(payload)) {
        res.status(400).json({ error: "Sync event is invalid." });
        return;
    }
    const allowed = ["customer.created", "template.upserted", "template.deleted"];
    if (!allowed.includes(type)) {
        res.status(400).json({ error: "Sync event type is invalid." });
        return;
    }
    const result = await (0, db_1.transaction)(async (c) => { const payloadHash = (0, node_crypto_1.createHash)("sha256").update(JSON.stringify(payload)).digest("hex"); const existing = await c.query("SELECT result,payload_hash FROM sync_events WHERE id=$1", [event_id]); if (existing.rows[0]) {
        if (existing.rows[0].payload_hash !== payloadHash)
            throw new Error("Sync idempotency key was reused with different data.");
        return existing.rows[0].result;
    } const reply = await applyEvent(c, String(device.showroom_id), type, payload); await c.query("INSERT INTO sync_events(id,showroom_id,device_id,event_type,payload,payload_hash,result) VALUES($1,$2,$3,$4,$5,$6,$7)", [event_id, device.showroom_id, device.id, type, payload, payloadHash, reply]); return reply; });
    await db_1.pool.query("UPDATE showroom_devices SET last_seen_at=now() WHERE id=$1", [device.id]);
    res.json(result);
}
catch (e) {
    next(e);
} });
async function applyEvent(c, showroomId, type, payload) {
    if (type === "customer.created") {
        const localId = String(payload.local_customer_id ?? "");
        const username = String(payload.username ?? "").trim();
        const name = String(payload.display_name ?? "").trim();
        if (!localId || !username || !name || username.length > 80 || name.length > 160)
            throw new Error("Invalid customer event.");
        const existing = await c.query("SELECT customer_id FROM customer_showroom_links WHERE showroom_id=$1 AND local_customer_id=$2", [showroomId, localId]);
        if (existing.rows[0])
            return { customer_id: existing.rows[0].customer_id, state: "linked" };
        const user = await c.query("INSERT INTO customers(username,username_norm,display_name,email,status) VALUES($1,$2,$3,$4,'pending') ON CONFLICT(username_norm) DO NOTHING RETURNING id", [username, username.toLowerCase(), name, typeof payload.email === "string" ? payload.email : null]);
        if (!user.rows[0])
            return { state: "conflict" };
        const customerId = user.rows[0].id;
        await c.query("INSERT INTO customer_showroom_links(customer_id,showroom_id,local_customer_id,state,actor) VALUES($1,$2,$3,'linked','local-operator-unverified')", [customerId, showroomId, localId]);
        await c.query("INSERT INTO audit_events(showroom_id,customer_id,actor,action) VALUES($1,$2,'local-operator-unverified','customer.created')", [showroomId, customerId]);
        return { customer_id: customerId, state: "activation_pending" };
    }
    if (type === "customer.linked") {
        const localId = String(payload.local_customer_id ?? "");
        const customerId = String(payload.customer_id ?? "");
        if (payload.customer_confirmed !== true)
            throw new Error("Customer confirmation is required.");
        const exists = await c.query("SELECT id FROM customers WHERE id=$1 AND status<>'disabled'", [customerId]);
        if (!exists.rows[0])
            throw new Error("Customer account is unavailable.");
        await c.query("INSERT INTO customer_showroom_links(customer_id,showroom_id,local_customer_id,state,actor) VALUES($1,$2,$3,'linked','local-operator-unverified') ON CONFLICT(showroom_id,local_customer_id) DO NOTHING", [customerId, showroomId, localId]);
        await c.query("INSERT INTO audit_events(showroom_id,customer_id,actor,action) VALUES($1,$2,'local-operator-unverified','customer.linked')", [showroomId, customerId]);
        return { customer_id: customerId, state: "linked" };
    }
    if (type === "template.deleted") {
        const id = String(payload.template_id ?? "");
        const revision = Number(payload.revision);
        if (!id || !Number.isSafeInteger(revision) || revision < 1)
            throw new Error("Delete revision is invalid.");
        await c.query("INSERT INTO template_tombstones(origin_showroom_id,local_template_id,revision,deleted_at) VALUES($1,$2,$3,now()) ON CONFLICT(origin_showroom_id,local_template_id) DO UPDATE SET revision=greatest(template_tombstones.revision,excluded.revision),deleted_at=greatest(template_tombstones.deleted_at,excluded.deleted_at)", [showroomId, id, revision]);
        await c.query("DELETE FROM templates WHERE origin_showroom_id=$1 AND local_template_id=$2 AND revision<=$3", [showroomId, id, revision]);
        return { deleted: true, revision };
    }
    const localId = String(payload.local_template_id ?? "");
    const localCustomerId = String(payload.local_customer_id ?? "");
    const owner = await c.query("SELECT customer_id FROM customer_showroom_links WHERE showroom_id=$1 AND local_customer_id=$2 AND state='linked'", [showroomId, localCustomerId]);
    if (!owner.rows[0])
        throw new Error("Template customer is not linked.");
    const templateId = String(payload.template_id ?? "");
    const revision = Number(payload.revision);
    if (!Number.isSafeInteger(revision) || revision < 1)
        throw new Error("Template revision is invalid.");
    const tombstone = await c.query("SELECT revision FROM template_tombstones WHERE origin_showroom_id=$1 AND local_template_id=$2", [showroomId, localId]);
    if (tombstone.rows[0])
        return { deleted: true, stale: true };
    const old = await c.query("SELECT id,revision FROM templates WHERE origin_showroom_id=$1 AND local_template_id=$2 FOR UPDATE", [showroomId, localId]);
    if (old.rows[0] && Number(old.rows[0].revision) >= revision)
        return { template_id: old.rows[0].id, stale: true };
    const values = [templateId, owner.rows[0].customer_id, showroomId, localId, String(payload.name ?? ""), payload.choices, payload.product_snapshot, payload.preview_images ?? [], revision, payload.created_at, payload.updated_at];
    await c.query("INSERT INTO templates(id,customer_id,origin_showroom_id,local_template_id,name,choices,product_snapshot,preview_images,revision,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(origin_showroom_id,local_template_id) DO UPDATE SET customer_id=excluded.customer_id,name=excluded.name,choices=excluded.choices,product_snapshot=excluded.product_snapshot,preview_images=excluded.preview_images,revision=excluded.revision,updated_at=excluded.updated_at WHERE templates.revision<excluded.revision", values);
    await c.query("INSERT INTO audit_events(showroom_id,customer_id,template_id,actor,action) VALUES($1,$2,$3,'local-operator-unverified','template.synced')", [showroomId, owner.rows[0].customer_id, templateId]);
    return { template_id: templateId, revision };
}
exports.app.use((err, _req, res, _next) => { const status = err && typeof err === "object" && "status" in err ? Number(err.status) : 0; if (status === 400) {
    res.status(400).json({ error: "Malformed JSON request body." });
    return;
} if (status === 413) {
    res.status(413).json({ error: "Request body is too large." });
    return;
} console.error("Customer API request failed", err instanceof Error ? err.name : "unknown"); res.status(500).json({ error: "Request could not be completed." }); });
async function startServer() { await (0, db_1.migrate)(); return exports.app.listen(port, "0.0.0.0", () => console.log(`Customer API listening on ${port}`)); }
if (require.main === module)
    void startServer().catch(() => { console.error("Customer API database initialization failed."); process.exitCode = 1; });

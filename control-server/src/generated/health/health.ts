// Generated from schema/health/health.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * GET /health: the control server process is up (rules §7). For a watchdog or the start scripts; says nothing about Unreal, the voice tools or the head tracker.
 */
export interface Health {
  status: "ok";
  /**
   * The control server's version (control-server/package.json).
   */
  version: string;
  /**
   * Seconds since the server started.
   */
  uptime: number;
}

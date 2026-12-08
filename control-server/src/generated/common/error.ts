// Generated from schema/common/error.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * The error reply of HTTP routes added since the refactor (rules §5). Older routes keep their {"error": ...} replies until they are versioned.
 */
export interface ErrorBody {
  /**
   * A human sentence.
   */
  message: string;
  /**
   * Stable, for code to check (e.g. BAD_REQUEST).
   */
  code: string;
  /**
   * Extra facts, e.g. which field was wrong.
   */
  details: unknown[];
}

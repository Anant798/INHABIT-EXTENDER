// Pure rule: which uploads the plan reader takes, by Content-Type (parameters ignored, the type itself matched
// exactly), and the file extension it needs to see.
const PLAN_TYPES: Record<string, string> = { "application/pdf": ".pdf", "image/png": ".png", "image/jpeg": ".jpg" };

/** The file extension for an upload of this Content-Type, or undefined when it isn't a floor plan type. */
export function planExtension(contentType: string | undefined): string | undefined {
  const type = String(contentType || "")
    .split(";")[0]
    .trim();
  return Object.hasOwn(PLAN_TYPES, type) ? PLAN_TYPES[type] : undefined;
}

// The health feature's front door (rules §4.1).
export type { Health } from "../generated/health/health";
export { appVersion, createHealthService, type HealthService } from "./health.service";
export { healthRouter } from "./health.routes";

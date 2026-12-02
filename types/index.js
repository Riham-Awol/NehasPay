/**
 * Shared JSDoc type definitions. The project is JavaScript-only; these
 * typedefs give editors IntelliSense without introducing TypeScript.
 *
 * Usage: /** @type {import("@/types").NavItem} *\/
 */

/**
 * @typedef {Object} NavItem
 * @property {string} title
 * @property {string} href
 * @property {import("react").ComponentType<{ className?: string }>} [icon]
 * @property {number} [phase] Delivery phase for modules not yet implemented.
 */

/**
 * @typedef {Object} NavSection
 * @property {string} title
 * @property {NavItem[]} items
 */

/**
 * @typedef {"up" | "down" | "not_configured"} ServiceStatus
 */

/**
 * @typedef {Object} HealthReport
 * @property {"ok" | "degraded" | "down"} status
 * @property {string} timestamp
 * @property {{ database: { status: ServiceStatus, latencyMs?: number }, redis: { status: ServiceStatus, latencyMs?: number } }} checks
 */

/**
 * @typedef {Object} ActionResult
 * @property {boolean} ok
 * @property {string} [message]
 * @property {Record<string, string[]>} [fieldErrors]
 */

export {};

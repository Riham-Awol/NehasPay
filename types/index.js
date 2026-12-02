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

/**
 * Resolved per request from the session cookie by services/tenant.service.js.
 * Never constructed from user input.
 * @typedef {Object} TenantContext
 * @property {{ id: string, name: string, email: string, emailVerified: Date|null, status: string }} user
 * @property {{ id: string, userId: string, activeBusinessId: string|null, expiresAt: Date }} session
 * @property {Array<{ id: string, name: string, roleName: string }>} businesses  businesses the user can switch to
 * @property {{ id: string, name: string, slug: string, status: string, plan: string, country: string, currency: string } | null} business  active business
 * @property {{ id: string, createdAt: Date } | null} membership
 * @property {{ id: string, key: string, name: string, rank: number } | null} role
 * @property {Set<string>} permissions  permission keys granted in the active business
 */

export {};

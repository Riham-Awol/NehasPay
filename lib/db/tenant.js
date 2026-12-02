import "server-only";
import { db } from "./index";

/**
 * Tenant-scoped Prisma client.
 *
 * Every model listed in TENANT_MODELS carries `businessId`. The returned client
 * injects `businessId` into the WHERE clause of every read/update/delete and
 * into the data of every create, and refuses queries that try to target a
 * different business. Services MUST use this client for tenant-owned data;
 * the raw `db` client is reserved for identity tables (users, sessions,
 * tokens) and for resolving the tenant itself.
 *
 * When a new business-owned model is added, add it here — the tenant
 * isolation test suite asserts this list matches the schema.
 */
export const TENANT_MODELS = Object.freeze([
  "Membership",
  "Invitation",
  "ReceivingAccount",
  "AuditLog",
  "PaymentTransaction",
  "VerificationAttempt",
  "TransactionReviewAction",
  "Receipt",
  "ReceiptEvent",
]);

const TENANT_SET = new Set(TENANT_MODELS);

const WHERE_OPS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
  "upsert",
]);

class TenantViolationError extends Error {
  constructor(model, operation) {
    super(`Tenant violation: ${model}.${operation} attempted to cross business boundary`);
    this.name = "TenantViolationError";
  }
}

function scopeWhere(where = {}, businessId, model, operation) {
  if (where.businessId !== undefined && where.businessId !== businessId) {
    throw new TenantViolationError(model, operation);
  }
  return { ...where, businessId };
}

function scopeData(data = {}, businessId, model, operation) {
  if (data.businessId !== undefined && data.businessId !== businessId) {
    throw new TenantViolationError(model, operation);
  }
  if (data.business !== undefined) throw new TenantViolationError(model, operation);
  return { ...data, businessId };
}

function forbidBusinessChange(data = {}, model, operation) {
  if (data.businessId !== undefined || data.business !== undefined) {
    throw new TenantViolationError(model, operation);
  }
  return data;
}

/** @param {string} businessId */
export function tenantDb(businessId) {
  if (typeof businessId !== "string" || businessId.length === 0) {
    throw new Error("tenantDb requires a businessId");
  }
  return db.$extends({
    name: "tenant-scope",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!TENANT_SET.has(model)) return query(args);
          const next = { ...args };

          if (WHERE_OPS.has(operation)) {
            next.where = scopeWhere(args.where, businessId, model, operation);
          }
          switch (operation) {
            case "create":
              next.data = scopeData(args.data, businessId, model, operation);
              break;
            case "createMany":
            case "createManyAndReturn":
              next.data = (Array.isArray(args.data) ? args.data : [args.data]).map((d) =>
                scopeData(d, businessId, model, operation),
              );
              break;
            case "upsert":
              next.create = scopeData(args.create, businessId, model, operation);
              next.update = forbidBusinessChange(args.update, model, operation);
              break;
            case "update":
            case "updateMany":
            case "updateManyAndReturn":
              next.data = forbidBusinessChange(args.data, model, operation);
              break;
            default:
              break;
          }
          return query(next);
        },
      },
    },
  });
}

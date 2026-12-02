import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { tenantDb } from "@/lib/db/tenant";
import { assertPermission } from "@/lib/auth/guard";
import { PERMISSIONS, ROLE_KEYS } from "@/lib/auth/permissions";
import { COUNTRIES } from "@/lib/config/reference-data";
import { NotFoundError, parseOrThrow } from "@/lib/errors";
import {
  businessOnboardingSchema,
  businessProfileSchema,
  businessSettingsSchema,
  receivingAccountSchema,
} from "@/lib/validation/business";
import { idSchema } from "@/lib/validation/team";
import { recordAudit } from "./audit.service";

function slugify(name) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "business"}-${randomBytes(3).toString("hex")}`;
}

/**
 * Creates a business with the user as Business Owner. Runs inside the given
 * transaction. Input must already be validated with businessOnboardingSchema.
 */
export async function createBusinessRecords(tx, { userId, data, meta }) {
  const ownerRole = await tx.role.findUniqueOrThrow({ where: { key: ROLE_KEYS.OWNER } });
  const country = COUNTRIES.find((c) => c.code === data.country);

  const business = await tx.business.create({
    data: {
      name: data.businessName,
      legalName: data.legalName,
      slug: slugify(data.businessName),
      businessType: data.businessType,
      industry: data.industry,
      country: data.country,
      currency: data.currency,
      timezone: country?.timezone ?? "UTC",
      email: data.businessEmail,
      phone: data.phone,
      website: data.website,
      addressLine: data.addressLine,
      city: data.city,
      taxId: data.taxId,
      plan: data.plan,
      createdById: userId,
    },
  });
  await tx.membership.create({ data: { businessId: business.id, userId, roleId: ownerRole.id } });
  if (data.addReceivingAccount) {
    await tx.receivingAccount.create({
      data: { ...data.receivingAccount, businessId: business.id, isDefault: true },
    });
  }
  await recordAudit(
    {
      businessId: business.id,
      actorUserId: userId,
      action: "business.created",
      entityType: "Business",
      entityId: business.id,
      metadata: { plan: data.plan, country: data.country },
      meta,
    },
    tx,
  );
  return business;
}

/** A signed-in user creates an additional business (steps 2–8). */
export async function createBusinessForUser(user, input, meta) {
  const data = parseOrThrow(businessOnboardingSchema, input);
  return db.$transaction((tx) => createBusinessRecords(tx, { userId: user.id, data, meta }));
}

export async function getBusinessProfile(ctx) {
  assertPermission(ctx, PERMISSIONS.BUSINESS_READ);
  return db.business.findUniqueOrThrow({ where: { id: ctx.business.id } });
}

export async function updateBusinessProfile(ctx, input, meta) {
  assertPermission(ctx, PERMISSIONS.BUSINESS_UPDATE);
  const data = parseOrThrow(businessProfileSchema, input);
  const updated = await db.business.update({
    where: { id: ctx.business.id },
    data: {
      name: data.businessName,
      legalName: data.legalName ?? null,
      businessType: data.businessType,
      industry: data.industry,
      email: data.businessEmail,
      phone: data.phone,
      website: data.website ?? null,
      addressLine: data.addressLine ?? null,
      city: data.city ?? null,
      taxId: data.taxId ?? null,
    },
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "business.profile_updated",
    entityType: "Business",
    entityId: ctx.business.id,
    metadata: { fields: Object.keys(data) },
    meta,
  });
  return updated;
}

export async function updateBusinessSettings(ctx, input, meta) {
  assertPermission(ctx, PERMISSIONS.BUSINESS_UPDATE);
  const data = parseOrThrow(businessSettingsSchema, input);
  const updated = await db.business.update({ where: { id: ctx.business.id }, data });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "business.settings_updated",
    entityType: "Business",
    entityId: ctx.business.id,
    metadata: data,
    meta,
  });
  return updated;
}

// ── Receiving accounts ─────────────────────────────────────────────────────

export async function listReceivingAccounts(ctx) {
  assertPermission(ctx, PERMISSIONS.RECEIVING_ACCOUNTS_READ);
  return tenantDb(ctx.business.id).receivingAccount.findMany({
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

export async function addReceivingAccount(ctx, input, meta) {
  assertPermission(ctx, PERMISSIONS.RECEIVING_ACCOUNTS_MANAGE);
  const data = parseOrThrow(receivingAccountSchema, input);
  const scoped = tenantDb(ctx.business.id);
  const existing = await scoped.receivingAccount.count();
  const account = await scoped.receivingAccount.create({
    data: { ...data, isDefault: existing === 0 },
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "receiving_account.added",
    entityType: "ReceivingAccount",
    entityId: account.id,
    metadata: { type: data.type, providerName: data.providerName },
    meta,
  });
  return account;
}

export async function removeReceivingAccount(ctx, accountId, meta) {
  assertPermission(ctx, PERMISSIONS.RECEIVING_ACCOUNTS_MANAGE);
  const id = parseOrThrow(idSchema, accountId);
  const { count } = await tenantDb(ctx.business.id).receivingAccount.deleteMany({ where: { id } });
  if (count === 0) throw new NotFoundError("Receiving account not found.");
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "receiving_account.removed",
    entityType: "ReceivingAccount",
    entityId: id,
    meta,
  });
}

export async function setDefaultReceivingAccount(ctx, accountId, meta) {
  assertPermission(ctx, PERMISSIONS.RECEIVING_ACCOUNTS_MANAGE);
  const id = parseOrThrow(idSchema, accountId);
  const scoped = tenantDb(ctx.business.id);
  const target = await scoped.receivingAccount.findFirst({ where: { id } });
  if (!target) throw new NotFoundError("Receiving account not found.");
  await scoped.$transaction([
    scoped.receivingAccount.updateMany({ data: { isDefault: false } }),
    scoped.receivingAccount.updateMany({ where: { id }, data: { isDefault: true } }),
  ]);
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "receiving_account.default_changed",
    entityType: "ReceivingAccount",
    entityId: id,
    meta,
  });
}

/** Masks all but the last 4 characters for display. */
export function maskAccountNumber(value) {
  const s = String(value);
  return s.length <= 4 ? s : `${"•".repeat(Math.min(8, s.length - 4))}${s.slice(-4)}`;
}

/** Lightweight counts for the overview page (requires business:read). */
export async function getBusinessSummary(ctx) {
  assertPermission(ctx, PERMISSIONS.BUSINESS_READ);
  const scoped = tenantDb(ctx.business.id);
  const [memberCount, receivingAccountCount, pendingInvitations] = await Promise.all([
    scoped.membership.count(),
    scoped.receivingAccount.count(),
    scoped.invitation.count({ where: { status: "PENDING", expiresAt: { gt: new Date() } } }),
  ]);
  return { memberCount, receivingAccountCount, pendingInvitations };
}

import { randomBytes } from "node:crypto";
import { getMemoryOutbox } from "@/lib/mail";
import { login, registerAccountWithBusiness, verifyEmail } from "@/services/auth.service";
import { validateSessionToken } from "@/services/session.service";
import { inviteMember, registerFromInvitation } from "@/services/team.service";
import { resolveTenantContext } from "@/services/tenant.service";

export const meta = Object.freeze({ ipAddress: "203.0.113.10", userAgent: "vitest" });
/** Fresh client IP so fixture setup never trips per-IP rate limits. */
export const randomMeta = () => ({
  ipAddress: `10.${randomBytes(3).join(".")}`,
  userAgent: "vitest",
});
export const PASSWORD = "Sup3rSecretPass";

export const uniqueEmail = (label = "user") =>
  `${label}-${randomBytes(4).toString("hex")}@example.test`;

export function businessInput(overrides = {}) {
  return {
    businessName: "Abebe Trading",
    businessType: "PRIVATE_LIMITED_COMPANY",
    industry: "RETAIL",
    country: "ET",
    currency: "ETB",
    businessEmail: "finance@abebe.example",
    phone: "+251 911 234 567",
    plan: "STARTER",
    addReceivingAccount: true,
    receivingAccount: {
      type: "BANK_ACCOUNT",
      providerName: "Example Bank",
      accountName: "Abebe Trading PLC",
      accountNumber: "1000123456789",
    },
    ...overrides,
  };
}

export function accountInput(email, overrides = {}) {
  return {
    name: "Test User",
    email,
    password: PASSWORD,
    confirmPassword: PASSWORD,
    acceptTerms: true,
    ...overrides,
  };
}

/** Extracts the token from the latest email sent to `to` with the given tag. */
export function lastToken(to, tag) {
  const message = [...getMemoryOutbox()].reverse().find((m) => m.to === to && m.tag === tag);
  if (!message) throw new Error(`No ${tag} email for ${to}`);
  const match = message.text.match(/(?:token=|\/invite\/)([A-Za-z0-9_-]{20,})/);
  return decodeURIComponent(match[1]);
}

export async function contextForToken(token) {
  const current = await validateSessionToken(token);
  return current ? resolveTenantContext(current) : null;
}

/** Registers, verifies and signs in a business owner. */
export async function createOwner({ label = "owner", businessName = "Abebe Trading" } = {}) {
  const email = uniqueEmail(label);
  const meta = randomMeta();
  await registerAccountWithBusiness(
    {
      account: accountInput(email, { name: `${label} owner` }),
      business: businessInput({ businessName }),
    },
    meta,
  );
  await verifyEmail(lastToken(email, "verify-email"), meta);
  const { token } = await login({ email, password: PASSWORD }, meta);
  const ctx = await contextForToken(token);
  return { email, token, ctx };
}

/** Invites `roleKey` into the inviter's active business and registers the invitee. */
export async function addMember(inviterCtx, roleKey, label = roleKey.toLowerCase()) {
  const email = uniqueEmail(label);
  const meta = randomMeta();
  await inviteMember(inviterCtx, { email, roleKey }, meta);
  const { token } = await registerFromInvitation(
    lastToken(email, "invitation"),
    { name: `${label} member`, password: PASSWORD, confirmPassword: PASSWORD, acceptTerms: true },
    meta,
  );
  return { email, token, ctx: await contextForToken(token) };
}

/**
 * Tenant isolation. Two independent businesses (A and B) with owners and
 * members. Every test attempts to reach business B's data from business A's
 * context (or vice versa) through the service layer and the tenant-scoped
 * client, using real ids taken from the other tenant.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { TENANT_MODELS, tenantDb } from "@/lib/db/tenant";
import { listAuditLogs } from "@/services/audit.service";
import {
  addReceivingAccount,
  getBusinessProfile,
  listReceivingAccounts,
  removeReceivingAccount,
  setDefaultReceivingAccount,
  updateBusinessProfile,
} from "@/services/business.service";
import {
  changeMemberRole,
  inviteMember,
  listInvitations,
  listMembers,
  removeMember,
  resendInvitation,
  revokeInvitation,
} from "@/services/team.service";
import { switchActiveBusiness } from "@/services/tenant.service";
import { addMember, contextForToken, createOwner, meta, uniqueEmail } from "../helpers";

let A; // { owner, viewer }
let B; // { owner, member, invitationId, receivingAccountId }

beforeAll(async () => {
  const ownerA = await createOwner({ label: "iso-a", businessName: "Alpha Coffee" });
  const ownerB = await createOwner({ label: "iso-b", businessName: "Bravo Logistics" });
  const viewerA = await addMember(ownerA.ctx, "VIEWER");
  const memberB = await addMember(ownerB.ctx, "VERIFIER");
  const invitationB = await inviteMember(
    ownerB.ctx,
    { email: uniqueEmail("pendingb"), roleKey: "VIEWER" },
    meta,
  );
  const [accountB] = await listReceivingAccounts(ownerB.ctx);
  A = { owner: ownerA, viewer: viewerA };
  B = {
    owner: ownerB,
    member: memberB,
    invitationId: invitationB.id,
    receivingAccountId: accountB.id,
  };
});

describe("tenant context resolution", () => {
  it("each owner's context is bound to their own business", () => {
    expect(A.owner.ctx.business.name).toBe("Alpha Coffee");
    expect(B.owner.ctx.business.name).toBe("Bravo Logistics");
    expect(A.owner.ctx.business.id).not.toBe(B.owner.ctx.business.id);
  });

  it("a forged activeBusinessId on the session is ignored", async () => {
    await db.session.update({
      where: { id: A.owner.ctx.session.id },
      data: { activeBusinessId: B.owner.ctx.business.id },
    });
    const ctx = await contextForToken(A.owner.token);
    expect(ctx.business.id).toBe(A.owner.ctx.business.id);
    const row = await db.session.findUnique({ where: { id: A.owner.ctx.session.id } });
    expect(row.activeBusinessId).toBe(A.owner.ctx.business.id); // self-healed
  });

  it("cannot switch into a business the user doesn't belong to", async () => {
    await expect(
      switchActiveBusiness(A.owner.ctx, B.owner.ctx.business.id, meta),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(switchActiveBusiness(A.owner.ctx, "does-not-exist", meta)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(
      await db.auditLog.count({
        where: { actorUserId: A.owner.ctx.user.id, action: "business.switch_denied" },
      }),
    ).toBe(2);
  });
});

describe("service-level isolation", () => {
  it("listing returns only the caller's tenant data", async () => {
    const members = await listMembers(A.owner.ctx);
    expect(members.map((m) => m.user.email).sort()).toEqual([A.owner.email, A.viewer.email].sort());
    expect(await listInvitations(A.owner.ctx)).toHaveLength(0);
    const accounts = await listReceivingAccounts(A.owner.ctx);
    expect(accounts.every((r) => r.businessId === A.owner.ctx.business.id)).toBe(true);
    const logs = await listAuditLogs(A.owner.ctx);
    expect(logs.length).toBeGreaterThan(0);
    expect(logs.every((l) => l.businessId === A.owner.ctx.business.id)).toBe(true);
  });

  it("business profile reads/writes always target the caller's business", async () => {
    const profile = await getBusinessProfile(A.owner.ctx);
    expect(profile.id).toBe(A.owner.ctx.business.id);
    // Smuggling an id in the payload has no effect.
    await updateBusinessProfile(
      A.owner.ctx,
      {
        id: B.owner.ctx.business.id,
        businessId: B.owner.ctx.business.id,
        businessName: "Alpha Coffee Roasters",
        businessType: "PRIVATE_LIMITED_COMPANY",
        industry: "HOSPITALITY",
        businessEmail: "hi@alpha.example",
        phone: "+251 911 000 000",
      },
      meta,
    );
    const b = await db.business.findUnique({ where: { id: B.owner.ctx.business.id } });
    expect(b.name).toBe("Bravo Logistics");
    expect((await getBusinessProfile(A.owner.ctx)).name).toBe("Alpha Coffee Roasters");
  });

  it("cannot change roles of, or remove, another tenant's member by id", async () => {
    const victim = B.member.ctx.membership.id;
    await expect(
      changeMemberRole(A.owner.ctx, { membershipId: victim, roleKey: "ADMIN" }, meta),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(removeMember(A.owner.ctx, victim, meta)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const row = await db.membership.findUnique({ where: { id: victim }, include: { role: true } });
    expect(row.role.key).toBe("VERIFIER");
  });

  it("cannot revoke or resend another tenant's invitation", async () => {
    await expect(revokeInvitation(A.owner.ctx, B.invitationId, meta)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(resendInvitation(A.owner.ctx, B.invitationId, meta)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect((await db.invitation.findUnique({ where: { id: B.invitationId } })).status).toBe(
      "PENDING",
    );
  });

  it("cannot read, modify or delete another tenant's receiving accounts", async () => {
    await expect(
      removeReceivingAccount(A.owner.ctx, B.receivingAccountId, meta),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      setDefaultReceivingAccount(A.owner.ctx, B.receivingAccountId, meta),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(
      await db.receivingAccount.findUnique({ where: { id: B.receivingAccountId } }),
    ).not.toBeNull();
  });

  it("created records are always stamped with the caller's business", async () => {
    const created = await addReceivingAccount(
      A.owner.ctx,
      {
        businessId: B.owner.ctx.business.id,
        type: "MOBILE_WALLET",
        providerName: "Wallet",
        accountName: "Alpha",
        accountNumber: "0911000000",
      },
      meta,
    );
    expect(created.businessId).toBe(A.owner.ctx.business.id);
  });

  it("inviting into a business uses the session's business, not input", async () => {
    const email = uniqueEmail("smuggle");
    await inviteMember(
      A.owner.ctx,
      { email, roleKey: "VIEWER", businessId: B.owner.ctx.business.id },
      meta,
    );
    const invite = await db.invitation.findFirst({ where: { email } });
    expect(invite.businessId).toBe(A.owner.ctx.business.id);
  });
});

describe("tenant-scoped client guard rails", () => {
  it("injects business_id into every query", async () => {
    const scopedA = tenantDb(A.owner.ctx.business.id);
    expect(
      await scopedA.membership.findUnique({ where: { id: B.member.ctx.membership.id } }),
    ).toBeNull();
    expect(
      await scopedA.receivingAccount.findFirst({ where: { id: B.receivingAccountId } }),
    ).toBeNull();
    expect(await scopedA.invitation.count({ where: { id: B.invitationId } })).toBe(0);
    const { count } = await scopedA.receivingAccount.updateMany({
      where: { id: B.receivingAccountId },
      data: { accountName: "pwned" },
    });
    expect(count).toBe(0);
    const { count: deleted } = await scopedA.invitation.deleteMany({
      where: { id: B.invitationId },
    });
    expect(deleted).toBe(0);
  });

  it("throws on explicit attempts to target or move to another business", async () => {
    const scopedA = tenantDb(A.owner.ctx.business.id);
    await expect(
      scopedA.membership.findMany({ where: { businessId: B.owner.ctx.business.id } }),
    ).rejects.toThrow(/Tenant violation/);
    await expect(
      scopedA.receivingAccount.create({
        data: {
          businessId: B.owner.ctx.business.id,
          type: "OTHER",
          providerName: "x",
          accountName: "x",
          accountNumber: "1234",
        },
      }),
    ).rejects.toThrow(/Tenant violation/);
    await expect(
      scopedA.receivingAccount.updateMany({ data: { businessId: B.owner.ctx.business.id } }),
    ).rejects.toThrow(/Tenant violation/);
  });

  it("requires a business id", () => {
    expect(() => tenantDb(undefined)).toThrow();
    expect(() => tenantDb("")).toThrow();
  });

  it("covers every model with a businessId column (schema drift check)", () => {
    const tenantOwned = Prisma.dmmf.datamodel.models
      .filter((m) => m.fields.some((f) => f.name === "businessId"))
      .map((m) => m.name)
      .sort();
    expect([...TENANT_MODELS].sort()).toEqual(tenantOwned);
  });
});

describe("membership changes take effect immediately", () => {
  it("a removed member loses access to the business on their next request", async () => {
    const temp = await addMember(B.owner.ctx, "VIEWER", "removed");
    expect(temp.ctx.business.id).toBe(B.owner.ctx.business.id);
    await removeMember(B.owner.ctx, temp.ctx.membership.id, meta);

    const after = await contextForToken(temp.token);
    expect(after).not.toBeNull(); // still signed in…
    expect(after.business).toBeNull(); // …but with no business access
    expect(after.permissions.size).toBe(0);
    await expect(listMembers(after)).rejects.toMatchObject({
      code: "NO_ACTIVE_BUSINESS",
      status: 403,
    });
  });

  it("a multi-business user sees each business independently", async () => {
    // B's owner invites A's owner as a Viewer of B.
    const ownerAEmail = A.owner.email;
    const { inviteMember: invite, acceptInvitation } = await import("@/services/team.service");
    const { lastToken } = await import("../helpers");
    await invite(B.owner.ctx, { email: ownerAEmail, roleKey: "VIEWER" }, meta);
    await acceptInvitation(A.owner.ctx, lastToken(ownerAEmail, "invitation"), meta);

    let ctx = await contextForToken(A.owner.token);
    expect(ctx.businesses.map((b) => b.name).sort()).toEqual([
      "Alpha Coffee Roasters",
      "Bravo Logistics",
    ]);
    expect(ctx.business.name).toBe("Bravo Logistics"); // accepting switches to the new business
    expect(ctx.role.key).toBe("VIEWER");
    expect(ctx.permissions.has("members:invite")).toBe(false);

    await switchActiveBusiness(ctx, A.owner.ctx.business.id, meta);
    ctx = await contextForToken(A.owner.token);
    expect(ctx.role.key).toBe("OWNER");
    expect((await listMembers(ctx)).every((m) => m.businessId === A.owner.ctx.business.id)).toBe(
      true,
    );
  });
});

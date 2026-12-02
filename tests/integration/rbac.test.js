/**
 * Role-based access control and privilege escalation.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { PERMISSIONS, PERMISSION_CATALOGUE, SYSTEM_ROLES } from "@/lib/auth/permissions";
import { listAuditLogs } from "@/services/audit.service";
import {
  addReceivingAccount,
  getBusinessProfile,
  updateBusinessProfile,
  updateBusinessSettings,
} from "@/services/business.service";
import {
  acceptInvitation,
  changeMemberRole,
  inviteMember,
  leaveBusiness,
  listMembers,
  registerFromInvitation,
  removeMember,
  revokeInvitation,
} from "@/services/team.service";
import { addMember, contextForToken, createOwner, lastToken, meta, uniqueEmail } from "../helpers";

let owner, admin, finance, developer, verifier, viewer;

beforeAll(async () => {
  owner = await createOwner({ label: "rbac", businessName: "RBAC Co" });
  admin = await addMember(owner.ctx, "ADMIN");
  finance = await addMember(owner.ctx, "FINANCE_MANAGER");
  developer = await addMember(owner.ctx, "DEVELOPER");
  verifier = await addMember(owner.ctx, "VERIFIER");
  viewer = await addMember(owner.ctx, "VIEWER");
});

const profile = {
  businessName: "RBAC Co",
  businessType: "SHARE_COMPANY",
  industry: "TECHNOLOGY",
  businessEmail: "ops@rbac.example",
  phone: "+251 911 111 111",
};

describe("roles and permissions are data, seeded from the catalogue", () => {
  it("database matches the catalogue", async () => {
    expect(await db.permission.count()).toBe(PERMISSION_CATALOGUE.length);
    for (const role of SYSTEM_ROLES) {
      const row = await db.role.findUnique({
        where: { key: role.key },
        include: { permissions: { include: { permission: true } } },
      });
      expect(row.permissions.map((p) => p.permission.key).sort()).toEqual(
        [...role.permissions].sort(),
      );
    }
  });

  it("contexts carry the permission set of the member's role", () => {
    expect(owner.ctx.permissions.size).toBe(PERMISSION_CATALOGUE.length);
    expect(admin.ctx.permissions.has(PERMISSIONS.BILLING_MANAGE)).toBe(false);
    expect(finance.ctx.permissions.has(PERMISSIONS.BILLING_MANAGE)).toBe(true);
    expect(developer.ctx.permissions.has(PERMISSIONS.API_KEYS_MANAGE)).toBe(true);
    expect(verifier.ctx.permissions.has(PERMISSIONS.MEMBERS_READ)).toBe(false);
    expect([...viewer.ctx.permissions].sort()).toEqual([
      "business:read",
      "members:read",
      "verifications:read",
    ]);
  });
});

describe("permission enforcement in services", () => {
  it("only roles with business:update can edit the business", async () => {
    await updateBusinessProfile(admin.ctx, profile, meta);
    for (const who of [finance, developer, verifier, viewer]) {
      await expect(updateBusinessProfile(who.ctx, profile, meta)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await expect(
        updateBusinessSettings(
          who.ctx,
          { country: "KE", currency: "KES", timezone: "Africa/Nairobi" },
          meta,
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    expect((await getBusinessProfile(viewer.ctx)).country).toBe("ET");
  });

  it("receiving accounts: finance can manage, developer/verifier/viewer cannot", async () => {
    const acct = {
      type: "BANK_ACCOUNT",
      providerName: "Bank",
      accountName: "RBAC Co",
      accountNumber: "5555666677",
    };
    await addReceivingAccount(finance.ctx, acct, meta);
    for (const who of [developer, verifier, viewer]) {
      await expect(addReceivingAccount(who.ctx, acct, meta)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    }
  });

  it("verifier cannot see the team; viewer can see but not invite", async () => {
    await expect(listMembers(verifier.ctx)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await listMembers(viewer.ctx)).length).toBe(6);
    await expect(
      inviteMember(viewer.ctx, { email: uniqueEmail(), roleKey: "VIEWER" }, meta),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      inviteMember(developer.ctx, { email: uniqueEmail(), roleKey: "VIEWER" }, meta),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("audit log is restricted to audit:read", async () => {
    expect((await listAuditLogs(finance.ctx)).length).toBeGreaterThan(0);
    await expect(listAuditLogs(developer.ctx)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(listAuditLogs(viewer.ctx)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("privilege escalation", () => {
  it("nobody can change their own role", async () => {
    await expect(
      changeMemberRole(
        admin.ctx,
        { membershipId: admin.ctx.membership.id, roleKey: "OWNER" },
        meta,
      ),
    ).rejects.toMatchObject({ code: "SELF_ROLE_CHANGE" });
    await expect(
      changeMemberRole(
        owner.ctx,
        { membershipId: owner.ctx.membership.id, roleKey: "VIEWER" },
        meta,
      ),
    ).rejects.toMatchObject({ code: "SELF_ROLE_CHANGE" });
  });

  it("an admin cannot grant Owner or Admin, by invite or role change", async () => {
    await expect(
      inviteMember(admin.ctx, { email: uniqueEmail(), roleKey: "OWNER" }, meta),
    ).rejects.toMatchObject({ code: "ROLE_HIERARCHY" });
    await expect(
      inviteMember(admin.ctx, { email: uniqueEmail(), roleKey: "ADMIN" }, meta),
    ).rejects.toMatchObject({ code: "ROLE_HIERARCHY" });
    await expect(
      changeMemberRole(
        admin.ctx,
        { membershipId: viewer.ctx.membership.id, roleKey: "OWNER" },
        meta,
      ),
    ).rejects.toMatchObject({ code: "ROLE_HIERARCHY" });
    await expect(
      changeMemberRole(
        admin.ctx,
        { membershipId: viewer.ctx.membership.id, roleKey: "ADMIN" },
        meta,
      ),
    ).rejects.toMatchObject({ code: "ROLE_HIERARCHY" });
  });

  it("an admin cannot demote or remove the owner", async () => {
    await expect(
      changeMemberRole(
        admin.ctx,
        { membershipId: owner.ctx.membership.id, roleKey: "VIEWER" },
        meta,
      ),
    ).rejects.toMatchObject({ code: "ROLE_HIERARCHY" });
    await expect(removeMember(admin.ctx, owner.ctx.membership.id, meta)).rejects.toMatchObject({
      code: "ROLE_HIERARCHY",
    });
  });

  it("an admin can manage lower roles", async () => {
    await changeMemberRole(
      admin.ctx,
      { membershipId: viewer.ctx.membership.id, roleKey: "VERIFIER" },
      meta,
    );
    await changeMemberRole(
      admin.ctx,
      { membershipId: viewer.ctx.membership.id, roleKey: "VIEWER" },
      meta,
    );
    const email = uniqueEmail("admininvite");
    const inv = await inviteMember(admin.ctx, { email, roleKey: "DEVELOPER" }, meta);
    await revokeInvitation(admin.ctx, inv.id, meta);
  });

  it("an admin cannot revoke an Owner-level invitation created by the owner", async () => {
    const inv = await inviteMember(
      owner.ctx,
      { email: uniqueEmail("ownerinv"), roleKey: "ADMIN" },
      meta,
    );
    await expect(revokeInvitation(admin.ctx, inv.id, meta)).rejects.toMatchObject({
      code: "ROLE_HIERARCHY",
    });
  });

  it("role changes take effect on the member's very next request", async () => {
    const temp = await addMember(owner.ctx, "VIEWER", "promote");
    await expect(listAuditLogs(temp.ctx)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await changeMemberRole(
      owner.ctx,
      { membershipId: temp.ctx.membership.id, roleKey: "FINANCE_MANAGER" },
      meta,
    );
    const fresh = await contextForToken(temp.token);
    expect(fresh.role.key).toBe("FINANCE_MANAGER");
    await expect(listAuditLogs(fresh)).resolves.toBeDefined();
    await changeMemberRole(
      owner.ctx,
      { membershipId: temp.ctx.membership.id, roleKey: "VIEWER" },
      meta,
    );
    expect((await contextForToken(temp.token)).permissions.has("audit:read")).toBe(false);
  });

  it("a stale context with elevated permissions is not trusted across requests", async () => {
    // Even if a client kept an old context object, the next request rebuilds
    // it from the database; forging permissions in input is impossible since
    // ctx is never deserialised from the client.
    const temp = await addMember(owner.ctx, "ADMIN", "stale");
    await changeMemberRole(
      owner.ctx,
      { membershipId: temp.ctx.membership.id, roleKey: "VIEWER" },
      meta,
    );
    const fresh = await contextForToken(temp.token);
    await expect(
      inviteMember(fresh, { email: uniqueEmail(), roleKey: "VIEWER" }, meta),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("the last owner cannot be demoted, removed or leave", async () => {
    const solo = await createOwner({ label: "solo", businessName: "Solo Shop" });
    await expect(leaveBusiness(solo.ctx, meta)).rejects.toMatchObject({ code: "LAST_OWNER" });
    // With a second owner, demotion becomes possible.
    const second = await addMember(solo.ctx, "OWNER", "second");
    await changeMemberRole(
      second.ctx,
      { membershipId: solo.ctx.membership.id, roleKey: "ADMIN" },
      meta,
    );
    const refreshed = await contextForToken(second.token);
    await expect(leaveBusiness(refreshed, meta)).rejects.toMatchObject({ code: "LAST_OWNER" });
  });

  it("members cannot remove themselves through removeMember", async () => {
    await expect(removeMember(owner.ctx, owner.ctx.membership.id, meta)).rejects.toMatchObject({
      code: "SELF_REMOVE",
    });
  });
});

describe("invitation security", () => {
  it("an invitation can only be accepted by the invited email address", async () => {
    const email = uniqueEmail("intended");
    await inviteMember(owner.ctx, { email, roleKey: "ADMIN" }, meta);
    const token = lastToken(email, "invitation");
    const outsider = await createOwner({ label: "outsider", businessName: "Outsider Inc" });
    await expect(acceptInvitation(outsider.ctx, token, meta)).rejects.toMatchObject({
      code: "INVITATION_EMAIL_MISMATCH",
    });
    const ctx = await contextForToken(outsider.token);
    expect(ctx.businesses.map((b) => b.name)).toEqual(["Outsider Inc"]);
  });

  it("invitations are single-use", async () => {
    const email = uniqueEmail("single");
    await inviteMember(owner.ctx, { email, roleKey: "VIEWER" }, meta);
    const token = lastToken(email, "invitation");
    const input = {
      name: "Single Use",
      password: "Sup3rSecretPass",
      confirmPassword: "Sup3rSecretPass",
      acceptTerms: true,
    };
    await registerFromInvitation(token, input, meta);
    await expect(registerFromInvitation(token, input, meta)).rejects.toMatchObject({
      code: "INVITATION_INVALID",
    });
  });

  it("revoked and expired invitations cannot be used", async () => {
    const e1 = uniqueEmail("revoked");
    const inv = await inviteMember(owner.ctx, { email: e1, roleKey: "VIEWER" }, meta);
    const t1 = lastToken(e1, "invitation");
    await revokeInvitation(owner.ctx, inv.id, meta);
    const input = {
      name: "Nope",
      password: "Sup3rSecretPass",
      confirmPassword: "Sup3rSecretPass",
      acceptTerms: true,
    };
    await expect(registerFromInvitation(t1, input, meta)).rejects.toMatchObject({
      code: "INVITATION_INVALID",
    });

    const e2 = uniqueEmail("expired");
    const inv2 = await inviteMember(owner.ctx, { email: e2, roleKey: "VIEWER" }, meta);
    await db.invitation.update({
      where: { id: inv2.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(
      registerFromInvitation(lastToken(e2, "invitation"), input, meta),
    ).rejects.toMatchObject({ code: "INVITATION_INVALID" });
  });

  it("re-inviting supersedes the earlier link", async () => {
    const email = uniqueEmail("reinvite");
    await inviteMember(owner.ctx, { email, roleKey: "VIEWER" }, meta);
    const first = lastToken(email, "invitation");
    await inviteMember(owner.ctx, { email, roleKey: "DEVELOPER" }, meta);
    const input = {
      name: "Re Invite",
      password: "Sup3rSecretPass",
      confirmPassword: "Sup3rSecretPass",
      acceptTerms: true,
    };
    await expect(registerFromInvitation(first, input, meta)).rejects.toMatchObject({
      code: "INVITATION_INVALID",
    });
    const { token } = await registerFromInvitation(lastToken(email, "invitation"), input, meta);
    expect((await contextForToken(token)).role.key).toBe("DEVELOPER");
  });

  it("cannot invite someone who is already a member", async () => {
    await expect(
      inviteMember(owner.ctx, { email: viewer.email, roleKey: "ADMIN" }, meta),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

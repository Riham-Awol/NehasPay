"use server";

import { revalidatePath } from "next/cache";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { runAction } from "@/lib/auth/rbac";
import { formDataToObject } from "@/lib/validation/auth";
import {
  changeMemberRole,
  inviteMember,
  removeMember,
  resendInvitation,
  revokeInvitation,
} from "@/services/team.service";

const P = PERMISSIONS;

export async function inviteMemberAction(_prev, formData) {
  const input = formDataToObject(formData);
  const result = await runAction(P.MEMBERS_INVITE, async (ctx, meta) => {
    const invitation = await inviteMember(ctx, input, meta);
    revalidatePath("/dashboard/team");
    return { message: `Invitation sent to ${invitation.email}.` };
  });
  return result.ok
    ? result
    : { ...result, values: { email: input.email ?? "", roleKey: input.roleKey ?? "" } };
}

export async function changeMemberRoleAction(_prev, formData) {
  return runAction(P.MEMBERS_UPDATE_ROLE, async (ctx, meta) => {
    await changeMemberRole(ctx, formDataToObject(formData), meta);
    revalidatePath("/dashboard/team");
    return { message: "Role updated." };
  });
}

export async function removeMemberAction(_prev, formData) {
  return runAction(P.MEMBERS_REMOVE, async (ctx, meta) => {
    await removeMember(ctx, String(formData.get("membershipId") ?? ""), meta);
    revalidatePath("/dashboard/team");
    return { message: "Member removed." };
  });
}

export async function revokeInvitationAction(_prev, formData) {
  return runAction(P.MEMBERS_INVITE, async (ctx, meta) => {
    await revokeInvitation(ctx, String(formData.get("invitationId") ?? ""), meta);
    revalidatePath("/dashboard/team");
    return { message: "Invitation revoked." };
  });
}

export async function resendInvitationAction(_prev, formData) {
  return runAction(P.MEMBERS_INVITE, async (ctx, meta) => {
    await resendInvitation(ctx, String(formData.get("invitationId") ?? ""), meta);
    revalidatePath("/dashboard/team");
    return { message: "Invitation resent." };
  });
}

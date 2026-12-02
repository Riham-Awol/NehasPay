import { NextResponse } from "next/server";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { withApiPermission } from "@/lib/auth/rbac";
import { listMembers } from "@/services/team.service";

export const dynamic = "force-dynamic";

/** GET /api/team — members of the caller's active business. */
export const GET = withApiPermission(PERMISSIONS.MEMBERS_READ, async (_request, ctx) => {
  const members = await listMembers(ctx);
  return NextResponse.json({
    businessId: ctx.business.id,
    members: members.map((m) => ({
      id: m.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role.key,
    })),
  });
});

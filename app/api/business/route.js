import { NextResponse } from "next/server";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { withApiPermission } from "@/lib/auth/rbac";
import { getBusinessProfile } from "@/services/business.service";

export const dynamic = "force-dynamic";

/** GET /api/business — the caller's active business (session-authenticated). */
export const GET = withApiPermission(PERMISSIONS.BUSINESS_READ, async (_request, ctx) => {
  const b = await getBusinessProfile(ctx);
  return NextResponse.json({
    id: b.id,
    name: b.name,
    slug: b.slug,
    country: b.country,
    currency: b.currency,
    plan: b.plan,
    status: b.status,
  });
});

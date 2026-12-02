import { NextResponse } from "next/server";
import { getSystemHealth } from "@/services/health.service";

export const dynamic = "force-dynamic";

/** GET /api/health — liveness/readiness probe for load balancers and uptime checks. */
export async function GET() {
  const health = await getSystemHealth();
  return NextResponse.json(health, {
    status: health.status === "down" ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}

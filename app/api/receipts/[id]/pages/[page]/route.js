import { NextResponse } from "next/server";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { withApiPermission } from "@/lib/auth/rbac";
import { getReceiptPageImage } from "@/services/receipt.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/receipts/:id/pages/:page — the sanitised, re-encoded PNG of one
 * receipt page (never the uploaded file itself). Private, no caching, no
 * content sniffing, and sandboxed if opened directly.
 */
export const GET = withApiPermission(
  PERMISSIONS.VERIFICATIONS_READ,
  async (_request, ctx, { params }) => {
    const { id, page } = await params;
    const pageNumber = Number(page);
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 20) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const image = await getReceiptPageImage(ctx, id, pageNumber);
    return new NextResponse(image, {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `inline; filename="receipt-page-${pageNumber}.png"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  },
);

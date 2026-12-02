import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { withApiPermission } from "@/lib/auth/rbac";
import { getRequestMeta } from "@/lib/security/request";
import { uploadReceipt } from "@/services/receipt.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/receipts — multipart upload (field "file"). Session-authenticated,
 * same-origin only, requires receipts:upload. The size limit is checked from
 * Content-Length before the body is parsed, and again on the actual bytes.
 */
export const POST = withApiPermission(PERMISSIONS.RECEIPTS_UPLOAD, async (request, ctx) => {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (!declared || declared > env.RECEIPT_MAX_BYTES + 64 * 1024) {
    return NextResponse.json(
      {
        error: "too_large",
        message: `Receipts must be smaller than ${(env.RECEIPT_MAX_BYTES / 1_000_000).toFixed(0)} MB.`,
      },
      { status: 413 },
    );
  }
  let file;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return NextResponse.json(
      { error: "bad_request", message: "Upload a file in the 'file' field." },
      { status: 400 },
    );
  }
  if (!file || typeof file === "string") {
    return NextResponse.json(
      { error: "bad_request", message: "Choose a receipt to upload." },
      { status: 400 },
    );
  }
  const result = await uploadReceipt(
    ctx,
    { buffer: Buffer.from(await file.arrayBuffer()), filename: file.name },
    getRequestMeta(request.headers),
  );
  return NextResponse.json(result, { status: result.status === "REJECTED" ? 422 : 201 });
});

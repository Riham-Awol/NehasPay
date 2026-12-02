import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { UploadForm } from "@/components/receipts/upload-form";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { env } from "@/lib/env";

export const metadata = { title: "Upload receipt" };

export default async function UploadReceiptPage() {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.RECEIPTS_UPLOAD)) return <ForbiddenState />;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Upload a receipt"
        description={`PaySure reads the receipt, you check what it found, then the provider confirms the payment. Up to ${env.RECEIPT_MAX_PDF_PAGES} PDF pages.`}
      />
      <Card>
        <CardContent className="p-5 sm:p-8">
          <UploadForm maxBytes={env.RECEIPT_MAX_BYTES} />
        </CardContent>
      </Card>
    </div>
  );
}

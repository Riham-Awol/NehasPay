import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { VerificationForm } from "@/components/verification/verification-form";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { maskAccountNumber } from "@/services/business.service";
import { listProviders } from "@/services/providers";
import { getVerificationFormOptions } from "@/services/verification.service";

export const metadata = { title: "New verification" };

export default async function NewVerificationPage() {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.VERIFICATIONS_CREATE)) return <ForbiddenState />;
  const { receivingAccounts } = await getVerificationFormOptions(ctx);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Verify a payment"
        description="PaySure asks the payment provider directly and compares what it confirms with what you expect."
      />
      <Card>
        <CardContent className="p-5 sm:p-8">
          <VerificationForm
            providers={listProviders()}
            defaultCurrency={ctx.business.currency}
            receivingAccounts={receivingAccounts.map((a) => ({
              id: a.id,
              type: a.type,
              label: `${a.providerName} · ${a.accountName} · ${maskAccountNumber(a.accountNumber)}`,
            }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}

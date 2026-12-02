import { Landmark, Star, Trash2, Wallet } from "lucide-react";
import { AddReceivingAccountDialog } from "@/components/business/add-receiving-account-dialog";
import { BusinessProfileForm } from "@/components/business/business-profile-form";
import { InlineAction } from "@/components/forms/inline-action";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  removeReceivingAccountAction,
  setDefaultReceivingAccountAction,
} from "@/lib/actions/business.actions";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { COUNTRIES, PLANS, RECEIVING_ACCOUNT_TYPES, labelFor } from "@/lib/config/reference-data";
import { formatDate } from "@/lib/utils";
import {
  getBusinessProfile,
  listReceivingAccounts,
  maskAccountNumber,
} from "@/services/business.service";

export const metadata = { title: "Business profile" };

export default async function BusinessPage() {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.BUSINESS_READ)) return <ForbiddenState />;

  const canEdit = hasPermission(ctx, P.BUSINESS_UPDATE);
  const canReadAccounts = hasPermission(ctx, P.RECEIVING_ACCOUNTS_READ);
  const canManageAccounts = hasPermission(ctx, P.RECEIVING_ACCOUNTS_MANAGE);
  const [business, accounts] = await Promise.all([
    getBusinessProfile(ctx),
    canReadAccounts ? listReceivingAccounts(ctx) : [],
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business profile"
        description="How your business appears to PaySure and your team."
        actions={
          <Badge variant={business.status === "ACTIVE" ? "success" : "warning"}>
            {business.status === "ACTIVE" ? "Active" : "Pending verification"}
          </Badge>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Plan", labelFor(PLANS, business.plan)],
          ["Country", COUNTRIES.find((c) => c.code === business.country)?.name ?? business.country],
          ["Member since", formatDate(business.createdAt)],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardContent className="p-5">
              <p className="text-muted-foreground text-xs font-medium">{label}</p>
              <p className="text-navy-950 mt-1 font-semibold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile & contact details</CardTitle>
          <CardDescription>
            {canEdit
              ? "Changes are recorded in the audit log."
              : "Only Business Owners and Admins can edit these details."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BusinessProfileForm business={business} canEdit={canEdit} />
        </CardContent>
      </Card>

      {canReadAccounts && (
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
            <div className="space-y-1.5">
              <CardTitle>Receiving accounts</CardTitle>
              <CardDescription>
                Where this business receives customer payments. Numbers are masked.
              </CardDescription>
            </div>
            {canManageAccounts && <AddReceivingAccountDialog />}
          </CardHeader>
          <CardContent>
            {accounts.length === 0 ? (
              <EmptyState
                icon={Wallet}
                title="No receiving accounts"
                description="Add a bank account or mobile wallet so verifications can confirm payments reached you."
              />
            ) : (
              <ul className="divide-y rounded-lg border">
                {accounts.map((a) => (
                  <li key={a.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                    <span className="bg-brand-soft text-brand flex size-9 shrink-0 items-center justify-center rounded-md">
                      {a.type === "MOBILE_WALLET" ? (
                        <Wallet className="size-4" />
                      ) : (
                        <Landmark className="size-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 font-medium">
                        {a.providerName}
                        {a.isDefault && <Badge variant="brand">Default</Badge>}
                      </p>
                      <p className="text-muted-foreground text-sm">
                        {a.accountName} ·{" "}
                        <span className="font-mono">{maskAccountNumber(a.accountNumber)}</span> ·{" "}
                        {labelFor(RECEIVING_ACCOUNT_TYPES, a.type)}
                      </p>
                    </div>
                    {canManageAccounts && (
                      <div className="flex gap-2">
                        {!a.isDefault && (
                          <InlineAction
                            action={setDefaultReceivingAccountAction}
                            fields={{ id: a.id }}
                            label="Make default"
                            icon={<Star />}
                            pendingLabel="Saving…"
                          />
                        )}
                        <InlineAction
                          action={removeReceivingAccountAction}
                          fields={{ id: a.id }}
                          label="Remove"
                          icon={<Trash2 />}
                          pendingLabel="Removing…"
                          confirm={{
                            title: "Remove receiving account?",
                            description: `${a.providerName} (${maskAccountNumber(a.accountNumber)}) will no longer be used for verification.`,
                          }}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

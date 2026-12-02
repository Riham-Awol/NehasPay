import { BusinessSettingsForm } from "@/components/business/business-settings-form";
import { LeaveBusinessButton } from "@/components/business/leave-business-button";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { getBusinessProfile } from "@/services/business.service";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.BUSINESS_READ)) return <ForbiddenState />;
  const business = await getBusinessProfile(ctx);
  const canEdit = hasPermission(ctx, P.BUSINESS_UPDATE);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organization settings"
        description={`Regional and membership settings for ${business.name}.`}
      />
      <Card>
        <CardHeader>
          <CardTitle>Regional settings</CardTitle>
          <CardDescription>
            Country, reporting currency and timezone used across the dashboard.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BusinessSettingsForm business={business} canEdit={canEdit} />
        </CardContent>
      </Card>
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle>Leave this business</CardTitle>
          <CardDescription>
            You&apos;re a {ctx.role.name} of {business.name}.{" "}
            {ctx.role.key === "OWNER" &&
              "If you're the only owner, make someone else an owner first."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LeaveBusinessButton businessName={business.name} />
        </CardContent>
      </Card>
    </div>
  );
}

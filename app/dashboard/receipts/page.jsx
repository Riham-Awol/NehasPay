import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { hasPermission } from "@/lib/auth/guard";
import { requireTenantContext } from "@/lib/auth/session";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/receipts";

export const metadata = { title: dashboardRoutes[HREF].title };

export default async function ReceiptsPage() {
  const ctx = await requireTenantContext();
  const required = dashboardRoutes[HREF].permission;
  if (required && !hasPermission(ctx, required)) return <ForbiddenState />;
  return (
    <ModulePlaceholder
      href={HREF}
      description="Upload receipts and review extracted payment details."
      capabilities={[
        "Image & PDF uploads",
        "OCR field extraction",
        "Manual review queue",
        "Duplicate detection",
      ]}
    />
  );
}

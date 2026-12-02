import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/receipts";

export const metadata = { title: dashboardRoutes[HREF].title };

export default function ReceiptsPage() {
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

import { FileText } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";

export function LegalPlaceholder({ title }) {
  return (
    <div className="container-page py-20">
      <h1 className="text-navy-950 text-3xl font-semibold tracking-tight">{title}</h1>
      <EmptyState
        className="mt-8"
        icon={FileText}
        title="Being finalised"
        description={`Our ${title} is under legal review and will be published here before public launch.`}
      />
    </div>
  );
}

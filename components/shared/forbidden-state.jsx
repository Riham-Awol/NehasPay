import { ShieldAlert } from "lucide-react";
import { EmptyState } from "./empty-state";

export function ForbiddenState({ title = "You don't have access to this page", description }) {
  return (
    <EmptyState
      icon={ShieldAlert}
      title={title}
      description={
        description ??
        "Your role in this business doesn't include this permission. Ask a Business Owner or Admin if you need access."
      }
    />
  );
}

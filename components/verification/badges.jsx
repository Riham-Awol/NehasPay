import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CloudOff,
  Copy,
  FlaskConical,
  Flag,
  SearchX,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { OUTCOME_META, REVIEW_META } from "@/lib/verification/status";

const ICONS = {
  VERIFIED: CheckCircle2,
  MISMATCH: AlertTriangle,
  NOT_FOUND: SearchX,
  FAILED: XCircle,
  PENDING: Clock,
  PROVIDER_ERROR: CloudOff,
  DUPLICATE: Copy,
};

export function StatusBadge({ status, className }) {
  const meta = OUTCOME_META[status];
  if (!meta) return null;
  const Icon = ICONS[status];
  return (
    <Badge variant={meta.variant} className={className}>
      <Icon aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}

export function ReviewBadge({ state }) {
  const meta = REVIEW_META[state];
  if (!meta) return null;
  return (
    <Badge variant={meta.variant}>
      <Flag aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}

export function EnvironmentBadge({ environment }) {
  if (environment !== "SANDBOX") return null;
  return (
    <Badge variant="outline" className="border-dashed">
      <FlaskConical aria-hidden="true" />
      Sandbox
    </Badge>
  );
}

export const OUTCOME_ICONS = ICONS;

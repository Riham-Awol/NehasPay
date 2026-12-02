import { CheckCircle2, CircleAlert, Info } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

const ICONS = { destructive: CircleAlert, success: CheckCircle2, info: Info, warning: CircleAlert };

export function FormMessage({ message, variant = "info", children }) {
  if (!message && !children) return null;
  const Icon = ICONS[variant] ?? Info;
  return (
    <Alert variant={variant} aria-live="polite">
      <Icon />
      <AlertDescription>
        {message}
        {children}
      </AlertDescription>
    </Alert>
  );
}

/** Renders the outcome of a server action: success or error banner. */
export function ActionResult({ state }) {
  if (!state?.message) return null;
  return <FormMessage message={state.message} variant={state.ok ? "success" : "destructive"} />;
}

import { CircleAlert, Info } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function FormMessage({ message, variant = "info" }) {
  if (!message) return null;
  const Icon = variant === "destructive" ? CircleAlert : Info;
  return (
    <Alert variant={variant} aria-live="polite">
      <Icon />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

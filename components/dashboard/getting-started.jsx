import { Circle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const steps = [
  { title: "Create your workspace", description: "Set up your organization profile.", phase: 2 },
  { title: "Invite your team", description: "Add colleagues with the right roles.", phase: 2 },
  {
    title: "Connect a payment provider",
    description: "Authorize your first provider integration.",
    phase: 3,
  },
  { title: "Generate an API key", description: "Verify payments from your own systems.", phase: 5 },
];

export function GettingStarted() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Getting started</CardTitle>
        <CardDescription>Steps unlock as each module is released.</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="space-y-4">
          {steps.map((step) => (
            <li key={step.title} className="flex items-start gap-3">
              <Circle
                className="text-muted-foreground/60 mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{step.title}</p>
                <p className="text-muted-foreground text-xs">{step.description}</p>
              </div>
              <Badge variant="secondary">Phase {step.phase}</Badge>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

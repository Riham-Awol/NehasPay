"use client";

import { LogOut } from "lucide-react";
import { InlineAction } from "@/components/forms/inline-action";
import { leaveBusinessAction } from "@/lib/actions/account.actions";

export function LeaveBusinessButton({ businessName }) {
  return (
    <InlineAction
      action={leaveBusinessAction}
      label="Leave business"
      icon={<LogOut />}
      variant="outline"
      size="default"
      pendingLabel="Leaving…"
      confirm={{
        title: `Leave ${businessName}?`,
        description:
          "You'll immediately lose access to this business. An owner or admin will need to invite you again.",
        confirmLabel: "Leave business",
      }}
    />
  );
}

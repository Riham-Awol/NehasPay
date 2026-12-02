import { CheckCircle2, Clock, FlaskConical } from "lucide-react";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { listProviders } from "@/services/providers";

export const metadata = { title: "Providers" };

const TYPE_LABEL = { BANK_ACCOUNT: "Bank account", MOBILE_WALLET: "Mobile wallet", OTHER: "Other" };

function Availability({ provider }) {
  if (provider.availability === "sandbox") {
    return provider.available ? (
      <Badge variant="outline" className="border-dashed">
        <FlaskConical /> Sandbox · enabled
      </Badge>
    ) : (
      <Badge variant="secondary">Sandbox · disabled</Badge>
    );
  }
  if (provider.available)
    return (
      <Badge variant="success">
        <CheckCircle2 /> Live
      </Badge>
    );
  return (
    <Badge variant="secondary">
      <Clock /> Integration pending
    </Badge>
  );
}

export default async function ProvidersPage() {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.VERIFICATIONS_READ)) return <ForbiddenState />;
  const providers = listProviders();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment providers"
        description="PaySure verifies payments by asking the provider directly. Live providers become selectable once their integration is authorized."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {providers.map((p) => (
          <Card key={p.code}>
            <CardContent className="space-y-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-navy-950 font-semibold">{p.name}</p>
                <Availability provider={p} />
              </div>
              <p className="text-muted-foreground text-sm">{p.description}</p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                <dt className="text-muted-foreground">Currencies</dt>
                <dd>{p.currencies.join(", ")}</dd>
                <dt className="text-muted-foreground">Pays into</dt>
                <dd>{p.receiverTypes.map((t) => TYPE_LABEL[t]).join(", ")}</dd>
                {p.transactionId && (
                  <>
                    <dt className="text-muted-foreground">Transaction ID</dt>
                    <dd>
                      {p.transactionId.hint}{" "}
                      <code className="bg-muted rounded px-1">{p.transactionId.example}</code>
                    </dd>
                  </>
                )}
              </dl>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

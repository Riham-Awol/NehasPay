import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileText,
  Plus,
  Search,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EnvironmentBadge, ReviewBadge, StatusBadge } from "@/components/verification/badges";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { PROVIDER_CATALOGUE, getProviderDefinition } from "@/lib/providers/catalogue";
import { formatDate } from "@/lib/utils";
import { formatMoney } from "@/lib/utils/money";
import { OUTCOME_META } from "@/lib/verification/status";
import {
  SORT_OPTIONS,
  TRANSACTION_STATUSES,
  filtersToQuery,
  parseHistoryFilters,
} from "@/lib/validation/verification";
import { listTransactions } from "@/services/transactions.service";

export const metadata = { title: "Transaction history" };

const fmt = (d) => formatDate(d, { dateStyle: "medium", timeStyle: "short" });

function FilterSelect({ id, label, value, options }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Select id={id} name={id} defaultValue={value ?? ""} className="h-9">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

function Amounts({ t }) {
  return (
    <div className="tabular-nums">
      <p className="font-medium">{formatMoney(t.expectedAmount, t.currency)}</p>
      <p className="text-muted-foreground text-xs">
        {t.actualAmount != null
          ? `Confirmed ${formatMoney(t.actualAmount, t.currency)}`
          : "Not confirmed"}
      </p>
    </div>
  );
}

export default async function VerificationsPage({ searchParams }) {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.VERIFICATIONS_READ)) return <ForbiddenState />;
  const filters = parseHistoryFilters(await searchParams);
  const { items, total, page, pages } = await listTransactions(ctx, filters);
  const canCreate = hasPermission(ctx, P.VERIFICATIONS_CREATE);
  const canExport = hasPermission(ctx, P.VERIFICATIONS_EXPORT);
  const filtered = Boolean(
    filters.q ||
    filters.status ||
    filters.provider ||
    filters.environment ||
    filters.review ||
    filters.from ||
    filters.to,
  );
  const exportQuery = (format) => {
    const q = filtersToQuery({ ...filters, page: 1 });
    return `/api/verifications/export${q ? `${q}&` : "?"}format=${format}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transaction history"
        description="Every payment you've verified, with its latest result. Every attempt is kept."
        actions={
          <>
            {canExport && (
              <>
                <Button variant="outline" asChild>
                  <a href={exportQuery("csv")} download>
                    <FileDown /> CSV
                  </a>
                </Button>
                <Button variant="outline" asChild>
                  <a href={exportQuery("pdf")} download>
                    <FileText /> PDF
                  </a>
                </Button>
              </>
            )}
            {canCreate && (
              <Button variant="brand" asChild>
                <Link href="/dashboard/verifications/new">
                  <Plus /> New verification
                </Link>
              </Button>
            )}
          </>
        }
      />

      <Card>
        <CardContent className="p-4">
          <form
            method="get"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            role="search"
            aria-label="Filter transactions"
          >
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="q" className="text-xs">
                Search
              </Label>
              <div className="relative">
                <Search
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <Input
                  id="q"
                  name="q"
                  defaultValue={filters.q ?? ""}
                  placeholder="Transaction ID, order ID or customer reference"
                  className="h-9 pl-9"
                />
              </div>
            </div>
            <FilterSelect
              id="status"
              label="Status"
              value={filters.status}
              options={[
                { value: "", label: "All statuses" },
                ...TRANSACTION_STATUSES.map((s) => ({ value: s, label: OUTCOME_META[s].label })),
              ]}
            />
            <FilterSelect
              id="provider"
              label="Provider"
              value={filters.provider}
              options={[
                { value: "", label: "All providers" },
                ...PROVIDER_CATALOGUE.map((p) => ({ value: p.code, label: p.name })),
              ]}
            />
            <FilterSelect
              id="environment"
              label="Environment"
              value={filters.environment}
              options={[
                { value: "", label: "Live and sandbox" },
                { value: "LIVE", label: "Live only" },
                { value: "SANDBOX", label: "Sandbox only" },
              ]}
            />
            <FilterSelect
              id="review"
              label="Review"
              value={filters.review}
              options={[
                { value: "", label: "Any review state" },
                { value: "NONE", label: "Not reviewed" },
                { value: "FLAGGED", label: "Flagged" },
                { value: "REJECTED", label: "Rejected" },
              ]}
            />
            <div className="space-y-1.5">
              <Label htmlFor="from" className="text-xs">
                From
              </Label>
              <Input
                id="from"
                name="from"
                type="date"
                defaultValue={filters.from ?? ""}
                className="h-9"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="to" className="text-xs">
                To
              </Label>
              <Input
                id="to"
                name="to"
                type="date"
                defaultValue={filters.to ?? ""}
                className="h-9"
              />
            </div>
            <FilterSelect
              id="sort"
              label="Sort"
              value={filters.sort}
              options={Object.entries(SORT_OPTIONS).map(([value, o]) => ({
                value,
                label: o.label,
              }))}
            />
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3 lg:justify-end">
              {filtered && (
                <Button variant="ghost" asChild>
                  <Link href="/dashboard/verifications">Reset</Link>
                </Button>
              )}
              <Button type="submit">Apply filters</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {items.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={filtered ? "No transactions match these filters" : "No verifications yet"}
          description={
            filtered
              ? "Try widening the date range or clearing filters."
              : "Verified payments and every attempt will appear here."
          }
          action={
            !filtered && canCreate ? (
              <Button variant="brand" asChild>
                <Link href="/dashboard/verifications/new">
                  <Plus /> Verify a payment
                </Link>
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <p className="text-muted-foreground text-sm" aria-live="polite">
            {total} transaction{total === 1 ? "" : "s"}
            {filtered ? " match" : ""} · page {page} of {pages}
          </p>

          {/* Desktop table */}
          <Card className="hidden md:block">
            <CardContent className="p-0 sm:p-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Transaction</TableHead>
                    <TableHead>Provider</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((t) => (
                    <TableRow key={t.id} className="relative">
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {fmt(t.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/dashboard/verifications/${t.id}`}
                          className="text-brand font-mono font-medium after:absolute after:inset-0 hover:underline"
                        >
                          {t.transactionReference}
                        </Link>
                        <p className="text-muted-foreground text-xs">
                          Order {t.externalOrderId ?? "—"}
                          {t.customerReference ? ` · ${t.customerReference}` : ""}
                        </p>
                      </TableCell>
                      <TableCell>
                        <span className="flex flex-wrap items-center gap-1.5">
                          {getProviderDefinition(t.providerCode)?.name ?? t.providerCode}{" "}
                          <EnvironmentBadge environment={t.environment} />
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Amounts t={t} />
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={t.status} />
                          <ReviewBadge state={t.reviewState} />
                          {t.duplicateAttemptCount > 0 && (
                            <span className="text-muted-foreground text-xs">
                              {t.duplicateAttemptCount} dup.
                            </span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Mobile cards */}
          <ul className="space-y-3 md:hidden">
            {items.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/dashboard/verifications/${t.id}`}
                  className="bg-card hover:border-brand/40 block rounded-xl border p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 font-mono text-sm font-medium break-all">
                      {t.transactionReference}
                    </p>
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <div className="text-muted-foreground min-w-0 text-xs">
                      <p>
                        {getProviderDefinition(t.providerCode)?.name} · Order{" "}
                        {t.externalOrderId ?? "—"}
                      </p>
                      <p>{fmt(t.createdAt)}</p>
                      <div className="mt-1 flex gap-1.5">
                        <EnvironmentBadge environment={t.environment} />
                        <ReviewBadge state={t.reviewState} />
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <Amounts t={t} />
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          <nav aria-label="Pagination" className="flex items-center justify-between gap-3">
            <Button variant="outline" size="sm" asChild={page > 1} disabled={page <= 1}>
              {page > 1 ? (
                <Link
                  href={`/dashboard/verifications${filtersToQuery(filters, { page: page - 1 })}`}
                  rel="prev"
                >
                  <ChevronLeft /> Previous
                </Link>
              ) : (
                <span className="inline-flex items-center gap-2">
                  <ChevronLeft /> Previous
                </span>
              )}
            </Button>
            <span className="text-muted-foreground text-sm">
              Page {page} of {pages}
            </span>
            <Button variant="outline" size="sm" asChild={page < pages} disabled={page >= pages}>
              {page < pages ? (
                <Link
                  href={`/dashboard/verifications${filtersToQuery(filters, { page: page + 1 })}`}
                  rel="next"
                >
                  Next <ChevronRight />
                </Link>
              ) : (
                <span className="inline-flex items-center gap-2">
                  Next <ChevronRight />
                </span>
              )}
            </Button>
          </nav>
        </>
      )}
    </div>
  );
}

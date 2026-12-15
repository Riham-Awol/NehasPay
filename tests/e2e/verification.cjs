#!/usr/bin/env node
/**
 * Phase 3/4 end-to-end suite: manual verification, results page, duplicate
 * handling, re-check, manual review, history (search / filter / sort /
 * pagination), CSV + PDF export, dashboard metrics, RBAC, tenant isolation
 * and mobile layouts — against `next start` and the test database.
 *
 *   npm run build && node tests/e2e/verification.cjs
 */
const { chromium, devices } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const h = require("./harness.cjs");

const { BASE, assert, check, http, shot } = h;
let seq = 0;
const ref = (scenario) => `SBX${scenario}${(++seq).toString(36).toUpperCase().padStart(8, "0")}`;

async function verify(page, { reference, amount = "1500.00", order, customer }) {
  await page.goto(`${BASE}/dashboard/verifications/new`);
  await page.fill("#transactionReference", reference);
  await page.fill("#expectedAmount", amount);
  await page.selectOption("#receivingAccountId", { index: 1 });
  await page.fill("#externalOrderId", order ?? `ORD-${seq}`);
  if (customer) await page.fill("#customerReference", customer);
  await page.getByRole("button", { name: "Verify payment" }).click();
  await page.waitForURL(/\/dashboard\/verifications\/[a-z0-9]+\?attempt=/);
  return page.url();
}

async function main() {
  const server = await h.startServer();
  const prisma = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL });
  const browser = await chromium.launch();
  const errors = [];
  let submitted = 0;

  try {
    const owner = await h.registerAndLogin(browser, {
      name: "Owner One",
      mail: h.email("v-owner"),
      businessName: "Merkato Traders",
    });
    const p = owner.page;
    p.on("pageerror", (e) => errors.push(e.message));

    // ── Form & validation ──────────────────────────────────────────────
    await check("history: empty state offers 'Verify a payment'", async () => {
      await p.goto(`${BASE}/dashboard/verifications`);
      await p.getByText("No verifications yet").waitFor();
    });
    await check(
      "form: provider selector lists sandbox (selectable) and pending live providers (disabled)",
      async () => {
        await p.goto(`${BASE}/dashboard/verifications/new`);
        assert(
          await p.getByRole("radio", { name: /PaySure Sandbox/ }).isChecked(),
          "sandbox not selected",
        );
        assert(
          await p.getByRole("radio", { name: /telebirr/ }).isDisabled(),
          "telebirr selectable",
        );
        await p.getByText("Integration pending").first().waitFor();
        await shot(p, "p4-form");
      },
    );
    await check("form: required fields are validated", async () => {
      await p.getByRole("button", { name: "Verify payment" }).click();
      for (const msg of [
        "Enter the transaction ID",
        "Enter the expected amount",
        "Select the receiving account",
        "Enter your order ID",
      ]) {
        await p.getByText(msg).waitFor();
      }
    });
    await check("form: transaction ID validated against the provider's format", async () => {
      await p.fill("#transactionReference", "SBX9ZZZZZZZZ");
      await p.fill("#expectedAmount", "12.345");
      await p.getByRole("button", { name: "Verify payment" }).click();
      await p.getByText(/Invalid PaySure Sandbox transaction ID/).waitFor();
      await p.getByText("Enter an amount like 1500 or 1500.50").waitFor();
      await shot(p, "p4-form-errors");
    });
    await check("form: sandbox guide fills a test ID", async () => {
      await p.getByText("Sandbox test transaction IDs").click();
      await p.getByRole("button", { name: "Use test ID SBX4A2B3C4D5" }).click();
      assert((await p.inputValue("#transactionReference")) === "SBX4A2B3C4D5", "not filled");
    });

    // ── Results page ───────────────────────────────────────────────────
    const verifiedRef = ref("1");
    let verifiedUrl;
    await check(
      "verify: matching sandbox payment → 'Payment verified' with provider-confirmed facts",
      async () => {
        verifiedUrl = await verify(p, {
          reference: verifiedRef.toLowerCase(),
          order: "INV-1001",
          customer: "Almaz",
        });
        submitted++;
        await p.getByRole("heading", { name: "Payment verified" }).waitFor();
        await p.getByText("Sandbox transaction.").waitFor();
        await p.getByRole("heading", { name: verifiedRef }).waitFor(); // normalised to upper case
        const facts = p.locator("dl").first();
        for (const label of [
          "Verification status",
          "Transaction reference",
          "Provider",
          "Actual amount",
          "Expected amount",
          "Currency",
          "Payment date",
          "Receiver match",
          "Duplicate status",
          "Verification timestamp",
          "Provider evidence reference",
        ]) {
          await facts.getByText(label, { exact: true }).waitFor();
        }
        assert(
          (await facts.getByText("Confirmed by provider", { exact: true }).count()) >= 4,
          "provider provenance missing",
        );
        await facts.getByText("Receiving account matches").waitFor();
        await facts.getByText("First submission of this transaction.").waitFor();
        await facts.getByText(/^sbx_ev_/).waitFor();
        await shot(p, "p4-result-verified");
      },
    );
    await check(
      "duplicate: re-submitting a verified payment is recorded but not processed",
      async () => {
        await verify(p, { reference: verifiedRef, order: "INV-1002" });
        submitted++;
        await p.getByRole("heading", { name: "Duplicate — not processed" }).waitFor();
        await p.getByText(/Duplicate attempt — this payment was already verified/).waitFor();
        await p.getByText("Confirmed by provider (original verification)").first().waitFor();
        const t = await prisma.paymentTransaction.findFirst({
          where: { transactionReference: verifiedRef },
        });
        assert(
          t.status === "VERIFIED" &&
            t.duplicateAttemptCount === 1 &&
            t.externalOrderId === "INV-1001",
          JSON.stringify(t),
        );
        await shot(p, "p4-result-duplicate");
      },
    );
    await check("mismatch: wrong receiving account is reported as a mismatch", async () => {
      await verify(p, { reference: ref("3"), amount: "300.00" });
      submitted++;
      await p.getByRole("heading", { name: "Payment details don't match" }).waitFor();
      await p.getByText("Receiving account does not match").waitFor();
    });
    let errorUrl;
    await check("provider error: facts shown as unavailable, never guessed", async () => {
      errorUrl = await verify(p, { reference: ref("7"), amount: "75.00" });
      submitted++;
      await p.getByRole("heading", { name: "Provider unavailable" }).waitFor();
      const facts = p.locator("dl").first();
      assert(
        (await facts.getByText("Not available", { exact: true }).count()) >= 3,
        "unavailable labels missing",
      );
      await facts.getByText("Not confirmed", { exact: true }).first().waitFor();
      await shot(p, "p4-result-error");
    });
    await check("re-check: asks the provider again and logs the review action", async () => {
      await p.getByRole("button", { name: "Re-check with provider" }).click();
      await p.getByText(/Re-check complete: provider error/).waitFor();
      await p.getByText("Re-checked with provider").waitFor();
      await p.getByText("2 saved · 0 duplicate").waitFor();
      submitted++;
    });
    await check(
      "review: note, flag and reject are logged; no control can mark a payment verified",
      async () => {
        await p.getByRole("button", { name: "Add note" }).click();
        await p.fill("#note-NOTE", "Customer says they paid at 10:15");
        await p.getByRole("button", { name: "Add note" }).click();
        await p.getByText("Customer says they paid at 10:15").waitFor();
        await p.getByRole("button", { name: "Flag for follow-up" }).click();
        await p.getByText("Flagged for follow-up").waitFor();
        await p.getByRole("button", { name: "Reject payment" }).click();
        await p.fill("#note-REJECT", "No funds received");
        await p.getByRole("button", { name: "Reject payment" }).click();
        await p.getByText("No funds received").waitFor();
        await p.getByText("Rejected", { exact: true }).first().waitFor();
        const verifyControls = await p
          .getByRole("button", { name: /verif(y|ied)|approve|mark as paid/i })
          .count();
        assert(verifyControls === 0, `${verifyControls} verify-like controls`);
        const t = await prisma.paymentTransaction.findFirst({
          where: { id: errorUrl.split("/").pop().split("?")[0] },
        });
        assert(
          t.status === "PROVIDER_ERROR" && t.reviewState === "REJECTED",
          `${t.status}/${t.reviewState}`,
        );
        const actions = await prisma.transactionReviewAction.count({
          where: { transactionId: t.id },
        });
        assert(actions === 4, `review actions ${actions}`); // RECHECK, NOTE, FLAG, REJECT
        await shot(p, "p4-review");
      },
    );

    // Bulk data for history tests: 21 more → 24 transactions (the duplicate reuses one).
    for (let i = 0; i < 21; i++) {
      const scenario = i === 0 ? "4" : i === 1 ? "6" : "1";
      await verify(p, {
        reference: ref(scenario),
        amount: `${100 + i * 10}.00`,
        order: `BULK-${String(i).padStart(2, "0")}`,
      });
      submitted++;
    }

    // ── History ───────────────────────────────────────────────────────
    await check("history: 24 transactions paginated 20 per page", async () => {
      await p.goto(`${BASE}/dashboard/verifications`);
      await p.getByText("24 transactions · page 1 of 2").waitFor();
      await shot(p, "p4-history");
      await p.getByRole("link", { name: "Next" }).click();
      await p.getByText("24 transactions · page 2 of 2").waitFor();
      assert((await p.locator("tbody tr").count()) === 4, "page 2 rows");
    });
    await check("history: search by order ID", async () => {
      await p.goto(`${BASE}/dashboard/verifications`);
      await p.fill("#q", "inv-1001");
      await p.getByRole("button", { name: "Apply filters" }).click();
      await p.getByText("1 transaction match").waitFor();
      await p.locator("tbody").getByText(verifiedRef).waitFor();
    });
    await check("history: filter by status and review state", async () => {
      await p.goto(`${BASE}/dashboard/verifications?status=MISMATCH`);
      await p.getByText("1 transaction match").waitFor();
      await p.goto(`${BASE}/dashboard/verifications?review=REJECTED`);
      await p.getByText("1 transaction match").waitFor();
      await p.goto(`${BASE}/dashboard/verifications?environment=LIVE`);
      await p.getByText("No transactions match these filters").waitFor();
    });
    await check("history: sort by amount", async () => {
      await p.goto(`${BASE}/dashboard/verifications?sort=amount_desc`);
      const first = await p.locator("tbody tr").first().innerText();
      assert(first.includes("1,500.00"), first);
      await p.goto(`${BASE}/dashboard/verifications?sort=amount_asc`);
      const firstAsc = await p.locator("tbody tr").first().innerText();
      assert(firstAsc.includes("75.00"), firstAsc);
    });
    await check("history: transaction detail opens from the list", async () => {
      await p.goto(`${BASE}/dashboard/verifications?q=INV-1001`);
      await p.locator("tbody").getByRole("link", { name: verifiedRef }).click();
      await p.waitForURL(/\/dashboard\/verifications\/[a-z0-9]+$/);
      await p.getByText("2 saved · 1 duplicate").waitFor();
    });

    // ── Exports ───────────────────────────────────────────────────────
    await check("export: CSV with all filtered rows", async () => {
      const r = await http("/api/verifications/export?format=csv", { cookie: owner.cookie });
      assert(
        r.status === 200 && r.headers.get("content-type").startsWith("text/csv"),
        `${r.status}`,
      );
      assert(
        /attachment; filename="paysure-transactions-\d{4}-\d{2}-\d{2}\.csv"/.test(
          r.headers.get("content-disposition"),
        ),
        "disposition",
      );
      const lines = (await r.text()).replace(/^﻿/, "").trim().split("\r\n");
      assert(lines.length === 25, `lines ${lines.length}`);
      const filtered = (
        await (
          await http("/api/verifications/export?format=csv&status=MISMATCH", {
            cookie: owner.cookie,
          })
        ).text()
      )
        .trim()
        .split("\r\n");
      assert(filtered.length === 2, `filtered ${filtered.length}`);
    });
    await check("export: PDF report", async () => {
      const r = await http("/api/verifications/export?format=pdf", { cookie: owner.cookie });
      const bytes = Buffer.from(await r.arrayBuffer());
      assert(
        r.status === 200 && r.headers.get("content-type") === "application/pdf",
        `${r.status}`,
      );
      assert(bytes.subarray(0, 5).toString() === "%PDF-" && bytes.length > 2000, "not a PDF");
    });
    await check("export: buttons on the history page download files", async () => {
      await p.goto(`${BASE}/dashboard/verifications`);
      const [csv] = await Promise.all([
        p.waitForEvent("download"),
        p.getByRole("link", { name: "CSV" }).click(),
      ]);
      assert(csv.suggestedFilename().endsWith(".csv"), csv.suggestedFilename());
      const [pdf] = await Promise.all([
        p.waitForEvent("download"),
        p.getByRole("link", { name: "PDF" }).click(),
      ]);
      assert(pdf.suggestedFilename().endsWith(".pdf"), pdf.suggestedFilename());
    });
    await check("export: recorded in the audit log", async () => {
      const n = await prisma.auditLog.count({ where: { action: "verifications.exported" } });
      assert(n >= 4, `exports logged ${n}`);
    });

    // ── Dashboard metrics ─────────────────────────────────────────────
    await check("dashboard: live view explains there is no live data yet", async () => {
      await p.goto(`${BASE}/dashboard`);
      await p
        .getByText(/No live verifications yet — live providers are pending authorization/)
        .waitFor();
    });
    await check("dashboard: sandbox metrics match the saved attempts", async () => {
      await p.goto(`${BASE}/dashboard?data=sandbox`);
      const metrics = p.getByRole("region", { name: "Verification metrics" });
      const value = async (label) =>
        (
          await metrics
            .locator("div", { hasText: label })
            .locator('[data-slot="stat-value"]')
            .first()
            .innerText()
        ).trim();
      const counts = await prisma.verificationAttempt.groupBy({
        by: ["outcome"],
        _count: { _all: true },
        where: { business: { name: "Merkato Traders" } },
      });
      const n = (o) =>
        counts.filter((c) => o.includes(c.outcome)).reduce((s, c) => s + c._count._all, 0);
      assert(
        (await value("Total verifications")) === String(submitted),
        `total ${await value("Total verifications")} vs ${submitted}`,
      );
      assert((await value("Successful")) === String(n(["VERIFIED"])), "successful");
      assert((await value("Failed")) === String(n(["MISMATCH", "NOT_FOUND", "FAILED"])), "failed");
      assert((await value("Pending")) === String(n(["PENDING", "PROVIDER_ERROR"])), "pending");
      assert((await value("Duplicate attempts")) === "1", "duplicates");
      const confirmed = await value("Confirmed payment value");
      assert(/ETB|Br/.test(confirmed), confirmed);
      await p.getByRole("heading", { name: "Recent activity" }).waitFor();
      await shot(p, "p4-dashboard");
    });

    // ── RBAC ───────────────────────────────────────────────────────────
    const viewer = await h.inviteAndJoin(browser, p, {
      mail: h.email("v-viewer"),
      name: "Vera Viewer",
      roleKey: "VIEWER",
    });
    await check("rbac: viewer sees history but no 'New verification' or export", async () => {
      await viewer.page.goto(`${BASE}/dashboard/verifications`);
      await viewer.page.getByText("24 transactions").waitFor();
      assert(
        (await viewer.page.getByRole("link", { name: "New verification" }).count()) === 0,
        "new button visible",
      );
      assert(
        (await viewer.page.getByRole("link", { name: "CSV" }).count()) === 0,
        "export visible",
      );
    });
    await check("rbac: viewer is refused the form, export API and review controls", async () => {
      await viewer.page.goto(`${BASE}/dashboard/verifications/new`);
      await viewer.page.getByText("You don't have access to this page").waitFor();
      assert(
        (await http("/api/verifications/export?format=csv", { cookie: viewer.cookie })).status ===
          403,
        "export allowed",
      );
      await viewer.page.goto(verifiedUrl);
      await viewer.page.getByRole("heading", { name: "Payment verified" }).waitFor();
      assert(
        (await viewer.page
          .getByRole("button", { name: /Add note|Flag|Reject|Re-check/ })
          .count()) === 0,
        "review controls visible",
      );
    });
    await check("rbac: unauthenticated export is refused", async () => {
      assert((await http("/api/verifications/export?format=csv")).status === 401, "401 expected");
    });

    // ── Tenant isolation ───────────────────────────────────────────────
    const other = await h.registerAndLogin(browser, {
      name: "Other Owner",
      mail: h.email("v-other"),
      businessName: "Piassa Goods",
      accountNumber: "2000999988887",
    });
    await check("isolation: another business gets 404 for your transaction", async () => {
      await other.page.goto(verifiedUrl.split("?")[0]);
      await other.page.getByText("Page not found").waitFor();
      assert(!(await other.page.content()).includes(verifiedRef), "reference leaked");
    });
    await check(
      "isolation: another business's history and exports don't include your data",
      async () => {
        await other.page.goto(`${BASE}/dashboard/verifications`);
        await other.page.getByText("No verifications yet").waitFor();
        const csv = await (
          await http("/api/verifications/export?format=csv", { cookie: other.cookie })
        ).text();
        assert(!csv.includes(verifiedRef) && csv.trim().split("\r\n").length === 1, "data leaked");
      },
    );
    await check(
      "isolation: same reference verified independently by another business",
      async () => {
        await verify(other.page, { reference: verifiedRef, order: "PG-1" });
        await other.page.getByRole("heading", { name: "Payment verified" }).waitFor();
      },
    );

    // ── Mobile ─────────────────────────────────────────────────────────
    await check(
      "mobile: form, history, detail and dashboard have no horizontal overflow",
      async () => {
        const ctx = await browser.newContext({ ...devices["iPhone 13"] });
        const m = await ctx.newPage();
        m.on("pageerror", (e) => errors.push(e.message));
        await h.login(m, h.email("v-owner"));
        await m.waitForURL(`${BASE}/dashboard`);
        for (const [path, name] of [
          ["/dashboard/verifications/new", "p4-mobile-form"],
          ["/dashboard/verifications", "p4-mobile-history"],
          [verifiedUrl.replace(BASE, ""), "p4-mobile-detail"],
          ["/dashboard?data=sandbox", "p4-mobile-dashboard"],
        ]) {
          await m.goto(`${BASE}${path}`);
          assert(await h.noOverflow(m), `${path} overflows`);
          await shot(m, name);
        }
        await m.goto(`${BASE}/dashboard/verifications`);
        assert(
          (await m.locator("ul li a[href^='/dashboard/verifications/']").count()) === 20,
          "mobile cards",
        );
        await ctx.close();
      },
    );

    await check("no uncaught browser errors", () =>
      errors.length === 0 ? true : errors.join(" | "),
    );
  } finally {
    await browser.close();
    await prisma.$disconnect();
    h.stopServer(server);
  }
  h.finish(server);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

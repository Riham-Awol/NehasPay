#!/usr/bin/env node
/**
 * Phase 5 end-to-end suite: receipt upload (desktop + mobile), content
 * validation, malware scanning (clamd when available), encrypted storage,
 * OCR extraction, correction, provider verification, duplicate receipts,
 * review queue, retention purge, upload endpoint hardening, RBAC and tenant
 * isolation — against `next start` and the test database.
 *
 *   npm run build && node tests/e2e/receipts.cjs
 */
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { chromium, devices } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const h = require("./harness.cjs");

const { BASE, assert, check, http, shot } = h;

const clamdUp = () =>
  new Promise((resolve) => {
    const s = net.connect({ host: "127.0.0.1", port: 3310 }, () => {
      s.end();
      resolve(true);
    });
    s.on("error", () => resolve(false));
  });

async function main() {
  const fx = await import("../fixtures/receipts.js");
  const useClam = await clamdUp();
  const server = await h.startServer({ env: { MALWARE_SCANNER: useClam ? "clamav" : "builtin" } });
  const prisma = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL });
  const browser = await chromium.launch();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "receipts-e2e-"));
  const file = (name, buffer) => {
    const p = path.join(tmp, name);
    fs.writeFileSync(p, buffer);
    return p;
  };
  const errors = [];

  async function uploadVia(page, filePath) {
    await page.goto(`${BASE}/dashboard/receipts/upload`);
    await page.setInputFiles('[data-testid="receipt-file"]', filePath);
  }
  async function uploadAndOpen(page, filePath) {
    await uploadVia(page, filePath);
    await page.waitForURL(/\/dashboard\/receipts\/c[a-z0-9]{20,}$/, { timeout: 60_000 });
    return page.url().split("/").pop();
  }
  async function verifyReceipt(page, order) {
    await page.selectOption("#receivingAccountId", { index: 1 });
    await page.fill("#externalOrderId", order);
    await page.getByRole("button", { name: "Verify with provider" }).click();
    await page
      .getByRole("heading", { name: /Payment verified by the provider|Duplicate|Not verified/ })
      .waitFor({ timeout: 30_000 });
  }

  try {
    console.log(`(scanner: ${useClam ? "builtin+clamav (clamd)" : "builtin"})`);
    const owner = await h.registerAndLogin(browser, {
      name: "Receipt Owner",
      mail: h.email("r-owner"),
      businessName: "Receipt Traders",
    });
    const p = owner.page;
    p.on("pageerror", (e) => errors.push(e.message));
    const reference = await fx.readableRef("1");
    const pdfPath = file("receipt.pdf", await fx.makeReceiptPdf(fx.receiptLines({ reference })));
    let receiptId;

    await check("receipts: empty state offers upload", async () => {
      await p.goto(`${BASE}/dashboard/receipts`);
      await p.getByText("No receipts yet").waitFor();
    });
    await check("upload: PDF receipt is stored, read and shown with extracted fields", async () => {
      await p.goto(`${BASE}/dashboard/receipts/upload`);
      await shot(p, "p5-upload");
      receiptId = await uploadAndOpen(p, pdfPath);
      await p.getByText("Ready to verify").first().waitFor();
      assert(
        (await p.inputValue("#field-transactionReference")) === reference,
        "reference not extracted",
      );
      assert((await p.inputValue("#field-amount")) === "1500.00", "amount");
      assert((await p.inputValue("#field-currency")) === "ETB", "currency");
      assert((await p.inputValue("#field-providerCode")) === "sandbox", "provider");
      assert((await p.inputValue("#field-sender")) === "Abebe Kebede", "sender");
      await p.getByText("A receipt is not proof of payment.").waitFor();
    });
    await check(
      "upload: OCR confidence is displayed separately from verification status",
      async () => {
        assert(
          (await p.getByText(/OCR confidence \d+%/).count()) >= 5,
          "confidence meters missing",
        );
        assert(
          (await p.getByText("Payment verified by the provider").count()) === 0,
          "verified before provider",
        );
      },
    );
    await check(
      "preview: sanitised page image loads through the authenticated endpoint",
      async () => {
        const img = p.getByRole("img", { name: "Receipt page 1" });
        await img.waitFor();
        assert(
          await img.evaluate((el) => el.complete && el.naturalWidth > 500),
          "preview not rendered",
        );
        await shot(p, "p5-receipt-ready");
        const r = await http(`/api/receipts/${receiptId}/pages/1`, { cookie: owner.cookie });
        assert(
          r.status === 200 && r.headers.get("content-type") === "image/png",
          `status ${r.status}`,
        );
        assert(r.headers.get("x-content-type-options") === "nosniff", "nosniff");
        assert(/sandbox/.test(r.headers.get("content-security-policy")), "csp sandbox");
        assert(/no-store/.test(r.headers.get("cache-control")), "cache");
      },
    );
    await check("storage: original and page are encrypted on disk", async () => {
      const row = await prisma.receipt.findUnique({ where: { id: receiptId } });
      const dir = path.join(".storage-e2e", row.businessId, receiptId);
      const original = fs.readFileSync(path.join(dir, "original"));
      assert(
        original.subarray(0, 4).toString() === "PSE1" && !original.includes(Buffer.from("%PDF")),
        "not encrypted",
      );
      assert(
        !fs.readFileSync(path.join(dir, "page-1.png")).includes(Buffer.from("PNG")),
        "page not encrypted",
      );
    });
    await check(
      "verify: submitting sends the ID to the provider and shows the provider's verdict",
      async () => {
        await verifyReceipt(p, "RCPT-1");
        await p.getByRole("heading", { name: "Payment verified by the provider" }).waitFor();
        await p.getByText("Submitted", { exact: true }).first().waitFor();
        const row = await prisma.receipt.findUnique({
          where: { id: receiptId },
          include: { attempt: true },
        });
        assert(
          row.status === "SUBMITTED" &&
            row.attempt.source === "RECEIPT" &&
            row.attempt.outcome === "VERIFIED",
          JSON.stringify(row.attempt),
        );
        await shot(p, "p5-receipt-verified");
        await p.getByRole("link", { name: /Verification details/ }).click();
        await p.getByRole("heading", { name: "Payment verified" }).waitFor();
        await p.getByText("Receipt", { exact: true }).first().waitFor(); // attempt source
      },
    );
    await check(
      "duplicate: a second receipt (JPEG photo) for the same payment is flagged DUPLICATE",
      async () => {
        const jpg = file("photo.jpg", await fx.receiptJpegWithExif(fx.receiptLines({ reference })));
        await uploadAndOpen(p, jpg);
        await verifyReceipt(p, "RCPT-2");
        await p
          .getByRole("heading", { name: "Duplicate — this payment was already verified" })
          .waitFor();
      },
    );
    let blankId;
    await check("unreadable: blank image enters NEEDS_REVIEW with the reason", async () => {
      blankId = await uploadAndOpen(p, file("blank.png", await fx.blankPng()));
      await p.getByText("Needs review").first().waitFor();
      await p.getByText(/Receipt is unreadable/).waitFor();
      await shot(p, "p5-needs-review");
    });
    await check("correction: fixing fields is logged and makes the receipt ready", async () => {
      const ref2 = await fx.readableRef("1");
      await p.selectOption("#field-providerCode", "sandbox");
      await p.fill("#field-transactionReference", ref2.toLowerCase());
      await p.fill("#field-amount", "750");
      await p.fill("#field-currency", "ETB");
      await p.getByRole("button", { name: "Confirm & save" }).click();
      await p.getByText(/Saved 4 corrections/).waitFor();
      await p.getByText("Ready to verify").first().waitFor();
      assert((await p.inputValue("#field-transactionReference")) === ref2, "not normalised");
      assert((await p.getByText("Field corrected").count()) === 4, "events");
      await p.getByText("Corrected", { exact: true }).first().waitFor();
      await verifyReceipt(p, "RCPT-3");
      await p.getByRole("heading", { name: "Payment verified by the provider" }).waitFor();
    });
    await check("validation: a non-image renamed .jpg is rejected by content", async () => {
      await uploadVia(p, file("fake.jpg", Buffer.from("<html><script>alert(1)</script></html>")));
      await p.getByText(/Rejected: Only JPEG, PNG and PDF receipts are accepted/).waitFor();
      await shot(p, "p5-rejected");
    });
    await check("validation: PDF with JavaScript is rejected", async () => {
      await uploadVia(
        p,
        file("js.pdf", await fx.pdfWithJavaScript(fx.receiptLines({ reference: fx.sandboxRef() }))),
      );
      await p.getByText(/Rejected: PDF contains a JavaScript action/).waitFor();
    });
    await check(
      "malware: EICAR test file is rejected by the scan step and not stored",
      async () => {
        await uploadVia(
          p,
          file("eicar.pdf", await fx.pdfWithEicar(fx.receiptLines({ reference: fx.sandboxRef() }))),
        );
        await p.getByText(/flagged by the malware scanner/).waitFor();
        const row = await prisma.receipt.findFirst({
          where: { scanResult: "INFECTED" },
          orderBy: { createdAt: "desc" },
        });
        assert(row && row.storageKey === null, "stored");
        assert(row.scanEngine === (useClam ? "builtin+clamav" : "builtin"), row.scanEngine);
        assert(/EICAR/i.test(row.scanDetail ?? ""), row.scanDetail);
      },
    );
    await check(
      `malware: accepted uploads were scanned by ${useClam ? "clamd (INSTREAM)" : "the built-in scanner"}`,
      async () => {
        const clean = await prisma.receipt.findMany({
          where: { scanResult: "CLEAN" },
          select: { scanEngine: true },
        });
        assert(clean.length >= 3, `clean ${clean.length}`);
        assert(
          clean.every((r) => r.scanEngine === (useClam ? "builtin+clamav" : "builtin")),
          JSON.stringify(clean),
        );
      },
    );
    await check(
      "history: lists every upload with status, OCR confidence and verification result",
      async () => {
        await p.goto(`${BASE}/dashboard/receipts`);
        await p.getByText("6 receipts").waitFor();
        await p
          .getByRole("link", { name: /File rejected/ })
          .first()
          .waitFor();
        await shot(p, "p5-history");
        await p.goto(`${BASE}/dashboard/receipts?status=REJECTED`);
        await p.getByText("3 receipts").waitFor();
      },
    );

    // ── Review queue & RBAC ───────────────────────────────────────────
    const verifier = await h.inviteAndJoin(browser, p, {
      mail: h.email("r-verifier"),
      name: "Vic Verifier",
      roleKey: "VERIFIER",
    });
    let dupId;
    await check(
      "review: identical file upload goes to the queue; verifier can't submit it",
      async () => {
        dupId = await uploadAndOpen(verifier.page, pdfPath);
        await verifier.page.getByText(/identical file was uploaded before/).waitFor();
        await verifier.page.getByText(/ask a reviewer to submit this receipt/).waitFor();
        assert(
          await verifier.page.getByRole("button", { name: "Verify with provider" }).isDisabled(),
          "submit enabled",
        );
        assert(
          (await verifier.page.getByRole("button", { name: "Dismiss receipt" }).count()) === 0,
          "dismiss visible",
        );
      },
    );
    await check("review: queue lists it; reviewer dismisses with a reason", async () => {
      await p.goto(`${BASE}/dashboard/receipts/review`);
      await p.getByText("1 receipt waiting").waitFor();
      await shot(p, "p5-review-queue");
      await p.getByRole("link", { name: /receipt\.pdf/ }).click();
      await p.getByRole("button", { name: "Dismiss receipt" }).click();
      await p.fill("#dismiss-reason", "Same receipt as RCPT-1");
      await p.getByRole("button", { name: "Dismiss receipt" }).click();
      await p.getByText("Dismissed: Same receipt as RCPT-1").waitFor();
      await p.goto(`${BASE}/dashboard/receipts/review`);
      await p.getByText("Nothing to review").waitFor();
      assert(dupId, "dup");
    });
    await check("rbac: verifier has no review-queue access", async () => {
      await verifier.page.goto(`${BASE}/dashboard/receipts/review`);
      await verifier.page.getByText("You don't have access to this page").waitFor();
    });

    // ── Endpoint hardening ─────────────────────────────────────────────
    const multipart = () => {
      const form = new FormData();
      form.append(
        "file",
        new Blob([fs.readFileSync(pdfPath)], { type: "application/pdf" }),
        "r.pdf",
      );
      return form;
    };
    await check("api: upload requires a session (401) and same-origin requests (403)", async () => {
      assert(
        (
          await http("/api/receipts", {
            method: "POST",
            body: multipart(),
            headers: { origin: BASE },
          })
        ).status === 401,
        "no session",
      );
      assert(
        (await http("/api/receipts", { method: "POST", body: multipart(), cookie: owner.cookie }))
          .status === 403,
        "missing origin",
      );
      assert(
        (
          await http("/api/receipts", {
            method: "POST",
            body: multipart(),
            cookie: owner.cookie,
            headers: { origin: "https://evil.example" },
          })
        ).status === 403,
        "cross origin",
      );
      const ok = await http("/api/receipts", {
        method: "POST",
        body: multipart(),
        cookie: owner.cookie,
        headers: { origin: BASE },
      });
      assert(ok.status === 201, `same-origin ${ok.status}`);
    });
    await check("api: oversized uploads are refused before parsing (413)", async () => {
      const big = new FormData();
      big.append("file", new Blob([Buffer.alloc(11_000_000)]), "big.pdf");
      assert(
        (
          await http("/api/receipts", {
            method: "POST",
            body: big,
            cookie: owner.cookie,
            headers: { origin: BASE },
          })
        ).status === 413,
        "413",
      );
    });
    await check("api: preview requires a session", async () => {
      assert((await http(`/api/receipts/${receiptId}/pages/1`)).status === 401, "401");
      assert(
        (await http(`/api/receipts/${receiptId}/pages/99`, { cookie: owner.cookie })).status ===
          404,
        "404 page",
      );
    });

    // ── Tenant isolation ───────────────────────────────────────────────
    const other = await h.registerAndLogin(browser, {
      name: "Other",
      mail: h.email("r-other"),
      businessName: "Other Receipts Co",
    });
    await check(
      "isolation: another business can't see the receipt, its preview or list it",
      async () => {
        await other.page.goto(`${BASE}/dashboard/receipts/${receiptId}`);
        await other.page.getByText("Page not found").waitFor();
        assert(
          (await http(`/api/receipts/${receiptId}/pages/1`, { cookie: other.cookie })).status ===
            404,
          "preview leaked",
        );
        await other.page.goto(`${BASE}/dashboard/receipts`);
        await other.page.getByText("No receipts yet").waitFor();
      },
    );

    // ── Retention purge via the worker CLI ─────────────────────────────
    await check(
      "retention: purge CLI deletes expired files; preview returns 410; record kept",
      async () => {
        execFileSync("node", ["scripts/build-worker.mjs"], { stdio: "pipe" });
        await prisma.receipt.update({
          where: { id: blankId },
          data: { retentionUntil: new Date(Date.now() - 1000) },
        });
        const out = execFileSync("node", ["dist/worker.mjs", "purge"], {
          env: {
            ...process.env,
            DATABASE_URL: process.env.TEST_DATABASE_URL,
            STORAGE_LOCAL_DIR: ".storage-e2e",
            APP_ENV: "test",
          },
        }).toString();
        assert(/removed files of 1 receipt/.test(out), out);
        assert(
          (await http(`/api/receipts/${blankId}/pages/1`, { cookie: owner.cookie })).status === 410,
          "410",
        );
        await p.goto(`${BASE}/dashboard/receipts/${blankId}`);
        await p.getByText(/after the retention period/).waitFor();
        await p.getByText("File deleted (retention)").waitFor();
      },
    );

    // ── Mobile ─────────────────────────────────────────────────────────
    await check(
      "mobile: camera option, upload and receipt page work without horizontal overflow",
      async () => {
        const ctx = await browser.newContext({ ...devices["iPhone 13"] });
        const m = await ctx.newPage();
        m.on("pageerror", (e) => errors.push(e.message));
        await h.login(m, h.email("r-owner"));
        await m.waitForURL(`${BASE}/dashboard`);
        await m.goto(`${BASE}/dashboard/receipts/upload`);
        await m.getByRole("button", { name: "Take photo" }).waitFor();
        assert((await m.locator('input[capture="environment"]').count()) === 1, "camera input");
        assert(await h.noOverflow(m), "upload overflow");
        await shot(m, "p5-mobile-upload");
        await m.setInputFiles(
          '[data-testid="receipt-file"]',
          file(
            "mobile.png",
            await fx.receiptPng(fx.receiptLines({ reference: await fx.readableRef("1") })),
          ),
        );
        await m.waitForURL(/\/dashboard\/receipts\/c[a-z0-9]{20,}$/, { timeout: 60_000 });
        await m.getByText("Ready to verify").first().waitFor();
        assert(await h.noOverflow(m), "detail overflow");
        await shot(m, "p5-mobile-receipt");
        await m.goto(`${BASE}/dashboard/receipts`);
        assert(await h.noOverflow(m), "history overflow");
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
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  h.finish(server);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

#!/usr/bin/env node
/**
 * Phase 2 end-to-end security & flow suite.
 *
 *   npm run build && npm run test:e2e
 *
 * Starts `next start` against the TEST database (wiped first) with the file
 * mail transport, then drives real browsers (Playwright/Chromium) and raw
 * HTTP requests through registration, verification, login, invitations,
 * business switching, password reset, logout, session expiry and the
 * unauthorized-access / tenant-isolation boundaries.
 */
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, devices } = require("playwright");
const { PrismaClient } = require("@prisma/client");

const ROOT = path.resolve(__dirname, "../..");
process.chdir(ROOT);
for (const f of [".env.local", ".env"]) if (fs.existsSync(f)) process.loadEnvFile(f);

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE = `http://localhost:${PORT}`;
const OUTBOX = path.join(ROOT, ".mail-outbox-e2e");
const SHOTS = process.env.E2E_SCREENSHOTS ? path.resolve(process.env.E2E_SCREENSHOTS) : null;
const COOKIE = "__Host-paysure_session";
const PASSWORD = "Sup3rSecretPass";
const results = [];
const run = Date.now().toString(36);
const email = (label) => `${label}-${run}@example.test`;

function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? `  — ${detail}` : ""}`);
}
async function check(name, fn) {
  try {
    const detail = await fn();
    record(name, detail !== false, typeof detail === "string" ? detail : "");
  } catch (e) {
    record(name, false, e.message.split("\n")[0]);
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

function lastMail(to, tag) {
  if (!fs.existsSync(OUTBOX)) return null;
  const files = fs.readdirSync(OUTBOX).sort();
  for (const f of files.reverse()) {
    const m = JSON.parse(fs.readFileSync(path.join(OUTBOX, f), "utf8"));
    if (m.to === to && m.tag === tag) return m;
  }
  return null;
}
async function waitForMail(to, tag) {
  for (let i = 0; i < 50; i++) {
    const m = lastMail(to, tag);
    if (m) return m;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no ${tag} email for ${to}`);
}
/** Email links use the build-time public URL; re-point them at this server. */
function linkFrom(message) {
  const url = new URL(message.text.match(/https?:\/\/\S+/)[0]);
  return `${BASE}${url.pathname}${url.search}`;
}

async function http(pathname, { cookie, ...init } = {}) {
  return fetch(`${BASE}${pathname}`, {
    redirect: "manual",
    ...init,
    headers: { ...(cookie ? { cookie: `${COOKIE}=${cookie}` } : {}), ...(init.headers ?? {}) },
  });
}
async function sessionCookie(context) {
  return (await context.cookies(BASE)).find((c) => c.name === COOKIE);
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

// ── UI helpers ─────────────────────────────────────────────────────────────

async function registerViaWizard(page, { name, mail, businessName }) {
  await page.goto(`${BASE}/register`);
  await page.fill("#name", name);
  await page.fill("#email", mail);
  await page.fill("#password", PASSWORD);
  await page.fill("#confirmPassword", PASSWORD);
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.fill("#businessName", businessName);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.selectOption("#businessType", "PRIVATE_LIMITED_COMPANY");
  await page.selectOption("#industry", "RETAIL");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.selectOption("#country", "ET");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click(); // currency defaults to ETB
  await page.fill(
    "#businessEmail",
    `finance@${businessName.toLowerCase().replace(/\W/g, "")}.example`,
  );
  await page.fill("#phone", "+251 911 234 567");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.fill("#raProvider", "Example Bank");
  await page.fill("#raName", businessName);
  await page.fill("#raNumber", "1000123456789");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Growth", { exact: true }).click();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("heading", { name: "Check your email" }).waitFor();
}

async function login(page, mail, password = PASSWORD) {
  await page.goto(`${BASE}/login`);
  await page.fill("#email", mail);
  await page.fill("#password", password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function registerAndVerify(browser, { name, mail, businessName }) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await registerViaWizard(page, { name, mail, businessName });
  await page.goto(linkFrom(await waitForMail(mail, "verify-email")));
  await page.getByRole("heading", { name: "Email verified" }).waitFor();
  await login(page, mail);
  await page.waitForURL(`${BASE}/dashboard`);
  return { context, page };
}

// ── Main ───────────────────────────────────────────────────────────────────

async function main() {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) throw new Error("TEST_DATABASE_URL is required");
  execFileSync("node", ["scripts/prepare-test-db.mjs"], { stdio: "inherit" });
  fs.rmSync(OUTBOX, { recursive: true, force: true });

  const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
    env: {
      ...process.env,
      DATABASE_URL: testUrl,
      MAIL_TRANSPORT: "file",
      MAIL_OUTBOX_DIR: OUTBOX,
      APP_ENV: "test",
      REDIS_URL: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true, // own process group, so the next-server child is stopped too
  });
  let serverLog = "";
  server.stdout.on("data", (d) => (serverLog += d));
  server.stderr.on("data", (d) => (serverLog += d));
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }

  const prisma = new PrismaClient({ datasourceUrl: testUrl });
  const browser = await chromium.launch();
  const consoleErrors = [];

  try {
    // ── 1. Unauthorized access ────────────────────────────────────────────
    await check("unauth: /dashboard redirects to /login with next param", async () => {
      const r = await http("/dashboard/team");
      assert(r.status === 307, `status ${r.status}`);
      assert(
        r.headers.get("location") === "/login?next=%2Fdashboard%2Fteam",
        r.headers.get("location"),
      );
    });
    await check("unauth: /onboarding redirects to /login", async () => {
      const r = await http("/onboarding");
      assert(
        r.status === 307 && r.headers.get("location").startsWith("/login"),
        `status ${r.status}`,
      );
    });
    await check(
      "unauth: forged session cookie is rejected by the server (not just middleware)",
      async () => {
        const r = await http("/dashboard", {
          cookie: "forged-token-forged-token-forged-token-0000",
        });
        assert(
          r.status === 307 && r.headers.get("location").startsWith("/login"),
          `status ${r.status}`,
        );
      },
    );
    await check("unauth: API returns 401 without or with a forged cookie", async () => {
      assert((await http("/api/team")).status === 401, "no cookie");
      assert(
        (await http("/api/business", { cookie: "x".repeat(43) })).status === 401,
        "forged cookie",
      );
    });
    // ── 2. Registration → verification → login ─────────────────────────
    const ownerA = { name: "Abebe Kebede", mail: email("owner-a"), businessName: "Alpha Coffee" };
    const ctxReg = await browser.newContext();
    const pReg = await ctxReg.newPage();
    pReg.on("pageerror", (e) => consoleErrors.push(e.message));

    await check("onboarding: 8-step wizard validates each step client-side", async () => {
      await pReg.goto(`${BASE}/register`);
      await pReg.getByRole("button", { name: "Continue" }).click();
      await pReg.getByText("Enter your full name").waitFor();
      await pReg.getByText("You must accept the terms to continue").waitFor();
      const steps = await pReg.locator('ol[aria-label="Onboarding progress"] li').count();
      assert(steps === 8, `steps=${steps}`);
      await shot(pReg, "register-step1-errors");
    });
    await check("onboarding: completing the wizard shows 'check your email'", async () => {
      await registerViaWizard(pReg, ownerA);
      await shot(pReg, "register-check-email");
    });
    await check("auth: login is blocked until the email is verified", async () => {
      await login(pReg, ownerA.mail);
      await pReg.getByText("Please verify your email address before signing in.").waitFor();
      await pReg.getByRole("button", { name: "Resend verification email" }).waitFor();
    });
    await check("auth: verification link activates the account (single use)", async () => {
      const link = linkFrom(await waitForMail(ownerA.mail, "verify-email"));
      await pReg.goto(link);
      await pReg.getByRole("heading", { name: "Email verified" }).waitFor();
      await pReg.goto(link);
      await pReg.getByRole("heading", { name: "Verification failed" }).waitFor();
    });
    await check("auth: login lands on the dashboard of the new business", async () => {
      await login(pReg, ownerA.mail);
      await pReg.waitForURL(`${BASE}/dashboard`);
      await pReg.getByRole("heading", { name: "Welcome, Abebe" }).waitFor();
      await pReg.getByText("Alpha Coffee · Business Owner").waitFor();
      await shot(pReg, "dashboard-owner");
    });
    await check("session cookie is HttpOnly, Secure, SameSite=Lax, __Host- prefixed", async () => {
      const c = await sessionCookie(ctxReg);
      assert(c, "no session cookie");
      assert(c.httpOnly && c.secure && c.sameSite === "Lax" && c.path === "/", JSON.stringify(c));
      assert(c.value.length >= 43, "token too short");
      const row = await prisma.session.findFirst({ where: { user: { email: ownerA.mail } } });
      assert(row.tokenHash !== c.value, "raw token stored in DB");
    });
    await check(
      "onboarding data persisted (business, owner role, receiving account, plan)",
      async () => {
        const b = await prisma.business.findFirst({
          where: { name: "Alpha Coffee" },
          include: { receivingAccounts: true, memberships: { include: { role: true } } },
        });
        assert(
          b.plan === "GROWTH" && b.currency === "ETB" && b.country === "ET",
          `${b.plan}/${b.currency}`,
        );
        assert(
          b.receivingAccounts.length === 1 && b.memberships[0].role.key === "OWNER",
          "missing records",
        );
      },
    );

    await check("auth: ?next cannot redirect off-site after login (open redirect)", async () => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      for (const evil of ["//evil.example/x", "https://evil.example", "/\\evil.example"]) {
        await p.goto(`${BASE}/login?next=${encodeURIComponent(evil)}`);
        assert(
          (await p.locator('input[name="next"]').count()) === 0,
          `next field rendered for ${evil}`,
        );
        await p.fill("#email", ownerA.mail);
        await p.fill("#password", PASSWORD);
        await p.getByRole("button", { name: "Sign in" }).click();
        await p.waitForURL(`${BASE}/dashboard`);
        await p.context().clearCookies();
      }
      await p.goto(`${BASE}/login?next=${encodeURIComponent("/dashboard/team")}`);
      await p.fill("#email", ownerA.mail);
      await p.fill("#password", PASSWORD);
      await p.getByRole("button", { name: "Sign in" }).click();
      await p.waitForURL(`${BASE}/dashboard/team`);
      await ctx.close();
    });

    const cookieA = (await sessionCookie(ctxReg)).value;

    // ── 3. Second tenant + HTTP-level isolation ───────────────────────────
    const ownerB = {
      name: "Bethlehem Alemu",
      mail: email("owner-b"),
      businessName: "Bravo Logistics",
    };
    const b = await registerAndVerify(browser, ownerB);
    const cookieB = (await sessionCookie(b.context)).value;

    await check("isolation: each session only sees its own business via API", async () => {
      const a = await (await http("/api/business", { cookie: cookieA })).json();
      const bb = await (await http("/api/business", { cookie: cookieB })).json();
      assert(a.name === "Alpha Coffee" && bb.name === "Bravo Logistics", `${a.name} / ${bb.name}`);
    });
    await check("isolation: team lists never overlap between tenants", async () => {
      const a = await (await http("/api/team", { cookie: cookieA })).json();
      const bb = await (await http("/api/team", { cookie: cookieB })).json();
      const emailsA = a.members.map((m) => m.email);
      const emailsB = bb.members.map((m) => m.email);
      assert(emailsA.length === 1 && emailsA[0] === ownerA.mail, JSON.stringify(emailsA));
      assert(!emailsB.includes(ownerA.mail), "A visible to B");
    });
    await check(
      "isolation: forging active_business_id in the DB does not grant access",
      async () => {
        const bizB = await prisma.business.findFirst({ where: { name: "Bravo Logistics" } });
        await prisma.session.updateMany({
          where: { user: { email: ownerA.mail } },
          data: { activeBusinessId: bizB.id },
        });
        const a = await (await http("/api/business", { cookie: cookieA })).json();
        assert(a.name === "Alpha Coffee", `got ${a.name}`);
      },
    );

    // ── 4. Team invitations & RBAC in the UI ───────────────────────────
    const verifierMail = email("verifier");
    await check("team: owner invites a Verifier from the Team page", async () => {
      await pReg.goto(`${BASE}/dashboard/team`);
      await pReg.getByRole("button", { name: "Invite member" }).click();
      await pReg.fill("#email", verifierMail);
      await pReg.selectOption("#roleKey", "VERIFIER");
      await shot(pReg, "team-invite-dialog");
      await pReg.getByRole("button", { name: "Send invitation" }).click();
      await pReg.getByText(verifierMail, { exact: true }).waitFor();
      await waitForMail(verifierMail, "invitation");
    });

    const ctxV = await browser.newContext();
    const pV = await ctxV.newPage();
    await check("team: invitee registers from the link and joins as Verifier", async () => {
      await pV.goto(linkFrom(await waitForMail(verifierMail, "invitation")));
      await pV.getByText("as Verifier").waitFor();
      await pV.fill("#name", "Veronica Verifier");
      await pV.fill("#password", PASSWORD);
      await pV.fill("#confirmPassword", PASSWORD);
      await pV.getByRole("checkbox").click();
      await pV.getByRole("button", { name: /Create account/ }).click();
      await pV.waitForURL(/\/dashboard\?joined=1/);
      await pV.getByText("You've joined Alpha Coffee.").waitFor();
    });
    await check("rbac: Verifier's navigation hides Team, Settings edit, Audit log", async () => {
      const nav = pV.getByRole("navigation", { name: "Dashboard" });
      assert((await nav.getByRole("link", { name: "Team" }).count()) === 0, "Team visible");
      assert((await nav.getByRole("link", { name: "Audit log" }).count()) === 0, "Audit visible");
      assert(
        (await nav.getByRole("link", { name: /Verifications/ }).count()) === 1,
        "Verifications hidden",
      );
    });
    await check(
      "rbac: Verifier opening /dashboard/team directly gets a 'no access' page",
      async () => {
        await pV.goto(`${BASE}/dashboard/team`);
        await pV.getByText("You don't have access to this page").waitFor();
        assert(!(await pV.content()).includes(ownerA.mail), "member data leaked");
        await shot(pV, "forbidden-team");
      },
    );
    const cookieV = (await sessionCookie(ctxV)).value;
    await check("rbac: Verifier gets 403 from the team API", async () => {
      assert((await http("/api/team", { cookie: cookieV })).status === 403, "expected 403");
      assert(
        (await http("/api/business", { cookie: cookieV })).status === 200,
        "business:read should work",
      );
    });
    await check("rbac: business profile is read-only for a Verifier", async () => {
      await pV.goto(`${BASE}/dashboard/business`);
      await pV.getByText("Only Business Owners and Admins can edit these details.").waitFor();
      assert(
        (await pV.getByRole("button", { name: "Save changes" }).count()) === 0,
        "save button shown",
      );
      assert(await pV.locator("#businessName").isDisabled(), "field editable");
    });
    await check(
      "rbac: owner changes the Verifier to Viewer; takes effect immediately",
      async () => {
        await pReg.goto(`${BASE}/dashboard/team`);
        await pReg.getByLabel("Role for Veronica Verifier").selectOption("VIEWER");
        await pReg.waitForTimeout(800);
        const m = await prisma.membership.findFirst({
          where: { user: { email: verifierMail } },
          include: { role: true },
        });
        assert(m.role.key === "VIEWER", m.role.key);
        assert(
          (await http("/api/team", { cookie: cookieV })).status === 200,
          "viewer has members:read",
        );
      },
    );
    await check("rbac: owner cannot change own role (no control rendered)", async () => {
      assert(
        (await pReg.getByLabel("Role for Abebe Kebede").count()) === 0,
        "self role select shown",
      );
    });

    // ── 5. Business switching ──────────────────────────────────────────
    await check("switching: owner B invites owner A; A accepts while signed in", async () => {
      await b.page.goto(`${BASE}/dashboard/team`);
      await b.page.getByRole("button", { name: "Invite member" }).click();
      await b.page.fill("#email", ownerA.mail);
      await b.page.selectOption("#roleKey", "ADMIN");
      await b.page.getByRole("button", { name: "Send invitation" }).click();
      await b.page.getByText(ownerA.mail, { exact: true }).waitFor();
      await pReg.goto(linkFrom(await waitForMail(ownerA.mail, "invitation")));
      await pReg.getByRole("button", { name: "Accept invitation" }).click();
      await pReg.waitForURL(/\/dashboard\?joined=1/);
      await pReg.getByText("Bravo Logistics · Business Admin").waitFor();
    });
    await check("switching: the switcher lists both businesses and switches context", async () => {
      await pReg
        .getByRole("button", { name: /Switch business/ })
        .first()
        .click();
      await shot(pReg, "business-switcher");
      await pReg.getByRole("menuitem", { name: /Alpha Coffee/ }).click();
      await pReg.getByText("Alpha Coffee · Business Owner").waitFor();
      const a = await (await http("/api/business", { cookie: cookieA })).json();
      assert(a.name === "Alpha Coffee", a.name);
    });
    await check(
      "switching: data follows the active business (A's members are not visible in B)",
      async () => {
        await pReg
          .getByRole("button", { name: /Switch business/ })
          .first()
          .click();
        await pReg.getByRole("menuitem", { name: /Bravo Logistics/ }).click();
        await pReg.getByText("Bravo Logistics · Business Admin").waitFor();
        const team = await (await http("/api/team", { cookie: cookieA })).json();
        assert(!team.members.some((m) => m.email === verifierMail), "A's member visible in B");
      },
    );

    // ── 6. Login protection ───────────────────────────────────────────
    await check(
      "protection: 5 wrong passwords lock the account (even the right password is refused)",
      async () => {
        const ctx = await browser.newContext();
        const p = await ctx.newPage();
        for (let i = 0; i < 5; i++) {
          await login(p, ownerB.mail, "WrongPassword1");
          await p.getByText("Invalid email or password.").waitFor();
        }
        await login(p, ownerB.mail);
        await p.getByText("Too many attempts. Please try again later.").waitFor();
        await ctx.close();
        await prisma.user.update({ where: { email: ownerB.mail }, data: { lockedUntil: null } });
      },
    );

    // ── 7. Password reset revokes sessions ─────────────────────────────
    await check("reset: forgot-password responds identically for unknown emails", async () => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      await p.goto(`${BASE}/forgot-password`);
      await p.fill("#email", email("nobody"));
      await p.getByRole("button", { name: "Send reset link" }).click();
      await p.getByText(/If an account exists for that email/).waitFor();
      await ctx.close();
    });
    await check("reset: password reset works and signs out every existing session", async () => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      await p.goto(`${BASE}/forgot-password`);
      await p.fill("#email", ownerB.mail);
      await p.getByRole("button", { name: "Send reset link" }).click();
      await p.getByText(/If an account exists for that email/).waitFor();
      await p.goto(linkFrom(await waitForMail(ownerB.mail, "password-reset")));
      await p.fill("#password", "NewSecurePass42");
      await p.fill("#confirmPassword", "NewSecurePass42");
      await p.getByRole("button", { name: "Set new password" }).click();
      await p.waitForURL(/\/login\?reset=1/);
      assert(
        (await http("/api/business", { cookie: cookieB })).status === 401,
        "old session still valid",
      );
      await login(p, ownerB.mail, "NewSecurePass42");
      await p.waitForURL(`${BASE}/dashboard`);
      await ctx.close();
    });

    // ── 8. Session management ─────────────────────────────────────────
    await check("sessions: expired session is rejected and redirected to login", async () => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      await login(p, verifierMail);
      await p.waitForURL(`${BASE}/dashboard`);
      const token = (await sessionCookie(ctx)).value;
      await prisma.session.updateMany({
        where: { user: { email: verifierMail } },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      assert(
        (await http("/api/business", { cookie: token })).status === 401,
        "expired session accepted",
      );
      await p.goto(`${BASE}/dashboard/business`);
      await p.waitForURL(/\/login/);
      await ctx.close();
    });
    await check(
      "sessions: account page lists sessions; revoking another device signs it out",
      async () => {
        const other = await browser.newContext({
          userAgent:
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1",
        });
        const po = await other.newPage();
        await login(po, ownerA.mail);
        await po.waitForURL(/\/dashboard/);
        const otherToken = (await sessionCookie(other)).value;
        await pReg.goto(`${BASE}/dashboard/account`);
        await pReg.getByText("This device").waitFor();
        await pReg.getByText("Safari on iOS").waitFor();
        await shot(pReg, "account-sessions");
        await pReg.getByRole("button", { name: "Sign out all other sessions" }).click();
        await pReg.getByText(/Signed out of \d+ other session/).waitFor();
        assert(
          (await http("/api/business", { cookie: otherToken })).status === 401,
          "other session alive",
        );
        assert(
          (await http("/api/business", { cookie: cookieA })).status === 200,
          "current session killed",
        );
        await other.close();
      },
    );
    await check("logout: deletes the server session — replaying the old cookie fails", async () => {
      await pReg.getByRole("button", { name: "Account menu" }).click();
      await pReg.getByRole("menuitem", { name: "Sign out" }).click();
      await pReg.waitForURL(/\/login\?signedOut=1/);
      assert(
        (await http("/api/business", { cookie: cookieA })).status === 401,
        "cookie still valid",
      );
      assert((await http("/dashboard", { cookie: cookieA })).status === 307, "dashboard reachable");
    });

    // ── 9. Audit trail ─────────────────────────────────────────────────
    await check("audit: security events were recorded", async () => {
      const actions = new Set(
        (await prisma.auditLog.findMany({ select: { action: true } })).map((a) => a.action),
      );
      for (const a of [
        "auth.registered",
        "auth.email_verified",
        "auth.login_succeeded",
        "auth.login_failed",
        "auth.account_locked",
        "auth.password_reset_completed",
        "auth.logout",
        "business.created",
        "invitation.created",
        "invitation.accepted",
        "member.role_changed",
      ])
        assert(actions.has(a), `missing ${a}`);
    });

    // ── 10. Mobile ─────────────────────────────────────────────────────
    await check("mobile: wizard and dashboard render without horizontal overflow", async () => {
      const ctx = await browser.newContext({ ...devices["iPhone 13"] });
      const p = await ctx.newPage();
      await p.goto(`${BASE}/register`);
      assert(
        !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)),
        "register overflow",
      );
      await shot(p, "mobile-register");
      await login(p, verifierMail);
      await p.waitForURL(`${BASE}/dashboard`);
      for (const route of [
        "/dashboard",
        "/dashboard/team",
        "/dashboard/business",
        "/dashboard/account",
      ]) {
        await p.goto(`${BASE}${route}`);
        assert(
          !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)),
          `${route} overflow`,
        );
      }
      await shot(p, "mobile-account");
      await p.goto(`${BASE}/dashboard`);
      await p.getByRole("button", { name: "Open navigation" }).click();
      await p.waitForTimeout(500);
      await shot(p, "mobile-nav");
      await ctx.close();
    });

    await check("no uncaught browser errors", () =>
      consoleErrors.length === 0 ? true : consoleErrors.join(" | "),
    );
  } finally {
    await browser.close();
    await prisma.$disconnect();
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {}
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    console.log("\n--- server log (tail) ---\n" + serverLog.split("\n").slice(-40).join("\n"));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

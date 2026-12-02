/**
 * Shared E2E plumbing: test DB prep, server lifecycle, mail outbox, HTTP and
 * browser helpers, result reporting.
 */
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../..");
process.chdir(ROOT);
for (const f of [".env.local", ".env"]) if (fs.existsSync(f)) process.loadEnvFile(f);

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE = `http://localhost:${PORT}`;
const OUTBOX = path.join(ROOT, ".mail-outbox-e2e");
const SHOTS = process.env.E2E_SCREENSHOTS ? path.resolve(process.env.E2E_SCREENSHOTS) : null;
const COOKIE = "__Host-paysure_session";
const PASSWORD = "Sup3rSecretPass";
const RUN = Date.now().toString(36);
const email = (label) => `${label}-${RUN}@example.test`;

const results = [];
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
  for (const f of fs.readdirSync(OUTBOX).sort().reverse()) {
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
const noOverflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function startServer({ env: extraEnv = {} } = {}) {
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
      MALWARE_SCANNER: "builtin",
      STORAGE_LOCAL_DIR: ".storage-e2e",
      RECEIPT_PROCESSING: "inline",
      ...extraEnv,
    },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  server.log = "";
  server.stdout.on("data", (d) => (server.log += d));
  server.stderr.on("data", (d) => (server.log += d));
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  return server;
}
function stopServer(server) {
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {}
}

async function login(page, mail, password = PASSWORD) {
  await page.goto(`${BASE}/login`);
  await page.fill("#email", mail);
  await page.fill("#password", password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function registerViaWizard(
  page,
  { name, mail, businessName, accountNumber = "1000123456789" },
) {
  await page.goto(`${BASE}/register`);
  await page.fill("#name", name);
  await page.fill("#email", mail);
  await page.fill("#password", PASSWORD);
  await page.fill("#confirmPassword", PASSWORD);
  await page.getByRole("checkbox").click();
  const next = () => page.getByRole("button", { name: "Continue" }).click();
  await next();
  await page.fill("#businessName", businessName);
  await next();
  await page.selectOption("#businessType", "PRIVATE_LIMITED_COMPANY");
  await page.selectOption("#industry", "RETAIL");
  await next();
  await next(); // country ET
  await next(); // currency ETB
  await page.fill(
    "#businessEmail",
    `finance@${businessName.toLowerCase().replace(/\W/g, "")}.example`,
  );
  await page.fill("#phone", "+251 911 234 567");
  await next();
  await page.fill("#raProvider", "Example Bank");
  await page.fill("#raName", businessName);
  await page.fill("#raNumber", accountNumber);
  await next();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("heading", { name: "Check your email" }).waitFor();
}

async function registerAndLogin(browser, user, contextOptions = {}) {
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  await registerViaWizard(page, user);
  await page.goto(linkFrom(await waitForMail(user.mail, "verify-email")));
  await page.getByRole("heading", { name: "Email verified" }).waitFor();
  await login(page, user.mail);
  await page.waitForURL(`${BASE}/dashboard`);
  return { context, page, cookie: (await sessionCookie(context)).value };
}

/** Owner invites `mail` as `roleKey`; invitee registers in a new context. */
async function inviteAndJoin(browser, ownerPage, { mail, name, roleKey }) {
  await ownerPage.goto(`${BASE}/dashboard/team`);
  await ownerPage.getByRole("button", { name: "Invite member" }).click();
  await ownerPage.fill("#email", mail);
  await ownerPage.selectOption("#roleKey", roleKey);
  await ownerPage.getByRole("button", { name: "Send invitation" }).click();
  await ownerPage.getByText(mail, { exact: true }).waitFor();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(linkFrom(await waitForMail(mail, "invitation")));
  await page.fill("#name", name);
  await page.fill("#password", PASSWORD);
  await page.fill("#confirmPassword", PASSWORD);
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: /Create account/ }).click();
  await page.waitForURL(/\/dashboard\?joined=1/);
  return { context, page, cookie: (await sessionCookie(context)).value };
}

function finish(server) {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    console.log("\n--- server log (tail) ---\n" + server.log.split("\n").slice(-40).join("\n"));
    process.exitCode = 1;
  }
}

module.exports = {
  BASE,
  PASSWORD,
  email,
  check,
  assert,
  http,
  shot,
  noOverflow,
  sessionCookie,
  waitForMail,
  linkFrom,
  login,
  registerAndLogin,
  inviteAndJoin,
  startServer,
  stopServer,
  finish,
};

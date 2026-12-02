import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";

/**
 * Transactional email. Transport is chosen by MAIL_TRANSPORT (see
 * lib/env/schema.mjs). Messages are plain text + minimal HTML.
 */

const memoryOutbox = [];

/** Test helper: messages captured by the `memory` transport. */
export function getMemoryOutbox() {
  return memoryOutbox;
}

let smtpTransport;
async function getSmtpTransport() {
  if (!smtpTransport) {
    const nodemailer = (await import("nodemailer")).default;
    smtpTransport = nodemailer.createTransport(env.SMTP_URL);
  }
  return smtpTransport;
}

/**
 * @param {{ to: string, subject: string, text: string, html?: string, tag?: string }} message
 */
export async function sendMail({ to, subject, text, html, tag }) {
  const message = {
    from: env.MAIL_FROM,
    to,
    subject,
    text,
    html,
    tag,
    sentAt: new Date().toISOString(),
  };

  switch (env.MAIL_TRANSPORT) {
    case "smtp": {
      const transport = await getSmtpTransport();
      await transport.sendMail({ from: message.from, to, subject, text, html });
      return;
    }
    case "memory":
      memoryOutbox.push(message);
      return;
    case "file": {
      const dir = path.resolve(env.MAIL_OUTBOX_DIR);
      await mkdir(dir, { recursive: true });
      const safeTo = to.replace(/[^a-z0-9@._-]/gi, "_");
      await writeFile(
        path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeTo}.json`),
        JSON.stringify(message, null, 2),
      );
      console.info(`[mail] ${tag ?? "email"} → ${to} written to ${env.MAIL_OUTBOX_DIR}/`);
      return;
    }
    default:
      console.info(`\n[mail] To: ${to}\n[mail] Subject: ${subject}\n${text}\n`);
  }
}

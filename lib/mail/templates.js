import { publicEnv } from "@/lib/env/public";

const appUrl = () => publicEnv.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}

function layout({ heading, body, cta }) {
  return `<!doctype html><html><body style="margin:0;background:#f5f7fa;font-family:system-ui,sans-serif;color:#0b1433">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#fff;border-radius:12px;border:1px solid #e5e9f0">
<tr><td style="padding:32px">
<p style="margin:0 0 24px;font-weight:600;font-size:18px">PaySure</p>
<h1 style="margin:0 0 12px;font-size:20px">${escapeHtml(heading)}</h1>
<p style="margin:0 0 24px;line-height:1.6;color:#4a5468">${body}</p>
${
  cta
    ? `<a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#2f5fe0;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">${escapeHtml(cta.label)}</a>
<p style="margin:24px 0 0;font-size:12px;color:#6b7385;word-break:break-all">Or paste this link into your browser:<br>${escapeHtml(cta.url)}</p>`
    : ""
}
</td></tr></table>
<p style="font-size:12px;color:#6b7385">If you didn't expect this email, you can safely ignore it.</p>
</td></tr></table></body></html>`;
}

export function verificationEmail({ name, token }) {
  const url = `${appUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  return {
    tag: "verify-email",
    subject: "Verify your PaySure email address",
    text: `Hi ${name},\n\nConfirm your email address to activate your PaySure account:\n${url}\n\nThis link expires in 24 hours.`,
    html: layout({
      heading: "Confirm your email",
      body: `Hi ${escapeHtml(name)}, confirm your email address to activate your PaySure account. This link expires in 24 hours.`,
      cta: { url, label: "Verify email" },
    }),
  };
}

export function passwordResetEmail({ name, token }) {
  const url = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  return {
    tag: "password-reset",
    subject: "Reset your PaySure password",
    text: `Hi ${name},\n\nWe received a request to reset your password:\n${url}\n\nThis link expires in 1 hour and can be used once. If you didn't request this, ignore this email — your password won't change.`,
    html: layout({
      heading: "Reset your password",
      body: `Hi ${escapeHtml(name)}, we received a request to reset your password. This link expires in 1 hour and can only be used once.`,
      cta: { url, label: "Choose a new password" },
    }),
  };
}

export function passwordChangedEmail({ name }) {
  return {
    tag: "password-changed",
    subject: "Your PaySure password was changed",
    text: `Hi ${name},\n\nYour PaySure password was just changed and all other sessions were signed out. If this wasn't you, reset your password immediately at ${appUrl()}/forgot-password and contact support.`,
    html: layout({
      heading: "Your password was changed",
      body: `Hi ${escapeHtml(name)}, your password was just changed and all other sessions were signed out. If this wasn't you, reset your password immediately and contact support.`,
      cta: { url: `${appUrl()}/forgot-password`, label: "Reset password" },
    }),
  };
}

export function invitationEmail({ businessName, inviterName, roleName, token }) {
  const url = `${appUrl()}/invite/${encodeURIComponent(token)}`;
  return {
    tag: "invitation",
    subject: `You've been invited to ${businessName} on PaySure`,
    text: `${inviterName} invited you to join ${businessName} on PaySure as ${roleName}.\n\nAccept the invitation:\n${url}\n\nThis invitation expires in 7 days.`,
    html: layout({
      heading: `Join ${businessName} on PaySure`,
      body: `${escapeHtml(inviterName)} invited you to join <strong>${escapeHtml(businessName)}</strong> as <strong>${escapeHtml(roleName)}</strong>. This invitation expires in 7 days.`,
      cta: { url, label: "Accept invitation" },
    }),
  };
}

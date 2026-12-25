// Builds the branded Supabase sign-in emails in this folder. Run: node supabase/templates/build.mjs
// Paste each file into Supabase > Authentication > Emails > Templates (QA and production are separate).
// public.email_layout() in the database uses the same frame for enquiry, alert and reminder emails.
import { writeFileSync } from "node:fs";

const font = "font-family:Arial,Helvetica,sans-serif";
const url = "{{ .ConfirmationURL }}";
const pillar = (color) => `<td width="25%" height="5" bgcolor="${color}" style="font-size:0;line-height:0">&nbsp;</td>`;

export const frame = (body, footer, preview = "") => `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>Brix4</title></head>
<body style="margin:0;padding:0;background:#eef2f8">
${preview ? `<div style="display:none;max-height:0;overflow:hidden">${preview}</div>\n` : ""}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eef2f8" style="background:#eef2f8"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;text-align:left">
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${["#0b6be8", "#12a182", "#fb8a04", "#7440d0"].map(pillar).join("")}</tr></table></td></tr>
<tr><td style="padding:24px 28px 0"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:10px"><a href="https://brix4.com"><img src="https://brix4.com/brix4-mark.png" width="43" height="40" alt="" style="display:block;border:0"></a></td><td style="${font};font-size:25px;font-weight:700;color:#0b1f3f">Brix<span style="color:#0b6be8">4</span></td></tr></table></td></tr>
<tr><td style="padding:24px 28px 28px;${font};font-size:16px;line-height:1.55;color:#101828">
${body}
</td></tr>
<tr><td bgcolor="#f7f9fc" style="padding:18px 28px;background:#f7f9fc;border-top:1px solid #e3e8f1;${font};font-size:13px;line-height:1.55;color:#5f6c86">
<p style="margin:0">${footer}</p>
<p style="margin:10px 0 0"><a href="https://brix4.com" style="color:#183475">brix4.com</a> &nbsp;·&nbsp; <a href="mailto:support@brix4.com" style="color:#183475">support@brix4.com</a></p>
</td></tr>
</table>
</td></tr></table>
</body>
</html>
`;

const h = (t) => `<h1 style="margin:0 0 10px;font-size:23px;line-height:1.3;color:#0b1f3f">${t}</h1>`;
const p = (t) => `<p style="margin:0 0 20px">${t}</p>`;
const button = (t) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 22px"><tr><td bgcolor="#183475" style="border-radius:10px"><a href="${url}" style="display:inline-block;padding:14px 28px;${font};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">${t}</a></td></tr></table>`;
const fallback = `<p style="margin:0;font-size:13px;color:#5f6c86">Button not working? Copy this link into your browser:<br><a href="${url}" style="color:#183475;word-break:break-all">${url}</a></p>`;
const code = `<p style="margin:0;font-size:32px;font-weight:700;letter-spacing:6px;color:#0b1f3f">{{ .Token }}</p>`;
const once = "The link works once and expires soon.";
const ignore = "Didn't ask for this? You can ignore this email.";

const emails = {
  "magic-link-or-otp": { subject: "Sign in to Brix4", title: "Sign in to Brix4", text: `Tap the button to sign in. ${once}`, cta: "Sign in", footer: ignore },
  "confirm-sign-up": { subject: "Confirm your email for Brix4", title: "Welcome to Brix4", text: `Confirm your email address to finish signing in. ${once}`, cta: "Confirm my email", footer: ignore },
  "invite-user": { subject: "You're invited to Brix4", title: "You're invited to Brix4", text: `Accept the invite to set up your account. ${once}`, cta: "Accept the invite", footer: "Not expecting this? You can ignore this email." },
  "change-email-address": { subject: "Confirm your new email for Brix4", title: "Confirm your new email", text: `You asked to change your Brix4 email from {{ .Email }} to {{ .NewEmail }}. ${once}`, preview: "Confirm the new email address for your Brix4 account.", cta: "Confirm the change", footer: "Didn't ask for this? Don't tap the button, and write to support@brix4.com." },
  "reset-password": { subject: "Reset your Brix4 password", title: "Reset your password", text: `Tap the button to choose a new password. ${once}`, cta: "Choose a new password", footer: `${ignore} Your password stays the same.` },
  reauthentication: { subject: "Your Brix4 code", title: "Your Brix4 code", text: "Enter this code to confirm it's you:", footer: "Never share this code. Brix4 will not ask you for it." }
};

for (const [name, e] of Object.entries(emails)) {
  const body = [h(e.title), p(e.text), ...(e.cta ? [button(e.cta), fallback] : [code])].join("\n");
  writeFileSync(new URL(`${name}.html`, import.meta.url), `<!-- Subject: ${e.subject} -->\n${frame(body, e.footer, e.preview ?? e.text)}`);
}

import { getSiteUrl } from "@/lib/site-url";

export const LINK_DAYS = 7;

export async function sha256(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function createParentToken() {
  const token = `${crypto.randomUUID()}${crypto.randomUUID()}`;
  return { token, hash: await sha256(token) };
}

export const parentEmailConfigured = () =>
  Boolean(process.env.RESEND_API_KEY && process.env.DATA_EXPORT_FROM_EMAIL);

export async function sendParentEmail(to: string, subject: string, intro: string, token: string) {
  if (!parentEmailConfigured()) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.DATA_EXPORT_FROM_EMAIL,
      to: [to],
      subject,
      text: `${intro}\n${getSiteUrl(`/parent-consent?token=${token}`)}\n\nThe link expires in ${LINK_DAYS} days. If you do not know this person, decline or ignore this email.`,
    }),
  });
  return response.ok;
}

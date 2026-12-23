import { ActionError, defineAction } from "astro:actions";
import { z } from "astro/zod";
import { env } from "cloudflare:workers";
import { Resend } from "resend";
import { ATTRIBUTION_URL_PARAMS, normalizePhone, type AttributionKey } from "../lib/leadForm";
import {
  buildLeadReplyHtml,
  buildLeadReplyHtmlHe,
  buildOwnerNotificationHtml,
  leadReplySubject,
  leadReplySubjectHe,
  type Lead,
} from "../lib/leadEmails";

/*
  LEAD INTAKE — Astro Action called by ContactForm.astro
  (`actions.submitLead(formData)`). Replaces the old /api/leads endpoint.
  Actions run on demand on the Worker even though every page is
  prerendered; Astro serves them under /_actions/submitLead.

  Where a lead goes (owner decision 2026-11-30: the CRM is the only
  source of truth, Supabase is gone):
    1. n8n "Website Intake" webhook (N8N_LEAD_WEBHOOK_URL) — writes the
       lead into the CRM, sends the Telegram alert and the Meta CAPI
       event. Payload contract: `website_lead.v1`, see buildPayload().
    2. Direct Telegram alert — only when n8n did not accept the lead.
    3. Owner email via Resend (to LEAD_OWNER_EMAIL) — always.
  The visitor gets success when AT LEAST ONE leg delivered.

  Env vars (Cloudflare Worker settings, .dev.vars locally — never in
  code): N8N_LEAD_WEBHOOK_URL, N8N_LEAD_WEBHOOK_SECRET (optional, sent as
  X-Webhook-Secret so n8n can reject anything not from this Worker),
  LEAD_OWNER_EMAIL, TURNSTILE_SECRET_KEY, RESEND_API_KEY,
  TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID. Each one missing degrades that
  leg, never the form.
*/

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const PAYLOAD_CONTRACT = "website_lead.v1";

/*
  Input schema — loose on purpose. In `accept: "form"` mode empty inputs
  arrive as null, and Zod's own messages are English-only, so required
  fields and formats are checked in the handler with bilingual messages.
  The schema only caps lengths so nothing oversized reaches n8n.
*/
const text = (max: number) => z.string().max(max).nullish();

const leadInput = z.object({
  name:          text(200),
  phone:         text(40),
  email:         text(320),
  website:       text(500),
  "current-setup": text(500), // systems pages only, folded into message below
  message:       text(5000),
  source:        text(80),
  locale:        z.enum(["en", "he"]).nullish(),
  page_path:     text(500),
  attribution:   text(4000), // JSON string from sessionStorage, parsed below
  meta_event_id: text(255),
  fbc:           text(255),
  fbp:           text(255),
  "cf-turnstile-response": text(4096),
});

type Attribution = Partial<Record<AttributionKey, string>>;

export const server = {
  submitLead: defineAction({
    accept: "form",
    input: leadInput,
    handler: async (input, ctx) => {
      const locale = input.locale ?? "en";
      const source = clean(input.source) ?? "landing";
      /* Bilingual message, picked by the form's locale. */
      const t = (en: string, he: string) => (locale === "he" ? he : en);
      const fail = (message: string): never => {
        throw new ActionError({ code: "BAD_REQUEST", message });
      };
      const isProd = import.meta.env.PROD;

      /* ── Turnstile ──
         Only enforced when both the secret AND the public site key are
         configured — a missing key must degrade to "no bot check", never
         to "no submissions possible" (launch incident, Task 4.1/4.2). */
      const turnstileSecret = env.TURNSTILE_SECRET_KEY;
      const turnstileToken = clean(input["cf-turnstile-response"]);
      const turnstileWidgetConfigured = Boolean(import.meta.env.PUBLIC_TURNSTILE_SITE_KEY);
      if (isProd && !turnstileSecret) {
        console.error("TURNSTILE_SECRET_KEY is missing in production — bot-check is disabled until it's configured.");
      }
      if (isProd && turnstileSecret && turnstileWidgetConfigured && !turnstileToken) {
        fail(t("Please complete the verification challenge.", "יש להשלים את אימות האבטחה."));
      }
      const clientIp = ctx.request.headers.get("cf-connecting-ip") ?? undefined;
      if (turnstileSecret && turnstileToken) {
        const ok = await verifyTurnstile(turnstileToken, turnstileSecret, clientIp);
        if (!ok) fail(t("Verification failed. Please try again.", "האימות נכשל. נסו שוב."));
      }

      /* ── Validation ── */
      const name = clean(input.name) ?? fail(t("Name is required.", "יש להזין שם."));
      const phoneRaw = clean(input.phone) ?? fail(t("Phone is required.", "יש להזין מספר טלפון."));
      const phone = normalizePhone(phoneRaw) ?? fail(t("Please enter a valid phone number.", "יש להזין מספר טלפון תקין."));
      const email = clean(input.email) ?? fail(t("Email is required.", "יש להזין כתובת אימייל."));
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(t("Please enter a valid email.", "יש להזין כתובת אימייל תקינה."));
      const rawMessage = clean(input.message) ?? fail(t("Please tell us what you need.", "ספרו לנו במה אתם צריכים עזרה."));
      /* Systems pages ask "what do you use today?". It travels inside the
         message so it reaches the CRM, Telegram and email without changing
         the website_lead.v1 contract with n8n. */
      const currentSetup = clean(input["current-setup"]);
      const message = currentSetup
        ? `${t("Current setup", "כלים נוכחיים")}: ${currentSetup}\n\n${rawMessage}`
        : rawMessage;

      const lead: Lead = {
        leadId: crypto.randomUUID(),
        submittedAt: new Date().toISOString(),
        locale,
        source,
        name,
        phone,
        phoneRaw,
        email,
        website: clean(input.website),
        message,
      };

      /* ── Leg 1: n8n Website Intake (CRM + Telegram + Meta CAPI) ── */
      let n8nDelivered = false;
      const n8nUrl = env.N8N_LEAD_WEBHOOK_URL;
      if (n8nUrl) {
        const payload = buildPayload(lead, {
          eventId: clean(input.meta_event_id),
          fbc: clean(input.fbc),
          fbp: clean(input.fbp),
          clientIp: clientIp ?? null,
          userAgent: ctx.request.headers.get("user-agent"),
          pageUrl: pageUrl(ctx.url.origin, input.page_path),
        }, parseAttribution(input.attribution));
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (env.N8N_LEAD_WEBHOOK_SECRET) headers["X-Webhook-Secret"] = env.N8N_LEAD_WEBHOOK_SECRET;
        try {
          const res = await fetch(n8nUrl, {
            method: "POST",
            headers,
            body: JSON.stringify(payload),
            /* Hard 5s cap — a slow n8n must never stall the form. */
            signal: AbortSignal.timeout(5000),
          });
          n8nDelivered = res.ok;
          if (!res.ok) console.error("n8n lead webhook returned non-OK status:", res.status);
        } catch (err) {
          console.error("n8n lead webhook error:", errorText(err));
        }
      } else if (isProd) {
        console.error("N8N_LEAD_WEBHOOK_URL is missing in production — leads are NOT reaching the CRM.");
      }

      /* ── Leg 2: direct Telegram, only when n8n did not deliver ── */
      const telegramDelivered = n8nDelivered ? false : await sendTelegramFallback(lead);

      /* ── Leg 3: owner email (always) ──
         The subject flags a lead that is NOT in the CRM so the owner
         re-adds it by hand. Resend reports failures in `error`, it does
         not throw — checked explicitly. */
      const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;
      const ownerEmail = env.LEAD_OWNER_EMAIL;
      let ownerEmailDelivered = false;
      if (resend && ownerEmail) {
        const missing = [!n8nDelivered && "CRM", !n8nDelivered && !telegramDelivered && "Telegram"].filter(Boolean);
        const flag = missing.length ? `[NOT IN ${missing.join(" + ")}] ` : "";
        try {
          const { error } = await resend.emails.send({
            from: "Argo Navis Leads <leads@argo-navis.net>",
            to: ownerEmail,
            subject: `${flag}New lead: ${name} via ${source}`,
            html: buildOwnerNotificationHtml(lead),
          });
          ownerEmailDelivered = !error;
          if (error) console.error("Resend owner notification error:", error.message);
        } catch (err) {
          console.error("Resend owner notification error:", errorText(err));
        }
      } else if (isProd) {
        console.error("RESEND_API_KEY / LEAD_OWNER_EMAIL missing in production — the owner email leg is disabled.");
      }

      if (!n8nDelivered && !telegramDelivered && !ownerEmailDelivered) {
        throw new ActionError({
          code: "INTERNAL_SERVER_ERROR",
          message: t("Could not send your message. Please try again.", "לא הצלחנו לשלוח את ההודעה. נסו שוב."),
        });
      }
      if (!n8nDelivered) {
        console.error(`Lead ${lead.leadId} NOT in CRM — telegram:${telegramDelivered} email:${ownerEmailDelivered}`);
      }

      /* ── Auto-reply to the lead ──
         Sent after the response via waitUntil so the visitor isn't kept
         waiting on Resend; awaited inline if there is no execution
         context. Never affects the result. */
      if (resend) {
        const reply = sendAutoReply(resend, lead);
        const cfContext = (ctx.locals as { cfContext?: { waitUntil(p: Promise<unknown>): void } }).cfContext;
        if (cfContext) cfContext.waitUntil(reply);
        else await reply;
      }

      return { ok: true };
    },
  }),
};

/* ── Payload ── */

interface MetaContext {
  eventId: string | null;
  fbc: string | null;
  fbp: string | null;
  clientIp: string | null;
  userAgent: string | null;
  pageUrl: string | null;
}

/*
  `website_lead.v1` — the contract with the n8n Website Intake workflow.
  Change it only together with that workflow (bump the version).
    lead_id        UUID made here; CRM idempotency key (organizations.source_ref, source 'website')
    phone          digits only, international (972501234567) — CRM person key
    meta.*         Meta CAPI: event_id dedups against the browser Pixel Lead event
    attribution.*  first-touch of the session; keys = ATTRIBUTION_URL_PARAMS + referrer + landing_page
*/
function buildPayload(lead: Lead, meta: MetaContext, attribution: Attribution) {
  return {
    contract: PAYLOAD_CONTRACT,
    lead_id: lead.leadId,
    submitted_at: lead.submittedAt,
    locale: lead.locale,
    form_source: lead.source,
    name: lead.name,
    phone: lead.phone,
    phone_raw: lead.phoneRaw,
    email: lead.email,
    website: lead.website,
    message: lead.message,
    meta: {
      event_id: meta.eventId,
      event_source_url: meta.pageUrl,
      fbc: meta.fbc,
      fbp: meta.fbp,
      client_ip: meta.clientIp,
      user_agent: meta.userAgent,
    },
    attribution,
  };
}

/* Only known keys, strings only, capped — the value comes from the browser. */
function parseAttribution(raw: string | null | undefined): Attribution {
  const out: Attribution = {};
  if (!raw) return out;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return out;
    const keys: AttributionKey[] = [...ATTRIBUTION_URL_PARAMS, "referrer", "landing_page"];
    for (const key of keys) {
      const value = (parsed as Record<string, unknown>)[key];
      if (typeof value === "string" && value.trim()) out[key] = value.trim().slice(0, 500);
    }
  } catch {
    // Malformed attribution never blocks a lead.
  }
  return out;
}

/* Same-origin path only — never trust a full URL from the client. */
function pageUrl(origin: string, path: string | null | undefined): string | null {
  const p = clean(path);
  return p && p.startsWith("/") && !p.startsWith("//") ? `${origin}${p}` : null;
}

/* ── Delivery helpers ── */

async function sendTelegramFallback(lead: Lead): Promise<boolean> {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chatId = env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    if (import.meta.env.PROD) console.error("TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID missing — no direct Telegram alert while n8n is down.");
    return false;
  }
  const lines = [
    "⚠️ New website lead (n8n down, NOT in CRM — add manually)",
    `Name: ${lead.name}`,
    `Phone: ${lead.phone}`,
    `Email: ${lead.email}`,
    ...(lead.website ? [`Website: ${lead.website}`] : []),
    `Source: ${lead.source}`,
    "",
    lead.message,
  ];
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      /* Plain text (no parse_mode) — lead content can't break the formatting. */
      body: JSON.stringify({ chat_id: chatId, text: lines.join("\n").slice(0, 4000) }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error("Telegram direct alert returned non-OK status:", res.status);
    return res.ok;
  } catch (err) {
    console.error("Telegram direct alert error:", errorText(err));
    return false;
  }
}

async function sendAutoReply(resend: Resend, lead: Lead): Promise<void> {
  const hebrew = lead.locale === "he";
  try {
    const { error } = await resend.emails.send({
      from: "Argo Navis <hello@argo-navis.net>",
      to: lead.email,
      subject: hebrew ? leadReplySubjectHe(lead.source) : leadReplySubject(lead.source),
      html: hebrew ? buildLeadReplyHtmlHe(lead) : buildLeadReplyHtml(lead),
    });
    if (error) console.error("Resend auto-reply error:", error.message);
  } catch (err) {
    console.error("Resend auto-reply error:", errorText(err));
  }
}

async function verifyTurnstile(token: string, secret: string, remoteIp?: string): Promise<boolean> {
  try {
    const form = new FormData();
    form.append("secret", secret);
    form.append("response", token);
    if (remoteIp) form.append("remoteip", remoteIp);
    const res = await fetch(TURNSTILE_VERIFY_URL, { method: "POST", body: form });
    if (!res.ok) return false;
    const json = (await res.json()) as { success?: boolean };
    return Boolean(json.success);
  } catch {
    return false;
  }
}

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

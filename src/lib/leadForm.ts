import type { SiteLocale } from "./locale";

/*
  LEAD FORM — shared copy + helpers for ContactForm.astro (client) and
  src/actions/index.ts (server). One place for the phone field's copy,
  the client-side error strings, phone normalization and the
  attribution keys, so the form and the server never drift apart.
*/

export interface LeadFormCopy {
  /** Label of the built-in phone field (always required). */
  phoneLabel: string;
  /** Placeholder of the phone field. */
  phonePlaceholder: string;
  /** Shown when the request itself fails (offline, timeout). */
  networkError: string;
  /** Shown when the server fails without a readable message. */
  genericError: string;
}

export const leadFormCopy: Record<SiteLocale, LeadFormCopy> = {
  en: {
    phoneLabel:       "Phone",
    phonePlaceholder: "Mobile number (WhatsApp works too)",
    networkError:     "Network error, please try again.",
    genericError:     "Something went wrong. Please try again.",
  },
  he: {
    phoneLabel:       "טלפון",
    phonePlaceholder: "מספר נייד (עדיף עם ווטסאפ)",
    networkError:     "בעיית רשת, נסו שוב.",
    genericError:     "משהו השתבש. נסו שוב.",
  },
};

/*
  PHONE NORMALIZATION — the CRM keys people by phone in international
  digits-only form (972501234567), the same shape n8n's Meta Lead Intake
  produces. Accepts what people actually type: 050-123-4567,
  +972 50 123 4567, 00972..., 501234567. Returns null when the result
  can't be a real phone number (under 10 or over 15 digits).
*/
export function normalizePhone(raw: string): string | null {
  const trimmed = raw.trim();
  let digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;

  if (trimmed.startsWith("+")) {
    // already international
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    digits = `972${digits.slice(1)}`;
  } else if (digits.length === 9 && digits.startsWith("5")) {
    digits = `972${digits}`; // Israeli mobile typed without the leading 0
  }

  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

/*
  ATTRIBUTION — first-touch marketing data, captured once per browser
  session by AttributionCapture.astro and sent with the form. Keys here
  are the contract with the n8n Website Intake workflow
  (payload.attribution.*). Add a key here and both sides pick it up.
*/
export const ATTRIBUTION_STORAGE_KEY = "lead_attribution";

export const ATTRIBUTION_URL_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
] as const;

export type AttributionKey = (typeof ATTRIBUTION_URL_PARAMS)[number] | "referrer" | "landing_page";

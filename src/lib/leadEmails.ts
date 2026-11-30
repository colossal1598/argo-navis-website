/*
  LEAD EMAILS — HTML for the two Resend emails sent by the submitLead
  Action (src/actions/index.ts): the auto-reply to the lead (EN / HE)
  and the owner notification. Subjects and the "your enquiry about …"
  label are keyed by the form's `source` tag; add a line here when a new
  page gets its own source tag. Every lead value is HTML-escaped.
*/

export interface Lead {
  leadId: string;
  submittedAt: string;
  locale: "en" | "he";
  source: string;
  name: string;
  /** International digits only, e.g. 972501234567 (CRM key). */
  phone: string;
  /** Exactly what the visitor typed. */
  phoneRaw: string;
  email: string;
  website: string | null;
  message: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* Websites typed without a scheme ("mysite.com") still get a working link. */
function websiteLink(website: string): string {
  const href = /^https?:\/\//i.test(website) ? website : `https://${website}`;
  return `<a href="${escapeHtml(href)}" style="color:#4f8ef7;">${escapeHtml(website)}</a>`;
}

/* ── English auto-reply ── */

export function leadReplySubject(source: string): string {
  const subjects: Record<string, string> = {
    landing:     "Your diagnostic conversation is with us — Argo Navis",
    websites:    "Your website brief is with us — Argo Navis",
    automations: "Your automation enquiry is with us — Argo Navis",
    systems:     "Your system brief is with us — Argo Navis",
    "ai-agents": "Your AI enquiry is with us — Argo Navis",
    "lp-spreadsheets":           "Your spreadsheet diagnostic is with us — Argo Navis",
    "systems-fuel-distribution": "Your diagnostic conversation is with us — Argo Navis",
    "lp-ai-agents":              "Your AI diagnostic is with us — Argo Navis",
    "lp-connected-systems":      "Your systems diagnostic is with us — Argo Navis",
    "lp-missed-calls":           "Your missed-calls diagnostic is with us — Argo Navis",
    "automations-travel-agency": "Your diagnostic conversation is with us — Argo Navis",
    "systems-marketing-agency":  "Your diagnostic conversation is with us — Argo Navis",
    "automations-reception":     "Your diagnostic conversation is with us — Argo Navis",
  };
  return subjects[source] ?? "We got your message — Argo Navis";
}

function sourceLabel(source: string): string {
  const labels: Record<string, string> = {
    landing:     "bringing order to your business",
    websites:    "a new website",
    automations: "business automation",
    systems:     "a new system",
    "ai-agents": "an AI tool",
    "lp-spreadsheets":           "moving off your spreadsheets",
    "systems-fuel-distribution": "a custom system for your business",
    "lp-ai-agents":              "figuring out if AI helps your business",
    "lp-connected-systems":      "connecting your systems",
    "lp-missed-calls":           "not missing another call",
    "automations-travel-agency": "a custom system for your business",
    "systems-marketing-agency":  "a custom system for your business",
    "automations-reception":     "a custom system for your business",
  };
  return labels[source] ?? "something great";
}

export function buildLeadReplyHtml(lead: Lead): string {
  const websiteNote = lead.website
    ? `<p style="margin:0 0 12px;">We'll take a look at ${websiteLink(lead.website)} before we get back to you.</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px;">
    <tr><td align="center">
      <table width="100%" style="max-width:560px;background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.08);">

        <!-- Header -->
        <tr>
          <td style="background:#0f172a;padding:28px 32px;">
            <p style="margin:0;font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">Argo Navis</p>
            <p style="margin:4px 0 0;font-size:13px;color:#94a3b8;">Navigation for modern business</p>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:32px 32px 24px;">
            <p style="margin:0 0 20px;font-size:16px;color:#1e293b;">Hi <strong>${escapeHtml(lead.name)}</strong>,</p>
            <p style="margin:0 0 20px;font-size:15px;color:#334155;line-height:1.6;">
              Thanks for reaching out. We've received your enquiry about <strong>${sourceLabel(lead.source)}</strong> and we're on it.
            </p>

            <!-- Message echo -->
            <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
              <tr>
                <td style="border-left:3px solid #e2e8f0;padding:12px 16px;background:#f8fafc;border-radius:0 4px 4px 0;">
                  <p style="margin:0 0 6px;font-size:11px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;">Your message</p>
                  <p style="margin:0;font-size:14px;color:#475569;line-height:1.6;white-space:pre-wrap;">${escapeHtml(lead.message)}</p>
                </td>
              </tr>
            </table>

            ${websiteNote}
            <p style="margin:0 0 12px;font-size:14px;color:#475569;">We'll call or WhatsApp you at <strong>${escapeHtml(lead.phoneRaw)}</strong>.</p>
            <p style="margin:0 0 28px;font-size:14px;color:#475569;">Expect to hear from us within <strong>24 hours</strong> on business days.</p>

            <hr style="border:none;border-top:1px solid #e2e8f0;margin:0 0 24px;">

            <p style="margin:0;font-size:14px;color:#64748b;line-height:1.6;">
              – The Argo Navis team<br>
              <a href="mailto:hello@argo-navis.net" style="color:#4f8ef7;text-decoration:none;">hello@argo-navis.net</a>
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="padding:16px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;">
            <p style="margin:0;font-size:11px;color:#94a3b8;text-align:center;">
              You're receiving this because you submitted a form at
              <a href="https://argo-navis.net" style="color:#94a3b8;">argo-navis.net</a>
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/* ── Owner notification ── */

export function buildOwnerNotificationHtml(lead: Lead): string {
  const row = (label: string, value: string) =>
    `<tr>
      <td style="padding:8px 12px;font-size:13px;color:#64748b;white-space:nowrap;vertical-align:top;">${label}</td>
      <td style="padding:8px 12px;font-size:13px;color:#1e293b;">${value}</td>
    </tr>`;
  const email = escapeHtml(lead.email);

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table width="100%" style="max-width:560px;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0;">
    <tr><td style="background:#0f172a;padding:20px 24px;">
      <p style="margin:0;font-size:15px;font-weight:700;color:#ffffff;">New Lead — Argo Navis</p>
    </td></tr>
    <tr><td style="padding:0;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        ${row("Name", escapeHtml(lead.name))}
        ${row("Phone", `<a href="tel:+${lead.phone}" style="color:#4f8ef7;">+${lead.phone}</a> (${escapeHtml(lead.phoneRaw)})`)}
        ${row("Email", `<a href="mailto:${email}" style="color:#4f8ef7;">${email}</a>`)}
        ${row("Website", lead.website ? websiteLink(lead.website) : "—")}
        ${row("Source", escapeHtml(lead.source))}
        ${row("Lead ID", lead.leadId)}
        ${row("Time (UTC)", new Date(lead.submittedAt).toUTCString())}
        ${row("Message", `<span style="white-space:pre-wrap;">${escapeHtml(lead.message)}</span>`)}
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/* ── Hebrew auto-reply ── */

export function leadReplySubjectHe(source: string): string {
  const subjects: Record<string, string> = {
    "landing-he":     "קיבלנו את הפנייה שלך לשיחת אבחון — Argo Navis",
    "websites-he":    "קיבלנו את הבריף שלך לאתר — Argo Navis",
    "automations-he": "קיבלנו את הפנייה שלך לאוטומציה — Argo Navis",
    "systems-he":     "קיבלנו את הבריף שלך למערכת — Argo Navis",
    "ai-agents-he":   "קיבלנו את הפנייה שלך ל-AI — Argo Navis",
    "lp-spreadsheets-he":           "קיבלנו את הפנייה שלך על הגיליונות — Argo Navis",
    "systems-fuel-distribution-he": "קיבלנו את הפנייה שלך לשיחת אבחון — Argo Navis",
    "lp-ai-agents-he":              "קיבלנו את הפנייה שלך בנושא AI — Argo Navis",
    "lp-connected-systems-he":      "קיבלנו את הפנייה שלך לחיבור המערכות — Argo Navis",
    "lp-missed-calls-he":           "קיבלנו את הפנייה שלך על שיחות שהוחמצו — Argo Navis",
    "automations-travel-agency-he": "קיבלנו את הפנייה שלך לשיחת אבחון — Argo Navis",
    "systems-marketing-agency-he":  "קיבלנו את הפנייה שלך לשיחת אבחון — Argo Navis",
    "automations-reception-he":     "קיבלנו את הפנייה שלך לשיחת אבחון — Argo Navis",
    "lp-order-he":                  "קיבלנו את הפנייה שלך — Argo Navis",
    "lp-tried-before-he":           "קיבלנו את הפנייה שלך — Argo Navis",
    "lp-stop-the-leaks-he":         "קיבלנו את הפנייה שלך — Argo Navis",
    "lp-runs-itself-he":            "קיבלנו את הפנייה שלך — Argo Navis",
  };
  return subjects[source] ?? "קיבלנו את ההודעה שלך — Argo Navis";
}

function sourceLabelHe(source: string): string {
  const labels: Record<string, string> = {
    "landing-he":     "שיחת אבחון לעסק שלך",
    "websites-he":    "אתר חדש",
    "automations-he": "אוטומציה עסקית",
    "systems-he":     "מערכת חדשה",
    "ai-agents-he":   "כלי AI",
    "lp-spreadsheets-he":           "לצאת מהגיליונות האלקטרוניים",
    "systems-fuel-distribution-he": "מערכת מותאמת אישית לעסק שלך",
    "lp-ai-agents-he":              "האם AI מתאים לעסק שלך",
    "lp-connected-systems-he":      "לחבר בין המערכות שלך",
    "lp-missed-calls-he":           "לא לפספס עוד שיחה",
    "automations-travel-agency-he": "מערכת מותאמת אישית לעסק שלך",
    "systems-marketing-agency-he":  "מערכת מותאמת אישית לעסק שלך",
    "automations-reception-he":     "מערכת מותאמת אישית לעסק שלך",
    "lp-order-he":                  "לעשות סדר בעסק",
    "lp-tried-before-he":           "מערכת שמתאימה לעסק שלך",
    "lp-stop-the-leaks-he":         "לסגור את הסדקים בעסק",
    "lp-runs-itself-he":            "אוטומציה לעסק שלך",
  };
  return labels[source] ?? "משהו מעולה";
}

export function buildLeadReplyHtmlHe(lead: Lead): string {
  const websiteNote = lead.website
    ? `<p style="margin:0 0 12px;">נסתכל על האתר שלכם ${websiteLink(lead.website)} לפני שנחזור אליכם.</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;direction:rtl;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px;">
    <tr><td align="center">
      <table width="100%" style="max-width:560px;background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.08);">

        <!-- Header -->
        <tr>
          <td style="background:#0f172a;padding:28px 32px;text-align:right;">
            <p style="margin:0;font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">Argo Navis</p>
            <p style="margin:4px 0 0;font-size:13px;color:#94a3b8;">ניווט לעסק המודרני</p>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:32px 32px 24px;text-align:right;">
            <p style="margin:0 0 20px;font-size:16px;color:#1e293b;">שלום <strong>${escapeHtml(lead.name)}</strong>,</p>
            <p style="margin:0 0 20px;font-size:15px;color:#334155;line-height:1.6;">
              תודה שפנית. קיבלנו את הפנייה שלך בנושא <strong>${sourceLabelHe(lead.source)}</strong> ואנחנו על זה.
            </p>

            <!-- Message echo -->
            <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
              <tr>
                <td style="border-right:3px solid #e2e8f0;padding:12px 16px;background:#f8fafc;border-radius:4px 0 0 4px;">
                  <p style="margin:0 0 6px;font-size:11px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;">ההודעה שלך</p>
                  <p style="margin:0;font-size:14px;color:#475569;line-height:1.6;white-space:pre-wrap;">${escapeHtml(lead.message)}</p>
                </td>
              </tr>
            </table>

            ${websiteNote}
            <p style="margin:0 0 12px;font-size:14px;color:#475569;">ניצור איתכם קשר בטלפון או בווטסאפ למספר <strong dir="ltr">${escapeHtml(lead.phoneRaw)}</strong>.</p>
            <p style="margin:0 0 28px;font-size:14px;color:#475569;">נחזור אליכם תוך <strong>24 שעות</strong> בימי עסקים.</p>

            <hr style="border:none;border-top:1px solid #e2e8f0;margin:0 0 24px;">

            <p style="margin:0;font-size:14px;color:#64748b;line-height:1.6;">
              – צוות Argo Navis<br>
              <a href="mailto:hello@argo-navis.net" style="color:#4f8ef7;text-decoration:none;">hello@argo-navis.net</a>
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="padding:16px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;">
            <p style="margin:0;font-size:11px;color:#94a3b8;text-align:center;">
              קיבלת מייל זה כי שלחת טופס באתר
              <a href="https://argo-navis.net" style="color:#94a3b8;">argo-navis.net</a>
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

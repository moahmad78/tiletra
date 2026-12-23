/**
 * Bulk SMS through MSG91's Flow API (https://docs.msg91.com/sms/send-sms).
 * In India every SMS text must be approved on DLT first, so only the templates listed in
 * SMS_TEMPLATES can be sent: [{"id":"<MSG91 template id>","name":"Offer","body":"Hi ##VAR1##, ..."}]
 */
export type SmsTemplate = { id: string; name: string; body: string; params: string[] };

export function smsTemplates(): SmsTemplate[] {
  try {
    const list = JSON.parse(process.env.SMS_TEMPLATES || "[]");
    return (Array.isArray(list) ? list : []).flatMap((t: any) =>
      t?.id && t?.name && t?.body
        ? [{ id: String(t.id), name: String(t.name), body: String(t.body), params: [...new Set([...String(t.body).matchAll(/##(\w+)##/g)].map((m) => m[1]))] }]
        : []
    );
  } catch {
    return [];
  }
}

export const smsConfigured = () => Boolean(process.env.MSG91_AUTH_KEY?.trim() && smsTemplates().length);

export const fillSms = (t: SmsTemplate, values: string[]) => t.body.replace(/##(\w+)##/g, (_, k) => values[t.params.indexOf(k)] ?? "");

export async function sendSms(phone: string, t: SmsTemplate, values: string[]): Promise<{ success: boolean; error?: string }> {
  const res = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST",
    headers: { accept: "application/json", authkey: process.env.MSG91_AUTH_KEY!.trim(), "content-type": "application/json" },
    body: JSON.stringify({ template_id: t.id, short_url: "0", recipients: [{ mobiles: phone, ...Object.fromEntries(t.params.map((p, i) => [p, values[i]])) }] }),
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => null);
  return res.ok && json?.type === "success" ? { success: true } : { success: false, error: String(json?.message || `SMS provider error ${res.status}`) };
}

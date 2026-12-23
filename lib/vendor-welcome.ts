/** Tells a vendor that their shop is open: WhatsApp and email. Never throws. */
export async function sendVendorWelcome(v: { businessName: string; phone: string; email: string; password?: string }) {
  const { sendVendorWelcomeWhatsApp } = await import("@/lib/autobot/whatsapp");
  const wa = await sendVendorWelcomeWhatsApp({ phone: v.phone, businessName: v.businessName, username: v.email, password: v.password });
  let emailSent = false;
  if (v.email?.includes("@")) {
    try {
      const { renderVendorWelcomeEmailHtml } = await import("@/lib/email-templates");
      const { deliverEmail } = await import("@/lib/mail");
      const { subject, html } = renderVendorWelcomeEmailHtml({ businessName: v.businessName, username: v.email, password: v.password });
      emailSent = Boolean((await deliverEmail({ to: v.email, subject, html }))?.success);
    } catch (e) {
      console.warn("[vendor welcome] Email failed:", e);
    }
  }
  return { whatsappSent: wa.success, whatsappError: wa.error, emailSent };
}

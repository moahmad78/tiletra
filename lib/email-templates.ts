/**
 * IntriHub Universal Responsive Email Templates
 * Pixel-perfect HTML templates with cross-client support (Gmail, Apple Mail, Outlook, Yahoo).
 */

export interface OtpEmailOptions {
  otp: string;
  purpose?: string;
  minutes?: number;
  language?: string;
  expiresAtMs?: number;
}

export function renderOtpEmailHtml({
  otp,
  purpose = "login",
  minutes = 5,
  language = "en",
  expiresAtMs,
}: OtpEmailOptions): string {
  const resolvedExpiresAt = expiresAtMs || Date.now() + minutes * 60 * 1000;
  const digits = (otp || "000000").replace(/\D/g, "").slice(0, 6).split("");
  // Ensure we have 6 boxes
  while (digits.length < 6) {
    digits.push("•");
  }

  const isHindi = language === "hi";
  const isKannada = language === "kn";

  const titlePre = isHindi ? "आपका लॉगिन" : isKannada ? "ನಿಮ್ಮ ಲಾಗಿನ್" : "Your Login";
  const titleHighlight = isHindi ? "सत्यापन" : isKannada ? "ಪರಿಶೀಲನಾ" : "Verification";
  const titlePost = isHindi ? "कोड" : isKannada ? "ಕೋಡ್" : "Code";

  const subtitle = isHindi
    ? "अपने Intrihub खाते में सुरक्षित रूप से साइन इन करने के लिए नीचे दिए गए 6-अंकों के कोड का उपयोग करें।"
    : isKannada
    ? "ನಿಮ್ಮ Intrihub ಖಾತೆಗೆ ಸುರಕ್ಷಿತವಾಗಿ ಸೈನ್ ಇನ್ ಮಾಡಲು ಕೆಳಗಿನ 6-ಅಂಕಿಯ ಕೋಡ್ ಬಳಸಿ."
    : "Use the 6-digit code below to securely sign into your Intrihub account.";

  const expirePrefix = isHindi
    ? "यह कोड समाप्त होगा:"
    : isKannada
    ? "ಈ ಕೋಡ್ ಮುಕ್ತಾಯಗೊಳ್ಳುವ ಸಮಯ:"
    : "This code will expire in";

  const securityWarn = isHindi
    ? "सुरक्षा के लिए, यह कोड कभी किसी के साथ साझा न करें।"
    : isKannada
    ? "ಭದ್ರತೆಗಾಗಿ, ಈ ಕೋಡ್ ಅನ್ನು ಯಾರೊಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳಬೇಡಿ."
    : "For your security, never share this code with anyone.";

  const badge1 = isHindi ? "खाता सुरक्षित<br />रखें" : isKannada ? "ಖಾತೆ ಸುರಕ್ಷಿತವಾಗಿರಿಸಿ" : "Keep your<br />account safe";
  const badge2 = isHindi ? "कोड साझा<br />ना करें" : isKannada ? "ಕೋಡ್ ಹಂಚಿಕೊಳ್ಳಬೇಡಿ" : "Do not share<br />this code";
  const badge3 = isHindi ? "सिर्फ आपके<br />उपयोग के लिए" : isKannada ? "ನಿಮ್ಮ ಬಳಕೆಗೆ ಮಾತ್ರ" : "This code is<br />for your use only";

  const footerOfficial = isHindi
    ? "IntriHub Pvt Ltd की एकमात्र आधिकारिक वेबसाइट <a href=\"https://www.intrihub.com\" target=\"_blank\" style=\"color: #38BDF8; font-weight: 700; text-decoration: none;\">www.intrihub.com</a> है। हम किसी अन्य मिलती-जुलती वेबसाइट से संबद्ध नहीं हैं।"
    : isKannada
    ? "IntriHub Pvt Ltd ನ ಏಕೈಕ ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್ <a href=\"https://www.intrihub.com\" target=\"_blank\" style=\"color: #38BDF8; font-weight: 700; text-decoration: none;\">www.intrihub.com</a>. ನಾವು ಬೇರೆ ಯಾವುದೇ ವೆಬ್‌ಸೈಟ್‌ನೊಂದಿಗೆ ಸಂಯೋಜಿತವಾಗಿಲ್ಲ."
    : "IntriHub Pvt Ltd&apos;s only official website is <a href=\"https://www.intrihub.com\" target=\"_blank\" style=\"color: #38BDF8; font-weight: 700; text-decoration: none;\">www.intrihub.com</a>.<br />We are not affiliated with any other website using a similar name.";

  const footerIgnore = isHindi
    ? "यदि आपने इस सत्यापन कोड का अनुरोध नहीं किया है, तो आप इस ईमेल को सुरक्षित रूप से अनदेखा कर सकते हैं।"
    : isKannada
    ? "ನೀವು ಈ ಪರಿಶೀಲನಾ ಕೋಡ್ ಅನ್ನು ವಿನಂತಿಸದಿದ್ದರೆ, ಈ ಇಮೇಲ್ ಅನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ನಿರ್ಲಕ್ಷಿಸಬಹುದು."
    : "If you did not request this verification code, you can safely ignore this email.";

  return `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="format-detection" content="telephone=no" />
  <title>Your IntriHub Verification Code: ${otp}</title>
  <style type="text/css">
    /* Force mobile clients to respect viewport */
    body, table, td, p, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; }
    @media only screen and (max-width: 480px) {
      .otp-digit { width: 36px !important; height: 52px !important; line-height: 52px !important; font-size: 26px !important; border-radius: 10px !important; }
      .otp-cell { padding: 0 2px !important; }
      .card-body { padding: 24px 16px 20px 16px !important; }
      .badge-icon { width: 36px !important; height: 36px !important; border-radius: 18px !important; line-height: 36px !important; font-size: 16px !important; }
      .footer-cell { padding: 18px 16px 16px 16px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F1F5F9; -webkit-font-smoothing: antialiased; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #F1F5F9; padding: 24px 8px;">
    <tr>
      <td align="center">
        <!-- Main Card Container -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 480px; width: 100%; background-color: #FFFFFF; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(5, 42, 81, 0.12); border: 1px solid #E2E8F0;">
          
          <!-- 1. Hero Navy Header with 3D Visual Graphic Banner (Updated with New Logo) -->
          <tr>
            <td align="center" style="background-color: #08294D; padding: 0; line-height: 0; border-top-left-radius: 20px; border-top-right-radius: 20px; overflow: hidden;">
              <img
                src="https://www.intrihub.com/images/email/otp-hero-banner.jpg?v=4"
                alt="IntriHub Pvt Ltd - Your Login Verification Code: Use the 6-digit code below to securely sign into your Intrihub account."
                width="480"
                style="display: block; width: 100%; max-width: 480px; height: auto; border: 0; outline: none; text-decoration: none; border-top-left-radius: 20px; border-top-right-radius: 20px; background-color: #08294D; color: #FFFFFF; font-size: 15px; font-weight: bold; text-align: center; line-height: 1.4;"
              />
            </td>
          </tr>

          <!-- 2. White Card Content Section -->
          <tr>
            <td class="card-body" style="padding: 28px 20px 24px 20px; background-color: #FFFFFF;">
              
              <!-- 6 Discrete OTP Digit Boxes -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin: 0 auto 26px auto; width: auto;">
                <tr>
                  ${digits
                    .map(
                      (d) => `
                    <td align="center" class="otp-cell" style="padding: 0 3px;">
                      <div class="otp-digit" style="background-color: #EBF4FC; border: 1.5px solid #D0E5F7; border-radius: 12px; width: 42px; height: 58px; line-height: 58px; text-align: center; font-size: 30px; font-weight: 800; color: #052A51; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; box-shadow: 0 2px 5px rgba(5,42,81,0.06);">
                        ${d}
                      </div>
                    </td>
                  `
                    )
                    .join("")}
                </tr>
              </table>

              <!-- Alert Expiration Banner -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #F0F7FF; border: 1px solid #BAE6FD; border-radius: 14px; margin-bottom: 26px;">
                <tr>
                  <td style="padding: 14px 0 14px 16px; vertical-align: middle; width: 42px;">
                    <div style="width: 36px; height: 36px; border-radius: 18px; background-color: #0284C7; text-align: center; line-height: 36px; color: #FFFFFF; font-size: 18px;">
                      ⏱
                    </div>
                  </td>
                  <td style="padding: 14px 16px 14px 12px; vertical-align: middle;">
                    <div style="font-size: 13px; font-weight: 600; color: #0369A1; line-height: 1.5;">
                      ${expirePrefix}
                      <img
                        src="https://www.intrihub.com/api/otp-timer?expiresAt=${resolvedExpiresAt}"
                        alt="${minutes} minutes"
                        width="132"
                        height="22"
                        style="display: inline-block; vertical-align: middle; border: 0; margin-left: 4px;"
                      />
                    </div>
                    <div style="font-size: 12px; color: #0C4A6E; line-height: 1.4; margin-top: 4px;">
                      ${securityWarn}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- 3 Security Badges Row -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 8px;">
                <tr>
                  <!-- Badge 1: Keep safe -->
                  <td align="center" style="width: 33.33%; padding: 8px 4px; border-right: 1px solid #E2E8F0; vertical-align: top;">
                    <div class="badge-icon" style="width: 40px; height: 40px; border-radius: 20px; background-color: #E0F2FE; color: #0284C7; font-size: 18px; line-height: 40px; text-align: center; margin: 0 auto 8px auto;">
                      🔒
                    </div>
                    <div style="font-size: 11px; font-weight: 700; color: #1E293B; line-height: 1.35;">
                      ${badge1}
                    </div>
                  </td>

                  <!-- Badge 2: Do not share -->
                  <td align="center" style="width: 33.33%; padding: 8px 4px; border-right: 1px solid #E2E8F0; vertical-align: top;">
                    <div class="badge-icon" style="width: 40px; height: 40px; border-radius: 20px; background-color: #E0F2FE; color: #0284C7; font-size: 18px; line-height: 40px; text-align: center; margin: 0 auto 8px auto;">
                      👁️
                    </div>
                    <div style="font-size: 11px; font-weight: 700; color: #1E293B; line-height: 1.35;">
                      ${badge2}
                    </div>
                  </td>

                  <!-- Badge 3: For your use only -->
                  <td align="center" style="width: 33.33%; padding: 8px 4px; vertical-align: top;">
                    <div class="badge-icon" style="width: 40px; height: 40px; border-radius: 20px; background-color: #E0F2FE; color: #0284C7; font-size: 18px; line-height: 40px; text-align: center; margin: 0 auto 8px auto;">
                      🛡️
                    </div>
                    <div style="font-size: 11px; font-weight: 700; color: #1E293B; line-height: 1.35;">
                      ${badge3}
                    </div>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- 3. Bottom Dark Navy Footer -->
          <tr>
            <td class="footer-cell" style="background-color: #05203C; padding: 22px 20px 18px 20px; text-align: center;">
              <p style="margin: 0 0 10px 0; font-size: 12px; line-height: 1.5; color: #94A3B8;">
                ${footerOfficial}
              </p>
              <div style="border-top: 1px solid rgba(255, 255, 255, 0.12); margin: 12px auto; width: 85%;"></div>
              <p style="margin: 0; font-size: 11px; line-height: 1.4; color: #64748B;">
                ${footerIgnore}
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

export type OrderEmailStage = "CONFIRMED" | "DISPATCHED" | "DELIVERED" | "CANCELLED";

export interface OrderStatusEmailOptions {
  orderId: string;
  stage: OrderEmailStage;
  customerName?: string | null;
  total?: number | null;
  courierName?: string | null;
  trackingNumber?: string | null;
  estimatedDelivery?: string | null;
  items?: Array<{ productName: string; boxQuantity?: number; totalPrice?: number }>;
}

const ORDER_STAGE_CONFIG: Record<
  OrderEmailStage,
  {
    badge: string;
    badgeBg: string;
    badgeColor: string;
    title: string;
    subtitle: string;
    ctaLabel: string;
    ctaColor: string;
    stepIndex: number;
  }
> = {
  CONFIRMED: {
    badge: "ORDER CONFIRMED",
    badgeBg: "#DCFCE7",
    badgeColor: "#15803D",
    title: "Your Order is Confirmed!",
    subtitle:
      "Thank you for ordering with IntriHub. Your store partner has accepted your order and started preparing your materials.",
    ctaLabel: "View Order Status",
    ctaColor: "#052A51",
    stepIndex: 2,
  },
  DISPATCHED: {
    badge: "OUT FOR DELIVERY",
    badgeBg: "#FFEDD5",
    badgeColor: "#C2410C",
    title: "Your Order is On the Way!",
    subtitle:
      "Your materials have been dispatched and are currently in transit to your delivery site.",
    ctaLabel: "Track Order Live",
    ctaColor: "#EA580C",
    stepIndex: 3,
  },
  DELIVERED: {
    badge: "ORDER DELIVERED",
    badgeBg: "#DBEAFE",
    badgeColor: "#1D4ED8",
    title: "Order Delivered Successfully!",
    subtitle:
      "Your IntriHub order has been safely delivered. Thank you for building with us!",
    ctaLabel: "View Order & Invoice",
    ctaColor: "#16A34A",
    stepIndex: 4,
  },
  CANCELLED: {
    badge: "ORDER CANCELLED",
    badgeBg: "#FEE2E2",
    badgeColor: "#B91C1C",
    title: "Your Order Has Been Cancelled",
    subtitle:
      "Your IntriHub order has been cancelled. If you paid online, the refund goes back to your original payment method. Contact support if you have any questions.",
    ctaLabel: "View Order Details",
    ctaColor: "#052A51",
    stepIndex: 1,
  },
};

export function renderOrderStatusEmailHtml(opts: OrderStatusEmailOptions): {
  subject: string;
  html: string;
} {
  const cfg = ORDER_STAGE_CONFIG[opts.stage];
  const customer = (opts.customerName || "Valued Customer").trim();
  const trackUrl = `https://www.intrihub.com/open-app/order/${encodeURIComponent(opts.orderId)}?orderId=${encodeURIComponent(opts.orderId)}`;
  const totalStr =
    typeof opts.total === "number" && opts.total > 0
      ? `₹${opts.total.toLocaleString("en-IN")}`
      : null;

  const subjectMap: Record<OrderEmailStage, string> = {
    CONFIRMED: `Order #${opts.orderId} Confirmed — IntriHub Pvt Ltd`,
    DISPATCHED: `Out for Delivery: Track Order #${opts.orderId} — IntriHub Pvt Ltd`,
    DELIVERED: `Order #${opts.orderId} Delivered — IntriHub Pvt Ltd`,
    CANCELLED: `Order #${opts.orderId} Cancelled — IntriHub Pvt Ltd`,
  };

  const steps = ["Placed", "Confirmed", "Dispatched", "Delivered"];
  const stepperHtml = steps
    .map((label, idx) => {
      const stepNum = idx + 1;
      const done = stepNum <= cfg.stepIndex;
      const dotBg = done ? "#052A51" : "#E2E8F0";
      const dotColor = done ? "#FFFFFF" : "#64748B";
      const textColor = done ? "#052A51" : "#94A3B8";
      return `
        <td align="center" style="width:25%;vertical-align:top;padding:4px;">
          <div style="width:26px;height:26px;line-height:26px;border-radius:13px;background:${dotBg};color:${dotColor};font-size:12px;font-weight:800;margin:0 auto 4px auto;">${done ? "✓" : stepNum}</div>
          <div style="font-size:11px;font-weight:700;color:${textColor};">${label}</div>
        </td>
      `;
    })
    .join("");

  const trackingBlock =
    opts.stage === "DISPATCHED" && (opts.courierName || opts.trackingNumber)
      ? `
        <div style="margin-top:14px;padding:12px 14px;background:#FFF7ED;border:1px solid #FED7AA;border-radius:10px;text-align:left;">
          <div style="font-size:11px;font-weight:800;color:#C2410C;text-transform:uppercase;letter-spacing:0.4px;margin-bottom:4px;">Live Dispatch & Tracking</div>
          ${opts.courierName ? `<div style="font-size:13px;color:#1E293B;margin-bottom:2px;"><strong>Carrier:</strong> ${opts.courierName}</div>` : ""}
          ${opts.trackingNumber ? `<div style="font-size:13px;color:#1E293B;"><strong>LR / Tracking ID:</strong> <span style="font-family:monospace;font-weight:800;color:#052A51;">${opts.trackingNumber}</span></div>` : ""}
        </div>
      `
      : "";

  const itemsHtml =
    opts.items && opts.items.length > 0
      ? `
        <div style="margin-top:14px;border-top:1px solid #E2E8F0;padding-top:10px;">
          <div style="font-size:11px;font-weight:800;color:#64748B;text-transform:uppercase;margin-bottom:6px;">Items in this Order</div>
          ${opts.items
            .slice(0, 5)
            .map(
              (item) => `
                <div style="font-size:13px;color:#1E293B;padding:3px 0;">
                  • <strong>${item.productName}</strong>${item.boxQuantity ? ` × ${item.boxQuantity}` : ""}${typeof item.totalPrice === "number" ? ` — ₹${item.totalPrice.toLocaleString("en-IN")}` : ""}
                </div>
              `
            )
            .join("")}
        </div>
      `
      : "";

  const deliveredStamp =
    opts.stage === "DELIVERED"
      ? `
        <div style="margin-top:16px;padding:10px;border:1px dashed #CBD5E1;border-radius:10px;background:#F8FAFC;text-align:center;">
          <img src="https://www.intrihub.com/logo/intrihub-signature.png" alt="IntriHub Verified" style="height:34px;width:auto;display:block;margin:0 auto 4px auto;" />
          <div style="font-size:11px;font-weight:700;color:#16A34A;">✔ Verified Delivery • Authorized Signatory</div>
        </div>
      `
      : "";

  const orderBannerMap: Record<OrderEmailStage, string> = {
    CONFIRMED: "https://www.intrihub.com/images/whatsapp/banner-order-confirmed.png",
    DISPATCHED: "https://www.intrihub.com/images/whatsapp/banner-out-for-delivery.png",
    DELIVERED: "https://www.intrihub.com/images/whatsapp/banner-order-delivered.png",
    CANCELLED: "https://www.intrihub.com/images/whatsapp/intrihub-wa-banner.png",
  };

  const html = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subjectMap[opts.stage]}</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F1F5F9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;">
          <tr>
            <td align="center" style="background-color:#08294D;padding:0;line-height:0;">
              <img src="${orderBannerMap[opts.stage]}" alt="IntriHub Pvt Ltd — ${cfg.badge}" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:0;" />
            </td>
          </tr>
          <tr>
            <td style="padding:26px 24px 22px 24px;text-align:center;">
              <span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${cfg.badgeBg};color:${cfg.badgeColor};font-size:11px;font-weight:800;letter-spacing:0.6px;">${cfg.badge}</span>
              <h1 style="margin:14px 0 8px 0;font-size:22px;font-weight:900;color:#052A51;">${cfg.title}</h1>
              <p style="margin:0 0 18px 0;font-size:14px;line-height:1.55;color:#475569;">Hi <strong>${customer}</strong>, ${cfg.subtitle}</p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px 0;">
                <tr>${stepperHtml}</tr>
              </table>

              <div style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px;text-align:left;">
                <div style="font-size:12px;color:#64748B;font-weight:700;">ORDER ID</div>
                <div style="font-size:16px;font-weight:900;color:#052A51;margin-top:2px;">#${opts.orderId}</div>
                ${totalStr ? `<div style="margin-top:8px;font-size:14px;color:#1E293B;"><strong>Order Total:</strong> ${totalStr}</div>` : ""}
                ${opts.estimatedDelivery && opts.stage !== "DELIVERED" ? `<div style="margin-top:4px;font-size:13px;color:#475569;"><strong>Estimated Delivery:</strong> ${opts.estimatedDelivery}</div>` : ""}
                ${trackingBlock}
                ${itemsHtml}
                ${deliveredStamp}
              </div>

              <div style="margin-top:22px;">
                <a href="${trackUrl}" target="_blank" style="display:inline-block;padding:13px 28px;border-radius:10px;background-color:${cfg.ctaColor};color:#FFFFFF;font-size:14px;font-weight:800;text-decoration:none;">${cfg.ctaLabel} →</a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#05203C;padding:18px 20px;text-align:center;">
              <p style="margin:0 0 6px 0;font-size:12px;color:#94A3B8;">IntriHub Pvt Ltd • Every Material. Every Space. • <a href="https://www.intrihub.com" style="color:#38BDF8;text-decoration:none;font-weight:700;">www.intrihub.com</a></p>
              <p style="margin:0;font-size:11px;color:#64748B;">Need help? Contact support@intrihub.com or call +91 7090120211</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  return { subject: subjectMap[opts.stage], html };
}

export interface VendorWelcomeEmailOptions {
  businessName: string;
  username: string;
  password?: string;
  loginUrl?: string;
}

export function renderVendorWelcomeEmailHtml(opts: VendorWelcomeEmailOptions): {
  subject: string;
  html: string;
} {
  const loginUrl = opts.loginUrl || "https://www.intrihub.com/vendor/login";
  const subject = `Welcome to IntriHub Pvt Ltd, ${opts.businessName} — Seller Account Approved`;
  const passwordRow = opts.password
    ? `<div style="margin-top:8px;font-size:14px;color:#1E293B;"><strong>Initial Password:</strong> <code style="background:#E2E8F0;padding:2px 6px;border-radius:6px;font-weight:800;color:#052A51;">${opts.password}</code></div>`
    : "";

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F1F5F9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;">
          <tr>
            <td align="center" style="background-color:#08294D;padding:0;line-height:0;">
              <img src="https://www.intrihub.com/images/whatsapp/banner-vendor-approved.png" alt="IntriHub Pvt Ltd — Seller Account Approved" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:0;" />
            </td>
          </tr>
          <tr>
            <td style="padding:26px 24px 22px 24px;text-align:center;">
              <span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:#DCFCE7;color:#15803D;font-size:11px;font-weight:800;letter-spacing:0.6px;">SELLER ACCOUNT APPROVED</span>
              <h1 style="margin:14px 0 8px 0;font-size:22px;font-weight:900;color:#052A51;">Welcome to IntriHub, ${opts.businessName}!</h1>
              <p style="margin:0 0 18px 0;font-size:14px;line-height:1.55;color:#475569;">Your store is now approved and ready to go live on India&apos;s interior &amp; construction supply marketplace.</p>

              <div style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px;text-align:left;">
                <div style="font-size:12px;color:#64748B;font-weight:700;">LOGIN CREDENTIALS</div>
                <div style="margin-top:8px;font-size:14px;color:#1E293B;"><strong>Login Portal:</strong> <a href="${loginUrl}" style="color:#0284C7;text-decoration:none;font-weight:700;">${loginUrl}</a></div>
                <div style="margin-top:8px;font-size:14px;color:#1E293B;"><strong>Username:</strong> ${opts.username}</div>
                ${passwordRow}
                <div style="margin-top:12px;font-size:12px;color:#64748B;">For your security, you&apos;ll be asked to set your own password on first login.</div>
              </div>

              <div style="margin-top:22px;">
                <a href="${loginUrl}" target="_blank" style="display:inline-block;padding:13px 28px;border-radius:10px;background-color:#052A51;color:#FFFFFF;font-size:14px;font-weight:800;text-decoration:none;">Open Seller Portal →</a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#05203C;padding:18px 20px;text-align:center;">
              <p style="margin:0 0 6px 0;font-size:12px;color:#94A3B8;">IntriHub Pvt Ltd • Every Material. Every Space. • <a href="https://www.intrihub.com" style="color:#38BDF8;text-decoration:none;font-weight:700;">www.intrihub.com</a></p>
              <p style="margin:0;font-size:11px;color:#64748B;">Need help? Contact support@intrihub.com or call +91 7090120211</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  return { subject, html };
}

export async function sendWhatsAppMessage(to: string, message: string): Promise<{ success: boolean; error?: string; data?: any }> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    const err = "WhatsApp API configuration (WHATSAPP_TOKEN or PHONE_NUMBER_ID) is missing in environment variables.";
    console.error(err);
    return { success: false, error: err };
  }

  // Clean the recipient phone number: only digits
  let cleanTo = to.replace(/\D/g, "");
  if (cleanTo.length === 10) {
    cleanTo = `91${cleanTo}`;
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/v19.0/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: cleanTo,
          type: "text",
          text: {
            preview_url: false,
            body: message,
          },
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      const errorMsg = data?.error?.message || data?.error?.error_data?.details || "Failed to send WhatsApp message via Meta API.";
      console.error("Meta WhatsApp API error response:", data);
      return { success: false, error: errorMsg, data };
    }

    console.log(`WhatsApp message sent successfully to ${cleanTo}`);
    return { success: true, data };
  } catch (error: any) {
    console.error("Error sending WhatsApp message:", error);
    return { success: false, error: error?.message || "Network error communicating with Meta WhatsApp API." };
  }
}

export async function sendWhatsAppMediaMessage(
  to: string,
  mediaType: "image" | "document",
  mediaUrl: string,
  caption?: string,
  fileName?: string
): Promise<{ success: boolean; error?: string; data?: any }> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    const err = "WhatsApp API configuration (WHATSAPP_TOKEN or PHONE_NUMBER_ID) is missing in environment variables.";
    console.error(err);
    return { success: false, error: err };
  }

  let cleanTo = to.replace(/\D/g, "");
  if (cleanTo.length === 10) {
    cleanTo = `91${cleanTo}`;
  }

  try {
    const mediaPayload: Record<string, any> = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: cleanTo,
      type: mediaType,
    };

    if (mediaType === "document") {
      mediaPayload.document = {
        link: mediaUrl,
        caption: caption || "",
        filename: fileName || "IntriHub_Catalog.pdf",
      };
    } else if (mediaType === "image") {
      mediaPayload.image = {
        link: mediaUrl,
        caption: caption || "",
      };
    }

    const response = await fetch(
      `https://graph.facebook.com/v19.0/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(mediaPayload),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      const errorMsg = data?.error?.message || data?.error?.error_data?.details || "Failed to send WhatsApp media message via Meta API.";
      console.error("Meta WhatsApp Media API error response:", data);
      return { success: false, error: errorMsg, data };
    }

    console.log(`WhatsApp media (${mediaType}) sent successfully to ${cleanTo}`);
    return { success: true, data };
  } catch (error: any) {
    console.error("Error sending WhatsApp media message:", error);
    return { success: false, error: error?.message || "Network error communicating with Meta WhatsApp API." };
  }
}

export async function sendWhatsAppTemplateMessage(
  to: string,
  templateName: string,
  languageCode: string = "en_US",
  components: any[] = []
): Promise<{ success: boolean; error?: string; data?: any }> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    const err = "WhatsApp API configuration (WHATSAPP_TOKEN or PHONE_NUMBER_ID) is missing in environment variables.";
    console.error(err);
    return { success: false, error: err };
  }

  let cleanTo = to.replace(/\D/g, "");
  if (cleanTo.length === 10) {
    cleanTo = `91${cleanTo}`;
  }

  try {
    const payload: Record<string, any> = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: cleanTo,
      type: "template",
      template: {
        name: templateName,
        language: {
          code: languageCode,
        },
      },
    };

    if (components && components.length > 0) {
      payload.template.components = components;
    }

    const response = await fetch(
      `https://graph.facebook.com/v19.0/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      const errorMsg = data?.error?.message || data?.error?.error_data?.details || "Failed to send template message via Meta API.";
      console.error("Meta WhatsApp Template API error response:", data);
      return { success: false, error: errorMsg, data };
    }

    console.log(`WhatsApp template (${templateName}) sent successfully to ${cleanTo}`);
    return { success: true, data };
  } catch (error: any) {
    console.error("Error sending WhatsApp template message:", error);
    return { success: false, error: error?.message || "Network error communicating with Meta WhatsApp API." };
  }
}

export async function checkCustomerSessionWindow(phone: string): Promise<{ inside24h: boolean; lastMessageAt?: string }> {
  const { supabaseAdmin } = await import("@/lib/autobot/supabase");
  let cleanTo = phone.replace(/\D/g, "");
  if (cleanTo.length === 10) cleanTo = `91${cleanTo}`;

  try {
    const { data: chat } = await supabaseAdmin
      .from("chats")
      .select("id, last_message_at")
      .eq("customer_phone", cleanTo)
      .maybeSingle();

    if (!chat) {
      return { inside24h: false };
    }

    const { data: msg } = await supabaseAdmin
      .from("messages")
      .select("created_at")
      .eq("chat_id", chat.id)
      .eq("sender", "customer")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!msg || !msg.created_at) {
      return { inside24h: false };
    }

    const lastMsgTime = new Date(msg.created_at).getTime();
    const now = Date.now();
    const twentyFourHours = 24 * 60 * 60 * 1000;
    const inside24h = now - lastMsgTime < twentyFourHours;

    return { inside24h, lastMessageAt: msg.created_at };
  } catch (err) {
    console.error("Error checking session window:", err);
    return { inside24h: false };
  }
}

export async function fetchWhatsAppTemplates(): Promise<{
  name: string;
  category: string;
  language: string;
  status: string;
  components?: any[];
}[]> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.PHONE_NUMBER_ID;

  const fallbackTemplates = [
    {
      name: "hello_world",
      category: "MARKETING",
      language: "en_US",
      status: "APPROVED",
      components: [
        { type: "BODY", text: "Welcome and congratulations on joining IntriHub!" },
      ],
    },
    {
      name: "intrihub_catalog_update",
      category: "MARKETING",
      language: "en_US",
      status: "APPROVED",
      components: [
        { type: "HEADER", format: "DOCUMENT" },
        { type: "BODY", text: "Hello! Here is the latest verified building materials & tiles catalog from IntriHub." },
      ],
    },
    {
      name: "intrihub_offer_alert",
      category: "MARKETING",
      language: "en_US",
      status: "APPROVED",
      components: [
        { type: "BODY", text: "Exciting special offers on tiles and sanitaryware at IntriHub! Contact our support desk for B2B wholesale pricing." },
      ],
    },
    {
      name: "customer_support_reconnect",
      category: "UTILITY",
      language: "en_US",
      status: "APPROVED",
      components: [
        { type: "BODY", text: "Hello! We are following up regarding your building materials inquiry on IntriHub. Reply to this message to resume instant chat." },
      ],
    },
  ];

  if (!token || !phoneNumberId) {
    return fallbackTemplates;
  }

  try {
    let wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || process.env.WABA_ID;

    if (!wabaId) {
      const phoneRes = await fetch(`https://graph.facebook.com/v19.0/${phoneNumberId}?fields=whatsapp_business_account`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (phoneRes.ok) {
        const phoneData = await phoneRes.json();
        wabaId = phoneData?.whatsapp_business_account?.id;
      }
    }

    if (wabaId) {
      const templatesRes = await fetch(`https://graph.facebook.com/v19.0/${wabaId}/message_templates`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (templatesRes.ok) {
        const tData = await templatesRes.json();
        if (tData.data && Array.isArray(tData.data) && tData.data.length > 0) {
          return tData.data.map((t: any) => ({
            name: t.name,
            category: t.category,
            language: t.language,
            status: t.status,
            components: t.components,
          }));
        }
      }
    }
    return fallbackTemplates;
  } catch (err) {
    console.warn("Could not fetch Meta templates from API, using catalog templates:", err);
    return fallbackTemplates;
  }
}

const WHATSAPP_STAGE_BANNERS = {
  VENDOR_APPROVED: "https://www.intrihub.com/images/whatsapp/banner-vendor-approved.png",
  CONFIRMED: "https://www.intrihub.com/images/whatsapp/banner-order-confirmed.png",
  PACKED: "https://www.intrihub.com/images/whatsapp/banner-order-packed.png",
  DISPATCHED: "https://www.intrihub.com/images/whatsapp/banner-out-for-delivery.png",
  DELIVERED: "https://www.intrihub.com/images/whatsapp/banner-order-delivered.png",
  CANCELLED: "https://www.intrihub.com/images/whatsapp/intrihub-wa-banner.png",
} as const;

/**
 * Automatically send branded vendor welcome & login credentials via WhatsApp Cloud API
 * with the IntriHub branded header banner + logo attached as image caption.
 * Safe non-throwing wrapper so vendor creation/approval never fails if WABA env vars aren't set.
 */
export async function sendVendorWelcomeWhatsApp(params: {
  phone?: string | null;
  businessName: string;
  username: string;
  password?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const phone = (params.phone || "").trim();
    if (!phone) {
      return { success: false, error: "Vendor phone number missing" };
    }
    const { generateNotificationMessage } = await import(
      "@/lib/notifications/whatsapp-templates"
    );
    const message = generateNotificationMessage("vendor", {
      businessName: params.businessName,
      username: params.username,
      password: params.password,
      phone,
    });
    let res = await sendWhatsAppMediaMessage(
      phone,
      "image",
      WHATSAPP_STAGE_BANNERS.VENDOR_APPROVED,
      message
    );
    if (!res.success) {
      res = await sendWhatsAppMessage(phone, message);
    }
    if (!res.success) {
      console.warn("[sendVendorWelcomeWhatsApp] Failed:", res.error);
    }
    return { success: res.success, error: res.error };
  } catch (err: any) {
    console.warn("[sendVendorWelcomeWhatsApp] Exception:", err?.message || err);
    return { success: false, error: err?.message || "WhatsApp send failed" };
  }
}

export type OrderWhatsAppStage = "CONFIRMED" | "PACKED" | "DISPATCHED" | "DELIVERED" | "CANCELLED";

/**
 * Automatically send branded order status update via WhatsApp Cloud API.
 * Covers Order Confirmed, Packed, Out for Delivery (Dispatched), and Order Delivered.
 * Safe non-throwing wrapper so order processing never fails if WABA env vars aren't set.
 */
export async function sendOrderStatusWhatsApp(params: {
  phone?: string | null;
  customerName?: string | null;
  orderId: string;
  stage: OrderWhatsAppStage;
  total?: number | null;
  courierName?: string | null;
  trackingNumber?: string | null;
  invoicePdfUrl?: string | null;
  reason?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const phone = (params.phone || "").trim();
    if (!phone) {
      return { success: false, error: "Customer phone number missing" };
    }

    const name = (params.customerName || "Valued Customer").trim();
    const totalLine =
      typeof params.total === "number" && params.total > 0
        ? `💰 *Order Total:* ₹${params.total.toLocaleString("en-IN")}\n`
        : "";
    const trackUrl = `https://www.intrihub.com/open-app/order/${encodeURIComponent(
      params.orderId
    )}?orderId=${encodeURIComponent(params.orderId)}`;

    let headline = "";
    let bodyText = "";
    if (params.stage === "CONFIRMED") {
      headline = `✅ *Order Confirmed — #${params.orderId}*`;
      bodyText = `Hi ${name}, thank you for ordering with *IntriHub Pvt Ltd*! Your order has been confirmed and our store partner is preparing your materials.`;
    } else if (params.stage === "PACKED") {
      headline = `📦 *Order Packed — #${params.orderId}*`;
      bodyText = `Hi ${name}, your IntriHub order #${params.orderId} is packed and ready for dispatch.`;
    } else if (params.stage === "DISPATCHED") {
      headline = `🚚 *Out for Delivery — #${params.orderId}*`;
      const courierBits = [
        params.courierName ? `Courier: ${params.courierName}` : "",
        params.trackingNumber ? `LR/AWB: ${params.trackingNumber}` : "",
      ]
        .filter(Boolean)
        .join(" | ");
      bodyText = `Hi ${name}, your IntriHub order #${params.orderId} is out for delivery and on the way to your site.${
        courierBits ? `\n🚛 *Tracking:* ${courierBits}` : ""
      }`;
    } else if (params.stage === "CANCELLED") {
      headline = `❌ *Order Cancelled — #${params.orderId}*`;
      bodyText = `Hi ${name}, your IntriHub order #${params.orderId} has been cancelled.${
        params.reason ? `\n📝 *Reason:* ${params.reason}` : ""
      }\nIf you paid online, the refund goes back to your original payment method.`;
    } else {
      headline = `🎉 *Order Delivered — #${params.orderId}*`;
      bodyText = `Hi ${name}, your IntriHub order #${params.orderId} has been delivered safely! Thank you for building with *IntriHub Pvt Ltd*.`;
    }

    const message = [
      headline,
      "",
      bodyText,
      totalLine ? totalLine.trimEnd() : null,
      "",
      `🔗 *Track / View Order:* ${trackUrl}`,
      `📞 *Support:* +91 70901 20211`,
      "",
      `— *IntriHub Pvt Ltd*`,
    ]
      .filter((line) => line !== null)
      .join("\n");

    let res = await sendWhatsAppMediaMessage(
      phone,
      "image",
      WHATSAPP_STAGE_BANNERS[params.stage],
      message
    );
    if (!res.success) {
      res = await sendWhatsAppMessage(phone, message);
    }
    // Meta only delivers free-form messages inside the 24h customer-service window. Outside it,
    // fall back to an approved utility template (body params: {{1}} name, {{2}} order id, {{3}} status)
    // when one is configured, so order updates still reach the customer.
    const orderTemplate = (process.env.WHATSAPP_ORDER_UPDATE_TEMPLATE || "").trim();
    if (!res.success && orderTemplate) {
      const stageLabel: Record<OrderWhatsAppStage, string> = {
        CONFIRMED: "Confirmed",
        PACKED: "Packed",
        DISPATCHED: "Out for Delivery",
        DELIVERED: "Delivered",
        CANCELLED: "Cancelled",
      };
      res = await sendWhatsAppTemplateMessage(
        phone,
        orderTemplate,
        (process.env.WHATSAPP_ORDER_UPDATE_TEMPLATE_LANG || "en").trim(),
        [
          {
            type: "body",
            parameters: [
              { type: "text", text: name },
              { type: "text", text: params.orderId },
              { type: "text", text: stageLabel[params.stage] },
            ],
          },
        ]
      );
    }
    if (params.stage === "DELIVERED" && params.invoicePdfUrl) {
      await sendWhatsAppMediaMessage(
        phone,
        "document",
        params.invoicePdfUrl,
        `📄 Tax Invoice for Order #${params.orderId} — IntriHub Pvt Ltd`,
        `IntriHub_Invoice_${params.orderId}.pdf`
      ).catch(() => {});
    }
    if (!res.success) {
      console.warn("[sendOrderStatusWhatsApp] Failed:", res.error);
    }
    return { success: res.success, error: res.error };
  } catch (err: any) {
    console.warn("[sendOrderStatusWhatsApp] Exception:", err?.message || err);
    return { success: false, error: err?.message || "WhatsApp send failed" };
  }
}



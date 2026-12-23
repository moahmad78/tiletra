/**
 * Customer notification copy in the customer's chosen language (en / hi / kn).
 * The language comes from User.language, which the website and both apps keep in sync.
 */
import { prisma } from "@/lib/prisma";

export type NotifyLang = "en" | "hi" | "kn";

export function normalizeNotifyLang(raw?: string | null): NotifyLang {
  const v = (raw || "").toLowerCase().trim();
  return v === "hi" || v === "kn" ? v : "en";
}

export async function getUserNotifyLang(userId?: string | null): Promise<NotifyLang> {
  if (!userId || userId.startsWith("usr-")) return "en";
  try {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { language: true } });
    return normalizeNotifyLang(u?.language);
  } catch {
    return "en";
  }
}

const inr = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

type Copy = { title: string; body: string };

export function refundInitiatedCopy(lang: NotifyLang, amount: number, orderId: string): Copy {
  const a = inr(amount);
  switch (lang) {
    case "hi":
      return {
        title: "रिफंड शुरू हो गया 💳",
        body: `ऑर्डर #${orderId} के ${a} का रिफंड आपके मूल पेमेंट तरीके में शुरू कर दिया गया है।`,
      };
    case "kn":
      return {
        title: "ಮರುಪಾವತಿ ಆರಂಭವಾಗಿದೆ 💳",
        body: `ಆರ್ಡರ್ #${orderId} ಗಾಗಿ ${a} ಮರುಪಾವತಿಯನ್ನು ನಿಮ್ಮ ಮೂಲ ಪಾವತಿ ವಿಧಾನಕ್ಕೆ ಆರಂಭಿಸಲಾಗಿದೆ.`,
      };
    default:
      return {
        title: "Refund Initiated 💳",
        body: `Refund of ${a} for order #${orderId} has been started to your original payment method.`,
      };
  }
}

export function refundCompletedCopy(lang: NotifyLang, amount: number, orderId: string): Copy {
  const a = inr(amount);
  switch (lang) {
    case "hi":
      return {
        title: "रिफंड जमा हो गया 💰",
        body: `ऑर्डर #${orderId} का ${a} रिफंड आपके मूल पेमेंट तरीके में जमा कर दिया गया है।`,
      };
    case "kn":
      return {
        title: "ಮರುಪಾವತಿ ಜಮಾ ಆಗಿದೆ 💰",
        body: `ಆರ್ಡರ್ #${orderId} ಗಾಗಿ ${a} ಮರುಪಾವತಿ ನಿಮ್ಮ ಮೂಲ ಪಾವತಿ ವಿಧಾನಕ್ಕೆ ಜಮಾ ಆಗಿದೆ.`,
      };
    default:
      return {
        title: "Refund Credited 💰",
        body: `Refund of ${a} for order #${orderId} has been credited to your original payment method.`,
      };
  }
}

/** A refund staff paid by hand. It never claims to be on the original payment method. */
export function manualRefundCopy(lang: NotifyLang, amount: number, orderId: string, method: string, reference: string): Copy {
  const a = inr(amount);
  const names: Record<string, Record<NotifyLang, string>> = {
    bank_transfer: { en: "bank transfer", hi: "बैंक ट्रांसफर", kn: "ಬ್ಯಾಂಕ್ ವರ್ಗಾವಣೆ" },
    upi: { en: "UPI", hi: "UPI", kn: "UPI" },
    cash: { en: "cash", hi: "नकद", kn: "ನಗದು" },
  };
  const via = (names[method] || names.bank_transfer)[lang];
  switch (lang) {
    case "hi":
      return {
        title: "रिफंड का भुगतान किया गया 💰",
        body: `ऑर्डर #${orderId} का ${a} रिफंड ${via} से दिया गया है। रेफरेंस: ${reference}`,
      };
    case "kn":
      return {
        title: "ಮರುಪಾವತಿ ಪಾವತಿಸಲಾಗಿದೆ 💰",
        body: `ಆರ್ಡರ್ #${orderId} ಗಾಗಿ ${a} ಮರುಪಾವತಿಯನ್ನು ${via} ಮೂಲಕ ನೀಡಲಾಗಿದೆ. ಉಲ್ಲೇಖ: ${reference}`,
      };
    default:
      return {
        title: "Refund Paid 💰",
        body: `Refund of ${a} for order #${orderId} has been paid by ${via}. Reference: ${reference}`,
      };
  }
}

type ReturnKey = "Requested" | "Approved" | "Pickup Scheduled" | "Received" | "Rejected" | "other";

const RETURN_COPY: Record<NotifyLang, { title: string; bodies: Record<ReturnKey, (id: string) => string> }> = {
  en: {
    title: "Return Request Update 🔄",
    bodies: {
      Requested: (id) => `We've received your return request for order #${id}.`,
      Approved: (id) => `Your return for order #${id} is approved. We'll arrange pickup soon.`,
      "Pickup Scheduled": (id) => `Pickup for your return on order #${id} has been scheduled.`,
      Received: (id) => `We've received the returned items for order #${id}. Your refund will follow.`,
      Rejected: (id) => `Your return request for order #${id} was not approved. Open the app for details.`,
      other: (id) => `Your return request for order #${id} has been updated.`,
    },
  },
  hi: {
    title: "रिटर्न अपडेट 🔄",
    bodies: {
      Requested: (id) => `ऑर्डर #${id} की आपकी रिटर्न रिक्वेस्ट हमें मिल गई है।`,
      Approved: (id) => `ऑर्डर #${id} का रिटर्न मंज़ूर हो गया है। पिकअप जल्द तय किया जाएगा।`,
      "Pickup Scheduled": (id) => `ऑर्डर #${id} के रिटर्न का पिकअप तय हो गया है।`,
      Received: (id) => `ऑर्डर #${id} का लौटाया गया सामान हमें मिल गया है। रिफंड जल्द होगा।`,
      Rejected: (id) => `ऑर्डर #${id} की रिटर्न रिक्वेस्ट मंज़ूर नहीं हुई। जानकारी के लिए ऐप खोलें।`,
      other: (id) => `ऑर्डर #${id} की रिटर्न रिक्वेस्ट अपडेट हुई है।`,
    },
  },
  kn: {
    title: "ರಿಟರ್ನ್ ಅಪ್‌ಡೇಟ್ 🔄",
    bodies: {
      Requested: (id) => `ಆರ್ಡರ್ #${id} ರಿಟರ್ನ್ ವಿನಂತಿ ನಮಗೆ ತಲುಪಿದೆ.`,
      Approved: (id) => `ಆರ್ಡರ್ #${id} ರಿಟರ್ನ್ ಅನುಮೋದಿಸಲಾಗಿದೆ. ಶೀಘ್ರದಲ್ಲೇ ಪಿಕಪ್ ವ್ಯವಸ್ಥೆ ಮಾಡಲಾಗುವುದು.`,
      "Pickup Scheduled": (id) => `ಆರ್ಡರ್ #${id} ರಿಟರ್ನ್ ಪಿಕಪ್ ನಿಗದಿಯಾಗಿದೆ.`,
      Received: (id) => `ಆರ್ಡರ್ #${id} ಹಿಂದಿರುಗಿಸಿದ ವಸ್ತುಗಳು ನಮಗೆ ತಲುಪಿವೆ. ಮರುಪಾವತಿ ಶೀಘ್ರದಲ್ಲೇ ಆಗಲಿದೆ.`,
      Rejected: (id) => `ಆರ್ಡರ್ #${id} ರಿಟರ್ನ್ ವಿನಂತಿ ಅನುಮೋದನೆಯಾಗಿಲ್ಲ. ವಿವರಗಳಿಗೆ ಆ್ಯಪ್ ತೆರೆಯಿರಿ.`,
      other: (id) => `ಆರ್ಡರ್ #${id} ರಿಟರ್ನ್ ವಿನಂತಿ ಅಪ್‌ಡೇಟ್ ಆಗಿದೆ.`,
    },
  },
};

export function returnStatusCopy(lang: NotifyLang, orderId: string, status?: string | null): Copy {
  const c = RETURN_COPY[lang] || RETURN_COPY.en;
  const key: ReturnKey = status && status in c.bodies ? (status as ReturnKey) : "other";
  return { title: c.title, body: c.bodies[key](orderId) };
}

/** Cart reminder copy. English keeps the existing Hinglish wording. step = 0, 1 or 2. */
export function cartReminderCopy(
  lang: NotifyLang,
  step: number,
  totalItemCount: number,
  firstItemName: string,
  restCount: number
): Copy {
  if (lang === "hi") {
    if (step === 0)
      return { title: "आपका कार्ट इंतज़ार कर रहा है", body: `आपके कार्ट में ${totalItemCount} आइटम हैं। ऑर्डर पूरा करें।` };
    if (step === 1)
      return {
        title: "कुछ भूल रहे हैं?",
        body:
          restCount > 0
            ? `${firstItemName} और ${restCount} और आइटम कार्ट में हैं।`
            : `${firstItemName} कार्ट में है। ऑर्डर पूरा करें।`,
      };
    return { title: "कार्ट में आइटम अभी भी हैं", body: "ऑर्डर पूरा करने के लिए टैप करें।" };
  }
  if (lang === "kn") {
    if (step === 0)
      return { title: "ನಿಮ್ಮ ಕಾರ್ಟ್ ಕಾಯುತ್ತಿದೆ", body: `ನಿಮ್ಮ ಕಾರ್ಟ್‌ನಲ್ಲಿ ${totalItemCount} ಐಟಂಗಳಿವೆ. ಆರ್ಡರ್ ಪೂರ್ಣಗೊಳಿಸಿ.` };
    if (step === 1)
      return {
        title: "ಏನಾದರೂ ಮರೆತಿರಾ?",
        body:
          restCount > 0
            ? `${firstItemName} ಮತ್ತು ಇನ್ನೂ ${restCount} ಐಟಂಗಳು ಕಾರ್ಟ್‌ನಲ್ಲಿವೆ.`
            : `${firstItemName} ಕಾರ್ಟ್‌ನಲ್ಲಿದೆ. ಆರ್ಡರ್ ಪೂರ್ಣಗೊಳಿಸಿ.`,
      };
    return { title: "ಕಾರ್ಟ್‌ನಲ್ಲಿ ಇನ್ನೂ ಐಟಂಗಳಿವೆ", body: "ಆರ್ಡರ್ ಪೂರ್ಣಗೊಳಿಸಲು ಟ್ಯಾಪ್ ಮಾಡಿ." };
  }
  if (step === 0)
    return { title: "Aapka cart intezaar kar raha hai", body: `Aapke cart me ${totalItemCount} items hain. Order poora karein.` };
  if (step === 1)
    return {
      title: "Kuch bhool rahe hain?",
      body:
        restCount > 0
          ? `${firstItemName} aur ${restCount} aur items cart me hain.`
          : `${firstItemName} cart me hai. Order poora karein.`,
    };
  return { title: "Cart me items abhi bhi hain", body: "Order poora karne ke liye tap karein." };
}

import crypto from "crypto";
import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";
import { prisma } from "@/lib/prisma";
import { getNextSequentialInvoiceNumber } from "@/lib/actions/invoices";

function getInvoiceSecret(): string {
  return (
    process.env.JWT_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "intrihub-invoice-hmac-secret"
  );
}

export function createInvoicePdfSignature(orderId: string): string {
  return crypto
    .createHmac("sha256", getInvoiceSecret())
    .update(`invoice:${orderId}`)
    .digest("hex")
    .slice(0, 32);
}

export function verifyInvoicePdfSignature(orderId: string, sig: string): boolean {
  if (!sig) return false;
  const expected = createInvoicePdfSignature(orderId);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getSignedInvoicePdfUrl(orderId: string): string {
  const sig = createInvoicePdfSignature(orderId);
  return `https://www.intrihub.com/api/orders/${encodeURIComponent(
    orderId
  )}/invoice-pdf?sig=${sig}`;
}

function formatInr(amount: number): string {
  return `Rs. ${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function generateOrderInvoicePdfBuffer(orderId: string): Promise<{
  buffer: Buffer;
  invoiceNumber: string;
  filename: string;
} | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
    },
  });

  if (!order) return null;

  let invoiceNumber = `IH-INV-${new Date().getFullYear()}-${order.id.slice(-4).toUpperCase()}`;
  try {
    const seq = await getNextSequentialInvoiceNumber({ orderId: order.id, increment: true });
    if (seq?.invoiceNumber) invoiceNumber = seq.invoiceNumber;
  } catch {
    // Fallback to deterministic order-based invoice number
  }

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 42 });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 84; // 595.28 - 84 = 511.28

    // Header Logo + Company Info
    const logoPath = path.join(process.cwd(), "public", "logo", "intri-web-logo.png");
    if (fs.existsSync(logoPath)) {
      try {
        doc.image(logoPath, 42, 36, { width: 145 });
      } catch {}
    }

    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor("#052A51")
      .text("TAX INVOICE", 340, 38, { align: "right", width: pageWidth - 298 });
    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor("#475569")
      .text(`Invoice No: ${invoiceNumber}`, 340, 58, { align: "right", width: pageWidth - 298 })
      .text(`Order ID: #${order.id}`, 340, 71, { align: "right", width: pageWidth - 298 })
      .text(
        `Date: ${new Date(order.createdAt).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })}`,
        340,
        84,
        { align: "right", width: pageWidth - 298 }
      );

    doc
      .font("Helvetica-Bold")
      .fontSize(10.5)
      .fillColor("#052A51")
      .text("IntriHub Pvt Ltd", 42, 92)
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#475569")
      .text("Every Material. Every Space. | www.intrihub.com", 42, 106)
      .text("Support: support@intrihub.com | +91 70901 20211", 42, 118);

    // Divider
    doc
      .moveTo(42, 138)
      .lineTo(42 + pageWidth, 138)
      .strokeColor("#CBD5E1")
      .lineWidth(1)
      .stroke();

    // Bill To / Ship To
    doc
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .fillColor("#052A51")
      .text("BILL TO / DELIVER TO", 42, 150);

    doc
      .font("Helvetica-Bold")
      .fontSize(10.5)
      .fillColor("#0F172A")
      .text(order.customerName || "Valued Customer", 42, 165);

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#334155")
      .text(order.customerPhone ? `Phone: ${order.customerPhone}` : "", 42, 180)
      .text(order.customerEmail ? `Email: ${order.customerEmail}` : "", 42, 193)
      .text(order.deliveryAddress || "", 42, 206, { width: 290 });

    doc
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .fillColor("#052A51")
      .text("PAYMENT & STATUS", 350, 150, { width: pageWidth - 308, align: "right" })
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#334155")
      .text(`Method: ${(order.paymentMethod || "ONLINE").toUpperCase()}`, 350, 165, {
        width: pageWidth - 308,
        align: "right",
      })
      .text(`Status: DELIVERED`, 350, 178, { width: pageWidth - 308, align: "right" });

    // Items Table Header
    let y = 248;
    doc.rect(42, y, pageWidth, 24).fill("#052A51");
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#FFFFFF")
      .text("#", 48, y + 7, { width: 24 })
      .text("Item Description", 74, y + 7, { width: 235 })
      .text("Qty", 315, y + 7, { width: 45, align: "right" })
      .text("Unit Price", 365, y + 7, { width: 75, align: "right" })
      .text("Total", 445, y + 7, { width: 100, align: "right" });

    y += 28;
    doc.font("Helvetica").fontSize(9).fillColor("#1E293B");

    (order.items || []).forEach((item: any, idx: number) => {
      if (y > 680) {
        doc.addPage();
        y = 48;
      }
      const qty = item.boxQuantity || 1;
      const unitPrice =
        item.pricePerBox || (qty > 0 ? Number(item.totalPrice || 0) / qty : 0);
      const rowBg = idx % 2 === 0 ? "#F8FAFC" : "#FFFFFF";
      doc.rect(42, y - 3, pageWidth, 22).fill(rowBg);
      doc
        .fillColor("#1E293B")
        .text(String(idx + 1), 48, y + 3, { width: 24 })
        .text(
          `${item.productName || "Item"}${item.variantLabel ? ` (${item.variantLabel})` : ""}`,
          74,
          y + 3,
          { width: 235, ellipsis: true }
        )
        .text(String(qty), 315, y + 3, { width: 45, align: "right" })
        .text(formatInr(unitPrice), 365, y + 3, { width: 75, align: "right" })
        .text(formatInr(Number(item.totalPrice || 0)), 445, y + 3, {
          width: 100,
          align: "right",
        });
      y += 22;
    });

    // Summary Totals
    y += 12;
    doc
      .moveTo(310, y)
      .lineTo(42 + pageWidth, y)
      .strokeColor("#CBD5E1")
      .stroke();
    y += 10;

    const addSummaryRow = (label: string, value: string, bold = false) => {
      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(bold ? 11 : 9.5)
        .fillColor(bold ? "#052A51" : "#334155")
        .text(label, 310, y, { width: 130, align: "left" })
        .text(value, 445, y, { width: 100, align: "right" });
      y += bold ? 20 : 16;
    };

    addSummaryRow("Subtotal", formatInr(Number(order.subtotal || order.total || 0)));
    if (Number(order.deliveryFee || 0) > 0) {
      addSummaryRow("Delivery Charges", formatInr(Number(order.deliveryFee)));
    }
    const discountVal = Number((order as any).discountAmount || (order as any).couponDiscount || 0);
    if (discountVal > 0) {
      addSummaryRow("Coupon Discount", `- ${formatInr(discountVal)}`);
    }
    addSummaryRow("Grand Total (Incl. Taxes)", formatInr(Number(order.total || 0)), true);

    // Authorized Signatory
    y += 22;
    if (y > 700) {
      doc.addPage();
      y = 60;
    }
    const sigPath = path.join(process.cwd(), "public", "Signature", "intrihub-Signature.png");
    if (fs.existsSync(sigPath)) {
      try {
        doc.image(sigPath, 42 + pageWidth - 135, y, { width: 120 });
      } catch {}
    }
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#052A51")
      .text("For IntriHub Pvt Ltd", 42 + pageWidth - 150, y + 48, {
        width: 150,
        align: "center",
      })
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#64748B")
      .text("Authorized Signatory", 42 + pageWidth - 150, y + 60, {
        width: 150,
        align: "center",
      });

    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor("#94A3B8")
      .text(
        "This is a computer-generated invoice issued by IntriHub Pvt Ltd. Thank you for building with us!",
        42,
        doc.page.height - 52,
        { width: pageWidth, align: "center" }
      );

    doc.end();
  });

  return {
    buffer,
    invoiceNumber,
    filename: `IntriHub_Invoice_${order.id}.pdf`,
  };
}

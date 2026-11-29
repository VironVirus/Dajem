import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { NextRequest } from "next/server";
import { getOrderByInvoiceNumber, getSnapshot } from "@repo/ui/lib/server/platform-repository";
import { hasGuestOrderAccess, readSessionEmail } from "@repo/ui/lib/server/session";

export const dynamic = "force-dynamic";

const naira = (amount: number) => `NGN ${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(amount)}`;
const pdfText = (value: string) => value.normalize("NFKD").replace(/[^\x20-\x7E]/g, "?");

export async function GET(request: NextRequest) {
  const email = await readSessionEmail(request);
  const number = request.nextUrl.searchParams.get("number") ?? "";
  if (!/^(?:DS|DF|DH)\d{14}$/.test(number)) return new Response("Invoice not found.", { status: 404 });
  const kind = request.nextUrl.searchParams.get("kind") === "receipt" ? "receipt" : "invoice";

  let order;
  if (email) {
    const snapshot = await getSnapshot(email);
    const found = snapshot.orders.find((entry) => entry.invoiceNumber === number);
    if (found && found.userEmail.trim().toLowerCase() === email.trim().toLowerCase()) {
      order = found;
    }
  } else if (hasGuestOrderAccess(request, { invoiceNumber: number })) {
    order = await getOrderByInvoiceNumber(number) ?? undefined;
  } else {
    return new Response("Sign in to download your invoice.", { status: 401 });
  }

  if (!order) {
    return new Response("Invoice not found.", { status: 404 });
  }
  if (kind === "receipt" && order.paymentStatus !== "Paid") return new Response("A receipt is available after payment is confirmed.", { status: 409 });

  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595, 842]);
  let y = 790;
  const ink = rgb(0.08, 0.13, 0.22);
  const muted = rgb(0.35, 0.4, 0.48);

  const line = (label: string, value?: string, size = 11) => {
    if (y < 90) { page = pdf.addPage([595, 842]); y = 785; }
    page.drawText(pdfText(label).slice(0, 44), { x: 42, y, size, font: regular, color: muted });
    if (value) page.drawText(pdfText(value).slice(0, 38), { x: 300, y, size, font: bold, color: ink });
    y -= 23;
  };

  page.drawText("DAJEM GROUP LIMITED", { x: 42, y, size: 20, font: bold, color: ink });
  y -= 38;
  page.drawText(kind === "receipt" ? "PAYMENT RECEIPT" : "CUSTOMER INVOICE", { x: 42, y, size: 14, font: bold, color: ink });
  y -= 32;
  line("Invoice number", order.invoiceNumber);
  line("Order reference", order.reference);
  line("Date", order.date);
  line("Customer", order.userEmail);
  line("Business", order.app === "farms" ? "DAJEM Farms" : order.app === "homes" ? "DAJEM Homes" : "DAJEM Orbital");
  line("Payment status", order.paymentStatus);
  y -= 12;
  page.drawText("DESCRIPTION", { x: 42, y, size: 11, font: bold, color: ink });
  page.drawText("AMOUNT", { x: 300, y, size: 11, font: bold, color: ink });
  y -= 25;
  for (const item of order.items) {
    line(`${item.name}${item.variantLabel ? ` - ${item.variantLabel}` : ""} x ${item.quantity}`, naira(item.price * item.quantity));
  }
  if (order.delivery) line(order.delivery.serviceName, naira(order.delivery.fee));
  y -= 12;
  if (y < 90) { page = pdf.addPage([595, 842]); y = 785; }
  page.drawText(`${kind === "receipt" ? "PAID" : "TOTAL"}: ${naira(order.total)}`, { x: 300, y, size: 15, font: bold, color: ink });
  y -= 32;
  page.drawText(order.paymentStatus === "Paid" ? "Payment received. Thank you." : "Payment has not been confirmed.", { x: 42, y, size: 10, font: regular, color: muted });

  const bytes = await pdf.save();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${order.invoiceNumber}-${kind}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

import { NextRequest, NextResponse } from "next/server";
import { completePaymentIntent, getPaymentIntent } from "./server/platform-repository";
import { checkRateLimit, clientIpFromHeaders, rateLimitJsonResponse } from "./server/rate-limit";
import { hasGuestOrderAccess, readSessionEmail, writeGuestOrderCookie } from "./server/session";
import { mockPaymentsAllowed } from "./payment-policy";

export const dynamic = "force-dynamic";

function flutterwaveIsConfigured() {
  return Boolean(process.env.FLUTTERWAVE_SECRET_KEY && process.env.NEXT_PUBLIC_FLUTTERWAVE_PUBLIC_KEY);
}

export async function GET(request: NextRequest) {
  try {
    const limit = checkRateLimit("flutterwave-verify", clientIpFromHeaders(request.headers), { limit: 25, windowMs: 60_000 });
    if (!limit.allowed) {
      return rateLimitJsonResponse(limit.retryAfterSeconds, "Too many verification attempts. Please wait briefly.");
    }
    const sessionEmail = await readSessionEmail(request);
    const txRef = request.nextUrl.searchParams.get("tx_ref");
    const transactionId = request.nextUrl.searchParams.get("transaction_id");

    if (!txRef) {
      throw new Error("Missing transaction reference.");
    }

    const intent = await getPaymentIntent(sessionEmail, txRef);
    if (!intent) {
      if (!sessionEmail) {
        return NextResponse.json({ error: "Please log in to verify this payment." }, { status: 401 });
      }
      throw new Error("Payment session not found.");
    }

    if (!flutterwaveIsConfigured()) {
      if (!mockPaymentsAllowed(process.env.NODE_ENV)) {
        throw new Error("Flutterwave verification is not configured.");
      }
      if (!sessionEmail && !hasGuestOrderAccess(request, { txRef })) {
        return NextResponse.json({ error: "Guest verification session expired. Please contact support with your reference." }, { status: 403 });
      }

      const result = await completePaymentIntent(sessionEmail, {
        txRef,
        provider: "Flutterwave Mock",
      });

      const response = NextResponse.json({
        snapshot: result.snapshot,
        message: result.message,
        order: result.order,
      });
      if (!sessionEmail) {
        writeGuestOrderCookie(response, request, { txRef, invoiceNumber: result.order.invoiceNumber });
      }
      return response;
    }

    if (!transactionId) {
      throw new Error("Missing Flutterwave transaction id.");
    }

    const verificationResponse = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${process.env.FLUTTERWAVE_SECRET_KEY}`,
      },
      cache: "no-store",
    });

    const verificationPayload = await verificationResponse.json();
    if (!verificationResponse.ok || verificationPayload?.status !== "success") {
      throw new Error(verificationPayload?.message ?? "Flutterwave verification failed.");
    }

    const data = verificationPayload?.data;
    const statusIsValid = data?.status === "successful";
    const referenceMatches = data?.tx_ref === txRef;
    const amountMatches = Number(data?.amount) === Number(intent.amount);
    const currencyMatches = data?.currency === intent.currency;

    if (!statusIsValid || !referenceMatches || !amountMatches || !currencyMatches) {
      throw new Error("Flutterwave verification did not match the expected order details.");
    }

    const result = await completePaymentIntent(sessionEmail, {
      txRef,
      provider: "Flutterwave",
      transactionId,
    });

    const response = NextResponse.json({
      snapshot: result.snapshot,
      message: result.message,
      order: result.order,
    });
    if (!sessionEmail) {
      writeGuestOrderCookie(response, request, { txRef, invoiceNumber: result.order.invoiceNumber });
    }
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Verification failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

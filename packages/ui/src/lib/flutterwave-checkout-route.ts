import { NextRequest, NextResponse } from "next/server";
import { createPaymentIntent, completePaymentIntent } from "./server/platform-repository";
import { checkRateLimit, clientIpFromHeaders, rateLimitJsonResponse } from "./server/rate-limit";
import { readSessionEmail, writeGuestOrderCookie } from "./server/session";
import { mockPaymentsAllowed } from "./payment-policy";

export const dynamic = "force-dynamic";

function buildCallbackUrl(request: NextRequest) {
  return new URL("/checkout/callback", request.url).toString();
}

function buildApiHeaders() {
  return {
    Authorization: `Bearer ${process.env.FLUTTERWAVE_SECRET_KEY}`,
    "Content-Type": "application/json",
  };
}

function flutterwaveIsConfigured() {
  return Boolean(process.env.FLUTTERWAVE_SECRET_KEY && process.env.NEXT_PUBLIC_FLUTTERWAVE_PUBLIC_KEY);
}

function assertSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) throw new Error("Request origin is required.");

  const host = request.headers.get("host");
  if (!host || new URL(origin).host !== host) {
    throw new Error("Cross-site requests are not allowed.");
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const limit = checkRateLimit("flutterwave-checkout", clientIpFromHeaders(request.headers), { limit: 15, windowMs: 60_000 });
    if (!limit.allowed) {
      return rateLimitJsonResponse(limit.retryAfterSeconds, "Too many checkout attempts. Please wait a moment and try again.");
    }
    const sessionEmail = await readSessionEmail(request);
    const body = await request.json().catch(() => ({}));
    const purpose = body?.purpose === "property-listing-fee" ? "property-listing-fee" : "farm-order";
    const { intent, snapshot } = await createPaymentIntent(sessionEmail, {
      provider: "flutterwave",
      purpose,
      propertyListingId: body?.propertyListingId,
      delivery: body?.delivery,
      items: body?.items,
    });

    if (!flutterwaveIsConfigured()) {
      if (!mockPaymentsAllowed(process.env.NODE_ENV)) {
        throw new Error("Flutterwave keys are required before checkout can run in production.");
      }

      const result = await completePaymentIntent(sessionEmail, {
        txRef: intent.txRef,
        provider: "Flutterwave Mock",
      });

      const mockResponse = NextResponse.json({
        snapshot: result.snapshot,
        message: "Simulated checkout completed.",
        order: result.order,
        payment: {
          mode: "mock",
          provider: "flutterwave",
          txRef: intent.txRef,
        },
      });
      if (!sessionEmail) {
        writeGuestOrderCookie(mockResponse, request, {
          txRef: intent.txRef,
          invoiceNumber: intent.invoiceNumber,
        });
      }
      return mockResponse;
    }

    const callbackUrl = buildCallbackUrl(request);
    const customerEmail = sessionEmail ?? intent.userEmail;
    const createPaymentResponse = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: buildApiHeaders(),
      body: JSON.stringify({
        tx_ref: intent.txRef,
        amount: intent.amount,
        currency: intent.currency,
        redirect_url: callbackUrl,
        customer: {
          email: customerEmail,
          phonenumber: intent.delivery?.phone,
          name: intent.delivery?.recipientName,
        },
        customizations: {
          title: intent.app === "homes" ? "DAJEM Homes Payment" : "DAJEM Farms Payment",
          description: "Secure payment for your DAJEM request.",
        },
      }),
      cache: "no-store",
    });

    const paymentPayload = await createPaymentResponse.json();
    if (!createPaymentResponse.ok || paymentPayload?.status !== "success") {
      throw new Error(paymentPayload?.message ?? "Unable to initialize Flutterwave checkout.");
    }

    const redirectResponse = NextResponse.json({
      snapshot,
      message: "Redirecting to Flutterwave checkout.",
      payment: {
        mode: "redirect",
        provider: "flutterwave",
        txRef: intent.txRef,
        checkoutUrl: paymentPayload?.data?.link,
      },
    });
    if (!sessionEmail) {
      writeGuestOrderCookie(redirectResponse, request, {
        txRef: intent.txRef,
        invoiceNumber: intent.invoiceNumber,
      });
    }
    return redirectResponse;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Checkout failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

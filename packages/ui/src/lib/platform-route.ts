import { NextRequest, NextResponse } from "next/server";
import {
  addToCart,
  clearCart,
  completeSupabaseAuthentication,
  completeSupabaseMfaEnrollment,
  createSupportTicket,
  getSnapshot,
  loginUser,
  registerUser,
  resendVerificationEmail,
  requestPasswordReset,
  resetPasswordWithToken,
  updateUserProfile,
  updateBrandLogo,
  removeCartItem,
  submitBid,
  submitBulkFarmQuote,
  submitPropertyListing,
  submitPropertyListingPaymentProof,
  submitSurvey,
  startLiftingApplication,
  attachLiftingForm,
  replaceLiftingCatalogue,
  updateBidStatus,
  updateCartItem,
  updateFarmDeliverySettings,
  updateInventoryItem,
  updatePropertyListingStatus,
  updatePropertyListingAgentPayment,
  updateSurveyDelivery,
  updateSurveyStatus,
  updateSupportTicket,
  updateLiftingVerification,
  upsertPropertyListing,
  upsertSurveyService,
  quoteFarmDeliveryForCheckout,
} from "./server/platform-repository";
import {
  clearSessionCookie,
  readSessionEmail,
  writeSessionCookie,
} from "./server/session";
import { assertLegacyLoginAllowed, clearLegacyLoginFailures, legacyLoginKey, recordLegacyLoginFailure } from "./server/legacy-login-throttle";
import { checkRateLimit, clientIpFromHeaders, rateLimitJsonResponse } from "./server/rate-limit";

export const dynamic = "force-dynamic";

function assertSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) throw new Error("Request origin is required.");

  const host = request.headers.get("host");
  if (!host || new URL(origin).host !== host) {
    throw new Error("Cross-site requests are not allowed.");
  }
}

function jsonError(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return NextResponse.json({ error: message }, {
    status: message.startsWith("Too many sign-in attempts.") ? 429 : status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: NextRequest) {
  try {
    const snapshot = await getSnapshot(await readSessionEmail(request));
    return NextResponse.json({ snapshot }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error, 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const sessionEmail = await readSessionEmail(request);
    const body = await request.json();
    const action = body?.action as string | undefined;
    const payload = body?.payload ?? {};
    const ip = clientIpFromHeaders(request.headers);

    const publicActionLimits: Record<string, { limit: number; windowMs: number; message: string }> = {
      "register": { limit: 8, windowMs: 10 * 60_000, message: "Too many registration attempts. Please try again in a few minutes." },
      "request-password-reset": { limit: 5, windowMs: 10 * 60_000, message: "Too many password reset requests. Please wait a few minutes." },
      "resend-verification": { limit: 5, windowMs: 10 * 60_000, message: "Too many verification email requests. Please wait a few minutes." },
      "submit-bulk-farm-quote": { limit: 5, windowMs: 5 * 60_000, message: "Too many quotation requests. Please wait a few minutes." },
      "quote-farm-delivery": { limit: 30, windowMs: 60_000, message: "Too many delivery quote requests. Please wait a moment." },
    };
    if (action && action in publicActionLimits) {
      const rule = publicActionLimits[action]!;
      const limit = checkRateLimit(`platform:${action}`, ip, rule);
      if (!limit.allowed) return rateLimitJsonResponse(limit.retryAfterSeconds, rule.message);
    }

    switch (action) {
      case "register": {
        const result = await registerUser(sessionEmail, payload);
        const response = NextResponse.json({
          snapshot: result.snapshot,
          message: result.message,
        });
        if (result.sessionEmail) await writeSessionCookie(response, result.sessionEmail);
        return response;
      }
      case "login": {
        const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
        const loginKey = legacyLoginKey(String(payload.email ?? ""), ip);
        assertLegacyLoginAllowed(loginKey);
        let result;
        try {
          result = await loginUser(sessionEmail, payload);
        } catch (error) {
          recordLegacyLoginFailure(loginKey);
          throw error;
        }
        clearLegacyLoginFailures(loginKey);
        const response = NextResponse.json({
          snapshot: result.snapshot,
          message: result.message,
        });
        await writeSessionCookie(response, result.sessionEmail, result.mfaConfirmed);
        return response;
      }
      case "logout": {
        const snapshot = await getSnapshot(null);
        const response = NextResponse.json({
          snapshot,
          message: "You have been signed out.",
        });
        clearSessionCookie(response);
        return response;
      }
      case "add-to-cart":
        return NextResponse.json(await addToCart(sessionEmail, payload));
      case "update-cart-item":
        return NextResponse.json(await updateCartItem(sessionEmail, payload));
      case "remove-cart-item":
        return NextResponse.json(await removeCartItem(sessionEmail, payload));
      case "clear-cart":
        return NextResponse.json(await clearCart(sessionEmail));
      case "quote-farm-delivery":
        return NextResponse.json(await quoteFarmDeliveryForCheckout(sessionEmail, payload));
      case "create-support-ticket":
        return NextResponse.json(await createSupportTicket(sessionEmail, payload));
      case "submit-bulk-farm-quote":
        return NextResponse.json(await submitBulkFarmQuote(sessionEmail, payload));
      case "submit-bid":
        return NextResponse.json(await submitBid(sessionEmail, payload));
      case "submit-property-listing":
        return NextResponse.json(await submitPropertyListing(sessionEmail, payload));
      case "submit-property-listing-payment-proof":
        return NextResponse.json(await submitPropertyListingPaymentProof(sessionEmail, payload));
      case "submit-survey":
        return NextResponse.json(await submitSurvey(sessionEmail, payload));
      case "start-lifting":
        return NextResponse.json(await startLiftingApplication(sessionEmail, payload));
      case "attach-lifting-form":
        return NextResponse.json(await attachLiftingForm(sessionEmail, payload));
      case "update-lifting-verification":
        return NextResponse.json(await updateLiftingVerification(sessionEmail, payload));
      case "replace-lifting-catalogue":
        return NextResponse.json(await replaceLiftingCatalogue(sessionEmail, payload));
      case "update-bid-status":
        return NextResponse.json(await updateBidStatus(sessionEmail, payload));
      case "update-property-listing-status":
        return NextResponse.json(await updatePropertyListingStatus(sessionEmail, payload));
      case "update-property-listing-agent-payment":
        return NextResponse.json(await updatePropertyListingAgentPayment(sessionEmail, payload));
      case "upsert-property-listing":
        return NextResponse.json(await upsertPropertyListing(sessionEmail, payload));
      case "upsert-survey-service":
        return NextResponse.json(await upsertSurveyService(sessionEmail, payload));
      case "update-survey-status":
        return NextResponse.json(await updateSurveyStatus(sessionEmail, payload));
      case "update-survey-delivery":
        return NextResponse.json(await updateSurveyDelivery(sessionEmail, payload));
      case "update-inventory-item":
        return NextResponse.json(await updateInventoryItem(sessionEmail, payload));
      case "update-farm-delivery-settings":
        return NextResponse.json(await updateFarmDeliverySettings(sessionEmail, payload));
      case "update-support-ticket":
        return NextResponse.json(await updateSupportTicket(sessionEmail, payload));
      case "update-profile":
        return NextResponse.json(await updateUserProfile(sessionEmail, payload));
      case "update-brand-logo":
        return NextResponse.json(await updateBrandLogo(sessionEmail, payload));
      case "request-password-reset":
        return NextResponse.json(await requestPasswordReset(payload));
      case "resend-verification":
        return NextResponse.json(await resendVerificationEmail(payload));
      case "reset-password":
        return NextResponse.json(await resetPasswordWithToken(payload));
      case "complete-supabase-auth": {
        const result = await completeSupabaseAuthentication(String(payload.accessToken ?? ""));
        const response = NextResponse.json({ snapshot: result.snapshot, message: result.message });
        await writeSessionCookie(response, result.sessionEmail, result.mfaConfirmed);
        return response;
      }
      case "complete-supabase-mfa-enrollment": {
        const result = await completeSupabaseMfaEnrollment(String(payload.accessToken ?? ""));
        const response = NextResponse.json({ snapshot: result.snapshot, message: result.message });
        await writeSessionCookie(response, result.sessionEmail, result.mfaConfirmed);
        return response;
      }
      default:
        return jsonError(new Error("Unsupported platform action."), 404);
    }
  } catch (error) {
    return jsonError(error);
  }
}

import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readPlatformState } from "./platform-backend";

export const SESSION_COOKIE = "dajem_session";
export const GUEST_ORDERS_COOKIE = "dajem_guest_orders";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;
const ADMIN_MAX_AGE_SECONDS = 60 * 60;
const GUEST_ORDER_MAX_AGE_SECONDS = 60 * 60 * 24;

export function getSessionSecret() {
  const secret = process.env.DAJEM_SESSION_SECRET;
  if (secret) return secret;

  if (process.env.NODE_ENV === "production") {
    throw new Error("DAJEM_SESSION_SECRET must be configured in production.");
  }

  return "dajem-dev-session-secret";
}

function sign(payload: string) {
  return createHmac("sha256", getSessionSecret()).update(payload).digest("hex");
}

type SessionPayload = { email: string; userId: string; sessionVersion: string; mfaConfirmed: boolean; issuedAt: string; version: 2 };

function encode(payload: SessionPayload) {
  const raw = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${raw}.${sign(raw)}`;
}

function decode(token: string) {
  const [raw, signature] = token.split(".");
  if (!raw || !signature) return null;

  const expected = sign(raw);
  if (signature.length !== expected.length) return null;
  const safe = timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  if (!safe) return null;

  try {
    const payload = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as SessionPayload;
    if (payload.version !== 2 || typeof payload.email !== "string" || typeof payload.userId !== "string" || typeof payload.sessionVersion !== "string") return null;

    const issuedAt = Date.parse(payload.issuedAt);
    if (!Number.isFinite(issuedAt)) return null;

    const ageMs = Date.now() - issuedAt;
    if (ageMs < 0 || ageMs > SESSION_MAX_AGE_SECONDS * 1000) return null;

    return payload;
  } catch {
    return null;
  }
}

export async function readSessionEmail(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = decode(token);
  if (!payload) return null;
  const state = await readPlatformState();
  const user = state.users.find((entry) => entry.id === payload.userId && entry.email.toLowerCase() === payload.email.toLowerCase());
  if (!user || !user.emailVerified || (user.sessionVersion ?? "initial") !== payload.sessionVersion) return null;
  if (user.mfaEnabled && !payload.mfaConfirmed) return null;
  if (user.role === "admin" && Date.now() - Date.parse(payload.issuedAt) > ADMIN_MAX_AGE_SECONDS * 1000) return null;
  return user.email;
}

export async function writeSessionCookie(response: NextResponse, email: string, mfaConfirmed = false) {
  const state = await readPlatformState();
  const user = state.users.find((entry) => entry.email.toLowerCase() === email.toLowerCase());
  if (!user?.emailVerified || (user.mfaEnabled && !mfaConfirmed)) throw new Error("Account verification is required before signing in.");
  const maxAge = user.role === "admin" ? ADMIN_MAX_AGE_SECONDS : SESSION_MAX_AGE_SECONDS;
  response.cookies.set(SESSION_COOKIE, encode({ email: user.email, userId: user.id, sessionVersion: user.sessionVersion ?? "initial", mfaConfirmed, issuedAt: new Date().toISOString(), version: 2 }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(0),
  });
}

type GuestOrderEntry = { txRef: string; invoiceNumber: string; issuedAt: string };

export function readGuestOrders(request: NextRequest): GuestOrderEntry[] {
  const token = request.cookies.get(GUEST_ORDERS_COOKIE)?.value;
  if (!token) return [];
  const [raw, signature] = token.split(".");
  if (!raw || !signature) return [];

  const expected = sign(raw);
  if (signature.length !== expected.length) return [];
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return [];

  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { orders?: GuestOrderEntry[] };
    if (!Array.isArray(parsed.orders)) return [];
    const now = Date.now();
    return parsed.orders.filter((entry) => {
      if (!entry || typeof entry.txRef !== "string" || typeof entry.invoiceNumber !== "string") return false;
      const issuedAt = Date.parse(entry.issuedAt);
      return Number.isFinite(issuedAt) && now - issuedAt >= 0 && now - issuedAt <= GUEST_ORDER_MAX_AGE_SECONDS * 1000;
    });
  } catch {
    return [];
  }
}

export function hasGuestOrderAccess(request: NextRequest, query: { txRef?: string; invoiceNumber?: string }) {
  const orders = readGuestOrders(request);
  return orders.some((entry) => (
    (query.txRef && entry.txRef === query.txRef)
    || (query.invoiceNumber && entry.invoiceNumber === query.invoiceNumber)
  ));
}

export function writeGuestOrderCookie(
  response: NextResponse,
  request: NextRequest,
  entry: { txRef: string; invoiceNumber: string },
) {
  const existing = readGuestOrders(request).filter((item) => item.txRef !== entry.txRef);
  const nextOrders: GuestOrderEntry[] = [
    { txRef: entry.txRef, invoiceNumber: entry.invoiceNumber, issuedAt: new Date().toISOString() },
    ...existing,
  ].slice(0, 10);

  const raw = Buffer.from(JSON.stringify({ orders: nextOrders }), "utf8").toString("base64url");
  const signed = `${raw}.${sign(raw)}`;

  response.cookies.set(GUEST_ORDERS_COOKIE, signed, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GUEST_ORDER_MAX_AGE_SECONDS,
  });
}

import { createHash, randomBytes, randomUUID } from "node:crypto";
import type {
  ApprovalStatus,
  Bid,
  BidStatus,
  CartItem,
  CommunicationLog,
  DashboardSnapshot,
  InventoryItem,
  InventoryCategory,
  InventoryStockStatus,
  Order,
  PaymentIntent,
  PaymentApp,
  PaymentProvider,
  PaymentPurpose,
  PlatformState,
  PropertyCategory,
  PropertyListing,
  PropertyType,
  HomesListingGroup,
  ResidenceType,
  AgentListingPaymentStatus,
  FarmDeliverySettings,
  LiftingCatalogueEstate,
  ServerUser,
  SupportTicketCategory,
  SupportTicketStatus,
  SurveyService,
  SurveyRequest,
  SurveyDeliveryStatus,
  SurveyStatus,
  User,
} from "../store";
import { shippingWeightKg } from "../store";
import { normalizeFarmDeliveryInput, quoteFarmDelivery, type FarmDeliveryInput } from "../farm-delivery";
import { getIntegrationStatus, getSupabaseAdminClient, getSupabaseAuthClient, getSupabaseMediaBucket, getSupabaseStorageBucket, hashPassword, publicUser, readLiftingCatalogue, readPlatformState, updatePlatformState, writeLiftingCatalogue } from "./platform-backend";
import { hostingerMediaExists } from "./media-storage";
import { propertyListingForViewer } from "./public-listing";
import { mockPaymentsAllowed } from "../payment-policy";
import { canonicalizeLiftingPlotInput } from "../lifting-estates";

function nowIso() {
  return new Date().toISOString();
}

function formatDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-NG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function makeId(prefix: string) {
  return `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function makeCustomerId() {
  return `DAJ-${nowIso().slice(0, 10).replace(/-/g, "")}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function verificationToken() {
  return randomBytes(32).toString("base64url");
}

function publicAppUrl() {
  return (process.env.DAJEM_PUBLIC_APP_URL?.trim() || "https://dajemgroup.com").replace(/\/$/, "");
}

function safeReturnPath(rawPath?: string) {
  const value = String(rawPath ?? "").trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/dashboard";
  }
  return value.slice(0, 240);
}

function supabaseAuthRedirect(path: string) {
  const url = new URL("/auth/supabase", publicAppUrl());
  url.searchParams.set("next", safeReturnPath(path));
  return url.toString();
}

async function sendAccountEmail(input: { to: string; subject: string; html: string }) {
  const apiKey = process.env.DAJEM_RESEND_API_KEY?.trim();
  const from = process.env.DAJEM_EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    throw new Error("Email verification is not configured yet. Please contact DAJEM support.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: input.to, subject: input.subject, html: input.html }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("We could not send the email right now. Please try again shortly.");
}

async function sendVerificationEmail(user: Pick<ServerUser, "name" | "email">, rawToken: string, returnUrl?: string) {
  const confirmationUrl = new URL("/auth/verify", publicAppUrl());
  confirmationUrl.searchParams.set("email", user.email);
  confirmationUrl.searchParams.set("token", rawToken);
  const nextPath = safeReturnPath(returnUrl);
  if (nextPath !== "/dashboard") {
    confirmationUrl.searchParams.set("next", nextPath);
  }
  await sendAccountEmail({
    to: user.email,
    subject: "Verify your DAJEM account",
    html: `<p>Hello ${user.name},</p><p>Please verify your DAJEM account to sign in.</p><p><a href="${confirmationUrl.toString()}">Verify my email</a></p><p>This link expires in 24 hours.</p>`,
  });
}

function appendAuditLog(state: PlatformState, input: {
  actor: User;
  action: string;
  detail: string;
  targetUserId?: string;
}) {
  state.auditLogs.unshift({
    id: makeId("AUD"),
    actorUserId: input.actor.id,
    actorEmail: input.actor.email,
    targetUserId: input.targetUserId,
    action: input.action,
    detail: input.detail,
    createdAt: nowIso(),
  });
  state.auditLogs.splice(1000);
}

function invoicePrefix(app: PaymentApp) {
  return app === "farms" ? "DF" : app === "homes" ? "DH" : "DS";
}

function makeInvoiceNumber(state: PlatformState, app: PaymentApp) {
  const dateKey = nowIso().slice(0, 10).replace(/-/g, "");
  const prefix = `${invoicePrefix(app)}${dateKey}`;
  const serial = [...state.orders, ...state.paymentIntents].reduce((highest, entry) => {
    const value = entry.invoiceNumber;
    if (!value?.startsWith(prefix)) return highest;
    const number = Number(value.slice(prefix.length));
    return Number.isSafeInteger(number) ? Math.max(highest, number) : highest;
  }, 0) + 1;
  return `${prefix}${String(serial).padStart(6, "0")}`;
}

function listingGroupFor(type: PropertyType, category: PropertyCategory, group?: HomesListingGroup) {
  if (group) return group;
  if (category === "land") return type === "sale" ? "land-sale" : "land-lease";
  if (type === "short-let" || category === "short-let" || category === "suite") return "short-let";
  return type === "sale" ? "house-sale" : "house-rent";
}

const farmsImageUrl = "/images/farms-hero-farm-v2.jpg";
const homesImageUrl = "/images/homes-hero-suite-v2.jpg";
const orbitalImageUrl = "/images/orbital-hero-field-v2.jpg";
const PROPERTY_LISTING_FEE = 20000;
const MAX_PROPERTY_GALLERY_PHOTOS = 6;

function isSafeImageUrl(value: string): boolean {
  if (!value || value.length > 500) return false;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function sanitizePropertyGallery(
  primaryUrl?: string,
  extraUrls?: string[],
  fallback = homesImageUrl,
): { imageUrl: string; imageUrls: string[] } {
  const seen = new Set<string>();
  const gallery: string[] = [];
  const candidates = [
    ...(typeof primaryUrl === "string" ? [primaryUrl] : []),
    ...(Array.isArray(extraUrls) ? extraUrls : []),
  ];

  for (const candidate of candidates) {
    const cleaned = String(candidate ?? "").trim();
    if (!cleaned || !isSafeImageUrl(cleaned) || seen.has(cleaned)) continue;
    seen.add(cleaned);
    gallery.push(cleaned);
    if (gallery.length >= MAX_PROPERTY_GALLERY_PHOTOS) break;
  }

  if (gallery.length === 0) {
    return { imageUrl: fallback, imageUrls: [fallback] };
  }

  return { imageUrl: gallery[0]!, imageUrls: gallery };
}

function getCurrentUser(state: PlatformState, sessionEmail: string | null) {
  if (!sessionEmail) return null;
  return state.users.find((user) => normalizeEmail(user.email) === normalizeEmail(sessionEmail)) ?? null;
}

function requireUser(state: PlatformState, sessionEmail: string | null) {
  const currentUser = getCurrentUser(state, sessionEmail);
  if (!currentUser) {
    throw new Error("Please log in to continue.");
  }
  return currentUser;
}

function requireAdmin(state: PlatformState, sessionEmail: string | null) {
  const currentUser = requireUser(state, sessionEmail);
  if (currentUser.role !== "admin") {
    throw new Error("Admin access is required for this action.");
  }
  return currentUser;
}

function requirePrincipalConsultant(state: PlatformState, sessionEmail: string | null) {
  const user = requireAdmin(state, sessionEmail);
  const principalEmail = normalizeEmail(process.env.DAJEM_PRINCIPAL_CONSULTANT_EMAIL ?? "");
  if (!principalEmail || normalizeEmail(user.email) !== principalEmail) {
    throw new Error("Principal Consultant approval is required for lifting verification.");
  }
  return user;
}

function approvedLiftingEstate(catalogue: LiftingCatalogueEstate[], estateId: string) {
  return catalogue.find((estate) => estate.id === estateId && estate.approved) ?? null;
}

function findApprovedLiftingPlot(catalogue: LiftingCatalogueEstate[], estateId: string, rawPlotNumber: string, courtId?: string) {
  const estate = approvedLiftingEstate(catalogue, estateId);
  const canonical = canonicalizeLiftingPlotInput(estateId, rawPlotNumber, courtId);
  if (!estate || !canonical) return null;

  const hasSubEstates = Boolean(estate.subEstates && estate.subEstates.length > 0);
  const subEstate = courtId
    ? estate.subEstates?.find(
        (item) => item.id === courtId || item.name.toLowerCase() === courtId.toLowerCase(),
      )
    : undefined;

  // When an estate has sub-estates and the user passed a courtId that doesn't exist, fail closed.
  if (hasSubEstates && courtId && !subEstate) return null;

  const normalizedRaw = rawPlotNumber.trim().toUpperCase();
  const scopedPlots = subEstate
    ? estate.plots.filter((entry) => entry.layout === subEstate.layout || entry.layout === subEstate.name)
    : estate.plots;

  const plot = scopedPlots.find((entry) => {
    if (entry.excluded) return false;
    return entry.number.toUpperCase() === canonical.toUpperCase() || entry.number.toUpperCase() === normalizedRaw;
  }) ?? null;

  if (!plot) return null;
  const resolvedSubEstate = subEstate ?? estate.subEstates?.find(
    (item) => item.layout === plot.layout || item.name === plot.layout,
  );
  return { estate, plot, subEstate: resolvedSubEstate };
}

export async function listApprovedLiftingEstates(_sessionEmail?: string | null) {
  const catalogue = await readLiftingCatalogue();
  return catalogue
    .filter((estate) => estate.approved && estate.plots.some((plot) => !plot.excluded))
    .map(({ id, name, subEstates }) => ({ id, name, subEstates }));
}

export async function lookupApprovedLiftingPlot(
  _sessionEmail: string | null | undefined,
  estateId: string,
  plotNumber: string,
  courtId?: string,
) {
  const catalogue = await readLiftingCatalogue();
  const match = findApprovedLiftingPlot(catalogue, estateId, plotNumber, courtId);
  return match
    ? {
        number: match.plot.number,
        areaSqm: match.plot.areaSqm,
        layout: match.plot.layout,
        use: match.plot.use,
        courtName: match.subEstate?.name,
      }
    : null;
}

const supportTicketCategories: SupportTicketCategory[] = ["Order & Delivery", "Survey", "Homes", "Account", "General"];
const supportTicketStatuses: SupportTicketStatus[] = ["Open", "In Progress", "Resolved", "Closed"];

function buildEmailLog(userEmail: string, subject: string, message: string): CommunicationLog {
  return {
    id: randomUUID(),
    userEmail,
    channel: "email",
    subject,
    message,
    createdAt: nowIso(),
  };
}

function addTwoFactorSetupPrompt(state: PlatformState, user: ServerUser) {
  const subject = "Finish account verification";
  const alreadyPrompted = state.communicationLogs.some((log) => log.userEmail === user.email && log.subject === subject);
  if (user.mfaEnabled || alreadyPrompted) return;
  state.communicationLogs.unshift(buildEmailLog(
    user.email,
    subject,
    "Your email is confirmed. Open Profile in your dashboard, add Google Authenticator, and enter its six-digit code to receive your Verified client badge.",
  ));
  state.communicationLogs.splice(1000);
}

function accessTokenAssuranceLevel(accessToken: string) {
  try {
    const payload = accessToken.split(".")[1];
    if (!payload) return "aal1";
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { aal?: unknown };
    return claims.aal === "aal2" ? "aal2" : "aal1";
  } catch {
    return "aal1";
  }
}

function deriveStockStatus(availableUnits: number): InventoryStockStatus {
  if (availableUnits <= 0) return "Out of Stock";
  if (availableUnits <= 12) return "Low Stock";
  return "In Stock";
}

function cartLineMatches(item: CartItem, productId: string, variantKey?: string) {
  return item.productId === productId && (item.variantKey ?? "") === (variantKey ?? "");
}

function cleanVariant(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function positiveWholeNumber(value: unknown, field: string) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new Error(`${field} must be a whole number greater than zero.`);
  }
  return number;
}

function optionalNonNegativeWholeNumber(value: unknown) {
  if (value === undefined || value === null || value === "") return undefined;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new Error("Bedrooms and bathrooms must be whole numbers.");
  }
  return number;
}

function documentStoragePrefix(email: string) {
  const safeEmail = normalizeEmail(email)
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "file";
  return `survey-documents/${safeEmail}/`;
}

function isOwnedDocumentStoragePath(email: string, storagePath: string) {
  const prefix = documentStoragePrefix(email);
  return storagePath.startsWith(prefix) || storagePath.startsWith(`local-preview/${prefix}`);
}

async function assertStoredLiftingDocument(email: string, storagePath: string) {
  if (!isOwnedDocumentStoragePath(email, storagePath)) throw new Error("The document does not belong to this account.");
  if (storagePath.startsWith("local-preview/")) {
    if (process.env.NODE_ENV === "production") throw new Error("Upload the actual document before continuing.");
    return;
  }
  const client = getSupabaseAdminClient();
  if (!client) throw new Error("Document storage is unavailable. Please try again later.");
  const separator = storagePath.lastIndexOf("/");
  const folder = storagePath.slice(0, separator);
  const filename = storagePath.slice(separator + 1);
  const { data, error } = await client.storage.from(getSupabaseStorageBucket()).list(folder, { search: filename, limit: 20 });
  if (error || !data?.some((entry) => entry.name === filename)) throw new Error("The uploaded document could not be verified in storage.");
}

function cloneCartItem(
  item: InventoryItem,
  quantity: number,
  variant?: { variantKey?: string; variantLabel?: string },
): CartItem {
  return {
    productId: item.productId,
    variantKey: variant?.variantKey,
    variantLabel: variant?.variantLabel,
    name: item.name,
    category: item.category,
    price: item.promoPrice ?? item.price,
    quantity,
    description: item.description,
    stockStatus: item.stockStatus,
    imageBg: item.imageBg,
    imageUrl: item.imageUrl,
    age: item.age,
    weight: item.weight,
    shippingWeightKg: item.shippingWeightKg,
    originalPrice: item.originalPrice,
    promoPrice: item.promoPrice,
    promoEndsAt: item.promoEndsAt,
    promoLabel: item.promoLabel,
  };
}

function snapshotFor(state: PlatformState, sessionEmail: string | null): DashboardSnapshot {
  const currentUser = getCurrentUser(state, sessionEmail);
  if (!currentUser) {
    const publicProperties = state.propertyListings
      .filter((listing) => listing.status === "Approved")
      .map((listing) => propertyListingForViewer(listing, null));

    return {
      currentUser: null,
      users: [],
      cart: [],
      orders: [],
      bids: [],
      surveys: [],
      inventory: state.inventory,
      propertyListings: publicProperties,
      surveyServices: state.surveyServices.filter((service) => service.status === "Approved"),
      communicationLogs: [],
      supportTickets: [],
      auditLogs: [],
      farmDeliverySettings: state.farmDeliverySettings,
      brandLogoUrl: state.brandLogoUrl,
      integrations: getIntegrationStatus(),
    };
  }
  const isAdmin = currentUser?.role === "admin";
  const email = currentUser?.email ?? "";
  const visibleProperties = isAdmin
    ? state.propertyListings
    : state.propertyListings.filter((listing) => (
        listing.status === "Approved"
        || (email && normalizeEmail(listing.submittedByEmail ?? "") === normalizeEmail(email))
      )).map((listing) => propertyListingForViewer(listing, email));

  return {
    currentUser: currentUser ? publicUser(currentUser) : null,
    users: isAdmin ? state.users.map(publicUser) : [],
    cart: email ? state.carts[email] ?? [] : [],
    orders: isAdmin ? state.orders : state.orders.filter((order) => normalizeEmail(order.userEmail) === normalizeEmail(email)),
    bids: isAdmin ? state.bids : state.bids.filter((bid) => normalizeEmail(bid.userEmail) === normalizeEmail(email)),
    surveys: isAdmin ? state.surveys : state.surveys.filter((survey) => normalizeEmail(survey.userEmail) === normalizeEmail(email)),
    inventory: state.inventory,
    propertyListings: visibleProperties,
    surveyServices: isAdmin
      ? state.surveyServices
      : state.surveyServices.filter((service) => service.status === "Approved"),
    communicationLogs: isAdmin
      ? state.communicationLogs
      : state.communicationLogs.filter((log) => normalizeEmail(log.userEmail) === normalizeEmail(email)),
    farmDeliverySettings: state.farmDeliverySettings,
    supportTickets: isAdmin
      ? state.supportTickets
      : state.supportTickets.filter((ticket) => normalizeEmail(ticket.userEmail) === normalizeEmail(email)),
    auditLogs: isAdmin ? state.auditLogs : [],
    brandLogoUrl: state.brandLogoUrl,
    integrations: getIntegrationStatus(),
  };
}

export async function getSnapshot(sessionEmail: string | null) {
  const state = await readPlatformState();
  return snapshotFor(state, sessionEmail);
}

export async function quoteFarmDeliveryForCheckout(sessionEmail: string | null, payload: FarmDeliveryInput) {
  const state = await readPlatformState();
  return {
    quote: quoteFarmDelivery(payload),
    snapshot: snapshotFor(state, sessionEmail),
  };
}

export async function updateFarmDeliverySettings(sessionEmail: string | null, payload: FarmDeliverySettings) {
  const { state } = await updatePlatformState((draft) => {
    const admin = requireAdmin(draft, sessionEmail);
    draft.farmDeliverySettings = {
      stateRates: [],
      restOfCountryFee: 0,
      whatsappNumber: String(payload.whatsappNumber ?? "").replace(/\D/g, "").slice(0, 15),
    };
    appendAuditLog(draft, { actor: publicUser(admin), action: "Farm delivery contact updated", detail: "Delivery support contact changed." });
  });
  return { snapshot: snapshotFor(state, sessionEmail), message: "Farm delivery contact saved." };
}

export async function createSupportTicket(
  sessionEmail: string | null,
  payload: { category: SupportTicketCategory; subject: string; message: string; orderId?: string },
) {
  const { state } = await updatePlatformState((draft) => {
    const user = requireUser(draft, sessionEmail);
    const subject = String(payload.subject ?? "").trim().slice(0, 140);
    const message = String(payload.message ?? "").trim().slice(0, 3000);
    if (!subject || !message) throw new Error("Add a subject and describe how we can help.");
    if (!supportTicketCategories.includes(payload.category)) throw new Error("Select a valid support category.");
    const createdAt = nowIso();
    draft.supportTickets.unshift({
      id: makeId("SUP"),
      userEmail: user.email,
      userName: user.name,
      category: payload.category,
      subject,
      message,
      orderId: String(payload.orderId ?? "").trim().slice(0, 80) || undefined,
      status: "Open",
      createdAt,
      updatedAt: createdAt,
    });
  });
  return { snapshot: snapshotFor(state, sessionEmail), message: "Support ticket submitted." };
}

export async function updateSupportTicket(
  sessionEmail: string | null,
  payload: { ticketId: string; status: SupportTicketStatus; adminNote?: string },
) {
  const { state } = await updatePlatformState((draft) => {
    requireAdmin(draft, sessionEmail);
    const ticket = draft.supportTickets.find((entry) => entry.id === payload.ticketId);
    if (!ticket) throw new Error("Support ticket not found.");
    if (!supportTicketStatuses.includes(payload.status)) throw new Error("Select a valid ticket status.");
    ticket.status = payload.status;
    ticket.adminNote = String(payload.adminNote ?? "").trim().slice(0, 3000) || undefined;
    ticket.updatedAt = nowIso();
  });
  return { snapshot: snapshotFor(state, sessionEmail), message: "Support ticket updated." };
}

export async function registerUser(
  sessionEmail: string | null,
  payload: {
    name: string;
    email: string;
    phone: string;
    country: string;
    address: string;
    state: string;
    localGovernment: string;
    password: string;
    returnUrl?: string;
  },
) {
  const email = normalizeEmail(String(payload.email ?? ""));
  const name = String(payload.name ?? "").trim();
  const phone = String(payload.phone ?? "").trim();
  const country = String(payload.country ?? "").trim();
  const address = String(payload.address ?? "").trim();
  const stateName = String(payload.state ?? "").trim();
  const localGovernment = String(payload.localGovernment ?? "").trim();
  const password = String(payload.password ?? "").trim();
  const returnPath = safeReturnPath(payload.returnUrl);

  if (!name || !email || !phone || !country || !address || !stateName || !localGovernment || !password) {
    throw new Error("Please complete all signup fields.");
  }

  if (!/^\+[1-9]\d{6,14}$/.test(phone)) {
    throw new Error("Please enter a valid phone number.");
  }

  if (password.length < 8) {
    throw new Error("Please use a password with at least 8 characters.");
  }

  const existingState = await readPlatformState();
  if (existingState.users.some((user) => normalizeEmail(user.email) === email)) {
    throw new Error("An account already exists for that email.");
  }

  const supabaseAuth = getSupabaseAuthClient();
  if (supabaseAuth) {
    const { data, error } = await supabaseAuth.auth.signUp({
      email,
      password,
      options: {
        data: { name, phone, country, address, state: stateName, local_government: localGovernment },
        emailRedirectTo: supabaseAuthRedirect(returnPath),
      },
    });
    if (error || !data.user) throw new Error(error?.message ?? "Unable to create your secure account.");
    const authUser = data.user;
    const { state } = await updatePlatformState((draft) => {
      if (draft.users.some((user) => normalizeEmail(user.email) === email)) throw new Error("An account already exists for that email.");
      const user: ServerUser = {
        id: makeCustomerId(), authUserId: authUser.id, name, email, phone, country, address, state: stateName, localGovernment,
        role: "user", createdAt: nowIso(), emailVerified: Boolean(authUser.email_confirmed_at), mfaEnabled: false, passwordSalt: "supabase-auth", passwordHash: "supabase-auth",
      };
      draft.users.unshift(user);
      draft.carts[user.email] = draft.carts[user.email] ?? [];
      appendAuditLog(draft, { actor: publicUser(user), targetUserId: user.id, action: "Account registered", detail: "Supabase email confirmation requested." });
    });
    return { sessionEmail: null, snapshot: snapshotFor(state, null), message: "Check your email and verify your account before signing in." };
  }

  // Do not persist a pending account unless we can actually send its confirmation link.
  if (!process.env.DAJEM_RESEND_API_KEY?.trim() || !process.env.DAJEM_EMAIL_FROM?.trim()) {
    throw new Error("Email verification is not configured yet. Please contact DAJEM support.");
  }

  const rawToken = verificationToken();
  const tokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const { result, state } = await updatePlatformState(async (draft) => {
    const exists = draft.users.some((user) => normalizeEmail(user.email) === email);
    if (exists) {
      throw new Error("An account already exists for that email.");
    }

    const passwordSalt = randomUUID();
    const user: ServerUser = {
      id: makeCustomerId(),
      name,
      email,
      phone,
      country,
      address,
      state: stateName,
      localGovernment,
      role: "user",
      createdAt: nowIso(),
      emailVerified: false,
      emailVerificationTokenHash: tokenHash(rawToken),
      emailVerificationExpiresAt: tokenExpiresAt,
      emailVerificationSentAt: nowIso(),
      passwordSalt,
      passwordHash: hashPassword(password, passwordSalt),
    };

    draft.users.unshift(user);
    draft.carts[user.email] = draft.carts[user.email] ?? [];

    appendAuditLog(draft, {
      actor: publicUser(user),
      targetUserId: user.id,
      action: "Account registered",
      detail: "Account created and waiting for email verification.",
    });

    return { user };
  });

  await sendVerificationEmail(result.user, rawToken, returnPath);

  return {
    sessionEmail: null,
    snapshot: snapshotFor(state, null),
    message: "Check your email and verify your account before signing in.",
  };
}

export async function resendVerificationEmail(payload: { email: string; returnUrl?: string }) {
  const email = normalizeEmail(payload.email);
  const returnPath = safeReturnPath(payload.returnUrl);
  if (!email) throw new Error("Enter your email address first.");
  const supabaseAuth = getSupabaseAuthClient();
  const state = await readPlatformState();
  const existingUser = state.users.find((user) => normalizeEmail(user.email) === email);
  if (supabaseAuth && existingUser?.authUserId && !existingUser.emailVerified) {
    const { error } = await supabaseAuth.auth.resend({ type: "signup", email, options: { emailRedirectTo: supabaseAuthRedirect(returnPath) } });
    if (error) throw new Error("We could not send the verification email right now. Please try again shortly.");
    return { message: "If that address has an unverified DAJEM account, a verification email has been sent." };
  }
  if (!process.env.DAJEM_RESEND_API_KEY?.trim() || !process.env.DAJEM_EMAIL_FROM?.trim()) {
    throw new Error("Email verification is not configured yet. Please contact DAJEM support.");
  }

  const rawToken = verificationToken();
  const { result } = await updatePlatformState((draft) => {
    const user = draft.users.find((entry) => normalizeEmail(entry.email) === email);
    if (!user || user.emailVerified) return { user: null as ServerUser | null };
    if (user.emailVerificationSentAt && Date.now() - Date.parse(user.emailVerificationSentAt) < 2 * 60 * 1000) {
      throw new Error("Please wait two minutes before requesting another verification email.");
    }
    user.emailVerificationTokenHash = tokenHash(rawToken);
    user.emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    user.emailVerificationSentAt = nowIso();
    appendAuditLog(draft, { actor: publicUser(user), targetUserId: user.id, action: "Verification email resent", detail: "A new email verification link was requested." });
    return { user };
  });

  if (result.user) await sendVerificationEmail(result.user, rawToken, returnPath);
  return { message: "If that address has an unverified DAJEM account, a verification email has been sent." };
}

export async function loginUser(
  sessionEmail: string | null,
  payload: { email: string; password: string },
) {
  const email = normalizeEmail(String(payload.email ?? ""));
  const password = String(payload.password ?? "").trim();

  if (!email || !password) {
    throw new Error("Please provide both email and password.");
  }

  const state = await readPlatformState();
  const existingUser = state.users.find((entry) => normalizeEmail(entry.email) === email);
  const supabaseAuth = getSupabaseAuthClient();
  if (supabaseAuth && existingUser?.authUserId) {
    const { data, error } = await supabaseAuth.auth.signInWithPassword({ email, password });
    if (error || !data.user) throw new Error(error?.message ?? "Invalid email or password.");
    if (!data.user.email_confirmed_at) throw new Error("Please verify your email before signing in.");
    return completeSupabaseAuthentication(data.session?.access_token ?? "");
  }

  const user = existingUser;
  if (!user) {
    throw new Error("Invalid email or password.");
  }
  if (!user.emailVerified) {
    throw new Error("Please verify your email before signing in.");
  }

  const hash = hashPassword(password, user.passwordSalt);
  if (hash !== user.passwordHash) {
    throw new Error("Invalid email or password.");
  }

  return {
    sessionEmail: user.email,
    mfaConfirmed: false,
    snapshot: snapshotFor(state, user.email),
    message: `Welcome back, ${user.name}.`,
  };
}

export async function completeSupabaseAuthentication(accessToken: string) {
  const admin = getSupabaseAdminClient();
  if (!admin || !accessToken) throw new Error("Supabase authentication is not configured yet.");
  const { data, error } = await admin.auth.getUser(accessToken);
  const authUser = data.user;
  if (error || !authUser?.email || !authUser.email_confirmed_at) throw new Error("Your email must be verified before you can sign in.");
  const email = normalizeEmail(authUser.email);
  const assuranceLevel = accessTokenAssuranceLevel(accessToken);
  const hasVerifiedFactor = Boolean(authUser.factors?.some((factor) => factor.status === "verified"));
  const { state } = await updatePlatformState((draft) => {
    const user = draft.users.find((entry) => entry.authUserId === authUser.id || normalizeEmail(entry.email) === email);
    if (!user) throw new Error("Your customer profile is not ready yet. Please contact DAJEM support.");
    if ((user.mfaEnabled || hasVerifiedFactor) && assuranceLevel !== "aal2") throw new Error("Google Authenticator confirmation is required for this account.");
    if (user.authUserId && user.authUserId !== authUser.id) user.sessionVersion = randomUUID();
    user.authUserId = authUser.id;
    user.emailVerified = true;
    if (hasVerifiedFactor) user.mfaEnabled = true;
    addTwoFactorSetupPrompt(draft, user);
    appendAuditLog(draft, { actor: publicUser(user), targetUserId: user.id, action: "Supabase account verified", detail: "Supabase Auth confirmed the customer email." });
  });
  return { sessionEmail: email, mfaConfirmed: assuranceLevel === "aal2", snapshot: snapshotFor(state, email), message: "Your email is confirmed. Set up Google Authenticator in Profile to receive your verified badge." };
}

export async function completeSupabaseMfaEnrollment(accessToken: string) {
  const admin = getSupabaseAdminClient();
  if (!admin || !accessToken) throw new Error("Supabase authentication is not configured yet.");
  const { data, error } = await admin.auth.getUser(accessToken);
  const authUser = data.user;
  if (error || !authUser?.email || !authUser.email_confirmed_at) throw new Error("Your email must be verified before enabling two-factor authentication.");
  if (accessTokenAssuranceLevel(accessToken) !== "aal2") throw new Error("Enter a current Google Authenticator code to finish setup.");

  const email = normalizeEmail(authUser.email);
  const { state } = await updatePlatformState((draft) => {
    const user = draft.users.find((entry) => entry.authUserId === authUser.id || normalizeEmail(entry.email) === email);
    if (!user) throw new Error("Your customer profile is not ready yet. Please contact DAJEM support.");
    user.authUserId = authUser.id;
    user.emailVerified = true;
    user.mfaEnabled = true;
    user.sessionVersion = randomUUID();
    appendAuditLog(draft, { actor: publicUser(user), targetUserId: user.id, action: "Google Authenticator enabled", detail: "Two-factor authentication was confirmed through Supabase Auth." });
    draft.communicationLogs.unshift(buildEmailLog(user.email, "Account verified", "Google Authenticator is active. Your DAJEM account now carries the Verified client badge."));
    draft.communicationLogs.splice(1000);
  });
  return { sessionEmail: email, mfaConfirmed: true, snapshot: snapshotFor(state, email), message: "Google Authenticator is active and your account is verified." };
}

export async function verifyUserEmail(payload: { email: string; token: string }) {
  const email = normalizeEmail(payload.email);
  const hash = tokenHash(String(payload.token ?? ""));
  const { result, state } = await updatePlatformState((draft) => {
    const user = draft.users.find((entry) => normalizeEmail(entry.email) === email);
    if (!user || !user.emailVerificationTokenHash || user.emailVerificationTokenHash !== hash) {
      throw new Error("This verification link is invalid or has already been used.");
    }
    if (!user.emailVerificationExpiresAt || Date.parse(user.emailVerificationExpiresAt) < Date.now()) {
      throw new Error("This verification link has expired. Please request a new link.");
    }
    user.emailVerified = true;
    addTwoFactorSetupPrompt(draft, user);
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    user.emailVerificationSentAt = undefined;
    appendAuditLog(draft, {
      actor: publicUser(user), targetUserId: user.id, action: "Email verified", detail: "Account email confirmation completed.",
    });
    return user;
  });
  return { sessionEmail: result.email, snapshot: snapshotFor(state, result.email) };
}

export async function requestPasswordReset(payload: { email: string }) {
  const email = normalizeEmail(payload.email);
  if (!email) throw new Error("Enter your email address.");
  const supabaseAuth = getSupabaseAuthClient();
  const currentState = await readPlatformState();
  const existingUser = currentState.users.find((user) => normalizeEmail(user.email) === email);
  if (supabaseAuth && existingUser?.authUserId) {
    const { error } = await supabaseAuth.auth.resetPasswordForEmail(email, { redirectTo: supabaseAuthRedirect("/auth/reset") });
    if (error) throw new Error("We could not send the recovery email right now. Please try again shortly.");
    return { message: "If that address has a DAJEM account, a password reset link has been sent." };
  }
  const rawToken = verificationToken();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const { result } = await updatePlatformState((draft) => {
    const user = draft.users.find((entry) => normalizeEmail(entry.email) === email);
    if (!user || !user.emailVerified) return { user: null as ServerUser | null };
    user.passwordResetTokenHash = tokenHash(rawToken);
    user.passwordResetExpiresAt = expiresAt;
    appendAuditLog(draft, { actor: publicUser(user), targetUserId: user.id, action: "Password reset requested", detail: "A password recovery link was requested." });
    return { user };
  });
  if (result.user) {
    const resetUrl = new URL("/auth/reset", publicAppUrl());
    resetUrl.searchParams.set("email", result.user.email);
    resetUrl.searchParams.set("token", rawToken);
    await sendAccountEmail({
      to: result.user.email,
      subject: "Reset your DAJEM password",
      html: `<p>Hello ${result.user.name},</p><p><a href="${resetUrl.toString()}">Reset my password</a></p><p>This link expires in one hour. If you did not request it, you can ignore this email.</p>`,
    });
  }
  return { message: "If that address has a verified DAJEM account, a password reset link has been sent." };
}

export async function resetPasswordWithToken(payload: { email: string; token: string; password: string }) {
  const email = normalizeEmail(payload.email);
  const password = String(payload.password ?? "");
  if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
  const { state } = await updatePlatformState((draft) => {
    const user = draft.users.find((entry) => normalizeEmail(entry.email) === email);
    if (!user || !user.passwordResetTokenHash || user.passwordResetTokenHash !== tokenHash(String(payload.token ?? ""))) {
      throw new Error("This password reset link is invalid or has already been used.");
    }
    if (!user.passwordResetExpiresAt || Date.parse(user.passwordResetExpiresAt) < Date.now()) throw new Error("This password reset link has expired.");
    const salt = randomUUID();
    user.passwordSalt = salt;
    user.passwordHash = hashPassword(password, salt);
    user.sessionVersion = randomUUID();
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    appendAuditLog(draft, { actor: publicUser(user), targetUserId: user.id, action: "Password reset completed", detail: "The account password was changed using an email recovery link." });
  });
  return { snapshot: snapshotFor(state, null), message: "Password reset successful. You can now sign in." };
}

export async function updateUserProfile(sessionEmail: string | null, payload: {
  name: string; phone: string; country: string; address: string; state: string; localGovernment: string;
}) {
  const { state } = await updatePlatformState((draft) => {
    const user = requireUser(draft, sessionEmail);
    const name = String(payload.name ?? "").trim().slice(0, 120);
    const phone = String(payload.phone ?? "").trim();
    const country = String(payload.country ?? "").trim().slice(0, 80);
    const address = String(payload.address ?? "").trim().slice(0, 400);
    const stateName = String(payload.state ?? "").trim().slice(0, 80);
    const localGovernment = String(payload.localGovernment ?? "").trim().slice(0, 120);
    if (!name || !/^\+[1-9]\d{6,14}$/.test(phone) || !country || !address || !stateName || !localGovernment) {
      throw new Error("Please provide a name, valid phone number, and complete address.");
    }
    user.name = name; user.phone = phone; user.country = country; user.address = address; user.state = stateName; user.localGovernment = localGovernment;
    appendAuditLog(draft, {
      actor: publicUser(user), targetUserId: user.id, action: "Profile updated", detail: "Contact address or profile details were updated by the account owner.",
    });
  });
  return { snapshot: snapshotFor(state, sessionEmail), message: "Your profile has been updated." };
}

export async function updateBrandLogo(sessionEmail: string | null, payload: { imageUrl: string }) {
  const { state } = await updatePlatformState((draft) => {
    const admin = requireAdmin(draft, sessionEmail);
    const imageUrl = String(payload.imageUrl ?? "").trim().slice(0, 2000);
    if (!imageUrl) throw new Error("Upload a logo image before saving.");
    draft.brandLogoUrl = imageUrl;
    appendAuditLog(draft, { actor: publicUser(admin), action: "Brand logo updated", detail: "The shared DAJEM logo was updated." });
  });
  return { snapshot: snapshotFor(state, sessionEmail), message: "DAJEM logo updated across the platform." };
}

export async function addToCart(
  sessionEmail: string | null,
  payload: { productId: string; quantity?: number; variantKey?: string; variantLabel?: string },
) {
  const quantity = positiveWholeNumber(payload.quantity ?? 1, "Quantity");
  const variantKey = cleanVariant(payload.variantKey) || undefined;
  const variantLabel = cleanVariant(payload.variantLabel) || undefined;

  const { state } = await updatePlatformState((draft) => {
    const user = requireUser(draft, sessionEmail);
    const inventoryItem = draft.inventory.find((item) => item.productId === payload.productId);
    if (!inventoryItem) {
      throw new Error("That product is no longer available.");
    }
    if (inventoryItem.availableUnits <= 0) {
      throw new Error("This item is currently out of stock.");
    }

    const cart = draft.carts[user.email] ?? [];
    const existing = cart.find((item) => cartLineMatches(item, payload.productId, variantKey));
    const nextQuantity = Math.min(
      inventoryItem.availableUnits,
      (existing?.quantity ?? 0) + quantity,
    );

    if (existing) {
      existing.quantity = nextQuantity;
      existing.price = inventoryItem.promoPrice ?? inventoryItem.price;
      existing.stockStatus = inventoryItem.stockStatus;
      existing.variantLabel = variantLabel;
    } else {
      cart.push(cloneCartItem(inventoryItem, nextQuantity, { variantKey, variantLabel }));
    }

    draft.carts[user.email] = cart;
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Item added to your shared cart.",
  };
}

export async function updateCartItem(
  sessionEmail: string | null,
  payload: { productId: string; quantity: number; variantKey?: string },
) {
  const variantKey = cleanVariant(payload.variantKey) || undefined;
  const quantity = Number(payload.quantity);
  if (!Number.isSafeInteger(quantity)) {
    throw new Error("Quantity must be a whole number.");
  }

  const { state } = await updatePlatformState((draft) => {
    const user = requireUser(draft, sessionEmail);
    const cart = draft.carts[user.email] ?? [];
    const existing = cart.find((item) => cartLineMatches(item, payload.productId, variantKey));
    if (!existing) return;

    if (quantity <= 0) {
      draft.carts[user.email] = cart.filter((item) => !cartLineMatches(item, payload.productId, variantKey));
      return;
    }

    const inventoryItem = draft.inventory.find((item) => item.productId === payload.productId);
    if (!inventoryItem) {
      draft.carts[user.email] = cart.filter((item) => !cartLineMatches(item, payload.productId, variantKey));
      return;
    }

    existing.quantity = Math.min(quantity, inventoryItem.availableUnits);
    existing.price = inventoryItem.promoPrice ?? inventoryItem.price;
    existing.stockStatus = inventoryItem.stockStatus;
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Cart updated.",
  };
}

export async function removeCartItem(
  sessionEmail: string | null,
  payload: { productId: string; variantKey?: string },
) {
  const variantKey = cleanVariant(payload.variantKey) || undefined;

  const { state } = await updatePlatformState((draft) => {
    const user = requireUser(draft, sessionEmail);
    draft.carts[user.email] = (draft.carts[user.email] ?? []).filter(
      (item) => !cartLineMatches(item, payload.productId, variantKey),
    );
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Item removed from cart.",
  };
}

export async function clearCart(sessionEmail: string | null) {
  const { state } = await updatePlatformState((draft) => {
    const user = requireUser(draft, sessionEmail);
    draft.carts[user.email] = [];
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Cart cleared.",
  };
}

export async function submitBid(
  sessionEmail: string | null,
  payload: {
    propertyId: string;
    propertyTitle: string;
    propertyLocation: string;
    propertyPrice: number;
    bidAmount: number;
    notes?: string;
  },
) {
  const { state } = await updatePlatformState((draft) => {
    const user = requireUser(draft, sessionEmail);
    const bidAmount = Number(payload.bidAmount);
    const property = draft.propertyListings.find((listing) => (
      listing.id === String(payload.propertyId ?? "").trim() && listing.status === "Approved"
    ));

    if (!property || !Number.isFinite(bidAmount) || bidAmount <= 0) {
      throw new Error("Please enter a valid bid.");
    }

    const bid: Bid = {
      id: makeId("BID"),
      propertyId: property.id,
      propertyTitle: property.title,
      propertyLocation: property.location,
      propertyPrice: property.price,
      userName: user.name,
      userEmail: user.email,
      userPhone: user.phone,
      bidAmount,
      notes: payload.notes?.trim() || undefined,
      status: "Pending Approval",
      date: formatDate(),
    };

    draft.bids.unshift(bid);
    draft.communicationLogs.unshift(buildEmailLog(
      user.email,
      "Property bid pending approval",
      `Your bid for ${property.title} has been received by Dajem Homes Limited and is pending approval.`,
    ));
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Bid submitted and marked as pending approval.",
  };
}

export async function submitPropertyListing(
  sessionEmail: string | null,
  payload: {
    title: string;
    location: string;
    price: number;
    type: PropertyType;
    category: PropertyCategory;
    listingGroup?: HomesListingGroup;
    residenceType?: ResidenceType;
    beds?: number;
    baths?: number;
    size: number;
    summary: string;
    highlights?: string[];
    imageUrl?: string;
    imageUrls?: string[];
    agentCompany?: string;
    requestContactPublication?: boolean;
  },
) {
  const { result, state } = await updatePlatformState((draft) => {
    const user = requireUser(draft, sessionEmail);
    const title = String(payload.title ?? "").trim();
    const location = String(payload.location ?? "").trim();
    const price = Number(payload.price);
    const size = Number(payload.size);
    const summary = String(payload.summary ?? "").trim();

    if (!title || !location || !summary || !Number.isFinite(price) || price <= 0 || !Number.isFinite(size) || size <= 0) {
      throw new Error("Please complete the property submission details.");
    }

    const media = sanitizePropertyGallery(payload.imageUrl, payload.imageUrls, homesImageUrl);

    const listing: PropertyListing = {
      id: makeId("PROP"),
      title,
      location,
      price,
      type: payload.type ?? "sale",
      category: payload.category ?? "apartment",
      listingGroup: listingGroupFor(payload.type ?? "sale", payload.category ?? "apartment", payload.listingGroup),
      residenceType: payload.residenceType,
      beds: optionalNonNegativeWholeNumber(payload.beds),
      baths: optionalNonNegativeWholeNumber(payload.baths),
      size,
      featured: false,
      imageBg: "from-emerald-700/25 to-slate-900/10",
      imageUrl: media.imageUrl,
      imageUrls: media.imageUrls,
      summary,
      highlights: (payload.highlights ?? []).map((item) => String(item).trim()).filter(Boolean).slice(0, 6),
      status: "Pending Approval",
      submittedByName: user.name,
      submittedByEmail: user.email,
      submittedByPhone: user.phone,
      agentName: user.name,
      agentEmail: user.email,
      agentPhone: user.phone,
      agentCompany: String(payload.agentCompany ?? "").trim().slice(0, 120) || undefined,
      agentListingPaymentStatus: payload.requestContactPublication ? "Awaiting Payment" : "Not Requested",
      createdAt: nowIso(),
      date: formatDate(),
    };

    draft.propertyListings.unshift(listing);
    draft.communicationLogs.unshift(buildEmailLog(
      user.email,
      "Property listing pending approval",
      `Your property submission, ${title}, has been received by Dajem Homes Limited and is pending approval.`,
    ));
    return listing;
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Property submitted and marked as pending approval.",
    listing: result,
  };
}

export async function submitSurvey(
  sessionEmail: string | null,
  payload: {
    location: string;
    serviceType: string;
    description: string;
    fileName?: string;
    fileSizeKb?: number;
    applicationNumber?: string;
    acquisitionSource?: string;
    acquisitionCompany?: string;
    hasExistingSurveyPlan?: boolean;
    planNumber?: string;
    planYear?: string;
    billingType?: "Change of Title" | "New Survey" | "Full Survey" | "Service Request";
    uploadedDocuments?: string[];
    documentAttachments?: {
      documentName: string;
      fileName: string;
      fileSizeKb: number;
      storagePath?: string;
    }[];
    missingDocuments?: string[];
    attested?: boolean;
    delivery?: NonNullable<SurveyRequest["delivery"]>;
  },
) {
  const { state } = await updatePlatformState((draft) => {
    const user = requireUser(draft, sessionEmail);
    const location = String(payload.location ?? "").trim();
    const serviceType = String(payload.serviceType ?? "").trim();
    const description = String(payload.description ?? "").trim();

    if (!location || !serviceType || !description) {
      throw new Error("Please complete the survey request details.");
    }

    if (payload.delivery && Number(payload.delivery.fee) > 0) {
      const requiredDeliveryFields = [
        payload.delivery.recipientName,
        payload.delivery.phone,
        payload.delivery.address,
        payload.delivery.city,
        payload.delivery.state,
      ];
      if (requiredDeliveryFields.some((value) => !String(value ?? "").trim())) {
        throw new Error("Complete the DHL recipient and delivery address before submitting the survey request.");
      }
    }

    const acquisitionSource = payload.acquisitionSource?.trim();
    const request: SurveyRequest = {
      id: makeId("SURV"),
      applicationNumber: payload.applicationNumber?.trim() || makeId("APP"),
      userName: user.name,
      userEmail: user.email,
      userPhone: user.phone,
      location,
      serviceType,
      description,
      fileName: payload.fileName?.slice(0, 140),
      fileSizeKb: Math.max(0, Number(payload.fileSizeKb ?? 0)) || undefined,
      acquisitionSource: acquisitionSource === "community" || acquisitionSource === "estate-developer" || acquisitionSource === "dajem" || acquisitionSource === "other"
        ? acquisitionSource
        : undefined,
      acquisitionCompany: payload.acquisitionCompany?.trim() || undefined,
      hasExistingSurveyPlan: payload.hasExistingSurveyPlan,
      planNumber: payload.planNumber?.trim() || undefined,
      planYear: payload.planYear?.trim() || undefined,
      billingType: payload.billingType ?? "Service Request",
      uploadedDocuments: (payload.uploadedDocuments ?? [])
        .map((document) => String(document).trim().slice(0, 100))
        .filter(Boolean)
        .slice(0, 7),
      documentAttachments: (payload.documentAttachments ?? [])
        .map((attachment) => {
          const storagePath = String(attachment.storagePath ?? "").trim().slice(0, 240);
          return {
            documentName: String(attachment.documentName ?? "").trim().slice(0, 100),
            fileName: String(attachment.fileName ?? "").trim().slice(0, 140),
            fileSizeKb: Math.max(0, Number(attachment.fileSizeKb ?? 0)) || 0,
            storagePath: storagePath && isOwnedDocumentStoragePath(user.email, storagePath) ? storagePath : undefined,
          };
        })
        .filter((attachment) => attachment.documentName && attachment.fileName)
        .slice(0, 7),
      missingDocuments: payload.missingDocuments ?? [],
      attested: Boolean(payload.attested),
      delivery: payload.delivery && Number(payload.delivery.fee) > 0
        ? {
            provider: "DHL Express",
            serviceName: String(payload.delivery.serviceName ?? "DHL Express Document Delivery").trim().slice(0, 120),
            fee: Math.round(Math.max(0, Number(payload.delivery.fee))),
            currency: "NGN",
            rateSource: payload.delivery.rateSource === "dhl-live" ? "dhl-live" : "dajem-estimate",
            estimatedDelivery: String(payload.delivery.estimatedDelivery ?? "").trim().slice(0, 120),
            recipientName: String(payload.delivery.recipientName ?? "").trim().slice(0, 120),
            phone: String(payload.delivery.phone ?? "").trim().slice(0, 40),
            email: String(payload.delivery.email ?? "").trim().toLowerCase().slice(0, 180) || undefined,
            address: String(payload.delivery.address ?? "").trim().slice(0, 240),
            city: String(payload.delivery.city ?? "").trim().slice(0, 100),
            state: String(payload.delivery.state ?? "").trim().slice(0, 100),
            postalCode: String(payload.delivery.postalCode ?? "").trim().slice(0, 20) || undefined,
            countryCode: "NG",
            status: "Rate Added",
          }
        : undefined,
      paymentStatus: "Awaiting Review",
      processingNote: "Submitted for document verification. Processing update expected within 24 hours.",
      status: "Pending Approval",
      date: formatDate(),
    };

    draft.surveys.unshift(request);
    draft.communicationLogs.unshift(buildEmailLog(
      user.email,
      "Survey request pending approval",
      `Your ${serviceType} request for ${location} has been received by DAJEM Orbital Resources Limited and is pending approval. Application number: ${request.applicationNumber}.${request.delivery ? ` DHL delivery to ${request.delivery.city}, ${request.delivery.state} has been added at ${new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(request.delivery.fee)}.` : ""}`,
    ));
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Survey request logged and marked as pending approval.",
  };
}

export async function startLiftingApplication(sessionEmail: string | null, payload: {
  estateId: string;
  plotNumber: string;
  courtId?: string;
  buyerName: string;
  buyerPhone: string;
  buyerAddress: string;
  sellerName: string;
  sellerAddress: string;
  sellerPhone: string;
  documentType: string;
  declarationName: string;
  documentAttachment: NonNullable<SurveyRequest["documentAttachments"]>[number];
}) {
  const catalogue = await readLiftingCatalogue();
  const { state, result } = await updatePlatformState(async (draft) => {
    const user = requireUser(draft, sessionEmail);
    if (!user.emailVerified) throw new Error("Confirm your email before starting a lifting application.");
    const match = findApprovedLiftingPlot(
      catalogue,
      String(payload.estateId ?? ""),
      String(payload.plotNumber ?? ""),
      payload.courtId ? String(payload.courtId) : undefined,
    );
    if (!match) throw new Error("That plot was not found in the selected estate. Check the plot reference or contact DAJEM.");

    const buyerName = String(payload.buyerName ?? "").trim().slice(0, 120);
    const buyerPhone = String(payload.buyerPhone ?? "").trim().slice(0, 40);
    const buyerAddress = String(payload.buyerAddress ?? "").trim().slice(0, 240);
    const sellerName = String(payload.sellerName ?? "").trim().slice(0, 120);
    const sellerAddress = String(payload.sellerAddress ?? "").trim().slice(0, 240);
    const sellerPhone = String(payload.sellerPhone ?? "").trim().slice(0, 40);
    const documentType = String(payload.documentType ?? "").trim().slice(0, 100);
    const declarationName = String(payload.declarationName ?? "").trim().slice(0, 120);
    if (!buyerName || !buyerPhone || !buyerAddress || !sellerName || !sellerPhone || !documentType || !declarationName) {
      throw new Error("Complete the purchaser, seller, and document details before continuing.");
    }
    if (normalizeEmail(declarationName) !== normalizeEmail(buyerName)) {
      throw new Error("Type your purchaser name exactly in the declaration.");
    }
    if (draft.surveys.some((entry) => (
      entry.lifting?.estateId === match.estate.id
      && entry.lifting.plotNumber === match.plot.number
      && entry.lifting.layout === match.plot.layout
      && entry.status !== "Rejected"
      && entry.status !== "Completed & Sent"
    ))) {
      throw new Error("This plot already has an active lifting application. Contact DAJEM if you believe this is an error.");
    }

    const attachment = payload.documentAttachment;
    if (!attachment || !String(attachment.fileName ?? "").trim()) {
      throw new Error("Attach a supporting title document before continuing.");
    }
    await assertStoredLiftingDocument(user.email, String(attachment.storagePath ?? ""));
    const safeAttachment = { documentName: "Supporting title document", fileName: String(attachment.fileName ?? "").slice(0, 140), fileSizeKb: Math.max(0, Number(attachment.fileSizeKb ?? 0)), storagePath: String(attachment.storagePath).slice(0, 240) };
    const locationName = match.subEstate ? `${match.estate.name} - ${match.subEstate.name}` : match.estate.name;
    const request: SurveyRequest = {
      id: makeId("LIFT"),
      applicationNumber: makeId("APP"),
      userName: buyerName,
      userEmail: user.email,
      userPhone: buyerPhone,
      location: locationName,
      serviceType: "Lifting (Extraction from Layout)",
      description: `Plot ${match.plot.number} in ${match.plot.layout}; ${match.plot.areaSqm} sq.m. Seller/donor: ${sellerName}. Identity and ownership authorization are pending verification.`,
      billingType: "Change of Title",
      documentAttachments: [safeAttachment],
      status: "Pending Approval",
      paymentStatus: "Awaiting Review",
      processingNote: "Identity verification is pending. No plan will be lifted until DAJEM confirms KYC and owner authorization.",
      date: formatDate(),
      lifting: {
        estateId: match.estate.id,
        estateName: locationName,
        courtId: match.subEstate?.id,
        courtName: match.subEstate?.name,
        plotNumber: match.plot.number,
        layout: match.plot.layout,
        areaSqm: match.plot.areaSqm,
        buyerAddress,
        sellerName,
        sellerAddress,
        sellerPhone,
        documentType,
        declarationName,
        declarationVersion: "lifting-declaration-v1",
        declaredAt: nowIso(),
        kycStatus: "Pending verification",
        authorizationStatus: "Not requested",
      },
    };
    draft.surveys.unshift(request);
    draft.communicationLogs.unshift(buildEmailLog(user.email, "Lifting application received", `Your lifting application ${request.applicationNumber} for ${locationName}, plot ${match.plot.number}, has been received. Identity and owner authorization are not yet verified.`));
    appendAuditLog(draft, { actor: user, action: "lifting.started", detail: `${request.applicationNumber}: ${locationName}, plot ${match.plot.number}; declaration lifting-declaration-v1` });
    return request;
  });
  return { snapshot: snapshotFor(state, sessionEmail), message: "Lifting application received; verification is pending.", applicationNumber: result.applicationNumber };
}

export async function attachLiftingForm(sessionEmail: string | null, payload: {
  applicationNumber: string;
  attachment: NonNullable<SurveyRequest["documentAttachments"]>[number];
}) {
  const { state } = await updatePlatformState(async (draft) => {
    const user = requireUser(draft, sessionEmail);
    const survey = draft.surveys.find((entry) => entry.applicationNumber === payload.applicationNumber && entry.userEmail === user.email && entry.lifting);
    if (!survey) throw new Error("Lifting application not found.");
    if (survey.status === "Completed & Sent" || survey.status === "Rejected") throw new Error("This application is no longer accepting documents.");
    const attachment = payload.attachment;
    const storagePath = String(attachment?.storagePath ?? "").slice(0, 240);
    if (!String(attachment?.fileName ?? "").trim()) {
      throw new Error("Upload the signed form from your account before attaching it.");
    }
    await assertStoredLiftingDocument(user.email, storagePath);
    survey.documentAttachments ??= [];
    if (survey.documentAttachments.some((entry) => entry.storagePath === storagePath)) throw new Error("This form is already attached.");
    survey.documentAttachments.push({ documentName: "Signed lifting form", fileName: String(attachment.fileName).slice(0, 140), fileSizeKb: Math.max(0, Number(attachment.fileSizeKb ?? 0)), storagePath });
    draft.communicationLogs.unshift(buildEmailLog(user.email, "Lifting form received", `The signed form for ${survey.applicationNumber} was uploaded. DAJEM will review it alongside identity and owner authorization.`));
    appendAuditLog(draft, { actor: user, action: "lifting.form_uploaded", detail: survey.applicationNumber ?? survey.id });
  });
  return { snapshot: snapshotFor(state, sessionEmail), message: "Signed form uploaded for review." };
}

export async function updateLiftingVerification(
  sessionEmail: string | null,
  payload: {
    surveyId: string;
    kycStatus: "Pending verification" | "Verified" | "Rejected";
    authorizationStatus: "Not requested" | "Awaiting owner" | "Approved" | "Declined";
    note?: string;
  },
) {
  const { state } = await updatePlatformState((draft) => {
    const principal = requirePrincipalConsultant(draft, sessionEmail);
    const survey = draft.surveys.find((entry) => entry.id === payload.surveyId && entry.lifting);
    if (!survey?.lifting) throw new Error("Lifting application not found.");

    const kycStatuses = ["Pending verification", "Verified", "Rejected"] as const;
    const authorizationStatuses = ["Not requested", "Awaiting owner", "Approved", "Declined"] as const;
    if (!kycStatuses.includes(payload.kycStatus) || !authorizationStatuses.includes(payload.authorizationStatus)) {
      throw new Error("Select valid lifting verification statuses.");
    }

    survey.lifting.kycStatus = payload.kycStatus;
    survey.lifting.authorizationStatus = payload.authorizationStatus;
    survey.processingNote = String(payload.note ?? "").trim().slice(0, 500) || survey.processingNote;
    appendAuditLog(draft, {
      actor: publicUser(principal),
      action: "lifting.verification_updated",
      detail: `${survey.applicationNumber ?? survey.id}: KYC ${payload.kycStatus}; authorization ${payload.authorizationStatus}`,
      targetUserId: draft.users.find((user) => normalizeEmail(user.email) === normalizeEmail(survey.userEmail))?.id,
    });
  });
  return { snapshot: snapshotFor(state, sessionEmail), message: "Lifting verification updated." };
}

export async function replaceLiftingCatalogue(
  sessionEmail: string | null,
  payload: { estates: LiftingCatalogueEstate[] },
) {
  const estates = Array.isArray(payload.estates) ? payload.estates : [];
  if (estates.length > 100) throw new Error("Too many estates in one catalogue update.");

  const { state } = await updatePlatformState(async (draft) => {
    const principal = requirePrincipalConsultant(draft, sessionEmail);
    const saved = await writeLiftingCatalogue(estates);
    appendAuditLog(draft, { actor: publicUser(principal), action: "lifting.catalogue_replaced", detail: `${saved.length} private lifting estates saved.` });
  });
  return { snapshot: snapshotFor(state, sessionEmail), message: "Private lifting catalogue saved." };
}

export async function updateBidStatus(
  sessionEmail: string | null,
  payload: { bidId: string; status: BidStatus },
) {
  const { state } = await updatePlatformState((draft) => {
    requireAdmin(draft, sessionEmail);
    const bid = draft.bids.find((entry) => entry.id === payload.bidId);
    if (!bid) throw new Error("Bid not found.");
    bid.status = payload.status;
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Bid status updated.",
  };
}

export async function updateSurveyStatus(
  sessionEmail: string | null,
  payload: { surveyId: string; status: SurveyStatus },
) {
  const { state } = await updatePlatformState((draft) => {
    requireAdmin(draft, sessionEmail);
    const survey = draft.surveys.find((entry) => entry.id === payload.surveyId);
    if (!survey) throw new Error("Survey request not found.");

    if (survey.lifting && (payload.status === "In Progress" || payload.status === "Completed & Sent") && (survey.lifting.kycStatus !== "Verified" || survey.lifting.authorizationStatus !== "Approved")) {
      throw new Error("Verify KYC and landowner authorization before lifting or completing this plan.");
    }

    survey.status = payload.status;
    if (payload.status === "Completed & Sent" && !survey.completedFileName) {
      survey.completedFileName = `${survey.location.replace(/\s+/g, "-").toLowerCase()}-${survey.id}.pdf`;
    }
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Survey status updated.",
  };
}

export async function updateSurveyDelivery(
  sessionEmail: string | null,
  payload: { surveyId: string; status: SurveyDeliveryStatus; trackingNumber?: string },
) {
  const allowedStatuses: SurveyDeliveryStatus[] = ["Rate Added", "Awaiting Dispatch", "Dispatched", "Delivered", "Cancelled"];
  const { state } = await updatePlatformState((draft) => {
    requireAdmin(draft, sessionEmail);
    const survey = draft.surveys.find((entry) => entry.id === payload.surveyId);
    if (!survey) throw new Error("Survey request not found.");
    if (!survey.delivery) throw new Error("This survey request does not include delivery.");
    if (!allowedStatuses.includes(payload.status)) throw new Error("Select a valid delivery status.");

    const trackingNumber = String(payload.trackingNumber ?? "").trim().slice(0, 80);
    if ((payload.status === "Dispatched" || payload.status === "Delivered") && !trackingNumber) {
      throw new Error("Add the DHL tracking number before marking this delivery as dispatched or delivered.");
    }

    survey.delivery.status = payload.status;
    survey.delivery.trackingNumber = trackingNumber || undefined;
    if (payload.status === "Dispatched" && !survey.delivery.dispatchedAt) {
      survey.delivery.dispatchedAt = nowIso();
    }
    if (payload.status === "Delivered") {
      survey.delivery.deliveredAt = nowIso();
    }

    draft.communicationLogs.unshift(buildEmailLog(
      survey.userEmail,
      `DHL delivery update: ${payload.status}`,
      `Your survey plan delivery for ${survey.applicationNumber ?? survey.id} is now ${payload.status.toLowerCase()}.${trackingNumber ? ` DHL tracking number: ${trackingNumber}.` : ""}`,
    ));
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Survey delivery updated.",
  };
}

export async function updateInventoryItem(
  sessionEmail: string | null,
  payload: {
    productId?: string;
    name?: string;
    category?: InventoryCategory;
    price: number;
    description?: string;
    availableUnits: number;
    stockStatus?: InventoryStockStatus;
    imageUrl?: string;
    imageBg?: string;
    age?: string;
    weight?: string;
    shippingWeightKg?: number;
    originalPrice?: number;
    promoPrice?: number;
    promoEndsAt?: string;
    promoLabel?: string;
  },
) {
  const { state } = await updatePlatformState((draft) => {
    const admin = requireAdmin(draft, sessionEmail);
    const productId = payload.productId?.trim();
    const item = productId ? draft.inventory.find((entry) => entry.productId === productId) : null;
    const price = Number(payload.price);
    const availableUnits = Number(payload.availableUnits);

    if (!Number.isFinite(price) || price < 0 || !Number.isSafeInteger(availableUnits) || availableUnits < 0) {
      throw new Error("Price and available units must be valid non-negative values.");
    }

    if (item) {
      const previousPrice = item.price;
      const previousUnits = item.availableUnits;
      item.name = payload.name?.trim() || item.name;
      item.category = payload.category ?? item.category;
      item.price = price;
      item.description = payload.description?.trim() || item.description;
      item.availableUnits = availableUnits;
      item.stockStatus = payload.stockStatus ?? deriveStockStatus(item.availableUnits);
      item.imageUrl = payload.imageUrl?.trim() || item.imageUrl;
      item.imageBg = payload.imageBg?.trim() || item.imageBg;
      item.age = payload.age?.trim() || undefined;
      item.weight = payload.weight?.trim() || undefined;
      item.shippingWeightKg = Number.isFinite(Number(payload.shippingWeightKg)) && Number(payload.shippingWeightKg) >= 0
        ? Number(payload.shippingWeightKg)
        : undefined;
      item.originalPrice = Number.isFinite(Number(payload.originalPrice)) && Number(payload.originalPrice) > 0 ? Number(payload.originalPrice) : undefined;
      item.promoPrice = Number.isFinite(Number(payload.promoPrice)) && Number(payload.promoPrice) > 0 ? Number(payload.promoPrice) : undefined;
      item.promoEndsAt = payload.promoEndsAt?.trim() || undefined;
      item.promoLabel = payload.promoLabel?.trim() || undefined;
      appendAuditLog(draft, { actor: publicUser(admin), action: "Farm inventory updated", detail: `${item.productId}: price ${previousPrice} to ${item.price}; units ${previousUnits} to ${item.availableUnits}.` });
      return;
    }

    const name = payload.name?.trim();
    const description = payload.description?.trim();
    if (!name || !description) {
      throw new Error("Please provide a product name and description.");
    }

    draft.inventory.unshift({
      productId: productId || makeId("FARM"),
      name,
      category: payload.category ?? "produce",
      price,
      description,
      stockStatus: payload.stockStatus ?? deriveStockStatus(availableUnits),
      availableUnits,
      imageBg: payload.imageBg?.trim() || "bg-emerald-500/10 text-emerald-700",
      imageUrl: payload.imageUrl?.trim() || farmsImageUrl,
      age: payload.age?.trim() || undefined,
      weight: payload.weight?.trim() || undefined,
      shippingWeightKg: Number.isFinite(Number(payload.shippingWeightKg)) && Number(payload.shippingWeightKg) >= 0
        ? Number(payload.shippingWeightKg)
        : undefined,
      originalPrice: Number.isFinite(Number(payload.originalPrice)) && Number(payload.originalPrice) > 0 ? Number(payload.originalPrice) : undefined,
      promoPrice: Number.isFinite(Number(payload.promoPrice)) && Number(payload.promoPrice) > 0 ? Number(payload.promoPrice) : undefined,
      promoEndsAt: payload.promoEndsAt?.trim() || undefined,
      promoLabel: payload.promoLabel?.trim() || undefined,
    });
    appendAuditLog(draft, { actor: publicUser(admin), action: "Farm inventory created", detail: `${draft.inventory[0].productId}: price ${price}; units ${availableUnits}.` });
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Inventory saved.",
  };
}

export async function updatePropertyListingStatus(
  sessionEmail: string | null,
  payload: { propertyId: string; status: ApprovalStatus },
) {
  const { state } = await updatePlatformState((draft) => {
    requireAdmin(draft, sessionEmail);
    const listing = draft.propertyListings.find((entry) => entry.id === payload.propertyId);
    if (!listing) throw new Error("Property listing not found.");

    listing.status = payload.status;
    if (listing.submittedByEmail) {
      draft.communicationLogs.unshift(buildEmailLog(
        listing.submittedByEmail,
        `Property listing ${payload.status.toLowerCase()}`,
        `${listing.title} is now marked as ${payload.status} by Dajem Homes Limited.`,
      ));
    }
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Property listing status updated.",
  };
}

export async function updatePropertyListingAgentPayment(
  sessionEmail: string | null,
  payload: { propertyId: string; status: AgentListingPaymentStatus; paymentProofPath?: string },
) {
  const allowedStatuses: AgentListingPaymentStatus[] = ["Not Requested", "Awaiting Payment", "Payment Submitted", "Paid"];
  const { state } = await updatePlatformState((draft) => {
    const admin = requireAdmin(draft, sessionEmail);
    if (!allowedStatuses.includes(payload.status)) throw new Error("Select a valid agent payment status.");
    const listing = draft.propertyListings.find((entry) => entry.id === payload.propertyId);
    if (!listing) throw new Error("Property listing not found.");

    const previousStatus = listing.agentListingPaymentStatus ?? "Not Requested";
    const proofPath = listing.agentPaymentProofPath;
    if (payload.status === "Paid" && !proofPath && !draft.orders.some((order) => order.propertyListingId === listing.id && order.paymentStatus === "Paid")) {
      throw new Error("A payment proof or verified Flutterwave order is required before confirming this fee.");
    }
    listing.agentListingPaymentStatus = payload.status;
    listing.agentPaymentProofPath = proofPath;
    appendAuditLog(draft, { actor: publicUser(admin), action: "Agent listing fee status changed", detail: `${listing.id}: ${previousStatus} to ${payload.status}. Proof ${proofPath ? "attached" : "not attached"}.` });
    if (listing.submittedByEmail) {
      draft.communicationLogs.unshift(buildEmailLog(
        listing.submittedByEmail,
        "Listing fee status updated",
        `The listing-fee status for ${listing.title} is now ${payload.status}.`,
      ));
    }
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Agent listing payment status updated.",
  };
}

export async function submitPropertyListingPaymentProof(
  sessionEmail: string | null,
  payload: { propertyId: string; paymentProofPath: string },
) {
  const { state } = await updatePlatformState(async (draft) => {
    const user = requireUser(draft, sessionEmail);
    const listing = draft.propertyListings.find((entry) => entry.id === payload.propertyId);
    if (!listing || normalizeEmail(listing.submittedByEmail ?? "") !== normalizeEmail(user.email)) {
      throw new Error("Only the submitting agent can upload listing-payment proof.");
    }
    if (listing.agentListingPaymentStatus === "Paid") throw new Error("This listing fee has already been confirmed.");
    const paymentProofPath = String(payload.paymentProofPath ?? "").trim().slice(0, 240);
    const ownerPrefix = `property/${user.email.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80)}/`;
    const localPreview = process.env.NODE_ENV !== "production" && paymentProofPath.startsWith(`local-preview/${ownerPrefix}`);
    if ((!paymentProofPath.startsWith(ownerPrefix) && !localPreview) || !paymentProofPath.endsWith(".webp")) {
      throw new Error("Upload a valid payment proof from your account first.");
    }
    if (!localPreview) {
      const existsOnHostinger = await hostingerMediaExists(paymentProofPath);
      if (!existsOnHostinger) {
        const storage = getSupabaseAdminClient();
        if (!storage) throw new Error("The uploaded payment proof could not be found.");
        const { data, error } = await storage.storage.from(getSupabaseMediaBucket()).info(paymentProofPath);
        if (error || !data) throw new Error("The uploaded payment proof could not be found.");
      }
    }
    listing.agentPaymentProofPath = paymentProofPath;
    listing.agentListingPaymentStatus = "Payment Submitted";
    draft.communicationLogs.unshift(buildEmailLog(
      user.email,
      "Listing payment proof submitted",
      `Your payment proof for ${listing.title} has been sent to DAJEM Homes for review.`,
    ));
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Payment proof submitted for admin confirmation.",
  };
}

export async function upsertPropertyListing(
  sessionEmail: string | null,
  payload: {
    id?: string;
    title: string;
    location: string;
    price: number;
    type: PropertyType;
    category: PropertyCategory;
    listingGroup?: HomesListingGroup;
    residenceType?: ResidenceType;
    beds?: number;
    baths?: number;
    size: number;
    featured?: boolean;
    imageUrl?: string;
    imageUrls?: string[];
    imageBg?: string;
    summary: string;
    highlights?: string[];
    status?: ApprovalStatus;
  },
) {
  const { state } = await updatePlatformState((draft) => {
    const admin = requireAdmin(draft, sessionEmail);
    const title = String(payload.title ?? "").trim();
    const location = String(payload.location ?? "").trim();
    const summary = String(payload.summary ?? "").trim();
    const price = Number(payload.price);
    const size = Number(payload.size);

    if (!title || !location || !summary || !Number.isFinite(price) || price <= 0 || !Number.isFinite(size) || size <= 0) {
      throw new Error("Please complete the property listing details.");
    }

    const existing = payload.id ? draft.propertyListings.find((entry) => entry.id === payload.id) : null;
    const previousPrice = existing?.price;
    const explicitGallery = Array.isArray(payload.imageUrls);
    const media = sanitizePropertyGallery(
      explicitGallery
        ? (payload.imageUrl?.trim() || payload.imageUrls?.[0])
        : (payload.imageUrl?.trim() || existing?.imageUrl),
      explicitGallery ? payload.imageUrls : existing?.imageUrls,
      homesImageUrl,
    );
    const next: PropertyListing = {
      id: existing?.id ?? makeId("PROP"),
      title,
      location,
      price,
      type: payload.type ?? existing?.type ?? "sale",
      category: payload.category ?? existing?.category ?? "apartment",
      listingGroup: listingGroupFor(
        payload.type ?? existing?.type ?? "sale",
        payload.category ?? existing?.category ?? "apartment",
        payload.listingGroup ?? existing?.listingGroup,
      ),
      residenceType: payload.residenceType ?? existing?.residenceType,
      beds: optionalNonNegativeWholeNumber(payload.beds),
      baths: optionalNonNegativeWholeNumber(payload.baths),
      size,
      featured: Boolean(payload.featured),
      imageBg: payload.imageBg?.trim() || existing?.imageBg || "from-emerald-700/25 to-slate-900/10",
      imageUrl: media.imageUrl,
      imageUrls: media.imageUrls,
      summary,
      highlights: (payload.highlights ?? existing?.highlights ?? []).map((item) => String(item).trim()).filter(Boolean).slice(0, 6),
      status: payload.status ?? existing?.status ?? "Approved",
      submittedByName: existing?.submittedByName,
      submittedByEmail: existing?.submittedByEmail,
      submittedByPhone: existing?.submittedByPhone,
      agentName: existing?.agentName,
      agentEmail: existing?.agentEmail,
      agentPhone: existing?.agentPhone,
      agentCompany: existing?.agentCompany,
      agentListingPaymentStatus: existing?.agentListingPaymentStatus,
      agentPaymentProofPath: existing?.agentPaymentProofPath,
      createdAt: existing?.createdAt ?? nowIso(),
      date: existing?.date ?? formatDate(),
    };

    if (existing) {
      Object.assign(existing, next);
    } else {
      draft.propertyListings.unshift(next);
    }
    appendAuditLog(draft, { actor: publicUser(admin), action: "Property listing saved", detail: `${next.id}: price ${previousPrice ?? "new"} to ${next.price}; status ${next.status}.` });
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Property listing saved.",
  };
}

export async function upsertSurveyService(
  sessionEmail: string | null,
  payload: {
    id?: string;
    title: string;
    description: string;
    priceFrom: number;
    timeline: string;
    imageUrl?: string;
    color?: string;
    status?: ApprovalStatus;
  },
) {
  const { state } = await updatePlatformState((draft) => {
    const admin = requireAdmin(draft, sessionEmail);
    const title = String(payload.title ?? "").trim();
    const description = String(payload.description ?? "").trim();
    const timeline = String(payload.timeline ?? "").trim();
    const priceFrom = Number(payload.priceFrom);

    if (!title || !description || !timeline || !Number.isFinite(priceFrom) || priceFrom < 0) {
      throw new Error("Please complete the survey service details.");
    }

    const existing = payload.id ? draft.surveyServices.find((entry) => entry.id === payload.id) : null;
    const previousPrice = existing?.priceFrom;
    const next: SurveyService = {
      id: existing?.id ?? makeId("SERV"),
      title,
      description,
      priceFrom,
      timeline,
      imageUrl: payload.imageUrl?.trim() || existing?.imageUrl || orbitalImageUrl,
      color: payload.color?.trim() || existing?.color || "text-cyan-600 bg-cyan-500/10",
      status: payload.status ?? existing?.status ?? "Approved",
    };

    if (existing) {
      Object.assign(existing, next);
    } else {
      draft.surveyServices.unshift(next);
    }
    appendAuditLog(draft, { actor: publicUser(admin), action: "Survey service saved", detail: `${next.id}: starting price ${previousPrice ?? "new"} to ${next.priceFrom}; status ${next.status}.` });
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Survey service saved.",
  };
}

export async function createPaymentIntent(
  sessionEmail: string | null,
  options: { provider?: PaymentProvider; purpose?: PaymentPurpose; propertyListingId?: string; delivery?: FarmDeliveryInput; items?: CartItem[] } = {},
) {
  const { result, state } = await updatePlatformState(async (draft) => {
    const user = sessionEmail ? draft.users.find((entry) => normalizeEmail(entry.email) === normalizeEmail(sessionEmail)) : null;
    const provider = options.provider ?? "flutterwave";
    const purpose = options.purpose ?? "farm-order";

    if (purpose === "property-listing-fee") {
      if (!user) {
        throw new Error("Sign in before paying property listing fees.");
      }
      const propertyListingId = String(options.propertyListingId ?? "").trim();
      const listing = draft.propertyListings.find((entry) => entry.id === propertyListingId);
      if (!listing || normalizeEmail(listing.submittedByEmail ?? "") !== normalizeEmail(user.email)) {
        throw new Error("Only the submitting agent can pay this listing fee.");
      }
      if (listing.agentListingPaymentStatus === "Paid") {
        throw new Error("This listing fee has already been paid.");
      }

      const intent: PaymentIntent = {
        txRef: `DJM-${randomUUID()}`,
        userEmail: user.email,
        amount: PROPERTY_LISTING_FEE,
        currency: "NGN",
        items: [cloneCartItem({
          productId: `listing-fee-${listing.id}`,
          name: "DAJEM Homes agent listing fee",
          category: "consultancy",
          price: PROPERTY_LISTING_FEE,
          description: `Contact-publication fee for ${listing.title}.`,
          stockStatus: "In Stock",
          availableUnits: 1,
          imageBg: "bg-blue-500/10 text-blue-700",
          imageUrl: homesImageUrl,
        }, 1)],
        provider,
        app: "homes",
        purpose,
        invoiceNumber: makeInvoiceNumber(draft, "homes"),
        propertyListingId: listing.id,
        status: "pending",
        createdAt: nowIso(),
      };

      listing.agentListingPaymentStatus = "Awaiting Payment";
      draft.paymentIntents.unshift(intent);
      return intent;
    }

    let rawItems: CartItem[] = [];
    let customerEmail: string;

    if (user) {
      rawItems = draft.carts[user.email] ?? [];
      customerEmail = user.email;
    } else {
      rawItems = options.items ?? [];
      const guestEmail = String(options.delivery?.email ?? "").trim();
      if (!guestEmail || !guestEmail.includes("@")) {
        throw new Error("Enter a valid email address for delivery confirmation.");
      }
      customerEmail = guestEmail;
    }

    if (rawItems.length === 0) {
      throw new Error("Your cart is empty.");
    }

    const items = rawItems.map((cartItem) => {
      const quantity = positiveWholeNumber(cartItem.quantity, "Cart quantity");
      const inventoryItem = draft.inventory.find((item) => item.productId === cartItem.productId);
      if (!inventoryItem || inventoryItem.availableUnits < quantity) {
        throw new Error(`${cartItem.name} no longer has enough stock for checkout.`);
      }
      return cloneCartItem(inventoryItem, quantity, {
        variantKey: cartItem.variantKey,
        variantLabel: cartItem.variantLabel,
      });
    });
    // Rebuild the delivery weight from inventory so the browser cannot alter it.
    const shipmentWeightKg = items.reduce((total, item) => total + (shippingWeightKg(item) * item.quantity), 0);
    const deliveryInput = options.delivery
      ? normalizeFarmDeliveryInput({ ...options.delivery, weightKg: shipmentWeightKg })
      : undefined;
    const deliveryRate = deliveryInput ? quoteFarmDelivery(deliveryInput) : undefined;
    const delivery = deliveryInput && deliveryRate ? {
      provider: deliveryRate.provider,
      serviceName: deliveryRate.serviceName,
      fee: deliveryRate.amount,
      currency: deliveryRate.currency,
      rateSource: deliveryRate.source,
      estimatedDelivery: deliveryRate.estimatedDelivery,
      requiresWhatsAppConfirmation: deliveryRate.requiresWhatsAppConfirmation,
      recipientName: deliveryInput.recipientName,
      phone: deliveryInput.phone,
      email: deliveryInput.email,
      address: deliveryInput.address,
      state: deliveryInput.state,
      localGovernment: deliveryInput.localGovernment,
      postalCode: deliveryInput.postalCode,
      weightKg: deliveryInput.weightKg,
    } : undefined;
    const amount = items.reduce((total, item) => total + item.price * item.quantity, 0) + (delivery?.fee ?? 0);
    const intent: PaymentIntent = {
      txRef: `DJM-${randomUUID()}`,
      userEmail: customerEmail,
      isGuest: !user,
      amount,
      currency: "NGN",
      items,
      provider,
      app: "farms",
      purpose,
      invoiceNumber: makeInvoiceNumber(draft, "farms"),
      delivery,
      status: "pending",
      createdAt: nowIso(),
    };

    draft.paymentIntents.unshift(intent);
    return intent;
  });

  return {
    intent: result,
    snapshot: snapshotFor(state, sessionEmail),
  };
}

export async function getPaymentIntent(sessionEmail: string | null, txRef: string) {
  const state = await readPlatformState();
  return state.paymentIntents.find((intent) => {
    if (intent.txRef !== txRef) return false;
    if (sessionEmail) return normalizeEmail(intent.userEmail) === normalizeEmail(sessionEmail);
    return Boolean(intent.isGuest);
  }) ?? null;
}

export async function getOrderByInvoiceNumber(invoiceNumber: string) {
  const state = await readPlatformState();
  return state.orders.find((order) => order.invoiceNumber === invoiceNumber) ?? null;
}

// Used only after Flutterwave has signed the webhook and the transaction is re-verified server-side.
export async function getPaymentIntentForGateway(txRef: string) {
  const state = await readPlatformState();
  return state.paymentIntents.find((intent) => intent.txRef === txRef) ?? null;
}

export async function completePaymentIntentFromGateway(txRef: string, transactionId: string) {
  const intent = await getPaymentIntentForGateway(txRef);
  if (!intent) throw new Error("Payment session not found.");
  return completePaymentIntent(intent.userEmail, {
    txRef,
    provider: "Flutterwave",
    transactionId,
  });
}

export async function completePaymentIntent(
  sessionEmail: string | null,
  payload: {
    txRef: string;
    provider: Order["provider"];
    transactionId?: string;
  },
) {
  const { result, state } = await updatePlatformState((draft) => {
    const intent = draft.paymentIntents.find((entry) => entry.txRef === payload.txRef);
    if (!intent) throw new Error("Payment session not found.");
    if (sessionEmail) {
      if (normalizeEmail(intent.userEmail) !== normalizeEmail(sessionEmail)) {
        throw new Error("This payment session belongs to another account.");
      }
    } else if (!intent.isGuest) {
      throw new Error("Sign in to complete this payment session.");
    }

    if (payload.provider === "Flutterwave Mock" && !mockPaymentsAllowed(process.env.NODE_ENV)) {
      throw new Error("Mock payments are disabled in production.");
    }

    if (intent.status === "paid") {
      const existing = draft.orders.find((order) => order.reference === intent.txRef);
      if (!existing) throw new Error("Order lookup failed.");
      return existing;
    }

    const stockAvailable = intent.purpose !== "farm-order" || intent.items.every((item) => {
      const inventoryItem = draft.inventory.find((entry) => entry.productId === item.productId);
      return inventoryItem && inventoryItem.availableUnits >= item.quantity;
    });
    const listing = intent.purpose === "property-listing-fee" && intent.propertyListingId
      ? draft.propertyListings.find((entry) => entry.id === intent.propertyListingId)
      : undefined;
    const requiresReview = !stockAvailable || (intent.purpose === "property-listing-fee" && !listing);

    intent.status = "paid";
    intent.transactionId = payload.transactionId;

    const order: Order = {
      id: makeId("ORD"),
      userEmail: intent.userEmail,
      items: intent.items,
      total: intent.amount,
      date: formatDate(),
      reference: intent.txRef,
      provider: payload.provider,
      paymentStatus: "Paid",
      status: requiresReview ? "Action Required" : "Processing",
      invoiceNumber: intent.invoiceNumber,
      app: intent.app,
      purpose: intent.purpose,
      propertyListingId: intent.propertyListingId,
      delivery: intent.delivery,
    };

    draft.orders.unshift(order);
    if (intent.purpose === "farm-order") {
      if (draft.carts[intent.userEmail]) {
        draft.carts[intent.userEmail] = [];
      }

      if (stockAvailable) {
        for (const item of intent.items) {
          const inventoryItem = draft.inventory.find((entry) => entry.productId === item.productId)!;
          inventoryItem.availableUnits -= item.quantity;
          inventoryItem.stockStatus = deriveStockStatus(inventoryItem.availableUnits);
        }
      }
    }

    if (listing) {
      listing.agentListingPaymentStatus = "Paid";
      draft.communicationLogs.unshift(buildEmailLog(
        listing.submittedByEmail ?? intent.userEmail,
        "Agent contact details activated",
        `Your listing fee for ${listing.title} was confirmed. Your contact details can appear once the listing is approved.`,
      ));
    }

    if (requiresReview) {
      draft.communicationLogs.unshift(buildEmailLog(
        intent.userEmail,
        "Paid order needs DAJEM support",
        `Your payment for order ${order.invoiceNumber} was confirmed, but fulfilment needs manual review. DAJEM support will contact you.`,
      ));
    }

    return order;
  });

  return {
    order: result,
    snapshot: snapshotFor(state, sessionEmail),
    message: result.status === "Action Required"
      ? "Payment confirmed. Your order needs manual review; DAJEM support will contact you."
      : result.purpose === "property-listing-fee"
      ? "Listing fee paid. Your contact details will appear after admin approval."
      : "Order paid and confirmed.",
  };
}

export async function submitBulkFarmQuote(
  sessionEmail: string | null,
  payload: {
    name: string;
    email: string;
    phone: string;
    category: string;
    notes: string;
  },
) {
  const name = String(payload.name ?? "").trim().slice(0, 120);
  const email = normalizeEmail(String(payload.email ?? ""));
  const phone = String(payload.phone ?? "").trim().slice(0, 40);
  const category = String(payload.category ?? "").trim().slice(0, 80);
  const notes = String(payload.notes ?? "").trim().slice(0, 2000);

  if (!name || !email || !email.includes("@") || !phone || !notes) {
    throw new Error("Please complete all quotation fields before submitting.");
  }

  const { state } = await updatePlatformState((draft) => {
    const user = sessionEmail ? draft.users.find((entry) => normalizeEmail(entry.email) === normalizeEmail(sessionEmail)) : null;
    draft.supportTickets.unshift({
      id: makeId("BULK"),
      userEmail: user?.email ?? email,
      userName: user?.name ?? name,
      category: "Order & Delivery",
      subject: `Bulk Farm Quote: ${category || "Commercial Supply"}`,
      message: `Contact: ${name} (${phone}, ${email})\nCategory: ${category || "General"}\nDetails: ${notes}`,
      status: "Open",
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
    draft.communicationLogs.unshift(buildEmailLog(
      user?.email ?? email,
      "Bulk farm quotation request received",
      `Your commercial quotation request for ${category || "DAJEM Farms supply"} has been logged. Our Farms desk will respond shortly.`,
    ));
  });

  return {
    snapshot: snapshotFor(state, sessionEmail),
    message: "Bulk quotation request logged for DAJEM Farms review.",
  };
}

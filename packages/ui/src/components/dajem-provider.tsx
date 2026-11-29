"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AuthModal } from "./auth-modal";
import type {
  BidStatus,
  CartItem,
  DashboardSnapshot,
  DajemActionResponse,
  ApprovalStatus,
  InventoryCategory,
  InventoryStockStatus,
  Order,
  PaymentProvider,
  PaymentPurpose,
  PropertyCategory,
  PropertyListing,
  PropertyType,
  SurveyDeliveryStatus,
  SurveyStatus,
  FarmDeliverySettings,
  SupportTicketCategory,
  SupportTicketStatus,
} from "../lib/store";
import type { FarmDeliveryInput, FarmDeliveryQuote } from "../lib/farm-delivery";
import { emptySnapshot } from "../lib/store";
import { getSupabaseBrowserClient } from "../lib/supabase-browser";

type AuthMode = "login" | "signup";

interface DajemContextValue {
  snapshot: DashboardSnapshot;
  currentUser: DashboardSnapshot["currentUser"];
  cartCount: number;
  isBootstrapping: boolean;
  isBusy: boolean;
  authMode: AuthMode;
  authError: string | null;
  authNotice: string | null;
  mfaRequired: boolean;
  openAuthModal: (mode?: AuthMode, returnUrl?: string) => void;
  closeAuthModal: () => void;
  refresh: () => Promise<void>;
  requireAuth: (mode?: AuthMode, returnUrl?: string) => boolean;
  register: (payload: {
    name: string;
    email: string;
    phone: string;
    country: string;
    address: string;
    state: string;
    localGovernment: string;
    password: string;
  }) => Promise<void>;
  resendVerification: (email: string) => Promise<void>;
  login: (payload: { email: string; password: string }) => Promise<void>;
  verifyMfa: (code: string) => Promise<void>;
  completeMfaEnrollment: (accessToken: string) => Promise<void>;
  logout: () => Promise<void>;
  navigateToUrl: (targetUrl: string) => Promise<void>;
  addToCart: (productId: string, quantity?: number, variant?: { variantKey?: string; variantLabel?: string }) => Promise<void>;
  updateCartItem: (productId: string, quantity: number, variant?: { variantKey?: string }) => Promise<void>;
  removeCartItem: (productId: string, variant?: { variantKey?: string }) => Promise<void>;
  clearCart: () => Promise<void>;
  quoteFarmDelivery: (payload: FarmDeliveryInput) => Promise<FarmDeliveryQuote>;
  submitBulkFarmQuote: (payload: { name: string; email: string; phone: string; category: string; notes: string }) => Promise<void>;
  createSupportTicket: (payload: { category: SupportTicketCategory; subject: string; message: string; orderId?: string }) => Promise<void>;
  updateSupportTicket: (payload: { ticketId: string; status: SupportTicketStatus; adminNote?: string }) => Promise<void>;
  submitBid: (payload: {
    propertyId: string;
    propertyTitle: string;
    propertyLocation: string;
    propertyPrice: number;
    bidAmount: number;
    notes?: string;
  }) => Promise<void>;
  submitPropertyListing: (payload: {
    title: string;
    location: string;
    price: number;
    type: PropertyType;
    category: PropertyCategory;
    listingGroup?: PropertyListing["listingGroup"];
    residenceType?: PropertyListing["residenceType"];
    beds?: number;
    baths?: number;
    size: number;
    summary: string;
    highlights?: string[];
    imageUrl?: string;
    imageUrls?: string[];
    agentCompany?: string;
    requestContactPublication?: boolean;
  }) => Promise<{ listing?: PropertyListing }>;
  submitPropertyListingPaymentProof: (propertyId: string, paymentProofPath: string) => Promise<void>;
  submitSurvey: (payload: {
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
    delivery?: {
      provider: "DHL Express";
      serviceName: string;
      fee: number;
      currency: "NGN";
      rateSource: "dajem-estimate" | "dhl-live";
      estimatedDelivery: string;
      recipientName: string;
      phone: string;
      email?: string;
      address: string;
      city: string;
      state: string;
      postalCode?: string;
      countryCode: string;
      status: SurveyDeliveryStatus;
    };
  }) => Promise<void>;
  updateBidStatus: (bidId: string, status: BidStatus) => Promise<void>;
  updatePropertyListingStatus: (propertyId: string, status: ApprovalStatus) => Promise<void>;
  upsertPropertyListing: (payload: {
    id?: string;
    title: string;
    location: string;
    price: number;
    type: PropertyType;
    category: PropertyCategory;
    listingGroup?: PropertyListing["listingGroup"];
    residenceType?: PropertyListing["residenceType"];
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
  }) => Promise<void>;
  upsertSurveyService: (payload: {
    id?: string;
    title: string;
    description: string;
    priceFrom: number;
    timeline: string;
    imageUrl?: string;
    color?: string;
    status?: ApprovalStatus;
  }) => Promise<void>;
  updateSurveyStatus: (surveyId: string, status: SurveyStatus) => Promise<void>;
  updateLiftingVerification: (payload: {
    surveyId: string;
    kycStatus: "Pending verification" | "Verified" | "Rejected";
    authorizationStatus: "Not requested" | "Awaiting owner" | "Approved" | "Declined";
    note?: string;
  }) => Promise<void>;
  updateSurveyDelivery: (surveyId: string, status: SurveyDeliveryStatus, trackingNumber?: string) => Promise<void>;
  updateInventoryItem: (payload: {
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
  }) => Promise<void>;
  updateFarmDeliverySettings: (payload: FarmDeliverySettings) => Promise<void>;
  updateProfile: (payload: {
    name: string;
    phone: string;
    country: string;
    address: string;
    state: string;
    localGovernment: string;
  }) => Promise<void>;
  updateBrandLogo: (imageUrl: string) => Promise<void>;
  updatePropertyListingAgentPayment: (propertyId: string, status: NonNullable<PropertyListing["agentListingPaymentStatus"]>, paymentProofPath?: string) => Promise<void>;
  startPaymentCheckout: (provider: PaymentProvider, options?: { purpose?: PaymentPurpose; propertyListingId?: string; delivery?: FarmDeliveryInput; items?: CartItem[] }) => Promise<{ order?: Order; payment?: DajemActionResponse["payment"] }>;
  startFlutterwaveCheckout: () => Promise<{ order?: Order; payment?: DajemActionResponse["payment"] }>;
  verifyFlutterwaveCheckout: (params: { txRef: string; transactionId?: string }) => Promise<{ order?: Order }>;
}

const DajemContext = React.createContext<DajemContextValue | null>(null);
const DEFAULT_REFRESH_INTERVAL_MS = 60000;

function getRefreshIntervalMs() {
  const configuredInterval = Number(process.env.NEXT_PUBLIC_DAJEM_REFRESH_INTERVAL_MS ?? DEFAULT_REFRESH_INTERVAL_MS);
  if (!Number.isFinite(configuredInterval)) return DEFAULT_REFRESH_INTERVAL_MS;
  if (configuredInterval === 0) return 0;
  return Math.max(configuredInterval, 30000);
}

async function fetchSnapshot() {
  const response = await fetch("/api/platform", {
    credentials: "include",
    cache: "no-store",
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error ?? "Unable to load portal data.");
  }

  return data.snapshot as DashboardSnapshot;
}

export function DajemProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [snapshot, setSnapshot] = React.useState<DashboardSnapshot>(emptySnapshot);
  const [isBootstrapping, setIsBootstrapping] = React.useState(true);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = React.useState(false);
  const [authMode, setAuthMode] = React.useState<AuthMode>("login");
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [authNotice, setAuthNotice] = React.useState<string | null>(null);
  const [mfaRequired, setMfaRequired] = React.useState(false);
  const [authReturnUrl, setAuthReturnUrl] = React.useState<string | null>(null);
  const [guestCart, setGuestCart] = React.useState<CartItem[]>([]);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("dajem_guest_cart");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setGuestCart(parsed as CartItem[]);
      }
    } catch {
      // Ignore malformed localStorage entries
    }
  }, []);

  const saveGuestCart = React.useCallback((next: CartItem[]) => {
    setGuestCart(next);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("dajem_guest_cart", JSON.stringify(next));
      } catch {}
    }
  }, []);

  const refresh = React.useCallback(async () => {
    const nextSnapshot = await fetchSnapshot();
    setSnapshot(nextSnapshot);
  }, []);

  React.useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      try {
        const nextSnapshot = await fetchSnapshot();
        if (!cancelled) {
          setSnapshot(nextSnapshot);
        }
      } catch (error) {
        if (!cancelled) {
          setAuthError(error instanceof Error ? error.message : "Unable to boot the portal.");
        }
      } finally {
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      }
    };

    const sync = () => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    };

    bootstrap();
    const refreshIntervalMs = getRefreshIntervalMs();
    const interval = refreshIntervalMs > 0 ? window.setInterval(sync, refreshIntervalMs) : null;
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);

    return () => {
      cancelled = true;
      if (interval) {
        window.clearInterval(interval);
      }
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [refresh]);

  const openAuthModal = React.useCallback((mode: AuthMode = "login", returnUrl?: string) => {
    setAuthMode(mode);
    setAuthError(null);
    setAuthNotice(null);
    setMfaRequired(false);
    const target = returnUrl ?? (typeof window !== "undefined" ? window.location.pathname + window.location.search : "/dashboard");
    setAuthReturnUrl(target);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem("dajem_auth_return_url", target);
      } catch {}
    }
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = React.useCallback(() => {
    setAuthModalOpen(false);
    setAuthError(null);
    setAuthNotice(null);
    setMfaRequired(false);
    setAuthReturnUrl(null);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.removeItem("dajem_auth_return_url");
      } catch {}
    }
  }, []);

  const requireAuth = React.useCallback((mode: AuthMode = "login", returnUrl?: string) => {
    if (snapshot.currentUser) return true;
    openAuthModal(mode, returnUrl);
    return false;
  }, [openAuthModal, snapshot.currentUser]);

  const postAction = React.useCallback(async (action: string, payload?: unknown) => {
    setBusyAction(action);
    setAuthError(null);

    try {
      const response = await fetch("/api/platform", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ action, payload }),
      });

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) {
        throw new Error(response.status === 403
          ? "Access was blocked by the website's security service. Please try another network or contact support."
          : "The website could not process your request. Please try again or contact support.");
      }
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Action failed.");
      }

      if (data.snapshot) {
        setSnapshot(data.snapshot as DashboardSnapshot);
      }

      return data as DajemActionResponse;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Action failed.";
      setAuthError(message);
      throw error;
    } finally {
      setBusyAction(null);
    }
  }, []);

  const handleAuthSuccess = React.useCallback(async (nextSnapshot?: DashboardSnapshot) => {
    setAuthModalOpen(false);
    setAuthError(null);
    setMfaRequired(false);

    // Merge guest cart items into the user's cart
    if (guestCart.length > 0) {
      for (const item of guestCart) {
        try {
          await postAction("add-to-cart", {
            productId: item.productId,
            quantity: item.quantity,
            variantKey: item.variantKey,
            variantLabel: item.variantLabel,
          });
        } catch {}
      }
      saveGuestCart([]);
    }

    let target = authReturnUrl;
    if (!target && typeof window !== "undefined") {
      try {
        target = sessionStorage.getItem("dajem_auth_return_url");
      } catch {}
    }
    if (typeof window !== "undefined") {
      try {
        sessionStorage.removeItem("dajem_auth_return_url");
      } catch {}
    }
    setAuthReturnUrl(null);

    if (typeof window !== "undefined") {
      const currentPath = window.location.pathname;
      if (!target || target === "/dashboard" || target === "/login" || target === "/signup") {
        if (target === "/dashboard" && currentPath !== "/dashboard") {
          window.location.assign("/dashboard");
          return;
        }
        return;
      }
      const targetUrl = new URL(target, window.location.origin);
      if (targetUrl.pathname === currentPath && targetUrl.search === window.location.search) {
        return;
      }
      if (targetUrl.origin === window.location.origin) {
        router.push(`${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`);
        return;
      }
      window.location.assign(targetUrl.toString());
    }
  }, [authReturnUrl, guestCart, postAction, router, saveGuestCart]);

  const register = React.useCallback(async (payload: {
    name: string;
    email: string;
    phone: string;
    country: string;
    address: string;
    state: string;
    localGovernment: string;
    password: string;
  }) => {
    let returnUrl = authReturnUrl ?? undefined;
    if (!returnUrl && typeof window !== "undefined") {
      try {
        returnUrl = sessionStorage.getItem("dajem_auth_return_url") ?? undefined;
      } catch {}
    }
    const result = await postAction("register", { ...payload, returnUrl });
    setAuthNotice(result.message ?? "Check your email to verify your account before signing in.");
  }, [authReturnUrl, postAction]);

  const resendVerification = React.useCallback(async (email: string) => {
    let returnUrl = authReturnUrl ?? undefined;
    if (!returnUrl && typeof window !== "undefined") {
      try {
        returnUrl = sessionStorage.getItem("dajem_auth_return_url") ?? undefined;
      } catch {}
    }
    const result = await postAction("resend-verification", { email, returnUrl });
    setAuthNotice(result.message ?? "Check your email for a new verification link.");
  }, [authReturnUrl, postAction]);

  const finishSupabaseLogin = React.useCallback(async (accessToken: string) => {
    const data = await postAction("complete-supabase-auth", { accessToken });
    await handleAuthSuccess(data.snapshot as DashboardSnapshot | undefined);
  }, [handleAuthSuccess, postAction]);

  const login = React.useCallback(async (payload: { email: string; password: string }) => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword(payload);
      if (!error && data.session && data.user) {
        if (!data.user.email_confirmed_at) {
          await supabase.auth.signOut();
          throw new Error("Please verify your email before signing in.");
        }
        const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (assurance.error) throw new Error(assurance.error.message);
        if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2") {
          setMfaRequired(true);
          setAuthNotice("Google Authenticator confirmation is required for this account.");
          return;
        }
        await finishSupabaseLogin(data.session.access_token);
        return;
      }
    }

    // Existing accounts remain available while they are safely moved to Supabase Auth.
    const result = await postAction("login", payload);
    await handleAuthSuccess(result.snapshot as DashboardSnapshot | undefined);
  }, [finishSupabaseLogin, handleAuthSuccess, postAction]);

  const verifyMfa = React.useCallback(async (code: string) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) throw new Error("Google Authenticator is not configured yet.");
    const { data: factors, error: factorError } = await supabase.auth.mfa.listFactors();
    if (factorError) throw new Error(factorError.message);
    const factor = factors.totp.find((entry) => entry.status === "verified");
    if (!factor) throw new Error("No Google Authenticator setup was found for this account.");
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
    if (challengeError) throw new Error(challengeError.message);
    const { error: verifyError } = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.id, code });
    if (verifyError) throw new Error(verifyError.message);
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session?.access_token) throw new Error("Your secure session has expired. Please sign in again.");
    await finishSupabaseLogin(sessionData.session.access_token);
  }, [finishSupabaseLogin]);

  const completeMfaEnrollment = React.useCallback(async (accessToken: string) => {
    const result = await postAction("complete-supabase-mfa-enrollment", { accessToken });
    setAuthNotice(result.message ?? "Google Authenticator is active and your account is verified.");
  }, [postAction]);

  const logout = React.useCallback(async () => {
    await postAction("logout");
    setAuthModalOpen(false);
  }, [postAction]);

  const navigateToUrl = React.useCallback(async (targetUrl: string) => {
    if (typeof window === "undefined") return;

    const resolvedTarget = new URL(targetUrl, window.location.origin);
    if (resolvedTarget.origin === window.location.origin) {
      router.push(`${resolvedTarget.pathname}${resolvedTarget.search}${resolvedTarget.hash}`);
      return;
    }
    window.location.assign(resolvedTarget.toString());
  }, [router]);

  const startPaymentCheckout = React.useCallback(async (
    provider: PaymentProvider,
    options: { purpose?: PaymentPurpose; propertyListingId?: string; delivery?: FarmDeliveryInput; items?: CartItem[] } = {},
  ) => {
    setBusyAction(`${provider}-checkout`);
    try {
      const checkoutItems = options.items ?? (snapshot.currentUser ? undefined : guestCart);
      const response = await fetch("/api/flutterwave/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ...options, items: checkoutItems }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Checkout failed.");
      }
      if (data.snapshot) {
        setSnapshot(data.snapshot as DashboardSnapshot);
      }
      if (!snapshot.currentUser && data.order) {
        saveGuestCart([]);
      }
      return {
        order: data.order as Order | undefined,
        payment: data.payment as DajemActionResponse["payment"] | undefined,
      };
    } finally {
      setBusyAction(null);
    }
  }, [guestCart, saveGuestCart, snapshot.currentUser]);

  const startFlutterwaveCheckout = React.useCallback(async () => (
    startPaymentCheckout("flutterwave")
  ), [startPaymentCheckout]);

  const verifyFlutterwaveCheckout = React.useCallback(async (params: { txRef: string; transactionId?: string }) => {
    setBusyAction("flutterwave-verify");
    try {
      const query = new URLSearchParams({ tx_ref: params.txRef });
      if (params.transactionId) {
        query.set("transaction_id", params.transactionId);
      }

      const response = await fetch(`/api/flutterwave/verify?${query.toString()}`, {
        credentials: "include",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Verification failed.");
      }
      if (data.snapshot) {
        setSnapshot(data.snapshot as DashboardSnapshot);
      }
      if (!snapshot.currentUser && data.order) {
        saveGuestCart([]);
      }
      return {
        order: data.order as Order | undefined,
      };
    } finally {
      setBusyAction(null);
    }
  }, [saveGuestCart, snapshot.currentUser]);

  const effectiveCart = snapshot.currentUser ? snapshot.cart : guestCart;
  const effectiveSnapshot = React.useMemo(() => {
    if (snapshot.currentUser) return snapshot;
    return { ...snapshot, cart: guestCart };
  }, [snapshot, guestCart]);

  const value = React.useMemo<DajemContextValue>(() => ({
    snapshot: effectiveSnapshot,
    currentUser: snapshot.currentUser,
    cartCount: effectiveCart.reduce((total, item) => total + item.quantity, 0),
    isBootstrapping,
    isBusy: busyAction !== null,
    authMode,
    authError,
    authNotice,
    mfaRequired,
    openAuthModal,
    closeAuthModal,
    refresh,
    requireAuth,
    register,
    resendVerification,
    login,
    verifyMfa,
    completeMfaEnrollment,
    logout,
    navigateToUrl,
    addToCart: async (productId, quantity = 1, variant) => {
      if (snapshot.currentUser) {
        await postAction("add-to-cart", { productId, quantity, ...variant });
      } else {
        const inventoryItem = snapshot.inventory.find((i) => i.productId === productId);
        if (!inventoryItem) throw new Error("That product is no longer available.");
        if (inventoryItem.availableUnits <= 0) throw new Error("This item is currently out of stock.");
        const cleanKey = variant?.variantKey ? String(variant.variantKey).trim().toLowerCase() : undefined;
        const cleanLabel = variant?.variantLabel ? String(variant.variantLabel).trim() : undefined;
        const existingIndex = guestCart.findIndex((item) => item.productId === productId && (item.variantKey ?? undefined) === cleanKey);
        let nextCart: CartItem[];
        if (existingIndex >= 0) {
          const existing = guestCart[existingIndex]!;
          const nextQty = Math.min(inventoryItem.availableUnits, existing.quantity + quantity);
          nextCart = guestCart.map((item, idx) => idx === existingIndex ? { ...item, quantity: nextQty } : item);
        } else {
          const newItem: CartItem = {
            productId: inventoryItem.productId,
            name: inventoryItem.name,
            category: inventoryItem.category,
            price: inventoryItem.promoPrice ?? inventoryItem.price,
            quantity: Math.min(inventoryItem.availableUnits, quantity),
            description: inventoryItem.description,
            stockStatus: inventoryItem.stockStatus,
            imageBg: inventoryItem.imageBg,
            imageUrl: inventoryItem.imageUrl,
            variantKey: cleanKey,
            variantLabel: cleanLabel,
            age: inventoryItem.age,
            weight: inventoryItem.weight,
            shippingWeightKg: inventoryItem.shippingWeightKg,
            originalPrice: inventoryItem.originalPrice,
          };
          nextCart = [newItem, ...guestCart];
        }
        saveGuestCart(nextCart);
      }
    },
    updateCartItem: async (productId, quantity, variant) => {
      if (snapshot.currentUser) {
        await postAction("update-cart-item", { productId, quantity, ...variant });
      } else {
        const cleanKey = variant?.variantKey ? String(variant.variantKey).trim().toLowerCase() : undefined;
        const inventoryItem = snapshot.inventory.find((i) => i.productId === productId);
        const maxUnits = inventoryItem?.availableUnits ?? quantity;
        const safeQty = Math.max(0, Math.min(maxUnits, quantity));
        let nextCart: CartItem[];
        if (safeQty === 0) {
          nextCart = guestCart.filter((item) => !(item.productId === productId && (item.variantKey ?? undefined) === cleanKey));
        } else {
          nextCart = guestCart.map((item) => (item.productId === productId && (item.variantKey ?? undefined) === cleanKey) ? { ...item, quantity: safeQty } : item);
        }
        saveGuestCart(nextCart);
      }
    },
    removeCartItem: async (productId, variant) => {
      if (snapshot.currentUser) {
        await postAction("remove-cart-item", { productId, ...variant });
      } else {
        const cleanKey = variant?.variantKey ? String(variant.variantKey).trim().toLowerCase() : undefined;
        saveGuestCart(guestCart.filter((item) => !(item.productId === productId && (item.variantKey ?? undefined) === cleanKey)));
      }
    },
    clearCart: async () => {
      if (snapshot.currentUser) {
        await postAction("clear-cart");
      } else {
        saveGuestCart([]);
      }
    },
    quoteFarmDelivery: async (payload) => {
      const result = await postAction("quote-farm-delivery", payload) as unknown as { quote: FarmDeliveryQuote };
      return result.quote as FarmDeliveryQuote;
    },
    submitBulkFarmQuote: async (payload) => {
      await postAction("submit-bulk-farm-quote", payload);
    },
    createSupportTicket: async (payload) => {
      await postAction("create-support-ticket", payload);
    },
    updateSupportTicket: async (payload) => {
      await postAction("update-support-ticket", payload);
    },
    submitBid: async (payload) => {
      await postAction("submit-bid", payload);
    },
    submitPropertyListing: async (payload) => {
      const result = await postAction("submit-property-listing", payload);
      return { listing: result.listing };
    },
    submitPropertyListingPaymentProof: async (propertyId, paymentProofPath) => {
      await postAction("submit-property-listing-payment-proof", { propertyId, paymentProofPath });
    },
    submitSurvey: async (payload) => {
      await postAction("submit-survey", payload);
    },
    updateBidStatus: async (bidId, status) => {
      await postAction("update-bid-status", { bidId, status });
    },
    updatePropertyListingStatus: async (propertyId, status) => {
      await postAction("update-property-listing-status", { propertyId, status });
    },
    upsertPropertyListing: async (payload) => {
      await postAction("upsert-property-listing", payload);
    },
    upsertSurveyService: async (payload) => {
      await postAction("upsert-survey-service", payload);
    },
    updateSurveyStatus: async (surveyId, status) => {
      await postAction("update-survey-status", { surveyId, status });
    },
    updateLiftingVerification: async (payload) => {
      await postAction("update-lifting-verification", payload);
    },
    updateSurveyDelivery: async (surveyId, status, trackingNumber) => {
      await postAction("update-survey-delivery", { surveyId, status, trackingNumber });
    },
    updateInventoryItem: async (payload) => {
      await postAction("update-inventory-item", payload);
    },
    updateFarmDeliverySettings: async (payload) => {
      await postAction("update-farm-delivery-settings", payload);
    },
    updateProfile: async (payload) => {
      await postAction("update-profile", payload);
    },
    updateBrandLogo: async (imageUrl) => {
      await postAction("update-brand-logo", { imageUrl });
    },
    updatePropertyListingAgentPayment: async (propertyId, status, paymentProofPath) => {
      await postAction("update-property-listing-agent-payment", { propertyId, status, paymentProofPath });
    },
    startPaymentCheckout,
    startFlutterwaveCheckout,
    verifyFlutterwaveCheckout,
  }), [
    authError,
    authNotice,
    authMode,
    busyAction,
    closeAuthModal,
    completeMfaEnrollment,
    isBootstrapping,
    login,
    logout,
    mfaRequired,
    navigateToUrl,
    openAuthModal,
    postAction,
    refresh,
    register,
    resendVerification,
    requireAuth,
    effectiveSnapshot,
    effectiveCart,
    guestCart,
    saveGuestCart,
    startPaymentCheckout,
    startFlutterwaveCheckout,
    verifyFlutterwaveCheckout,
    verifyMfa,
  ]);

  return (
    <DajemContext.Provider value={value}>
      {children}
      <AuthModal
        isOpen={authModalOpen}
        mode={authMode}
        isBusy={busyAction === "login" || busyAction === "register" || busyAction === "resend-verification"}
        error={authError}
        notice={authNotice}
        onClose={closeAuthModal}
        onModeChange={setAuthMode}
        onLogin={login}
        onRegister={register}
        onResendVerification={resendVerification}
        mfaRequired={mfaRequired}
        onVerifyMfa={verifyMfa}
      />
    </DajemContext.Provider>
  );
}

export function useDajem() {
  const context = React.useContext(DajemContext);
  if (!context) {
    throw new Error("useDajem must be used within a DajemProvider.");
  }
  return context;
}

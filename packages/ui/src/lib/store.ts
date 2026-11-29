export type DajemApp = "landing" | "poultry" | "real-estate" | "survey";
export type UserRole = "user" | "admin";
export type InventoryCategory = "livestock" | "grills" | "eggs" | "consultancy" | "produce" | "equipment" | "agro-allied";
export type InventoryStockStatus = "In Stock" | "Low Stock" | "Out of Stock";
export type BidStatus = "Pending Approval" | "Connected" | "Rejected";
export type SurveyStatus = "Pending Approval" | "In Progress" | "Completed & Sent" | "Rejected";
export type SurveyDeliveryStatus = "Rate Added" | "Awaiting Dispatch" | "Dispatched" | "Delivered" | "Cancelled";
export type ApprovalStatus = "Pending Approval" | "Approved" | "Rejected";
export type PropertyType = "sale" | "short-let" | "hotel" | "management";
export type PropertyCategory = "apartment" | "suite" | "hotel" | "land" | "commercial" | "short-let";
export type HomesListingGroup = "land-sale" | "land-lease" | "house-rent" | "house-sale" | "short-let";
export type ResidenceType = "self-contain" | "one-bedroom" | "two-bedroom" | "three-bedroom" | "single-room" | "bungalow" | "duplex";
export type AgentListingPaymentStatus = "Not Requested" | "Awaiting Payment" | "Payment Submitted" | "Paid";
export type PaymentProvider = "flutterwave";
export type PaymentApp = "farms" | "homes" | "survey";
export type PaymentPurpose = "farm-order" | "property-listing-fee" | "survey-payment";

export const homesListingGroupOptions: Array<{
  value: HomesListingGroup;
  label: string;
  type: PropertyType;
  category: PropertyCategory;
}> = [
  { value: "land-sale", label: "Empty Plots of Land for Sale", type: "sale", category: "land" },
  { value: "land-lease", label: "Empty Plots of Land for Lease", type: "management", category: "land" },
  { value: "house-rent", label: "Houses for Lease / Rent", type: "management", category: "apartment" },
  { value: "house-sale", label: "Houses for Sale", type: "sale", category: "apartment" },
  { value: "short-let", label: "Short-Let Apartments", type: "short-let", category: "short-let" },
];

export const residenceTypeOptions: Array<{ value: ResidenceType; label: string }> = [
  { value: "self-contain", label: "1 Room Self Contain" },
  { value: "one-bedroom", label: "1-Bedroom Apartment" },
  { value: "two-bedroom", label: "2-Bedroom Apartment" },
  { value: "three-bedroom", label: "3-Bedroom Apartment" },
  { value: "single-room", label: "Single Room" },
  { value: "bungalow", label: "Bungalow" },
  { value: "duplex", label: "Duplex" },
];

export const rentalResidenceTypeOptions = residenceTypeOptions.filter((option) =>
  (["self-contain", "two-bedroom", "three-bedroom", "bungalow", "duplex"] as ResidenceType[]).includes(option.value),
);

export const dajemSocialLinks = [
  { id: "facebook", label: "Facebook", url: "https://www.facebook.com/dajemgroup1" },
  { id: "instagram", label: "Instagram", url: "https://www.instagram.com/dajemgroup1" },
  { id: "youtube", label: "YouTube", url: "https://youtube.com/@dajemgroup1" },
  { id: "x", label: "X", url: "https://x.com/dajemgroup1" },
] as const;

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  createdAt: string;
  emailVerified?: boolean;
  mfaEnabled?: boolean;
  country?: string;
  address?: string;
  state?: string;
  localGovernment?: string;
}

export interface ServerUser extends User {
  authUserId?: string;
  sessionVersion?: string;
  passwordHash: string;
  passwordSalt: string;
  emailVerificationTokenHash?: string;
  emailVerificationExpiresAt?: string;
  emailVerificationSentAt?: string;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: string;
}

export interface AuditLog {
  id: string;
  actorUserId: string;
  actorEmail: string;
  targetUserId?: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface InventoryItem {
  productId: string;
  name: string;
  category: InventoryCategory;
  price: number;
  description: string;
  stockStatus: InventoryStockStatus;
  availableUnits: number;
  imageBg: string;
  imageUrl?: string;
  age?: string;
  weight?: string;
  /** Shipping weight for one sellable unit. This is used for courier rating. */
  shippingWeightKg?: number;
  originalPrice?: number;
  promoPrice?: number;
  promoEndsAt?: string;
  promoLabel?: string;
}

export interface CartItem {
  productId: string;
  variantKey?: string;
  variantLabel?: string;
  name: string;
  category: InventoryCategory;
  price: number;
  quantity: number;
  description: string;
  stockStatus: InventoryStockStatus;
  imageBg: string;
  imageUrl?: string;
  age?: string;
  weight?: string;
  shippingWeightKg?: number;
  originalPrice?: number;
  promoPrice?: number;
  promoEndsAt?: string;
  promoLabel?: string;
}

export interface Order {
  id: string;
  userEmail: string;
  items: CartItem[];
  total: number;
  date: string;
  reference: string;
  provider: "Flutterwave" | "Flutterwave Mock";
  paymentStatus: "Paid" | "Pending" | "Failed";
  status: "Processing" | "Action Required" | "Completed";
  invoiceNumber: string;
  app: PaymentApp;
  purpose: PaymentPurpose;
  propertyListingId?: string;
  delivery?: CheckoutDelivery;
}

export interface CheckoutDelivery {
  provider: string;
  serviceName: string;
  fee: number;
  currency: "NGN";
  rateSource: "dajem-estimate" | "dhl-live" | "farm-state-rate" | "farm-rest-of-country" | "farm-free-enugu" | "farm-admin-arrangement";
  estimatedDelivery: string;
  requiresWhatsAppConfirmation?: boolean;
  recipientName: string;
  phone: string;
  email?: string;
  address: string;
  state: string;
  localGovernment: string;
  postalCode?: string;
  weightKg?: number;
}

/**
 * Prefer an admin-set courier weight. Older products keep working by reading a
 * value such as "2.2kg average"; products without either use light packaging.
 */
export function shippingWeightKg(item: Pick<InventoryItem | CartItem, "shippingWeightKg" | "weight">) {
  if (typeof item.shippingWeightKg === "number" && Number.isFinite(item.shippingWeightKg) && item.shippingWeightKg >= 0) {
    return item.shippingWeightKg;
  }

  const parsed = String(item.weight ?? "").match(/(\d+(?:\.\d+)?)\s*kg/i);
  return parsed ? Number(parsed[1]) : 0.25;
}

export interface PropertyListing {
  id: string;
  isExternalSubmission?: boolean;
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
  featured: boolean;
  imageBg: string;
  imageUrl?: string;
  imageUrls?: string[];
  summary: string;
  highlights: string[];
  status: ApprovalStatus;
  submittedByName?: string;
  submittedByEmail?: string;
  submittedByPhone?: string;
  agentName?: string;
  agentEmail?: string;
  agentPhone?: string;
  agentCompany?: string;
  agentListingPaymentStatus?: AgentListingPaymentStatus;
  agentPaymentProofPath?: string;
  createdAt: string;
  date: string;
}

export interface SurveyService {
  id: string;
  title: string;
  description: string;
  priceFrom: number;
  timeline: string;
  imageUrl?: string;
  color: string;
  status: ApprovalStatus;
}

export interface Bid {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyLocation: string;
  propertyPrice: number;
  userName: string;
  userEmail: string;
  userPhone: string;
  bidAmount: number;
  notes?: string;
  status: BidStatus;
  date: string;
}

export interface SurveyRequest {
  id: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  location: string;
  serviceType: string;
  description: string;
  fileName?: string;
  fileSizeKb?: number;
  applicationNumber?: string;
  acquisitionSource?: "community" | "estate-developer" | "dajem" | "other";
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
    trackingNumber?: string;
    dispatchedAt?: string;
    deliveredAt?: string;
  };
  processingNote?: string;
  paymentStatus?: "Awaiting Review" | "Payment Link Sent" | "Paid";
  completedFileName?: string;
  status: SurveyStatus;
  date: string;
  lifting?: {
    estateId: string;
    estateName: string;
    courtId?: string;
    courtName?: string;
    plotNumber: string;
    layout: string;
    areaSqm: number;
    buyerAddress: string;
    sellerName: string;
    sellerAddress: string;
    sellerPhone: string;
    documentType: string;
    declarationName: string;
    declarationVersion: string;
    declaredAt: string;
    kycStatus: "Pending verification" | "Verified" | "Rejected";
    authorizationStatus: "Not requested" | "Awaiting owner" | "Approved" | "Declined";
  };
}

/** Private catalogue data. It is stored with the server-side platform state, never sent in snapshots. */
export interface LiftingCataloguePlot {
  number: string;
  areaSqm: number;
  layout: string;
  use?: string;
  excluded?: boolean;
  exclusionReason?: string;
}

export interface LiftingSubEstate {
  id: string;
  name: string;
  prefix?: string;
  layout?: string;
  plotCount?: number;
}

export interface LiftingCatalogueEstate {
  id: string;
  name: string;
  approved: boolean;
  subEstates?: LiftingSubEstate[];
  plots: LiftingCataloguePlot[];
}

export interface CommunicationLog {
  id: string;
  userEmail: string;
  channel: "sms" | "email";
  subject: string;
  message: string;
  createdAt: string;
}

export interface FarmDeliveryRate {
  state: string;
  fee: number;
}

export interface FarmDeliverySettings {
  stateRates: FarmDeliveryRate[];
  restOfCountryFee: number;
  whatsappNumber: string;
}

export type SupportTicketCategory = "Order & Delivery" | "Survey" | "Homes" | "Account" | "General";
export type SupportTicketStatus = "Open" | "In Progress" | "Resolved" | "Closed";

export interface SupportTicket {
  id: string;
  userEmail: string;
  userName: string;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  orderId?: string;
  status: SupportTicketStatus;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentIntent {
  txRef: string;
  userEmail: string;
  isGuest?: boolean;
  amount: number;
  currency: string;
  items: CartItem[];
  provider: PaymentProvider;
  app: PaymentApp;
  purpose: PaymentPurpose;
  invoiceNumber: string;
  propertyListingId?: string;
  delivery?: CheckoutDelivery;
  status: "pending" | "paid" | "failed";
  checkoutUrl?: string;
  transactionId?: string;
  createdAt: string;
}

export interface IntegrationStatus {
  backend: "filesystem" | "supabase" | "mysql" | "unconfigured";
  supabaseConfigured: boolean;
  flutterwaveConfigured: boolean;
  hostingConfigured: boolean;
}

export interface DashboardSnapshot {
  currentUser: User | null;
  users: User[];
  cart: CartItem[];
  orders: Order[];
  bids: Bid[];
  surveys: SurveyRequest[];
  inventory: InventoryItem[];
  propertyListings: PropertyListing[];
  surveyServices: SurveyService[];
  communicationLogs: CommunicationLog[];
  farmDeliverySettings: FarmDeliverySettings;
  supportTickets: SupportTicket[];
  auditLogs: AuditLog[];
  brandLogoUrl?: string;
  integrations: IntegrationStatus;
}

export interface PlatformState {
  users: ServerUser[];
  carts: Record<string, CartItem[]>;
  orders: Order[];
  bids: Bid[];
  surveys: SurveyRequest[];
  inventory: InventoryItem[];
  propertyListings: PropertyListing[];
  surveyServices: SurveyService[];
  paymentIntents: PaymentIntent[];
  communicationLogs: CommunicationLog[];
  farmDeliverySettings: FarmDeliverySettings;
  supportTickets: SupportTicket[];
  auditLogs: AuditLog[];
  liftingCatalogue: LiftingCatalogueEstate[];
  brandLogoUrl?: string;
}

export interface DajemActionResponse {
  snapshot: DashboardSnapshot;
  message?: string;
  order?: Order;
  listing?: PropertyListing;
  payment?: {
    mode: "redirect" | "mock";
    provider: PaymentProvider;
    txRef: string;
    checkoutUrl?: string;
  };
}

export interface DajemCompanyProfile {
  id: DajemApp;
  legalName: string;
  displayName: string;
  shortName: string;
  startDate: string;
  registrationNumber: string;
  email: string;
  address: string;
  summary: string;
  services: string[];
}

export interface DajemCompanyLink {
  id: DajemApp;
  name: string;
  path: string;
}

const farmsImageUrl = "/images/farms-hero-farm-v2.jpg";
const homesImageUrl = "/images/homes-hero-suite-v2.jpg";
const orbitalImageUrl = "/images/orbital-hero-field-v2.jpg";

export const dajemCompanyProfiles: Record<DajemApp, DajemCompanyProfile> = {
  landing: {
    id: "landing",
    legalName: "DAJEM Group Limited",
    displayName: "DAJEM Group Limited",
    shortName: "DAJEM Group",
    startDate: "May, 2026",
    registrationNumber: "RC:9581197",
    email: "group@dajemgroup.com",
    address: "First Floor, 1B Niger Close, Uwani Enugu, Enugu South Local Government Area, Enugu state",
    summary:
      "DAJEM Group Limited owns and coordinates the subsidiary companies within the DAJEM group structure through shared strategy, governance, and oversight.",
    services: [
      "Ownership and control of subsidiary companies",
      "Strategic management",
      "Corporate governance",
      "Shared operations coordination",
    ],
  },
  poultry: {
    id: "poultry",
    legalName: "DAJEM Farms Limited",
    displayName: "DAJEM Farms Limited",
    shortName: "DAJEM Farms",
    startDate: "June 7, 2025",
    registrationNumber: "RC:8539786",
    email: "group@dajemgroup.com",
    address: "First Floor, 1B, Niger Close, Uwani, Enugu, Enugu State, Nigeria",
    summary:
      "DAJEM Farms Limited supplies livestock, grills, eggs, farm produce, farm equipment, agro-allied products, and farm consultancy services.",
    services: [
      "Livestock supply",
      "Chicken and fish grills",
      "Egg supply",
      "Farm consultancy",
      "Farm produce",
      "Farm equipment",
      "Agro-allied products",
    ],
  },
  "real-estate": {
    id: "real-estate",
    legalName: "DAJEM Homes Limited",
    displayName: "DAJEM Homes Limited",
    shortName: "DAJEM Homes",
    startDate: "September 8, 2025",
    registrationNumber: "RC:8805120",
    email: "group@dajemgroup.com",
    address: "First Floor, 1B, Niger Close, Uwani, Enugu, Enugu State, Nigeria",
    summary:
      "DAJEM Homes Limited handles short-let apartments and suites, hotel management, hospitality management, real estate development, sales, marketing, consultancy, and property management.",
    services: [
      "Short-let apartments and suites",
      "Hotel and hospitality management",
      "Real estate development",
      "Real estate sales, marketing, and management",
      "Real estate consultancy",
      "Property management",
    ],
  },
  survey: {
    id: "survey",
    legalName: "DAJEM Orbital Resources Limited",
    displayName: "DAJEM Orbital Resources Limited",
    shortName: "DAJEM Orbital",
    startDate: "April 3, 2023",
    registrationNumber: "RC:6922761",
    email: "dajemorbitalresourceslimited@gmail.com",
    address: "First Floor, 1B Niger Close, Uwani Enugu, Enugu South Local Government Area, Enugu state",
    summary:
      "DAJEM Orbital Resources Limited provides land surveying, digital mapping, geoinformatics, development management, consultancy, architectural designs, civil engineering, construction, logistics, haulage, and general contracts.",
    services: [
      "Land surveying",
      "Digital mapping",
      "Geoinformatics",
      "Real estate development management and marketing",
      "Consultancy",
      "Architectural designs and supervision",
      "Civil engineering and constructions",
      "Logistics and haulage",
      "General contracts",
    ],
  },
};

export const dajemCompanyLinks: DajemCompanyLink[] = [
  {
    id: "landing",
    name: dajemCompanyProfiles.landing.displayName,
    path: "/",
  },
  {
    id: "survey",
    name: dajemCompanyProfiles.survey.displayName,
    path: "/survey",
  },
  {
    id: "poultry",
    name: dajemCompanyProfiles.poultry.displayName,
    path: "/farms",
  },
  {
    id: "real-estate",
    name: dajemCompanyProfiles["real-estate"].displayName,
    path: "/properties",
  },
];

export const seedInventory: InventoryItem[] = [
  {
    productId: "livestock-poultry-01",
    name: "Poultry (Broiler Chicken)",
    category: "livestock",
    price: 12500,
    description: "Healthy poultry supplied for household, farm, and bulk purchase needs.",
    stockStatus: "In Stock",
    availableUnits: 340,
    age: "Mature",
    weight: "2.2kg average",
    shippingWeightKg: 2.2,
    originalPrice: 14500,
    promoPrice: 12500,
    promoEndsAt: "2026-07-31T23:59:59.000Z",
    promoLabel: "Farm promo",
    imageBg: "bg-emerald-500/10 text-emerald-700",
    imageUrl: "https://images.unsplash.com/photo-1587593810167-a84920ea0781?auto=format&fit=crop&w=480&q=70",
  },
  {
    productId: "livestock-fish-01",
    name: "Catfish",
    category: "livestock",
    price: 8500,
    description: "Fresh farm-raised fish available for retail and bulk supply.",
    stockStatus: "Low Stock",
    availableUnits: 48,
    age: "Table size",
    weight: "1.5kg average",
    shippingWeightKg: 1.5,
    imageBg: "bg-cyan-500/10 text-cyan-700",
    imageUrl: "https://images.unsplash.com/photo-1534043464124-3be32fe00099?auto=format&fit=crop&w=480&q=70",
  },
  {
    productId: "livestock-goat-01",
    name: "Goat",
    category: "livestock",
    price: 95000,
    description: "Healthy goat stock available for homes, events, and farm buyers.",
    stockStatus: "In Stock",
    availableUnits: 32,
    age: "Adult",
    weight: "18kg average",
    shippingWeightKg: 18,
    imageBg: "bg-emerald-500/10 text-emerald-700",
    imageUrl: "https://images.unsplash.com/photo-1524024973431-2ad916746881?auto=format&fit=crop&w=480&q=70",
  },
  {
    productId: "livestock-sheep-01",
    name: "Sheep",
    category: "livestock",
    price: 110000,
    description: "Farm-managed sheep supplied for livestock buyers and special orders.",
    stockStatus: "In Stock",
    availableUnits: 22,
    age: "Adult",
    weight: "22kg average",
    shippingWeightKg: 22,
    imageBg: "bg-green-500/10 text-green-700",
    imageUrl: "https://images.unsplash.com/photo-1484557052118-f32bd25b45b5?auto=format&fit=crop&w=480&q=70",
  },
  {
    productId: "livestock-turkey-01",
    name: "Turkey",
    category: "livestock",
    price: 65000,
    description: "Well-fed turkey stock for festive, retail, and bulk supply.",
    stockStatus: "In Stock",
    availableUnits: 40,
    age: "Mature",
    weight: "5kg average",
    shippingWeightKg: 5,
    imageBg: "bg-lime-500/10 text-lime-700",
    imageUrl: "https://images.unsplash.com/photo-1579613832125-5d34a13ffe0a?auto=format&fit=crop&w=480&q=70",
  },
  {
    productId: "grill-chicken-01",
    name: "Chicken Grill",
    category: "grills",
    price: 15000,
    description: "Prepared chicken grill for quick orders and event supply.",
    stockStatus: "In Stock",
    availableUnits: 65,
    shippingWeightKg: 1.2,
    imageBg: "bg-orange-500/10 text-orange-700",
    imageUrl: "https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=480&q=70",
  },
  {
    productId: "grill-fish-01",
    name: "Fish Grill",
    category: "grills",
    price: 18000,
    description: "Prepared fish grill for direct purchase, events, and hospitality orders.",
    stockStatus: "In Stock",
    availableUnits: 55,
    shippingWeightKg: 1.3,
    imageBg: "bg-sky-500/10 text-sky-700",
    imageUrl: "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=480&q=70",
  },
  {
    productId: "eggs-crate-01",
    name: "Fresh Farm Eggs",
    category: "eggs",
    price: 5200,
    description: "Freshly packed eggs supplied from controlled farm operations.",
    stockStatus: "In Stock",
    availableUnits: 180,
    shippingWeightKg: 2,
    imageBg: "bg-yellow-500/10 text-yellow-700",
    imageUrl: "https://images.unsplash.com/photo-1506976785307-8732e854ad03?auto=format&fit=crop&w=480&q=70",
  },
  {
    productId: "produce-oil-01",
    name: "Pure Palm Oil (4 Litres)",
    category: "produce",
    price: 9000,
    description: "100% unadulterated village mill processed red palm oil in sealed 4L keg.",
    stockStatus: "In Stock",
    availableUnits: 60,
    shippingWeightKg: 4,
    imageBg: "bg-amber-500/10 text-amber-700",
    imageUrl: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=480&q=70",
  },
  {
    productId: "consultancy-01",
    name: "Farm Consultancy Session",
    category: "consultancy",
    price: 50000,
    description: "Advisory session for farm setup, livestock planning, sourcing, and operations.",
    stockStatus: "In Stock",
    availableUnits: 20,
    shippingWeightKg: 0,
    imageBg: "bg-teal-500/10 text-teal-700",
    imageUrl: farmsImageUrl,
  },
  {
    productId: "produce-vegetables-01",
    name: "Seasonal Farm Produce",
    category: "produce",
    price: 12000,
    description: "Seasonal produce packs available for homes, kitchens, and bulk buyers.",
    stockStatus: "In Stock",
    availableUnits: 80,
    shippingWeightKg: 3,
    imageBg: "bg-green-500/10 text-green-700",
    imageUrl: "https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=480&q=70",
  },
  {
    productId: "equip-drinker-01",
    name: "Automatic Bell Drinkers",
    category: "equipment",
    price: 9800,
    description: "Durable waterers for poultry houses and controlled farming setups.",
    stockStatus: "In Stock",
    availableUnits: 65,
    shippingWeightKg: 1.5,
    imageBg: "bg-cyan-500/10 text-cyan-700",
    imageUrl: "https://images.unsplash.com/photo-1516467508483-a7212febe31a?auto=format&fit=crop&w=480&q=70",
  },
  {
    productId: "agro-allied-01",
    name: "Agro-Allied Starter Pack",
    category: "agro-allied",
    price: 28000,
    description: "A starter pack of agro-allied supplies for farm support and small operations.",
    stockStatus: "In Stock",
    availableUnits: 45,
    shippingWeightKg: 4,
    imageBg: "bg-lime-500/10 text-lime-700",
    imageUrl: "https://images.unsplash.com/photo-1595246140625-573b715d11dc?auto=format&fit=crop&w=480&q=70",
  },
];

export const seedPropertyListings: PropertyListing[] = [
  {
    id: "prop-01",
    title: "Executive Short-Let Apartment",
    location: "GRA, Enugu",
    price: 85000,
    type: "short-let",
    category: "short-let",
    listingGroup: "short-let",
    residenceType: "two-bedroom",
    beds: 2,
    baths: 2,
    size: 140,
    featured: true,
    imageBg: "from-emerald-700/25 to-slate-900/10",
    imageUrl: "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=480&q=70",
    summary: "A serviced short-let apartment positioned for business travellers and family stays in Enugu.",
    highlights: ["Managed hospitality support", "Flexible stay options", "Secure residential setting", "24/7 Solar Inverter"],
    status: "Approved",
    createdAt: "2025-09-08T00:00:00.000Z",
    date: "08 Sep 2025",
  },
  {
    id: "prop-02",
    title: "Hospitality Management Suite",
    location: "Independence Layout, Enugu",
    price: 180000,
    type: "hotel",
    category: "suite",
    listingGroup: "short-let",
    residenceType: "self-contain",
    beds: 1,
    baths: 1,
    size: 75,
    featured: true,
    imageBg: "from-blue-700/25 to-emerald-700/10",
    imageUrl: "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=480&q=70",
    summary: "A premium suite concept for hospitality management, hotel operations, and managed stays.",
    highlights: ["Hotel operations ready", "Managed guest services", "Corporate stay friendly", "Private Jacuzzi"],
    status: "Approved",
    createdAt: "2025-09-08T00:00:00.000Z",
    date: "08 Sep 2025",
  },
  {
    id: "prop-03",
    title: "Real Estate Development Plot",
    location: "Centenary City Corridor, Enugu",
    price: 32000000,
    type: "sale",
    category: "land",
    listingGroup: "land-sale",
    size: 900,
    featured: true,
    imageBg: "from-amber-700/25 to-emerald-700/10",
    imageUrl: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=480&q=70",
    summary: "Development land for investors seeking real estate development, marketing, and management support.",
    highlights: ["Development advisory", "Tarred road access", "Registered survey beacons", "Dry level soil"],
    status: "Approved",
    createdAt: "2025-09-08T00:00:00.000Z",
    date: "08 Sep 2025",
  },
  {
    id: "prop-04",
    title: "5-Bed Detached Smart Duplex + Pool",
    location: "Golf Estate, GRA Enugu",
    price: 185000000,
    type: "sale",
    category: "apartment",
    listingGroup: "house-sale",
    residenceType: "duplex",
    beds: 5,
    baths: 6,
    size: 650,
    featured: true,
    imageBg: "from-blue-900/30 to-slate-900/10",
    imageUrl: "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=480&q=70",
    summary: "Contemporary architectural detached duplex with swimming pool, smart automation, and C of O.",
    highlights: ["Private swimming pool", "Governor's consent C of O", "CCTV & Armed security", "Smart home automation"],
    status: "Approved",
    createdAt: "2025-10-12T00:00:00.000Z",
    date: "12 Oct 2025",
  },
  {
    id: "prop-05",
    title: "4-Bedroom Modern Terrace Duplex",
    location: "New Haven Extension, Enugu",
    price: 95000000,
    type: "sale",
    category: "apartment",
    listingGroup: "house-sale",
    residenceType: "duplex",
    beds: 4,
    baths: 4,
    size: 380,
    featured: false,
    imageBg: "from-indigo-900/30 to-slate-900/10",
    imageUrl: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=480&q=70",
    summary: "Newly finished luxury terrace duplex in an exclusive gated estate with paved access and uniform security.",
    highlights: ["Fitted designer kitchen", "Attached BQ", "Central water treatment", "24/7 Gated security"],
    status: "Approved",
    createdAt: "2025-10-15T00:00:00.000Z",
    date: "15 Oct 2025",
  },
];

export const seedSurveyServices: SurveyService[] = [
  {
    id: "survey-01",
    title: "Property Search",
    description: "Property search lodgement for land owners, buyers, agents, and development teams.",
    priceFrom: 20000,
    timeline: "Maximum of 3 plots per search",
    imageUrl: orbitalImageUrl,
    color: "text-cyan-600 bg-cyan-500/10",
    status: "Approved",
  },
  {
    id: "survey-02",
    title: "Property Site Inspection",
    description: "Site inspection support for land purchases, development checks, and property verification.",
    priceFrom: 50000,
    timeline: "Per plot",
    imageUrl: orbitalImageUrl,
    color: "text-indigo-600 bg-indigo-500/10",
    status: "Approved",
  },
  {
    id: "survey-03",
    title: "Survey Beacon Reestablishment & Capping",
    description: "Reestablishment of survey beacons and capping for beacons requiring boundary confirmation.",
    priceFrom: 20000,
    timeline: "Per beacon",
    imageUrl: orbitalImageUrl,
    color: "text-emerald-600 bg-emerald-500/10",
    status: "Approved",
  },
  {
    id: "survey-04",
    title: "Boundary, Topography, Layout & Design Services",
    description: "Perimeter survey, boundary survey, topography, detail survey, estate survey, digital mapping, architectural designs, dispute surveys, and related services.",
    priceFrom: 0,
    timeline: "Scale of fees or official meeting",
    imageUrl: orbitalImageUrl,
    color: "text-amber-600 bg-amber-500/10",
    status: "Approved",
  },
];

export const emptySnapshot: DashboardSnapshot = {
  currentUser: null,
  users: [],
  cart: [],
  orders: [],
  bids: [],
  surveys: [],
  inventory: seedInventory,
  propertyListings: seedPropertyListings,
  surveyServices: seedSurveyServices,
  communicationLogs: [],
  farmDeliverySettings: {
    stateRates: [],
    restOfCountryFee: 0,
    whatsappNumber: "",
  },
  supportTickets: [],
  auditLogs: [],
  integrations: {
    backend: "filesystem",
    supabaseConfigured: false,
    flutterwaveConfigured: false,
    hostingConfigured: false,
  },
};

function buildSameSiteUrl(path: string, currentOrigin?: string) {
  if (!currentOrigin) return path;
  return new URL(path, currentOrigin).toString().replace(/\/$/, path === "/" ? "/" : "");
}

export function getAppBaseUrl(app: DajemApp, currentOrigin?: string) {
  const company = dajemCompanyLinks.find((entry) => entry.id === app);
  if (!company) return buildSameSiteUrl("/", currentOrigin);
  return buildSameSiteUrl(company.path, currentOrigin);
}

export function getCompanyLinks(activeApp?: DajemApp, currentOrigin?: string) {
  return dajemCompanyLinks.map((company) => ({
    id: company.id,
    name: company.name,
    url: getAppBaseUrl(company.id, currentOrigin),
  }));
}

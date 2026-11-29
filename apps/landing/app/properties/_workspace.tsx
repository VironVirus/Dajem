"use client";

import React from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  Footer,
  Header,
  Input,
  Label,
  SubsidiaryNav,
  SubsidiaryPageIntro,
  Select,
  Sheet,
  Textarea,
  dajemCompanyProfiles,
  homesListingGroupOptions,
  rentalResidenceTypeOptions,
  residenceTypeOptions,
  useDajem,
  type PropertyCategory,
  type HomesListingGroup,
  type PropertyListing,
  type PropertyType,
  type ResidenceType,
} from "@repo/ui";
import {
  Bath,
  BedDouble,
  Building,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Home,
  ImagePlus,
  LayoutDashboard,
  ListFilter,
  MapPin,
  Maximize,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Tag,
  X,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
}

const propertyTypeOptions: { value: PropertyType | "all"; label: string }[] = [
  { value: "all", label: "All Listings" },
  { value: "sale", label: "For Sale" },
  { value: "short-let", label: "Short-Let" },
  { value: "hotel", label: "Hotel / Suite" },
  { value: "management", label: "Management" },
];

const propertyCategoryOptions: { value: PropertyCategory | "all"; label: string }[] = [
  { value: "all", label: "All Categories" },
  { value: "apartment", label: "Apartment" },
  { value: "suite", label: "Suite" },
  { value: "hotel", label: "Hotel" },
  { value: "land", label: "Land" },
  { value: "commercial", label: "Commercial" },
  { value: "short-let", label: "Short-Let" },
];

function propertyTypeLabel(type: PropertyType) {
  return propertyTypeOptions.find((entry) => entry.value === type)?.label ?? type;
}

function propertyGroupLabel(group: HomesListingGroup | undefined, type: PropertyType) {
  return homesListingGroupOptions.find((entry) => entry.value === group)?.label ?? propertyTypeLabel(type);
}

function residenceTypeLabel(type: ResidenceType | undefined) {
  return residenceTypeOptions.find((entry) => entry.value === type)?.label;
}

const MAX_GALLERY_PHOTOS = 6;

function propertyGallery(property: PropertyListing): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const candidate of [...(property.imageUrls ?? []), ...(property.imageUrl ? [property.imageUrl] : [])]) {
    const cleaned = candidate.trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    urls.push(cleaned);
    if (urls.length >= MAX_GALLERY_PHOTOS) break;
  }
  return urls;
}

const homesNavItems = [
  { href: "/properties", label: "Home", icon: Home },
  { href: "/properties/listings", label: "Listings", icon: ListFilter },
  { href: "/properties/submit", label: "Submit", icon: ClipboardList },
];

const homesPageMeta = {
  listings: {
    eyebrow: "Property discovery",
    title: "Approved homes, land, short-lets, and hospitality",
    description: "Search listings, compare prices, and submit a bid.",
  },
  submit: {
    eyebrow: "Owner and agent desk",
    title: "Submit a property for verification and approval",
    description: "Add the property details for verification and approval.",
  },
} as const;

export default function RealEstatePage() {
  const pathname = usePathname();
  const router = useRouter();
  const pageView = pathname === "/properties/listings" ? "listings" : pathname === "/properties/submit" ? "submit" : "home";
  const activePageMeta = pageView === "home" ? null : homesPageMeta[pageView];
  const profile = dajemCompanyProfiles["real-estate"];
  const {
    currentUser,
    isBusy,
    openAuthModal,
    requireAuth,
    snapshot,
    submitBid,
    submitPropertyListing,
    submitPropertyListingPaymentProof,
    startPaymentCheckout,
  } = useDajem();
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedType, setSelectedType] = React.useState<PropertyType | "all">("all");
  const [selectedCategory, setSelectedCategory] = React.useState<PropertyCategory | "all">("all");
  const [selectedGroup, setSelectedGroup] = React.useState<HomesListingGroup | "all">("all");
  const [selectedResidence, setSelectedResidence] = React.useState<ResidenceType | "all">("all");
  const [selectedPrice, setSelectedPrice] = React.useState<string>("all");
  const [filtersExpanded, setFiltersExpanded] = React.useState(false);
  const [activeProperty, setActiveProperty] = React.useState<PropertyListing | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = React.useState(0);
  const touchStartX = React.useRef<number | null>(null);
  const [bidSuccess, setBidSuccess] = React.useState(false);
  const [listSubmitted, setListSubmitted] = React.useState(false);
  const [pendingListing, setPendingListing] = React.useState<PropertyListing | null>(null);
  const [listingPaymentError, setListingPaymentError] = React.useState<string | null>(null);
  const [photoUploadError, setPhotoUploadError] = React.useState<string | null>(null);
  const [uploadingPhotos, setUploadingPhotos] = React.useState(false);
  const [listingProofPath, setListingProofPath] = React.useState("");
  const [bidForm, setBidForm] = React.useState({ amount: "", notes: "" });
  const [listingForm, setListingForm] = React.useState({
    title: "",
    location: "",
    type: "short-let" as PropertyType,
    category: "short-let" as PropertyCategory,
    listingGroup: "short-let" as HomesListingGroup,
    residenceType: "self-contain" as ResidenceType,
    price: "",
    size: "",
    beds: "",
    baths: "",
    summary: "",
    highlights: "",
    imageUrl: "",
    imageUrls: [] as string[],
    agentCompany: "",
    requestContactPublication: true,
  });

  React.useEffect(() => {
    if (pageView !== "listings") return;
    const requestedGroup = new URLSearchParams(window.location.search).get("group");
    if (homesListingGroupOptions.some((option) => option.value === requestedGroup)) {
      setSelectedGroup(requestedGroup as HomesListingGroup);
      setSelectedResidence("all");
    }
  }, [pageView]);

  const approvedProperties = snapshot.propertyListings.filter((property) => property.status === "Approved");
  const filteredProperties = approvedProperties.filter((property) => {
    const matchesSearch = property.title.toLowerCase().includes(searchTerm.toLowerCase())
      || property.location.toLowerCase().includes(searchTerm.toLowerCase())
      || property.summary.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = selectedType === "all" || property.type === selectedType;
    const matchesCategory = selectedCategory === "all" || property.category === selectedCategory;
    const matchesGroup = selectedGroup === "all" || property.listingGroup === selectedGroup;
    const matchesResidence = selectedResidence === "all" || property.residenceType === selectedResidence;

    let matchesPrice = true;
    if (selectedPrice !== "all") {
      if (selectedPrice === "under-10m") matchesPrice = property.price < 10000000;
      if (selectedPrice === "10m-50m") matchesPrice = property.price >= 10000000 && property.price <= 50000000;
      if (selectedPrice === "50m-150m") matchesPrice = property.price >= 50000000 && property.price <= 150000000;
      if (selectedPrice === "150m-plus") matchesPrice = property.price > 150000000;
    }

    return matchesSearch && matchesType && matchesCategory && matchesGroup && matchesResidence && matchesPrice;
  });

  const handleBidSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeProperty) return;
    if (!requireAuth("login", "/properties/listings")) return;

    await submitBid({
      propertyId: activeProperty.id,
      propertyTitle: activeProperty.title,
      propertyLocation: activeProperty.location,
      propertyPrice: activeProperty.price,
      bidAmount: Number(bidForm.amount),
      notes: bidForm.notes,
    });

    setActiveProperty(null);
    setBidSuccess(true);
    setBidForm({ amount: "", notes: "" });
  };

  const handleListingSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!requireAuth("signup", "/properties/submit")) return;

    const combinedGallery = Array.from(new Set([
      ...listingForm.imageUrls,
      ...(listingForm.imageUrl.trim() ? [listingForm.imageUrl.trim()] : []),
    ])).slice(0, MAX_GALLERY_PHOTOS);

    const result = await submitPropertyListing({
      title: listingForm.title,
      location: listingForm.location,
      type: listingForm.type,
      category: listingForm.category,
      listingGroup: listingForm.listingGroup,
      residenceType: listingForm.listingGroup === "land-sale" || listingForm.listingGroup === "land-lease" ? undefined : listingForm.residenceType,
      price: Number(listingForm.price),
      size: Number(listingForm.size),
      beds: listingForm.beds ? Number(listingForm.beds) : undefined,
      baths: listingForm.baths ? Number(listingForm.baths) : undefined,
      summary: listingForm.summary,
      highlights: listingForm.highlights.split(",").map((item) => item.trim()).filter(Boolean),
      imageUrl: combinedGallery[0] || undefined,
      imageUrls: combinedGallery.length > 0 ? combinedGallery : undefined,
      agentCompany: listingForm.agentCompany || undefined,
      requestContactPublication: listingForm.requestContactPublication,
    });

    setPendingListing(result.listing ?? null);
    setListSubmitted(!listingForm.requestContactPublication);
    setPhotoUploadError(null);
    setListingForm({
      title: "",
      location: "",
      type: "short-let",
      category: "short-let",
      listingGroup: "short-let",
      residenceType: "self-contain",
      price: "",
      size: "",
      beds: "",
      baths: "",
      summary: "",
      highlights: "",
      imageUrl: "",
      imageUrls: [],
      agentCompany: "",
      requestContactPublication: true,
    });
  };

  const uploadPropertyImages = async (files: FileList) => {
    if (!requireAuth("signup", "/properties/submit")) return;
    setPhotoUploadError(null);
    const remainingSlots = MAX_GALLERY_PHOTOS - listingForm.imageUrls.length;
    if (remainingSlots <= 0) {
      setPhotoUploadError(`You can upload up to ${MAX_GALLERY_PHOTOS} photos per property.`);
      return;
    }

    const selectedFiles = Array.from(files).slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      setPhotoUploadError(`Only ${remainingSlots} more photo${remainingSlots === 1 ? "" : "s"} can be added (maximum ${MAX_GALLERY_PHOTOS}).`);
    }

    setUploadingPhotos(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of selectedFiles) {
        if (file.size > 5 * 1024 * 1024) {
          throw new Error(`${file.name} exceeds the 5MB limit.`);
        }
        const formData = new FormData();
        formData.append("scope", "property");
        formData.append("file", file);
        const response = await fetch("/api/storage/images", { method: "POST", credentials: "include", body: formData });
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error ?? "Image upload failed.");
        if (typeof data.imageUrl === "string" && data.imageUrl) {
          uploadedUrls.push(data.imageUrl);
        }
      }

      if (uploadedUrls.length > 0) {
        setListingForm((current) => {
          const nextGallery = Array.from(new Set([...current.imageUrls, ...uploadedUrls])).slice(0, MAX_GALLERY_PHOTOS);
          return {
            ...current,
            imageUrls: nextGallery,
            imageUrl: nextGallery[0] ?? current.imageUrl,
          };
        });
      }
    } catch (error) {
      setPhotoUploadError(error instanceof Error ? error.message : "Image upload failed.");
    } finally {
      setUploadingPhotos(false);
    }
  };

  const addManualPhotoUrl = () => {
    const trimmed = listingForm.imageUrl.trim();
    if (!trimmed) return;
    if (listingForm.imageUrls.length >= MAX_GALLERY_PHOTOS) {
      setPhotoUploadError(`Maximum ${MAX_GALLERY_PHOTOS} photos per property.`);
      return;
    }
    setPhotoUploadError(null);
    setListingForm((current) => {
      const nextGallery = Array.from(new Set([...current.imageUrls, trimmed])).slice(0, MAX_GALLERY_PHOTOS);
      return { ...current, imageUrls: nextGallery, imageUrl: "" };
    });
  };

  const setCoverPhoto = (url: string) => {
    setListingForm((current) => {
      const nextGallery = [url, ...current.imageUrls.filter((item) => item !== url)];
      return { ...current, imageUrls: nextGallery, imageUrl: nextGallery[0] ?? "" };
    });
  };

  const removeGalleryPhoto = (url: string) => {
    setListingForm((current) => {
      const nextGallery = current.imageUrls.filter((item) => item !== url);
      return {
        ...current,
        imageUrls: nextGallery,
        imageUrl: current.imageUrl === url ? (nextGallery[0] ?? "") : current.imageUrl,
      };
    });
  };

  const openPropertyDetail = (property: PropertyListing) => {
    setActiveProperty(property);
    setActivePhotoIndex(0);
    setBidForm({ amount: String(property.price), notes: "" });
  };

  const payListingFee = async () => {
    if (!pendingListing) return;
    setListingPaymentError(null);
    try {
      const result = await startPaymentCheckout("flutterwave", {
        purpose: "property-listing-fee",
        propertyListingId: pendingListing.id,
      });
      if (result.payment?.mode === "redirect" && result.payment.checkoutUrl) {
        window.location.assign(result.payment.checkoutUrl);
        return;
      }
      setPendingListing(null);
      setListSubmitted(true);
      if (result.order) window.location.assign("/dashboard#billing");
    } catch (error) {
      setListingPaymentError(error instanceof Error ? error.message : "Listing fee checkout failed.");
    }
  };

  const uploadListingPaymentProof = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) throw new Error("Payment proof must be 5MB or less.");
    const formData = new FormData();
    formData.append("scope", "property");
    formData.append("file", file);
    const response = await fetch("/api/storage/images", { method: "POST", credentials: "include", body: formData });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error ?? "Payment-proof upload failed.");
    setListingProofPath(String(data.storagePath));
  };

  const submitListingProof = async () => {
    if (!pendingListing || !listingProofPath) return;
    setListingPaymentError(null);
    try {
      await submitPropertyListingPaymentProof(pendingListing.id, listingProofPath);
      setPendingListing(null);
      setListSubmitted(true);
    } catch (error) {
      setListingPaymentError(error instanceof Error ? error.message : "Unable to submit payment proof.");
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Header activeApp="real-estate" />

      <main className="flex-1">
        <SubsidiaryNav label="DAJEM Homes" items={homesNavItems} accent="blue" />

        {activePageMeta && (
          <SubsidiaryPageIntro
            eyebrow={activePageMeta.eyebrow}
            title={activePageMeta.title}
            description={activePageMeta.description}
            accent="blue"
          />
        )}

        {pageView === "home" && (
          <section className="container mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-8">
            <div className="overflow-hidden rounded-[1.5rem] border border-border bg-card shadow-sm">
              <div className="relative h-36 bg-slate-900 sm:h-52">
                <img
                  src="/images/homes-hero-suite-v2.jpg"
                  alt="DAJEM Homes properties and short-lets"
                  loading="eager"
                  decoding="async"
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
                <div className="absolute inset-x-4 bottom-3.5 sm:inset-x-6 sm:bottom-5">
                  <span className="inline-block rounded-full bg-blue-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-blue-200">
                    Property &amp; Hospitality
                  </span>
                  <h1 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">
                    {profile.shortName}
                  </h1>
                </div>
              </div>
              <div className="space-y-4 p-4 sm:p-6">
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  Browse verified land, houses, rentals &amp; short-lets, place bids, or list your own property.
                </p>
                <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-3">
                  <Button size="lg" className="w-full sm:w-auto rounded-full bg-blue-600 text-white font-bold hover:bg-blue-700" onClick={() => router.push("/properties/listings")}>
                    Browse Listings ({approvedProperties.length})
                  </Button>
                  <Button size="lg" variant="outline" className="w-full sm:w-auto rounded-full font-bold" onClick={() => router.push("/properties/submit")}>
                    + Submit Property
                  </Button>
                </div>
              </div>
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-extrabold text-foreground sm:text-lg">Browse by type</h2>
                <button
                  type="button"
                  onClick={() => router.push("/dashboard")}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400"
                >
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  My Bids &amp; Submissions
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {homesListingGroupOptions.map((group) => (
                  <button
                    key={group.value}
                    type="button"
                    onClick={() => router.push(`/properties/listings?group=${group.value}`)}
                    className="flex flex-col justify-between rounded-2xl border border-border bg-card p-3.5 text-left text-xs font-extrabold text-foreground shadow-sm transition hover:border-blue-500/45 hover:shadow-md mobile-tap-target sm:text-sm"
                  >
                    <Building className="mb-2.5 h-5 w-5 text-blue-600 dark:text-blue-400" />
                    <span>{group.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {pageView === "listings" && (
        <section id="listings" className="container mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-16">
          <div className="mb-5 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Badge variant="secondary" className="mb-1.5">Dajem Homes Catalog</Badge>
              <h2 className="text-2xl font-bold text-primary dark:text-foreground sm:text-3xl">Available Properties</h2>
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                Showing {filteredProperties.length} of {approvedProperties.length} approved properties
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              className="w-full rounded-full bg-blue-600 font-bold text-white hover:bg-blue-700 sm:w-auto"
              onClick={() => router.push("/properties/submit")}
            >
              + List Your Property
            </Button>
          </div>

          <Card className="mb-6 border bg-card p-3.5 sm:mb-10 sm:p-6">
            {/* Search + Filter Toggle on Mobile */}
            <div className="mb-3 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
                <Input
                  id="search"
                  placeholder="Search location, house, plot..."
                  className="h-10 pl-9"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                />
              </div>
              <Button
                type="button"
                variant={filtersExpanded ? "default" : "outline"}
                size="sm"
                className="h-10 shrink-0 gap-1.5 rounded-xl px-3 text-xs font-bold lg:hidden"
                onClick={() => setFiltersExpanded((current) => !current)}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filters</span>
              </Button>
            </div>

            {/* Property Category Pills - Scrollable on mobile */}
            <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => { setSelectedGroup("all"); setSelectedResidence("all"); }}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${selectedGroup === "all" ? "border-blue-600 bg-blue-600 text-white shadow-sm" : "border-border bg-background/80 text-muted-foreground hover:text-foreground"}`}
              >
                All Categories
              </button>
              {homesListingGroupOptions.map((group) => (
                <button
                  key={group.value}
                  type="button"
                  onClick={() => { setSelectedGroup(group.value); setSelectedResidence("all"); }}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${selectedGroup === group.value ? "border-blue-600 bg-blue-600 text-white shadow-sm" : "border-border bg-background/80 text-muted-foreground hover:text-foreground"}`}
                >
                  {group.label}
                </button>
              ))}
            </div>

            {(selectedGroup === "house-rent" || selectedGroup === "house-sale" || selectedGroup === "short-let") && (
              <div className="mb-3 rounded-2xl border border-blue-500/15 bg-blue-500/5 p-2.5 sm:p-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-foreground">House Type</p>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSelectedResidence("all")}
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition ${selectedResidence === "all" ? "border-blue-600 bg-blue-600 text-white" : "border-border bg-background text-muted-foreground"}`}
                  >
                    All house types
                  </button>
                  {(selectedGroup === "house-rent" ? rentalResidenceTypeOptions : residenceTypeOptions).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSelectedResidence(option.value)}
                      className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition ${selectedResidence === option.value ? "border-blue-600 bg-blue-600 text-white" : "border-border bg-background text-muted-foreground"}`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={`${filtersExpanded ? "grid" : "hidden"} grid-cols-1 items-end gap-3 border-t border-border/50 pt-3 sm:grid-cols-3 lg:grid lg:border-t-0 lg:pt-0`}>
              <Select
                label="Listing Type"
                value={selectedType}
                onChange={(event) => setSelectedType(event.target.value as PropertyType | "all")}
                options={propertyTypeOptions}
              />
              <Select
                label="Category"
                value={selectedCategory}
                onChange={(event) => setSelectedCategory(event.target.value as PropertyCategory | "all")}
                options={propertyCategoryOptions}
              />
              <Select
                label="Price Range"
                value={selectedPrice}
                onChange={(event) => setSelectedPrice(event.target.value)}
                options={[
                  { value: "all", label: "Any Price" },
                  { value: "under-10m", label: "Under NGN 10M" },
                  { value: "10m-50m", label: "NGN 10M - NGN 50M" },
                  { value: "50m-150m", label: "NGN 50M - NGN 150M" },
                  { value: "150m-plus", label: "NGN 150M+" },
                ]}
              />
            </div>
          </Card>

          {filteredProperties.length > 0 ? (
            <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
              {filteredProperties.map((property) => {
                const listedBy = property.agentName ?? property.submittedByName ?? profile.displayName;
                const isOfficial = !(property.isExternalSubmission ?? Boolean(property.submittedByEmail));
                const gallery = propertyGallery(property);
                const coverUrl = gallery[0] ?? property.imageUrl;
                return (
                <Card key={property.id} className="group relative flex h-full flex-col overflow-hidden transition-all duration-300 hover:shadow-lg">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => openPropertyDetail(property)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openPropertyDetail(property);
                      }
                    }}
                    className={`flex h-56 cursor-pointer flex-col justify-between rounded-t-xl border-b bg-gradient-to-br bg-cover bg-center p-4 ${property.imageBg}`}
                    style={coverUrl ? { backgroundImage: `linear-gradient(180deg, rgba(15,23,42,.42) 0%, rgba(15,23,42,.08) 50%, rgba(15,23,42,.6) 100%), url(${coverUrl})` } : undefined}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="default" className={property.type === "sale" ? "bg-primary text-white" : "bg-blue-600 text-white"}>
                        {propertyGroupLabel(property.listingGroup, property.type)}
                      </Badge>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isOfficial ? (
                          <Badge className="inline-flex items-center gap-1 bg-blue-600 text-white">
                            <ShieldCheck className="h-3 w-3" />
                            Verified Official
                          </Badge>
                        ) : (
                          <Badge className="inline-flex items-center gap-1 bg-emerald-600 text-white">
                            <ShieldCheck className="h-3 w-3" />
                            Verified Listing
                          </Badge>
                        )}
                        {property.featured && (
                          <Badge className="border-transparent bg-amber-500 text-white hover:bg-amber-600">
                            Featured
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="flex w-max items-center gap-1.5 rounded-full bg-background/95 px-2.5 py-1 text-xs font-semibold text-foreground shadow-sm">
                          <Tag className="h-3 w-3 text-blue-500" />
                          <span className="capitalize">{property.category}</span>
                        </div>
                        {property.residenceType && (
                          <p className="w-max rounded-full bg-background/95 px-2.5 py-1 text-xs font-bold text-foreground shadow-sm">
                            {residenceTypeLabel(property.residenceType)}
                          </p>
                        )}
                      </div>
                      {gallery.length > 1 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm">
                          <Camera className="h-3 w-3" />
                          {gallery.length} photos
                        </span>
                      )}
                    </div>
                  </div>

                  <CardHeader className="flex-1 p-5">
                    <CardTitle className="line-clamp-1 text-xl font-bold tracking-tight">{property.title}</CardTitle>
                    <div className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                      <span className="line-clamp-1">{property.location}</span>
                    </div>
                    <p className="mt-2 text-xs font-semibold text-muted-foreground">{isOfficial || property.agentListingPaymentStatus === "Paid" ? `Listed by ${listedBy}` : "Verified listing - contact released after fee confirmation"}</p>
                  </CardHeader>

                  <CardContent className="px-5 pb-4 pt-0">
                    <p className="mb-4 text-2xl font-extrabold text-blue-600 dark:text-blue-400">
                      {formatCurrency(property.price)}
                      {(property.type === "short-let" || property.type === "hotel") && <span className="text-sm font-normal text-muted-foreground"> / night from</span>}
                    </p>
                    <div className="grid grid-cols-3 gap-2 border-t pt-3 text-xs font-semibold text-muted-foreground">
                      {property.beds !== undefined && (
                        <div className="flex items-center gap-1">
                          <BedDouble className="h-4 w-4 shrink-0 text-blue-500" />
                          <span>{property.beds} Beds</span>
                        </div>
                      )}
                      {property.baths !== undefined && (
                        <div className="flex items-center gap-1">
                          <Bath className="h-4 w-4 shrink-0 text-blue-500" />
                          <span>{property.baths} Baths</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1">
                        <Maximize className="h-4 w-4 shrink-0 text-blue-500" />
                        <span>{property.size} sqm</span>
                      </div>
                    </div>
                  </CardContent>

                  <div className="border-t border-border/50 p-5">
                    <Button
                      className="w-full bg-primary font-semibold text-white hover:bg-primary/95"
                      onClick={() => openPropertyDetail(property)}
                    >
                      View Details & Submit Bid
                    </Button>
                  </div>
                </Card>
              );
              })}
            </div>
          ) : (
            <div className="rounded-xl border bg-card py-20 text-center">
              <p className="text-muted-foreground">No approved listings match your active search terms or filters.</p>
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => {
                  setSearchTerm("");
                  setSelectedType("all");
                  setSelectedCategory("all");
                  setSelectedGroup("all");
                  setSelectedResidence("all");
                  setSelectedPrice("all");
                }}
              >
                Clear Search Filters
              </Button>
            </div>
          )}
        </section>
        )}

        {pageView === "submit" && (
        <section id="submit-property" className="border-t border-border bg-muted/20 py-14 sm:py-20">
          <div className="container mx-auto max-w-4xl px-4">
            <Card className="border bg-card p-8 shadow-xl">
              <div className="mx-auto mb-8 max-w-2xl text-center">
                <Badge variant="secondary" className="mb-2">Owners & Agents</Badge>
                <h3 className="text-2xl font-bold text-primary dark:text-foreground">Submit a Property</h3>
              </div>

              {!currentUser && (
                <div className="mb-5 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                  <p className="mb-3">Sign in to submit and track this property.</p>
                  <div className="flex flex-wrap gap-3">
                    <Button type="button" onClick={() => openAuthModal("login", "/properties/submit")}>Login</Button>
                    <Button type="button" variant="outline" onClick={() => openAuthModal("signup", "/properties/submit")}>
                      Create account
                    </Button>
                  </div>
                </div>
              )}

              <form onSubmit={handleListingSubmit} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="p-title">Property Title</Label>
                    <Input id="p-title" required value={listingForm.title} onChange={(event) => setListingForm((current) => ({ ...current, title: event.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-loc">Exact Location</Label>
                    <Input id="p-loc" required value={listingForm.location} onChange={(event) => setListingForm((current) => ({ ...current, location: event.target.value }))} />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <Select label="Property group" value={listingForm.listingGroup} onChange={(event) => {
                    const selected = homesListingGroupOptions.find((entry) => entry.value === event.target.value);
                    if (selected) setListingForm((current) => ({ ...current, listingGroup: selected.value, type: selected.type, category: selected.category, residenceType: selected.value === "house-rent" ? "self-contain" : current.residenceType }));
                  }} options={homesListingGroupOptions.map((entry) => ({ value: entry.value, label: entry.label }))} />
                  {listingForm.listingGroup === "land-sale" || listingForm.listingGroup === "land-lease" ? (
                    <div className="rounded-xl border bg-muted/30 px-3 py-2.5 text-sm text-muted-foreground">Land listing</div>
                  ) : (
                    <Select label="Home type" value={listingForm.residenceType} onChange={(event) => setListingForm((current) => ({ ...current, residenceType: event.target.value as ResidenceType }))} options={listingForm.listingGroup === "house-rent" ? rentalResidenceTypeOptions : residenceTypeOptions} />
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="p-price">Expected Price</Label>
                    <Input id="p-price" type="number" required value={listingForm.price} onChange={(event) => setListingForm((current) => ({ ...current, price: event.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-size">Size (sqm)</Label>
                    <Input id="p-size" type="number" required value={listingForm.size} onChange={(event) => setListingForm((current) => ({ ...current, size: event.target.value }))} />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="p-beds">Beds</Label>
                    <Input id="p-beds" type="number" value={listingForm.beds} onChange={(event) => setListingForm((current) => ({ ...current, beds: event.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-baths">Baths</Label>
                    <Input id="p-baths" type="number" value={listingForm.baths} onChange={(event) => setListingForm((current) => ({ ...current, baths: event.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-company">Agency / company</Label>
                    <Input id="p-company" value={listingForm.agentCompany} onChange={(event) => setListingForm((current) => ({ ...current, agentCompany: event.target.value }))} />
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl border border-border bg-muted/20 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Label htmlFor="p-image-file" className="inline-flex items-center gap-1.5 font-bold text-foreground">
                        <ImagePlus className="h-4 w-4 text-blue-600" />
                        Property photos (up to {MAX_GALLERY_PHOTOS})
                      </Label>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Upload 1 to {MAX_GALLERY_PHOTOS} JPG, PNG, or WebP images (max 5MB each). Photos are auto-optimized and watermarked.
                      </p>
                    </div>
                    <Badge variant="secondary" className="font-bold">
                      {listingForm.imageUrls.length} / {MAX_GALLERY_PHOTOS} photos
                    </Badge>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      id="p-image-file"
                      type="file"
                      multiple
                      disabled={uploadingPhotos || listingForm.imageUrls.length >= MAX_GALLERY_PHOTOS}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => {
                        const files = event.target.files;
                        if (files && files.length > 0) {
                          void uploadPropertyImages(files);
                        }
                        event.target.value = "";
                      }}
                    />
                    <div className="flex gap-2">
                      <Input
                        id="p-image"
                        placeholder="Or paste an image URL..."
                        value={listingForm.imageUrl}
                        onChange={(event) => setListingForm((current) => ({ ...current, imageUrl: event.target.value }))}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!listingForm.imageUrl.trim() || listingForm.imageUrls.length >= MAX_GALLERY_PHOTOS}
                        onClick={addManualPhotoUrl}
                      >
                        Add
                      </Button>
                    </div>
                  </div>

                  {uploadingPhotos && (
                    <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                      Uploading and optimizing photos...
                    </p>
                  )}
                  {photoUploadError && (
                    <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
                      {photoUploadError}
                    </p>
                  )}

                  {listingForm.imageUrls.length > 0 && (
                    <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-3">
                      {listingForm.imageUrls.map((url, index) => (
                        <div key={url} className="group relative overflow-hidden rounded-xl border border-border bg-background">
                          <img
                            src={url}
                            alt={`Property preview ${index + 1}`}
                            className="h-28 w-full object-cover"
                          />
                          <div className="absolute inset-x-1.5 top-1.5 flex items-center justify-between gap-1">
                            {index === 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                                <Star className="h-2.5 w-2.5 fill-current" />
                                Cover
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setCoverPhoto(url)}
                                className="rounded-full bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm transition hover:bg-blue-600"
                              >
                                Set Cover
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Remove photo ${index + 1}`}
                              onClick={() => removeGalleryPhoto(url)}
                              className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/75 text-white backdrop-blur-sm transition hover:bg-red-600"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-desc">Property Description</Label>
                  <Textarea id="p-desc" required rows={4} value={listingForm.summary} onChange={(event) => setListingForm((current) => ({ ...current, summary: event.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-highlights">Highlights</Label>
                  <Input id="p-highlights" value={listingForm.highlights} onChange={(event) => setListingForm((current) => ({ ...current, highlights: event.target.value }))} />
                </div>
                <label className="flex items-start gap-3 rounded-xl border bg-muted/25 p-4 text-sm">
                  <input type="checkbox" className="mt-1 h-4 w-4" checked={listingForm.requestContactPublication} onChange={(event) => setListingForm((current) => ({ ...current, requestContactPublication: event.target.checked }))} />
                  <span><strong className="text-foreground">Display my agent contact details after approval</strong><span className="mt-1 block text-muted-foreground">Requires a one-time N20,000 listing fee. Until payment is confirmed, the listing can appear but your contact details stay private.</span></span>
                </label>
                <Button type="submit" className="w-full bg-blue-600 font-semibold text-white hover:bg-blue-700" disabled={isBusy}>
                  Submit for Pending Approval
                </Button>
              </form>
            </Card>
          </div>
        </section>
        )}
      </main>

      <Footer compact />

      <Sheet isOpen={activeProperty !== null} onClose={() => setActiveProperty(null)} title={activeProperty?.title ?? "Property Detail"} widthClassName="max-w-2xl">
        {activeProperty && (() => {
          const gallery = propertyGallery(activeProperty);
          const safeIndex = gallery.length > 0 ? Math.min(activePhotoIndex, gallery.length - 1) : 0;
          const activePhoto = gallery[safeIndex];
          const isOfficial = !(activeProperty.isExternalSubmission ?? Boolean(activeProperty.submittedByEmail));
          const stepPhoto = (delta: number) => {
            if (gallery.length <= 1) return;
            setActivePhotoIndex((current) => (current + delta + gallery.length) % gallery.length);
          };

          return (
          <div className="space-y-6">
            <div className="space-y-3">
              <div
                className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br ${activeProperty.imageBg} ${activePhoto ? "h-60 sm:h-72 bg-slate-950" : "p-6"}`}
                onTouchStart={(event) => {
                  touchStartX.current = event.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(event) => {
                  if (touchStartX.current === null || gallery.length <= 1) return;
                  const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
                  const diff = touchStartX.current - endX;
                  touchStartX.current = null;
                  if (Math.abs(diff) >= 40) {
                    stepPhoto(diff > 0 ? 1 : -1);
                  }
                }}
              >
                {activePhoto && (
                  <img
                    src={activePhoto}
                    alt={`${activeProperty.title} — photo ${safeIndex + 1} of ${gallery.length}`}
                    className="h-full w-full object-cover"
                  />
                )}
                {activePhoto && (
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-slate-950/35" />
                )}

                <div className={`${activePhoto ? "absolute inset-x-3 top-3" : "mb-4"} flex flex-wrap items-center justify-between gap-2`}>
                  <Badge variant="default" className={activeProperty.type === "sale" ? "bg-primary text-white" : "bg-blue-600 text-white"}>
                    {propertyGroupLabel(activeProperty.listingGroup, activeProperty.type)}
                  </Badge>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isOfficial ? (
                      <Badge className="inline-flex items-center gap-1 bg-blue-600 text-white">
                        <ShieldCheck className="h-3 w-3" />
                        Verified Official
                      </Badge>
                    ) : (
                      <Badge className="inline-flex items-center gap-1 bg-emerald-600 text-white">
                        <ShieldCheck className="h-3 w-3" />
                        Verified Listing
                      </Badge>
                    )}
                    {activeProperty.featured && <Badge className="bg-amber-500 text-white">Featured</Badge>}
                  </div>
                </div>

                {gallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous photo"
                      onClick={() => stepPhoto(-1)}
                      className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/70 text-white shadow-md backdrop-blur-sm transition hover:bg-slate-950"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next photo"
                      onClick={() => stepPhoto(1)}
                      className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/70 text-white shadow-md backdrop-blur-sm transition hover:bg-slate-950"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                    <div className="absolute inset-x-3 bottom-3 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        {gallery.map((photoUrl, index) => (
                          <button
                            key={photoUrl}
                            type="button"
                            aria-label={`View photo ${index + 1}`}
                            onClick={() => setActivePhotoIndex(index)}
                            className={`h-2 rounded-full transition-all ${index === safeIndex ? "w-5 bg-white" : "w-2 bg-white/55 hover:bg-white/80"}`}
                          />
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/75 px-2.5 py-0.5 text-xs font-bold text-white backdrop-blur-sm">
                        <Camera className="h-3 w-3" />
                        {safeIndex + 1} / {gallery.length}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {gallery.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {gallery.map((photoUrl, index) => (
                    <button
                      key={photoUrl}
                      type="button"
                      onClick={() => setActivePhotoIndex(index)}
                      className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${index === safeIndex ? "border-blue-600 ring-2 ring-blue-500/30" : "border-transparent opacity-70 hover:opacity-100"}`}
                    >
                      <img src={photoUrl} alt={`Thumbnail ${index + 1}`} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}

              <div className="rounded-2xl border bg-muted/20 p-5">
                <p className="text-3xl font-extrabold text-primary dark:text-foreground">
                  {formatCurrency(activeProperty.price)}
                  {(activeProperty.type === "short-let" || activeProperty.type === "hotel") && (
                    <span className="text-sm font-normal text-muted-foreground"> / night from</span>
                  )}
                </p>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{activeProperty.summary}</p>
                <p className="mt-3 text-xs font-semibold text-muted-foreground">
                  {activeProperty.agentListingPaymentStatus === "Paid" || isOfficial
                    ? `Listed by ${activeProperty.agentName ?? activeProperty.submittedByName ?? profile.displayName}`
                    : "Verified external listing — agent contact unlocked upon fee confirmation"}
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-xl border p-4 text-sm">
                <p className="font-semibold text-foreground">Location</p>
                <p className="mt-1 text-muted-foreground">{activeProperty.location}</p>
              </div>
              <div className="rounded-xl border p-4 text-sm">
                <p className="font-semibold text-foreground">Size</p>
                <p className="mt-1 text-muted-foreground">{activeProperty.size} sqm</p>
              </div>
              <div className="rounded-xl border p-4 text-sm">
                <p className="font-semibold text-foreground">Category</p>
                <p className="mt-1 capitalize text-muted-foreground">{activeProperty.category}</p>
              </div>
            </div>

            {(!(activeProperty.isExternalSubmission ?? Boolean(activeProperty.submittedByEmail)) || activeProperty.agentListingPaymentStatus === "Paid") ? (
              (activeProperty.isExternalSubmission ?? Boolean(activeProperty.submittedByEmail)) && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950 dark:border-blue-950 dark:bg-blue-950/20 dark:text-blue-100">
                  <p className="font-bold">Agent contact</p>
                  <p className="mt-1">{activeProperty.agentName ?? activeProperty.submittedByName} · {activeProperty.agentPhone ?? activeProperty.submittedByPhone}</p>
                  <p>{activeProperty.agentEmail ?? activeProperty.submittedByEmail}</p>
                </div>
              )
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-950 dark:bg-amber-950/20 dark:text-amber-100">
                <p className="font-bold">Agent contact pending</p>
                <p className="mt-1">This external listing is visible, but contact details unlock only after DAJEM confirms the listing fee.</p>
              </div>
            )}

            <div className="rounded-xl border p-5">
              <div className="mb-3 flex items-center gap-2 font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-blue-500" />
                Deal highlights
              </div>
              <div className="flex flex-wrap gap-2">
                {activeProperty.highlights.map((highlight) => (
                  <Badge key={highlight} variant="secondary">
                    {highlight}
                  </Badge>
                ))}
              </div>
            </div>

            {!currentUser ? (
              <div className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
                <p className="mb-4">Sign in to send a tracked bid and follow the status from your dashboard.</p>
                <div className="flex flex-wrap gap-3">
                  <Button onClick={() => openAuthModal("login", "/properties/listings")}>Login</Button>
                  <Button variant="outline" onClick={() => openAuthModal("signup", "/properties/listings")}>
                    Create account
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleBidSubmit} className="space-y-4 rounded-xl border p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Building className="h-4 w-4 text-blue-500" />
                  Submit tracked bid
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bid-amount">Bid Amount</Label>
                  <Input
                    id="bid-amount"
                    type="number"
                    required
                    min={1}
                    value={bidForm.amount}
                    onChange={(event) => setBidForm((current) => ({ ...current, amount: event.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bid-notes">Notes for the deal desk</Label>
                  <Textarea
                    id="bid-notes"
                    rows={4}
                    value={bidForm.notes}
                    onChange={(event) => setBidForm((current) => ({ ...current, notes: event.target.value }))}
                  />
                </div>
                <Button type="submit" className="w-full bg-blue-600 text-white hover:bg-blue-700" disabled={isBusy}>
                  Submit Bid for Review
                </Button>
              </form>
            )}
          </div>
          );
        })()}
      </Sheet>

      <Dialog isOpen={bidSuccess} onClose={() => setBidSuccess(false)} title="Bid Pending Approval">
        <div className="space-y-4 py-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/50">
            <CheckCircle2 className="h-6 w-6 text-emerald-500" />
          </div>
          <div className="space-y-2">
            <p className="text-lg font-semibold text-foreground">Bid logged successfully</p>
            <p className="text-sm text-muted-foreground">
              Your offer is now marked as pending approval. An email preview has been saved in your dashboard while real email delivery is prepared later.
            </p>
          </div>
          <Button className="bg-primary text-white" onClick={() => setBidSuccess(false)}>
            Close
          </Button>
        </div>
      </Dialog>

      <Dialog isOpen={listSubmitted} onClose={() => setListSubmitted(false)} title="Property Pending Approval">
        <div className="space-y-4 py-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/50">
            <CheckCircle2 className="h-6 w-6 text-emerald-500" />
          </div>
          <div className="space-y-2">
            <p className="text-lg font-semibold text-foreground">Submission received</p>
            <p className="text-sm text-muted-foreground">
              Your property has been saved as pending approval. Admin can approve it from the unified admin page, and an email preview has been logged for later delivery.
            </p>
          </div>
          <Button className="bg-primary text-white" onClick={() => setListSubmitted(false)}>
            Close
          </Button>
        </div>
      </Dialog>

      <Dialog isOpen={pendingListing !== null} onClose={() => setPendingListing(null)} title="Activate Agent Contact Details">
        <div className="space-y-4 py-2">
          <p className="text-sm text-muted-foreground">Pay the N20,000 DAJEM Homes listing fee to publish your contact details when this property is approved. The property remains pending review.</p>
          <div className="rounded-xl border bg-muted/30 p-4"><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Listing fee</p><p className="mt-1 text-2xl font-black text-foreground">{formatCurrency(20000)}</p></div>
          {listingPaymentError && <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{listingPaymentError}</p>}
          <Button className="w-full bg-blue-600 text-white hover:bg-blue-700" disabled={isBusy} onClick={() => void payListingFee()}>Pay with Flutterwave</Button>
          <div className="border-t pt-4"><p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Already paid externally?</p><Input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadListingPaymentProof(file).catch((error) => setListingPaymentError(error instanceof Error ? error.message : "Payment-proof upload failed.")); }} /><Button variant="outline" className="mt-2 w-full" disabled={isBusy || !listingProofPath} onClick={() => void submitListingProof()}>Submit payment proof for review</Button></div>
        </div>
      </Dialog>
    </div>
  );
}

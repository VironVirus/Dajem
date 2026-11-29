"use client";

import { useRouter } from "next/navigation";
import {
  Button,
  Footer,
  Header,
  SubsidiaryNav,
  dajemCompanyProfiles,
  homesListingGroupOptions,
  useDajem,
} from "@repo/ui";
import {
  Building,
  ClipboardList,
  Home,
  LayoutDashboard,
  ListFilter,
} from "lucide-react";

const homesNavItems = [
  { href: "/properties", label: "Home", icon: Home },
  { href: "/properties/listings", label: "Listings", icon: ListFilter },
  { href: "/properties/submit", label: "Submit", icon: ClipboardList },
];

export default function PropertiesHubPage() {
  const router = useRouter();
  const { snapshot } = useDajem();
  const profile = dajemCompanyProfiles["real-estate"];
  const approvedCount = snapshot.propertyListings.filter((listing) => listing.status === "Approved").length;

  return (
    <div className="flex min-h-screen flex-col">
      <Header activeApp="real-estate" />

      <main className="flex-1">
        <SubsidiaryNav label="DAJEM Homes" items={homesNavItems} accent="blue" />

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
                Browse verified land, houses, rentals &amp; short-lets, place bids, or list your own property for admin verification.
              </p>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-3">
                <Button size="lg" className="w-full sm:w-auto rounded-full bg-blue-600 text-white font-bold hover:bg-blue-700" onClick={() => router.push("/properties/listings")}>
                  Browse Listings ({approvedCount})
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
      </main>

      <Footer compact />
    </div>
  );
}

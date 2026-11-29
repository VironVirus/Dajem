"use client";

import { useRouter } from "next/navigation";
import {
  Button,
  Footer,
  Header,
  SubsidiaryNav,
  dajemCompanyProfiles,
  useDajem,
} from "@repo/ui";
import {
  ClipboardList,
  Drumstick,
  Home,
  ShoppingCart,
  Store,
} from "lucide-react";

const farmNavItems = [
  { href: "/farms", label: "Home", icon: Home },
  { href: "/farms/shop", label: "Shop", icon: Store },
  { href: "/farms/chicken", label: "Chicken", icon: Drumstick },
  { href: "/farms/bulk-order", label: "Bulk", icon: ClipboardList },
];

const farmCategoryOptions = [
  { value: "all", label: "All Products" },
  { value: "livestock", label: "Livestock" },
  { value: "grills", label: "Grills" },
  { value: "eggs", label: "Eggs" },
  { value: "produce", label: "Farm Produce" },
  { value: "equipment", label: "Equipment" },
  { value: "agro-allied", label: "Agro-Allied" },
  { value: "consultancy", label: "Consultancy" },
] as const;

export default function FarmsHubPage() {
  const router = useRouter();
  const { cartCount, snapshot } = useDajem();
  const profile = dajemCompanyProfiles.poultry;
  const openCart = () => router.push("/farms/shop?cart=1");

  return (
    <div className="flex min-h-screen flex-col">
      <Header activeApp="poultry" onCartClick={openCart} />

      <main className="flex-1">
        <SubsidiaryNav label="DAJEM Farms" items={farmNavItems} accent="emerald" />

        <section className="container mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-8">
          <div className="overflow-hidden rounded-[1.5rem] border border-border bg-card shadow-sm">
            <div className="relative h-36 bg-slate-900 sm:h-52">
              <img
                src="/images/farms-hero-farm-v2.jpg"
                alt="DAJEM Farms livestock and produce"
                loading="eager"
                decoding="async"
                className="h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
              <div className="absolute inset-x-4 bottom-3.5 sm:inset-x-6 sm:bottom-5">
                <span className="inline-block rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-200">
                  Fresh Food &amp; Poultry
                </span>
                <h1 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">
                  {profile.shortName}
                </h1>
              </div>
            </div>
            <div className="space-y-4 p-4 sm:p-6">
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Shop poultry, catfish, livestock, eggs, farm produce, customized chicken cuts, or request bulk pricing — checkout as a guest or sign in for 1-click auto-fill.
              </p>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
                <Button
                  size="lg"
                  className="w-full sm:w-auto rounded-full bg-emerald-600 text-white font-bold hover:bg-emerald-700"
                  onClick={() => router.push("/farms/shop")}
                >
                  <ShoppingCart className="mr-1.5 h-4 w-4" />
                  Shop Farm Products ({snapshot.inventory.length})
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto rounded-full font-bold"
                  onClick={() => router.push("/farms/chicken")}
                >
                  <Drumstick className="mr-1.5 h-4 w-4" />
                  Chicken Studio
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto rounded-full font-bold"
                  onClick={openCart}
                >
                  View Cart ({cartCount})
                </Button>
              </div>
            </div>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-foreground sm:text-lg">Browse by category</h2>
              <button
                type="button"
                onClick={() => router.push("/farms/bulk-order")}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400"
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Bulk Orders
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
              {farmCategoryOptions.map((category) => (
                <button
                  key={category.value}
                  type="button"
                  onClick={() => router.push(`/farms/shop?category=${category.value}`)}
                  className="rounded-2xl border border-border bg-card p-3 text-left text-xs font-extrabold text-foreground shadow-sm transition hover:border-emerald-500/45 hover:shadow-md mobile-tap-target"
                >
                  <Store className="mb-2 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="block line-clamp-1">{category.label}</span>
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

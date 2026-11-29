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
  Calculator,
  Clock,
  Compass,
  FileUp,
  Home,
  Layers,
  MapPin,
  PackageCheck,
} from "lucide-react";

const orbitalNavItems = [
  { href: "/survey", label: "Home", icon: Home },
  { href: "/survey/services", label: "Services", icon: Layers },
  { href: "/survey/estimate", label: "Estimate", icon: Calculator },
  { href: "/survey/inquiry", label: "Inquiry", icon: FileUp },
  { href: "/survey/lifting", label: "Lifting", icon: MapPin },
  { href: "/survey/tracker", label: "Tracker", icon: Clock },
];

export default function SurveyHubPage() {
  const router = useRouter();
  const { currentUser, snapshot } = useDajem();
  const profile = dajemCompanyProfiles.survey;
  const approvedServicesCount = snapshot.surveyServices.filter((s) => s.status === "Approved").length;
  const userSurveysCount = currentUser
    ? snapshot.surveys.filter((s) => s.userEmail === currentUser.email).length
    : 0;

  return (
    <div className="flex min-h-screen flex-col">
      <Header activeApp="survey" />

      <main className="flex-1">
        <SubsidiaryNav label="DAJEM Orbital" items={orbitalNavItems} accent="cyan" />

        <section className="container mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-8">
          <div className="overflow-hidden rounded-[1.5rem] border border-border bg-card shadow-sm">
            <div className="relative h-36 bg-slate-900 sm:h-52">
              <img
                src="/images/orbital-hero-remediation.jpg"
                alt="DAJEM Orbital surveying & geomatics"
                loading="eager"
                decoding="async"
                className="h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
              <div className="absolute inset-x-4 bottom-3.5 sm:inset-x-6 sm:bottom-5">
                <span className="inline-block rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cyan-200">
                  Surveying &amp; Geomatics
                </span>
                <h1 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">
                  {profile.shortName}
                </h1>
              </div>
            </div>
            <div className="space-y-4 p-4 sm:p-6">
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Estimate survey fees, book consultations, submit site papers, apply for estate plot lifting, and track DHL survey plan delivery from one workflow.
              </p>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-3">
                <Button size="lg" className="w-full sm:w-auto rounded-full bg-cyan-600 text-white font-bold hover:bg-cyan-700" onClick={() => router.push("/survey/estimate")}>
                  1. Get Survey Estimate
                </Button>
                <Button size="lg" variant="outline" className="w-full sm:w-auto rounded-full font-bold" onClick={() => router.push("/survey/lifting")}>
                  2. Apply for Plot Lifting
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { href: "/survey/estimate", label: "Fee Estimator", meta: "Calculate cost bands", icon: Calculator },
              { href: "/survey/inquiry", label: "Inquiry & Upload", meta: "Consult & upload docs", icon: FileUp },
              { href: "/survey/lifting", label: "Plot Lifting", meta: "Nuakh, CLIC & Estates", icon: MapPin },
              { href: "/survey/services", label: "Survey Catalog", meta: `${approvedServicesCount} approved services`, icon: Compass },
              { href: "/survey/tracker", label: "Ship & Track", meta: `${userSurveysCount} active requests`, icon: PackageCheck },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => router.push(item.href)}
                  className="flex flex-col justify-between rounded-2xl border border-border bg-card p-3.5 text-left shadow-sm transition hover:border-cyan-500/40 hover:shadow-md mobile-tap-target"
                >
                  <Icon className="mb-2.5 h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                  <div>
                    <p className="text-xs font-extrabold text-foreground sm:text-sm">{item.label}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{item.meta}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      <Footer compact />
    </div>
  );
}

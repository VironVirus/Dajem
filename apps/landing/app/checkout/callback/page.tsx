"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Badge, Button, Card, CardContent, Footer, Header, getAppBaseUrl, useDajem, type Order } from "@repo/ui";
import { CheckCircle2, Download, LoaderCircle } from "lucide-react";

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
}

function CallbackContent() {
  const searchParams = useSearchParams();
  const { currentUser, isBootstrapping, navigateToUrl, openAuthModal, snapshot, verifyFlutterwaveCheckout } = useDajem();
  const [status, setStatus] = React.useState<"verifying" | "success" | "error">("verifying");
  const [message, setMessage] = React.useState("Verifying your payment with Flutterwave...");
  const [verifiedOrder, setVerifiedOrder] = React.useState<Order | null>(null);
  const verifiedRef = React.useRef(false);

  React.useEffect(() => {
    if (verifiedRef.current) return;
    const txRef = searchParams.get("tx_ref");
    const transactionId = searchParams.get("transaction_id") ?? undefined;

    if (!txRef) {
      setStatus("error");
      setMessage("Missing transaction reference in the callback URL.");
      return;
    }

    verifiedRef.current = true;
    void verifyFlutterwaveCheckout({ txRef, transactionId })
      .then((result) => {
        setVerifiedOrder(result.order ?? null);
        setStatus("success");
        setMessage("Payment verified and order confirmed.");
      })
      .catch((error) => {
        setStatus("error");
        setMessage(error instanceof Error ? error.message : "Unable to verify the payment.");
      });
  }, [searchParams, verifyFlutterwaveCheckout]);

  React.useEffect(() => {
    if (status !== "success" || isBootstrapping || !currentUser) return;
    setMessage("Payment verified. Opening your order dashboard...");
    const timer = window.setTimeout(() => {
      void navigateToUrl("/dashboard#billing");
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [currentUser, isBootstrapping, navigateToUrl, status]);

  const whatsappNumber = snapshot.farmDeliverySettings.whatsappNumber.replace(/\D/g, "");
  const whatsappUrl = verifiedOrder?.delivery?.requiresWhatsAppConfirmation && whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
        [
          "Hello DAJEM Farms, I have paid and need to arrange delivery for my order.",
          `Order ID: ${verifiedOrder.id}`,
          `Invoice: ${verifiedOrder.invoiceNumber}`,
          `Payment status: ${verifiedOrder.paymentStatus}`,
        ].join("\n"),
      )}`
    : null;

  return (
    <Card className="w-full">
      <CardContent className="space-y-5 p-8 text-center">
        <Badge variant="secondary" className="mx-auto w-max">Payment Status</Badge>
        {status === "verifying" ? (
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <LoaderCircle className="h-7 w-7 animate-spin text-primary" />
          </div>
        ) : (
          <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${status === "success" ? "bg-emerald-100 dark:bg-emerald-950/50" : "bg-destructive/10"}`}>
            <CheckCircle2 className={`h-7 w-7 ${status === "success" ? "text-emerald-500" : "text-destructive"}`} />
          </div>
        )}
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-primary dark:text-foreground">
            {status === "success" ? "Payment confirmed" : status === "error" ? "Verification issue" : "Verifying payment"}
          </h1>
          <p className="text-sm text-muted-foreground">{message}</p>
          {verifiedOrder && (
            <div className="mx-auto mt-4 max-w-md space-y-2 rounded-xl border bg-muted/40 p-4 text-left text-xs">
              <p><strong>Invoice:</strong> <span className="font-mono">{verifiedOrder.invoiceNumber}</span></p>
              <p><strong>Reference:</strong> <span className="font-mono">{verifiedOrder.reference}</span></p>
              <p><strong>Total paid:</strong> {formatCurrency(verifiedOrder.total)}</p>
              {whatsappUrl && (
                <div className="mt-2 rounded-lg bg-amber-100 p-2.5 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
                  <p className="font-bold">Delivery arrangement required</p>
                  <a href={whatsappUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex font-bold text-primary underline">
                    Arrange delivery on WhatsApp
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
        {status === "success" && verifiedOrder && (
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href={`/api/invoice?number=${encodeURIComponent(verifiedOrder.invoiceNumber)}`}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border px-4 text-xs font-bold text-foreground hover:bg-accent"
            >
              <Download className="h-4 w-4" />
              Download Invoice PDF
            </a>
            <a
              href={`/api/invoice?number=${encodeURIComponent(verifiedOrder.invoiceNumber)}&kind=receipt`}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border px-4 text-xs font-bold text-foreground hover:bg-accent"
            >
              <Download className="h-4 w-4" />
              Download Receipt PDF
            </a>
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          <Button variant="outline" onClick={() => void navigateToUrl(getAppBaseUrl("poultry"))}>
            Back to DAJEM Farms
          </Button>
          {currentUser ? (
            <Button className="bg-primary text-white" onClick={() => void navigateToUrl("/dashboard#billing")}>
              Open Dashboard
            </Button>
          ) : (
            <Button className="bg-primary text-white" onClick={() => openAuthModal("signup", "/farms")}>
              Create Account for Faster Checkout
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function CallbackFallback() {
  return (
    <Card className="w-full">
      <CardContent className="space-y-5 p-8 text-center">
        <Badge variant="secondary" className="mx-auto w-max">Payment Status</Badge>
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-muted">
          <LoaderCircle className="h-7 w-7 animate-spin text-primary" />
        </div>
        <p className="text-sm text-muted-foreground">Loading payment callback...</p>
      </CardContent>
    </Card>
  );
}

export default function PoultryCheckoutCallbackPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header activeApp="poultry" />
      <main className="container mx-auto flex max-w-3xl flex-1 items-center px-4 py-16">
        <Suspense fallback={<CallbackFallback />}>
          <CallbackContent />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

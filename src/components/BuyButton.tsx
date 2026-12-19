"use client";

import { useState } from "react";

/** Starts Stripe Checkout for one pack. Disabled while a request is in flight. */
export function BuyButton({ productId, disabled }: { productId: string; disabled?: boolean }) {
  const [loading, setLoading] = useState(false);

  async function buy() {
    setLoading(true);
    try {
      const res = await fetch("/api/credits/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product_id: productId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.url) {
        alert(body.error ?? "Checkout failed");
        setLoading(false);
        return;
      }
      window.location.href = body.url; // keep loading=true while leaving the page
    } catch {
      alert("Checkout failed");
      setLoading(false);
    }
  }

  return (
    <button
      onClick={buy}
      disabled={disabled || loading}
      className="w-full rounded-lg bg-gradient-primary px-4 py-2 font-semibold text-primary-foreground shadow-glow transition-opacity disabled:opacity-50"
    >
      {disabled ? "Coming soon / 即將開賣" : loading ? "Redirecting…" : "Buy / 購買"}
    </button>
  );
}

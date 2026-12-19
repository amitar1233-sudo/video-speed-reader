import Stripe from "stripe";

let client: Stripe | null = null;

/**
 * Shared server-side Stripe client, created on first use so a build without
 * STRIPE_SECRET_KEY still compiles. The SDK version is pinned exactly in
 * package.json so this apiVersion always matches the SDK's own type.
 */
export function getStripe(): Stripe {
  if (!client) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error("STRIPE_SECRET_KEY is required");
    client = new Stripe(key, { apiVersion: "2026-08-26.dahlia" });
  }
  return client;
}

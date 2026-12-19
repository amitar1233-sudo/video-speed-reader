import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe";

/** Creates a Stripe Checkout Session for one credit pack and returns its URL. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const productId = typeof body.product_id === "string" ? body.product_id : null;
  if (!productId) {
    return NextResponse.json({ error: "product_id required" }, { status: 400 });
  }

  // RLS lets signed-in users read active packs.
  const { data: product } = await supabase
    .from("credit_products")
    .select("id, name, credits, stripe_price_id")
    .eq("id", productId)
    .eq("active", true)
    .single();
  if (!product) {
    return NextResponse.json({ error: "unknown credit pack" }, { status: 400 });
  }
  if (!product.stripe_price_id) {
    return NextResponse.json(
      { error: "This credit pack isn't on sale yet / 此方案尚未開賣" },
      { status: 400 },
    );
  }

  // Build return URLs from the request origin so the same code works on the
  // Vercel URL now and on a custom domain later.
  const origin = req.headers.get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";

  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    line_items: [{ price: product.stripe_price_id, quantity: 1 }],
    success_url: `${origin}/credits/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/credits`,
    client_reference_id: user.id,
    customer_email: user.email ?? undefined,
    metadata: {
      user_id: user.id,
      product_id: product.id,
      credits: String(product.credits),
    },
  });

  return NextResponse.json({ url: session.url });
}

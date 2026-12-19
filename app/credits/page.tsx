import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/AppHeader";
import { BuyButton } from "@/components/BuyButton";

export const metadata: Metadata = {
  title: "Credits — Video Speed Reader",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

type Product = { id: string; name: string; credits: number; price_usd: number; stripe_price_id: string | null };
type Tx = { id: string; amount: number; type: string; description: string | null; created_at: string };

const txColor: Record<string, string> = {
  purchase: "text-[oklch(0.45_0.12_150)]",
  signup_bonus: "text-[oklch(0.55_0.12_85)]",
  admin_grant: "text-[oklch(0.55_0.12_85)]",
  deduction: "text-muted-foreground",
};

const usd = (n: number) => `$${n.toFixed(2)}`;

export default async function CreditsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");

  const [{ data: profile }, { data: products }, { data: transactions }] = await Promise.all([
    supabase.from("profiles").select("credits_balance").eq("id", user.id).single(),
    supabase
      .from("credit_products")
      .select("id, name, credits, price_usd, stripe_price_id")
      .eq("active", true)
      .order("price_usd"),
    supabase
      .from("credit_transactions")
      .select("id, amount, type, description, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const packs = ((products ?? []) as Product[]).map((p) => ({
    ...p,
    credits: Number(p.credits),
    price_usd: Number(p.price_usd),
  }));
  // Baseline = smallest pack; bonus is how much cheaper per credit a pack is.
  const baseline = [...packs].sort((a, b) => a.credits - b.credits)[0];
  const baseRate = baseline ? baseline.price_usd / baseline.credits : 0;

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-glow" aria-hidden />
      <AppHeader
        links={[
          { href: "/app", label: "Dashboard" },
          { href: "/upload", label: "Upload / 上傳" },
        ]}
      />

      <main className="relative z-10 mx-auto max-w-4xl space-y-10 px-6 py-14">
        <section className="rounded-2xl border border-border bg-card/90 p-6 shadow-soft backdrop-blur">
          <p className="text-sm text-muted-foreground">Your balance / 目前點數</p>
          <p className="mt-1 text-5xl font-bold">{Number(profile?.credits_balance ?? 0)}</p>
          <p className="mt-2 text-sm text-muted-foreground">1 credit = 1 minute of video / 1 點 = 1 分鐘影片</p>
        </section>

        <section>
          <h2 className="text-xl font-bold">Buy credits / 購買點數</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {packs.map((p) => {
              const rate = p.price_usd / p.credits;
              // +50% means 50% more credits per dollar than the smallest pack.
              const bonusPct = baseRate ? Math.round((baseRate / rate - 1) * 100) : 0;
              return (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 rounded-2xl border border-border bg-card/90 p-5 shadow-soft"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">{p.name}</h3>
                    {bonusPct > 0 && (
                      <span className="rounded-full bg-[oklch(0.9_0.07_150)] px-2 py-0.5 text-xs font-semibold text-[oklch(0.35_0.08_150)]">
                        +{bonusPct}%
                      </span>
                    )}
                  </div>
                  <p className="text-3xl font-bold">{usd(p.price_usd)}</p>
                  <p className="text-sm text-muted-foreground">{usd(rate)} / credit</p>
                  <div className="mt-auto">
                    <BuyButton productId={p.id} disabled={!p.stripe_price_id} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card/90 p-6 shadow-soft backdrop-blur">
          <h2 className="text-xl font-bold">History / 點數紀錄</h2>
          {(transactions ?? []).length === 0 ? (
            <p className="mt-4 text-muted-foreground">No transactions yet.</p>
          ) : (
            <table className="mt-4 w-full text-left text-sm">
              <thead className="text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="py-2 pr-4 font-medium">Date</th>
                  <th className="py-2 pr-4 font-medium">Description</th>
                  <th className="py-2 text-right font-medium">Credits</th>
                </tr>
              </thead>
              <tbody>
                {((transactions ?? []) as Tx[]).map((t) => {
                  const amt = Number(t.amount);
                  return (
                    <tr key={t.id} className="border-b border-border/60 last:border-0">
                      <td className="whitespace-nowrap py-3 pr-4">
                        {new Date(t.created_at).toLocaleDateString("zh-TW")}
                      </td>
                      <td className="py-3 pr-4">{t.description ?? t.type}</td>
                      <td className={`py-3 text-right font-semibold ${txColor[t.type] ?? ""}`}>
                        {amt > 0 ? `+${amt}` : amt}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </div>
  );
}

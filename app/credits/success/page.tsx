import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/AppHeader";
import { RefreshBalance } from "./RefreshBalance";

export const metadata: Metadata = {
  title: "Payment received — Video Speed Reader",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

// UX only: the Stripe webhook is the one thing that adds credits.
export default async function SuccessPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");

  const { data: profile } = await supabase
    .from("profiles")
    .select("credits_balance")
    .eq("id", user.id)
    .single();

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-glow" aria-hidden />
      <AppHeader links={[{ href: "/upload", label: "Upload / 上傳" }]} />
      <RefreshBalance />
      <main className="relative z-10 mx-auto max-w-2xl px-6 py-24 text-center">
        <h1 className="text-3xl font-bold">Thanks! / 付款完成</h1>
        <p className="mt-4 text-muted-foreground">
          Your credits are being added — this page updates in a few seconds.
          <br />
          點數入帳中，幾秒內會自動更新。
        </p>
        <p className="mt-8 text-5xl font-bold">{Number(profile?.credits_balance ?? 0)}</p>
        <p className="text-sm text-muted-foreground">credits / 點</p>
        <div className="mt-10 flex justify-center gap-4">
          <Link href="/upload" className="rounded-full bg-gradient-primary px-6 py-2.5 font-semibold text-primary-foreground shadow-glow">
            Upload a video / 上傳影片
          </Link>
          <Link href="/credits" className="rounded-full border border-border px-6 py-2.5 font-semibold">
            Credits / 點數
          </Link>
        </div>
      </main>
    </div>
  );
}

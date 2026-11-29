"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Logo } from "@/components/Logo";

export default function Dashboard({ email }: { email: string }) {
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/auth");
    router.refresh();
  }

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-glow" aria-hidden />
      <header className="relative z-10 border-b border-border bg-card/40 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Logo />
          <button
            onClick={signOut}
            className="rounded-full border border-border px-4 py-1.5 text-sm font-medium transition-colors hover:border-primary hover:bg-accent"
          >
            Sign out / 登出
          </button>
        </div>
      </header>
      <main className="relative z-10 mx-auto max-w-3xl px-6 py-24 text-center">
        <h1 className="break-words text-4xl font-bold sm:text-5xl">
          Hi <span className="text-gradient">{email}</span>
        </h1>
        <div className="mt-10 rounded-2xl border border-dashed border-primary/40 bg-card/80 p-10 shadow-soft">
          <p className="text-lg text-muted-foreground">
            Your dashboard is coming soon. Upload functionality will be added in the next milestone.
          </p>
        </div>
      </main>
    </div>
  );
}

import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/Logo";
import { SignOutButton } from "@/components/SignOutButton";

type Section = "dashboard" | "transcriptions" | "credits";

const NAV: { key: Section; href: string; label: string }[] = [
  { key: "dashboard", href: "/app", label: "Dashboard" },
  { key: "transcriptions", href: "/upload", label: "Transcriptions" },
  { key: "credits", href: "/credits", label: "Credits" },
];

/** Signed-in header: logo, nav links, credit balance pill, sign-out. */
export async function AppHeader({ current }: { current?: Section }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let balance: number | null = null;
  if (user) {
    const { data } = await supabase
      .from("profiles")
      .select("credits_balance")
      .eq("id", user.id)
      .single();
    balance = data ? Number(data.credits_balance) : null;
  }

  return (
    <header className="relative z-10 border-b border-border bg-card/40 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-6 py-4">
        <Logo />
        <nav className="flex flex-wrap items-center justify-end gap-3">
          {NAV.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={l.key === current ? "page" : undefined}
              className={`text-sm font-medium hover:text-primary ${
                l.key === current ? "text-foreground" : "text-muted-foreground"
              }`}
            >
              {l.label}
            </Link>
          ))}
          {balance !== null && (
            <Link
              href="/credits"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-sm"
              title="1 credit = 1 minute of video"
            >
              <span className="text-muted-foreground">Credits</span>
              <span className="font-semibold">{balance}</span>
              <span className="text-xs font-medium text-primary">Buy more</span>
            </Link>
          )}
          <SignOutButton />
        </nav>
      </div>
    </header>
  );
}

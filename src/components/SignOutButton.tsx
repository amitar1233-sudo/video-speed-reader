"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/auth");
    router.refresh();
  }

  return (
    <button
      onClick={signOut}
      className="rounded-full border border-border px-4 py-1.5 text-sm font-medium transition-colors hover:border-primary hover:bg-accent"
    >
      Sign out / 登出
    </button>
  );
}

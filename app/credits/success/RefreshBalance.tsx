"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-renders the page a few times so the webhook's credit shows up quickly. */
export function RefreshBalance() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      router.refresh();
      if (++n >= 5) clearInterval(id);
    }, 2000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}

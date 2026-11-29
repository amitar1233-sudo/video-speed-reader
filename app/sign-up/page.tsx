import { redirect } from "next/navigation";

// Friendly alias for /auth?mode=signup (kept from M0).
export default function Page() {
  redirect("/auth?mode=signup");
}

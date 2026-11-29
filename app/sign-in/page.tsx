import { redirect } from "next/navigation";

// Friendly alias for /auth (kept from M0).
export default function Page() {
  redirect("/auth");
}

import { createClient } from "@supabase/supabase-js";

/**
 * Service-role Supabase client for server-only code with no user cookie
 * (the Stripe webhook). Bypasses RLS — never import this from client code.
 */
export function createServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false } },
  );
}

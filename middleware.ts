import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Refreshes the Supabase session cookie on every request so Server Components see a valid user. */
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not remove: touching getUser() is what refreshes an expiring session.
  await supabase.auth.getUser();

  return response;
}

// api/stripe/webhook is excluded: Stripe calls it with no cookie, and the
// signature check needs the untouched request body.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|api/stripe/webhook).*)"],
};

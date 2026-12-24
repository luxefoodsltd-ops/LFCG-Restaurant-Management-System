import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options?: CookieOptions }[],
      ) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  // Invited/reset users arrive here before a session cookie exists (the token
  // is in the URL hash), so these routes must stay reachable while signed out.
  const isPublicRoute =
    pathname.startsWith("/restaurant/admin/login") ||
    pathname.startsWith("/restaurant/admin/forgot-password") ||
    pathname.startsWith("/restaurant/admin/set-password");

  if (!user && pathname.startsWith("/restaurant/admin") && !isPublicRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/restaurant/admin/login";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

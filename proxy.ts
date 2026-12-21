import { getToken } from "next-auth/jwt";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/dashboard")) {
    const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
    if (token) return NextResponse.next();
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.redirect(new URL("/studio/login?error=setup", request.url));

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, {
          ...options,
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
        }));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return copyCookies(response, NextResponse.redirect(new URL("/studio/login", request.url)));

  const { data: profile, error } = await supabase
    .from("studio_profiles")
    .select("email_verified, onboarding_complete, is_locked")
    .maybeSingle();
  if (profile?.is_locked) {
    return copyCookies(response, NextResponse.redirect(new URL("/studio/login?locked=1", request.url)));
  }
  if (error || !profile?.email_verified) {
    return copyCookies(response, NextResponse.redirect(new URL("/studio/login?verify=1", request.url)));
  }
  if (pathname !== "/studio/onboarding" && !profile.onboarding_complete) {
    return copyCookies(response, NextResponse.redirect(new URL("/studio/onboarding", request.url)));
  }
  if (pathname === "/studio/onboarding" && profile.onboarding_complete) {
    return copyCookies(response, NextResponse.redirect(new URL("/studio/dashboard", request.url)));
  }
  return response;
}

function copyCookies(source: NextResponse, target: NextResponse) {
  source.cookies.getAll().forEach((cookie) => target.cookies.set(cookie));
  return target;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/studio/dashboard/:path*",
    "/studio/onboarding",
    "/studio/new-project",
    "/studio/projects/:path*",
  ],
};

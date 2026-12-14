import { authkitProxy } from "@workos-inc/authkit-nextjs";

export default authkitProxy({
  // The schedule API and the onboarding schedule step run withAuth(), so they
  // must be covered by the proxy; they're listed as unauthenticated so the
  // middleware lets signed-out requests through (the API returns its own 401)
  // instead of redirecting to sign-in.
  middlewareAuth: {
    enabled: true,
    unauthenticatedPaths: ["/api/schedule/:path*", "/welcome/calendar"],
  },
});

export const config = {
  matcher: [
    "/api/schedule/:path*",
    "/friends/:path*",
    "/matches/:path*",
    "/me/:path*",
    "/my-week/:path*",
    "/profile/:path*",
    "/welcome/calendar",
  ],
};

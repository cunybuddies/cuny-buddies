import { authkitProxy } from "@workos-inc/authkit-nextjs";

export default authkitProxy({
  // The APIs and the onboarding schedule step run withAuth(), so they must be
  // covered by the proxy; they're listed as unauthenticated so the middleware
  // lets signed-out requests through (the APIs return their own 401) instead
  // of redirecting to sign-in.
  middlewareAuth: {
    enabled: true,
    unauthenticatedPaths: [
      "/api/schedule/:path*",
      "/api/profile/:path*",
      "/api/friends/:path*",
      "/api/chat/:path*",
      "/api/avatar/:path*",
      "/welcome/calendar",
    ],
  },
});

export const config = {
  matcher: [
    "/api/schedule/:path*",
    "/api/profile/:path*",
    "/api/friends/:path*",
    "/api/chat/:path*",
    "/api/avatar/:path*",
    "/chat/:path*",
    "/friends/:path*",
    "/matches/:path*",
    "/me/:path*",
    "/my-week/:path*",
    "/profile/:path*",
    "/welcome/calendar",
  ],
};

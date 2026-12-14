import { authkitProxy } from "@workos-inc/authkit-nextjs";

export default authkitProxy({
  // The APIs run withAuth(), so they must be covered by the proxy; they're
  // listed as unauthenticated so the middleware lets them through to return
  // their own 401 instead of redirecting to sign-in.
  middlewareAuth: {
    enabled: true,
    unauthenticatedPaths: ["/api/schedule/:path*", "/api/profile/:path*", "/api/friends/:path*"],
  },
});

export const config = {
  matcher: [
    "/api/schedule/:path*",
    "/api/profile/:path*",
    "/api/friends/:path*",
    "/friends/:path*",
    "/matches/:path*",
    "/me/:path*",
    "/my-week/:path*",
    "/profile/:path*",
  ],
};

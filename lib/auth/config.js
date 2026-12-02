/**
 * Auth.js (NextAuth v5) preparation.
 *
 * Phase 2 will add `auth.js` at the project root:
 *
 *   import NextAuth from "next-auth";
 *   import { PrismaAdapter } from "@auth/prisma-adapter";
 *   import { db } from "@/lib/db";
 *   import { authConfig } from "@/lib/auth/config";
 *   export const { handlers, auth, signIn, signOut } = NextAuth({
 *     ...authConfig,
 *     adapter: PrismaAdapter(db),
 *     providers: [Credentials({ ... }), Google(...)]
 *   });
 *
 * and `app/api/auth/[...nextauth]/route.js` exporting `handlers`.
 * The Prisma schema already contains the adapter's User, Account, Session
 * and VerificationToken models.
 */

export const AUTH_ROUTES = Object.freeze({
  signIn: "/login",
  signUp: "/register",
  afterSignIn: "/dashboard",
  afterSignOut: "/",
});

/** Routes that will require an authenticated session once auth is enabled. */
export const PROTECTED_ROUTE_PREFIXES = Object.freeze(["/dashboard"]);

/** Edge-safe portion of the Auth.js config (no DB / Node-only imports). */
export const authConfig = {
  pages: { signIn: AUTH_ROUTES.signIn },
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 }, // 8h — financial-app appropriate
  trustHost: true,
  callbacks: {
    authorized({ auth, request }) {
      const isProtected = PROTECTED_ROUTE_PREFIXES.some((p) =>
        request.nextUrl.pathname.startsWith(p),
      );
      return isProtected ? Boolean(auth?.user) : true;
    },
  },
  providers: [],
};

/** Feature flag: flipped to true when Phase 2 wires Auth.js. */
export const AUTH_ENABLED = false;

import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

/**
 * ==============================================================================
 * AUTHENTICATION ARCHITECTURE (FR-01, NFR-02, NFR-04)
 * ==============================================================================
 *
 * Edge-native, stateless, signed-cookie JWT session mechanism (`jose` + `bcryptjs`):
 * 1. Avoids External Auth Round Trips: Verifies sessions locally using Web Crypto
 *    APIs without external identity-provider network calls, reducing auth latency
 *    on constrained mobile networks.
 * 2. Atomic Multi-Tenant Registration: Creates the User and Business profile in
 *    a single atomic Prisma transaction so row-level isolation applies immediately.
 * 3. Secure Session Cookies: Signs HS256 JWTs stored in httpOnly, sameSite=lax
 *    cookies (with `secure: true` in production) in accordance with NFR-04.
 * ==============================================================================
 */

export const SESSION_COOKIE = "sme_bi_session";

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30, // 30 days
};

export function getSecretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET environment variable must be set in production.");
    }
    return new TextEncoder().encode("dev-only-insecure-secret-change-me");
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(userId: string): Promise<string> {
  return new SignJWT({ userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecretKey());
}

export async function createSession(userId: string) {
  const token = await createSessionToken(userId);
  cookies().set(SESSION_COOKIE, token, SESSION_COOKIE_OPTIONS);
}

export async function destroySession() {
  cookies().delete(SESSION_COOKIE);
}

export async function getSession(): Promise<{ userId: string } | null> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.userId !== "string") return null;
    return { userId: payload.userId };
  } catch {
    return null;
  }
}


import {
  createHmac,
  timingSafeEqual,
} from "crypto";

// ============================================
// ACCESS USER SESSION CONFIGURATION
// ============================================

// Cookie name used for custom access-user login
export const ACCESS_SESSION_COOKIE = "access_user_session";

// Session validity: 7 days
const SESSION_DURATION = 7 * 24 * 60 * 60;

// Session payload structure
export type AccessSessionPayload = {
  userId: string;
  expiresAt: number;
};

// ============================================
// SECRET KEY
// ============================================

function getSessionSecret(): string {
  const secret = process.env.ACCESS_SESSION_SECRET;

  if (!secret) {
    throw new Error("ACCESS_SESSION_SECRET is not configured.");
  }

  return secret;
}

// ============================================
// CREATE SIGNED SESSION TOKEN
// ============================================

export function createAccessSession(userId: string): {
  token: string;
  expiresAt: number;
} {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DURATION;

  const payload: AccessSessionPayload = {
    userId,
    expiresAt,
  };

  const encodedPayload = Buffer
    .from(JSON.stringify(payload))
    .toString("base64url");

  const signature = createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");

  return {
    token: `${encodedPayload}.${signature}`,
    expiresAt,
  };
}

// ============================================
// VERIFY SIGNED SESSION TOKEN
// ============================================

export function verifyAccessSession(
  token: string
): AccessSessionPayload | null {
  try {
    const parts = token.split(".");

    if (parts.length !== 2) {
      return null;
    }

    const [encodedPayload, receivedSignature] = parts;

    const expectedSignature = createHmac(
      "sha256",
      getSessionSecret()
    )
      .update(encodedPayload)
      .digest("base64url");

    const receivedBuffer = Buffer.from(receivedSignature);
    const expectedBuffer = Buffer.from(expectedSignature);

    // Prevent invalid signature comparison
    if (
      receivedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(receivedBuffer, expectedBuffer)
    ) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as AccessSessionPayload;

    // Validate session data
    if (
      typeof payload.userId !== "string" ||
      !payload.userId ||
      typeof payload.expiresAt !== "number" ||
      payload.expiresAt <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

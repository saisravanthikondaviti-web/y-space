
import { createHash, randomBytes } from "node:crypto";

/**
 * Generate a cryptographically secure invitation token.
 * The original token is sent to the client.
 */
export function generateInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * Hash the invitation token before storing it in Supabase.
 */
export function hashInvitationToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

/**
 * Calculate invitation expiry.
 * Default: 7 days.
 */
export function getInvitationExpiry(
  days = 7
): string {
  const expiresAt = new Date();

  expiresAt.setDate(expiresAt.getDate() + days);

  return expiresAt.toISOString();
}

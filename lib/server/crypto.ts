import crypto from "node:crypto";

// Alfabeto leggibile da 32 caratteri (0 modulo bias con byte & 31)
const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Genera un codice invito crittograficamente sicuro (CSPRNG).
 */
export function generateSecureInviteCode(length = 6): string {
  const safeLength = Math.max(4, Math.min(16, Math.floor(length)));
  const bytes = crypto.randomBytes(safeLength);
  let code = "";
  for (let i = 0; i < safeLength; i++) {
    code += INVITE_CODE_ALPHABET[bytes[i]! & 31]!;
  }
  return code;
}

/**
 * Genera un token MCP personale con 32 byte di entropia CSPRNG.
 */
export function generateMcpToken(): string {
  return `pantry_mcp_${crypto.randomBytes(32).toString("hex")}`;
}

/**
 * Calcola l'hash SHA-256 esadecimale di un token MCP.
 */
export function hashMcpToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Password hashing with Argon2id (memory-hard, resistant to GPU/ASIC attacks).
 * Salt and parameters are embedded in the hash string. Never use a fast hash
 * (MD5/SHA-*) for passwords.
 */
import { hash, needsRehash, verify } from "argon2";

const ARGON2_PARAMS = {
  memoryCost: 65536, // 64 MB
  timeCost: 3,
  parallelism: 1,
} as const;

export const hashPassword = (password: string): Promise<string> => {
  if (!password || typeof password !== "string") {
    throw new Error("Password must be a non-empty string");
  }
  return hash(password, ARGON2_PARAMS);
};

/** Constant-time verification. Returns false for malformed hashes. */
export const comparePassword = async (
  password: string,
  hashedPassword: string,
): Promise<boolean> => {
  if (!password || !hashedPassword) return false;
  try {
    return await verify(hashedPassword, password);
  } catch {
    return false;
  }
};

/** Verifies a password and reports whether its hash uses outdated parameters. */
export async function verifyAndRehash(
  password: string,
  hashedPassword: string,
): Promise<{ valid: boolean; rehashNeeded: boolean }> {
  if (!(await comparePassword(password, hashedPassword))) {
    return { valid: false, rehashNeeded: false };
  }
  try {
    return {
      valid: true,
      rehashNeeded: needsRehash(hashedPassword, ARGON2_PARAMS),
    };
  } catch {
    return { valid: true, rehashNeeded: true };
  }
}

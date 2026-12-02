import "server-only";
import { hash, verify } from "@node-rs/argon2";

/**
 * Argon2id with OWASP-recommended parameters (19 MiB memory, 2 iterations,
 * 1 lane). The PHC string embeds the parameters, so they can be raised later
 * and old hashes still verify.
 */
const OPTIONS = { algorithm: 2 /* Argon2id */, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export function hashPassword(password) {
  return hash(password, OPTIONS);
}

export async function verifyPassword(passwordHash, password) {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

// Verified against when the user doesn't exist, so response time doesn't
// reveal whether an email is registered.
let dummyHashPromise;
export async function verifyAgainstDummy(password) {
  dummyHashPromise ??= hashPassword("paysure-timing-equaliser");
  await verifyPassword(await dummyHashPromise, password);
  return false;
}

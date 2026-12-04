import { createRequire } from 'node:module';

/**
 * Hybrid post-quantum key exchanges, in preference order. They protect recorded sessions
 * against a future quantum computer (harvest now, decrypt later) and are what OpenSSH 10
 * negotiates by default.
 *
 * ssh2 1.17.0 implements neither, so today `resolveKex` drops both and sessions negotiate
 * the classical list below. They are listed here so the first ssh2 release that implements
 * one is used without a code change: the filter lets it through and it wins the
 * negotiation against any server that offers it.
 */
export const PQ_HYBRID_KEX = [
  'mlkem768x25519-sha256',
  'sntrup761x25519-sha512',
  'sntrup761x25519-sha512@openssh.com',
] as const;

/** Classical key exchanges per RFC 9142 (no SHA-1, no group1). Kept as the fallback for peers without a hybrid. */
export const CLASSICAL_KEX = [
  'curve25519-sha256',
  'curve25519-sha256@libssh.org',
  'ecdh-sha2-nistp256',
  'ecdh-sha2-nistp384',
  'ecdh-sha2-nistp521',
  'diffie-hellman-group16-sha512',
  'diffie-hellman-group14-sha256',
] as const;

/** The full KEX preference: hybrid first, classical after. Not every entry is offered — see `resolveKex`. */
export const KEX_PREFERENCE: readonly string[] = [...PQ_HYBRID_KEX, ...CLASSICAL_KEX];

/**
 * Read the KEX names the installed ssh2 implements. ssh2 throws `Unsupported algorithm`
 * for any name outside this list, so it is what the preference has to be filtered against.
 *
 * `ssh2/lib/protocol/constants.js` is internal, but ssh2 declares no `exports` map and the
 * list has kept this name since 1.0. If it ever moves, the result is `undefined` and
 * `resolveKex` falls back to the classical list rather than offering names ssh2 would
 * refuse.
 */
export function loadSupportedKex(): readonly string[] | undefined {
  try {
    const require = createRequire(import.meta.url);
    const constants = require('ssh2/lib/protocol/constants.js') as { SUPPORTED_KEX?: unknown };
    const list = constants.SUPPORTED_KEX;
    if (Array.isArray(list) && list.every((name) => typeof name === 'string')) return list;
  } catch {
    // Fall through to the classical-only answer below.
  }
  return undefined;
}

/**
 * The KEX list to offer: `KEX_PREFERENCE` in its own order, minus every name the installed
 * ssh2 does not implement. Filtering only ever removes names, so no algorithm outside the
 * allow-list can be offered, and the order — hybrid before classical — is preserved.
 *
 * With no supported list the classical algorithms are returned unfiltered, which is what
 * this module offered before the hybrid entries existed.
 */
export function resolveKex(
  supported: readonly string[] | undefined,
  preference: readonly string[] = KEX_PREFERENCE,
): string[] {
  if (!supported) return preference.filter((name) => !isHybridKex(name));
  const available = new Set(supported);
  const resolved = preference.filter((name) => available.has(name));
  // An empty list would make ssh2 refuse to connect with a confusing error; a supported
  // list that shares nothing with the allow-list means the library changed shape.
  if (resolved.length === 0) return preference.filter((name) => !isHybridKex(name));
  return resolved;
}

/** True for a hybrid post-quantum key exchange name. */
export function isHybridKex(name: string): boolean {
  return (PQ_HYBRID_KEX as readonly string[]).includes(name);
}

export const FROZEN_ALGORITHMS = {
  kex: resolveKex(loadSupportedKex()),
  cipher: [
    'chacha20-poly1305@openssh.com',
    'aes256-gcm@openssh.com',
    'aes128-gcm@openssh.com',
    'aes256-ctr',
    'aes192-ctr',
    'aes128-ctr',
  ],
  serverHostKey: [
    'ssh-ed25519',
    'ecdsa-sha2-nistp256',
    'ecdsa-sha2-nistp384',
    'ecdsa-sha2-nistp521',
    'rsa-sha2-512',
    'rsa-sha2-256',
  ],
  hmac: [
    'hmac-sha2-256-etm@openssh.com',
    'hmac-sha2-512-etm@openssh.com',
    'hmac-sha2-256',
    'hmac-sha2-512',
  ],
};

import { describe, it, expect } from 'vitest';
import {
  CLASSICAL_KEX,
  FROZEN_ALGORITHMS,
  KEX_PREFERENCE,
  PQ_HYBRID_KEX,
  isHybridKex,
  loadSupportedKex,
  resolveKex,
} from '../../../src/ssh/algorithms.js';

describe('FROZEN_ALGORITHMS — security policy', () => {
  it('does not include ssh-rsa in serverHostKey', () => {
    expect(FROZEN_ALGORITHMS.serverHostKey).not.toContain('ssh-rsa');
  });

  it('does not include ssh-dss in serverHostKey', () => {
    expect(FROZEN_ALGORITHMS.serverHostKey).not.toContain('ssh-dss');
  });

  it('includes rsa-sha2-256 and rsa-sha2-512', () => {
    expect(FROZEN_ALGORITHMS.serverHostKey).toContain('rsa-sha2-256');
    expect(FROZEN_ALGORITHMS.serverHostKey).toContain('rsa-sha2-512');
  });

  it('includes ssh-ed25519', () => {
    expect(FROZEN_ALGORITHMS.serverHostKey).toContain('ssh-ed25519');
  });

  it('does not include SHA-1 based MACs', () => {
    for (const mac of FROZEN_ALGORITHMS.hmac) {
      expect(mac).not.toMatch(/sha1/i);
    }
  });

  it('does not include CBC ciphers', () => {
    for (const cipher of FROZEN_ALGORITHMS.cipher) {
      expect(cipher).not.toMatch(/cbc/i);
    }
  });

  it('does not include RC4 or 3DES', () => {
    for (const cipher of FROZEN_ALGORITHMS.cipher) {
      expect(cipher).not.toMatch(/arcfour|3des/i);
    }
  });

  it('includes curve25519-sha256 in kex', () => {
    expect(FROZEN_ALGORITHMS.kex).toContain('curve25519-sha256');
  });

  it('includes diffie-hellman-group14-sha256 in kex', () => {
    expect(FROZEN_ALGORITHMS.kex).toContain('diffie-hellman-group14-sha256');
  });
});

describe('KEX preference — post-quantum hybrid first, self-enabling', () => {
  it('puts every hybrid KEX ahead of every classical one', () => {
    const lastHybrid = Math.max(...PQ_HYBRID_KEX.map((n) => KEX_PREFERENCE.indexOf(n)));
    const firstClassical = Math.min(...CLASSICAL_KEX.map((n) => KEX_PREFERENCE.indexOf(n)));
    expect(KEX_PREFERENCE[0]).toBe('mlkem768x25519-sha256');
    expect(lastHybrid).toBeLessThan(firstClassical);
  });

  it('keeps the classical fallback and no SHA-1 or group1 exchanges', () => {
    expect(KEX_PREFERENCE).toEqual(expect.arrayContaining([...CLASSICAL_KEX]));
    for (const name of KEX_PREFERENCE) {
      expect(name).not.toMatch(/sha1|group1-/);
    }
  });

  it('drops hybrids the library does not implement, keeping classical order', () => {
    const today = ['curve25519-sha256', 'curve25519-sha256@libssh.org', 'ecdh-sha2-nistp256',
      'ecdh-sha2-nistp384', 'ecdh-sha2-nistp521', 'diffie-hellman-group14-sha256',
      'diffie-hellman-group16-sha512', 'diffie-hellman-group14-sha1'];
    expect(resolveKex(today)).toEqual([...CLASSICAL_KEX]);
  });

  it('offers a hybrid first as soon as the library implements it', () => {
    const future = ['mlkem768x25519-sha256', ...CLASSICAL_KEX];
    const resolved = resolveKex(future);
    expect(resolved[0]).toBe('mlkem768x25519-sha256');
    expect(resolved.slice(1)).toEqual([...CLASSICAL_KEX]);
  });

  it('never offers a name outside the allow-list, even if the library supports it', () => {
    const resolved = resolveKex(['diffie-hellman-group1-sha1', 'curve25519-sha256']);
    expect(resolved).toEqual(['curve25519-sha256']);
  });

  it('drops classical names the library lacks (e.g. curve25519 on an old runtime)', () => {
    const resolved = resolveKex(['ecdh-sha2-nistp256', 'diffie-hellman-group14-sha256']);
    expect(resolved).toEqual(['ecdh-sha2-nistp256', 'diffie-hellman-group14-sha256']);
  });

  it('falls back to the classical list when the supported list is unavailable or disjoint', () => {
    expect(resolveKex(undefined)).toEqual([...CLASSICAL_KEX]);
    expect(resolveKex(['something-new'])).toEqual([...CLASSICAL_KEX]);
  });

  it('only offers names the installed ssh2 accepts', () => {
    const supported = loadSupportedKex();
    expect(supported).toBeDefined();
    for (const name of FROZEN_ALGORITHMS.kex) {
      expect(supported).toContain(name);
    }
  });

  it('classifies hybrid names', () => {
    expect(isHybridKex('mlkem768x25519-sha256')).toBe(true);
    expect(isHybridKex('sntrup761x25519-sha512@openssh.com')).toBe(true);
    expect(isHybridKex('curve25519-sha256')).toBe(false);
  });
});

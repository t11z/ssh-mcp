import { describe, it, expect, afterEach } from 'vitest';
import ssh2, { type KexAlgorithm } from 'ssh2';
import type { AddressInfo } from 'node:net';
import { SSHConnection } from '../../../src/ssh/connection.js';
import type { Profile } from '../../../src/types.js';

/**
 * Operators need to see whether a session's key exchange is post-quantum hybrid. An
 * in-process ssh2 server makes the negotiation real without a container.
 */

const { Server, utils } = ssh2;

const profileFor = (port: number): Profile => ({
  name: 'p',
  host: '127.0.0.1',
  port,
  user: 'u',
  auth: 'password',
  tty: false,
  timeout: 2000,
  maxChars: 5000,
  maxOutputBytes: 1_048_576,
  role: 'admin',
  readOnly: false,
  approvalPolicy: 'auto',
  cert: false,
  sessionMaxPerConnection: 5,
  sessionIdleTimeoutMs: 60_000,
  sessionBackgroundMaxMs: 3_600_000,
  commandQuotaPerDay: 0,
  transferMaxBytes: 268_435_456, transferTimeoutMs: 300_000,
});

let server: InstanceType<typeof Server> | undefined;

afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = undefined;
});

async function startServer(kex: KexAlgorithm[]): Promise<number> {
  const hostKey = utils.generateKeyPairSync('ed25519').private;
  server = new Server({ hostKeys: [hostKey], algorithms: { kex } }, (client) => {
    client.on('authentication', (ctx) => ctx.accept());
    client.on('error', () => {});
  });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  return (server!.address() as AddressInfo).port;
}

describe('negotiated KEX', () => {
  it('is reported on the connection info while connected and cleared on close', async () => {
    const port = await startServer(['ecdh-sha2-nistp256']);
    const conn = new SSHConnection(profileFor(port), { password: 'x' }, new Map(), 'tofu');
    expect(conn.toInfo().kex).toBeUndefined();

    await conn.ensureConnected();
    expect(conn.toInfo()).toMatchObject({ kex: 'ecdh-sha2-nistp256', pqKex: false });

    await conn.close();
    expect(conn.toInfo().kex).toBeUndefined();
    expect(conn.toInfo().pqKex).toBeUndefined();
  });
});

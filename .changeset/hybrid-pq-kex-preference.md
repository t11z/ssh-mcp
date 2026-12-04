---
"ssh-mcp": minor
---

Prefer hybrid post-quantum key exchange as soon as the `ssh2` library supports it, and report which key exchange each connection negotiated.

The KEX preference now lists `mlkem768x25519-sha256` and `sntrup761x25519-sha512` ahead of the classical algorithms and is filtered against what the installed `ssh2` implements. `ssh2` 1.17.0 implements neither, so **sessions still negotiate a classical key exchange today** (`curve25519-sha256` against modern servers) and nothing changes on the wire. Once an `ssh2` release adds a hybrid, it is negotiated with every server that offers it, without a code or configuration change. The filter also stops offering names the installed `ssh2` would refuse, such as `curve25519-sha256` on a runtime without X25519.

The `ssh://connections` resource and the `connection` object of `ssh://connections/{profile}` and `GET /status` gain `kex` (the negotiated algorithm) and `pqKex` (`true` for a hybrid post-quantum exchange), so operators can see whether their sessions are protected against harvest-now-decrypt-later.

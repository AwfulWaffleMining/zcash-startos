<p align="center">
  <img src="icon.svg" alt="Zcash Logo" width="21%">
</p>

# Zcash on StartOS

> Everything not listed in this document should behave the same as upstream
> Zebra. If a feature, setting, or behavior is not mentioned here, the
> upstream documentation is accurate and fully applicable — see the
> Documentation section of `instructions.md` for links.

A Zcash full node running [Zebra](https://github.com/ZcashFoundation/zebra)
(`zebrad`), the Zcash Foundation's Rust implementation. It verifies the whole
chain and relays blocks and transactions.

**This package is a node only.** Zebra has no wallet; Zcash wallet
functionality lives in a separate project (Zallet), which this package does
not include. Nothing here holds keys or funds, and no feature assumes a local
wallet exists.

---

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

---

## Image and Container Runtime

| Property      | Value                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| Image         | Custom `Dockerfile`: `debian:trixie-slim` plus the official `zebrad` release binary, checksum-verified |
| Architectures | x86_64, aarch64 (the only two Zebra publishes release binaries for)                                    |
| Entrypoint    | None. The daemon runs `zebrad -c /data/zebrad.toml start` in the foreground                            |
| Extra tools   | `curl`, used by the sync and release-support health checks inside the container                        |

The image is not built from source. The pinned version, its git commit and
the per-architecture SHA256 live in `startos/utils.ts`; the build fails if a
download does not match.

Shutdown: StartOS sends SIGTERM and waits up to 10 minutes. zebrad flushes
its RocksDB state on shutdown.

## Volume and Data Layout

One volume, `main`, mounted at `/data`.

| Path                                | Contents                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------- |
| `/data/zebrad.toml`                 | zebrad's config file (see File Models)                                    |
| `/data/state/`                      | Chain state (`state.cache_dir`). About 300 GB on Mainnet when synced      |
| `/data/state/network/mainnet.peers` | Peer cache (`network.cache_dir`), rewritten every 5 minutes               |
| `/data/rpc/.cookie`                 | RPC auth cookie. zebrad writes a new random one on every start; mode 0600 |

## File Models

`zebrad.toml` is modelled directly (`startos/fileModels/zebrad.toml.ts`) —
zebrad reads it with `-c`, and the Settings action edits it in place. Keys the
package does not model are preserved on every write, so any other Zebra
setting can be added by hand.

These keys are **owned by the package** and reset on every init if edited:

| Key                      | Value                                 | Why                                                |
| ------------------------ | ------------------------------------- | -------------------------------------------------- |
| `network.network`        | `"Mainnet"`                           | Mainnet only                                       |
| `network.listen_addr`    | `"[::]:8233"`                         | The P2P port the `p2p` interface binds             |
| `network.cache_dir`      | `"/data/state"`                       | Zebra's default is outside the volume              |
| `state.cache_dir`        | `"/data/state"`                       | Excluded from backups by name                      |
| `rpc.listen_addr`        | `"127.0.0.1:8232"` or `"[::]:8232"`   | Set by the Share RPC setting                       |
| `rpc.cookie_dir`         | `"/data/rpc"`                         | Published path dependents mount                    |
| `rpc.enable_cookie_auth` | `true`                                | The only RPC credential                            |
| `health.listen_addr`     | `"127.0.0.1:8080"`                    | zebrad's `/ready` endpoint, used by the sync check |
| `mining.miner_address`   | unset, or a valid mainnet `t1…`/`t3…` | An invalid value would stop zebrad from starting   |

## Dependencies

None.

## Network Access and Interfaces

| Interface | Id    | Type | Port | Bound                     |
| --------- | ----- | ---- | ---- | ------------------------- |
| Peer      | `p2p` | p2p  | 8233 | Always                    |
| JSON-RPC  | `rpc` | api  | 8232 | Only when Share RPC is on |

With Share RPC off, zebrad's RPC listens on `127.0.0.1` only and no interface
is bound: no other service on the server can reach it. Turning it on moves the
listener to all interfaces and binds the `rpc` interface.

**RPC authentication** (verified against zebrad 7.2.0): HTTP Basic, with the
contents of `/data/rpc/.cookie` (`__cookie__:<secret>`) as the credential.
zebrad checks only the secret — any username is accepted with the right one.
A missing or wrong credential gets HTTP 401 with a JSON-RPC error body. Both
`"jsonrpc": "1.0"` and `"2.0"` requests work. There is no other credential:
packages on this server authenticate by mounting the `main` volume's `rpc/`
subdirectory read-only and reading the cookie fresh on each call. Off-server
clients cannot authenticate.

zebrad's health endpoint (`127.0.0.1:8080`) is internal and never exported.

## Installation and First-Run Flow

Install writes `zebrad.toml` with the defaults above. On first start zebrad
creates its state database and begins syncing from genesis; RPC answers within
seconds. A full Mainnet sync downloads about 300 GB.

## Actions

### Settings (`config`)

- **When to run it:** to let another package on this server use the RPC, or
  to set the address block templates pay to.
- **What it changes:** `rpc.listen_addr` and `mining.miner_address` in
  `zebrad.toml`.
- **Fields:**
  - `shareRpc` (toggle, default off) — see Network Access and Interfaces.
  - `minerAddress` (optional text) — a mainnet transparent address, `t1…`
    (P2PKH) or `t3…` (P2SH). Validated by Base58Check and version bytes
    before saving, because zebrad refuses to start on an address it cannot
    parse and does not itself check that the address is for Mainnet. Empty
    clears it. Shielded (Sapling, unified) addresses are accepted by Zebra
    but not by this action.
- **Cost:** restarts zebrad if running; no resync.
- **Repeat safety:** idempotent.
- Runnable in any status.

The action id `config` and its field names are a published API: a dependent
package may raise a task against it with the fields prefilled.

## Tasks

This package creates none.

## Health Checks

| Id               | Name            | What it reports                                  |
| ---------------- | --------------- | ------------------------------------------------ |
| `zebrad`         | Node            | RPC port listening                               |
| `sync`           | Chain Sync      | Synced, or progress (see below)                  |
| `end-of-support` | Release Support | How long this Zebra release has left (see below) |

**`sync`.** Green comes only from zebrad's own `/ready` endpoint, which
requires at least one live peer, zebrad's syncer to report itself near the
tip, an estimated lag of at most 2 blocks, and a tip that last grew within 300
seconds by the local clock. Otherwise the message is chosen as follows:

- zebrad not answering → "Waiting for Zebra to answer" (starting).
- `/ready` says `insufficient peers` → no peers yet, with the current height.
- Height within 2 blocks of `estimatedheight` but not ready → "waiting for
  Zebra to confirm it has reached the tip", with `/ready`'s reason. This is the
  end of a sync, or a server clock that is behind.
- Otherwise → "Syncing: block N of about M (P%)", where M is
  `estimatedheight`.

Zebra's `getblockchaininfo` returns `headers` equal to `blocks` (Zebra has no
headers-first sync), so `headers` is never used. `estimatedheight` is
extrapolated from the tip block's timestamp and is inaccurate early in a sync:
observed at height 0 it read about 3.70 million against a real tip of about
3.64 million.

**`end-of-support`.** Every Zebra release refuses to run on Mainnet past a
fixed height, about 16 days after release. The pinned height is in
`startos/utils.ts`. At the tip, the check reports the days left and turns red
from zebrad's own warning height (4 days before the halt). While syncing, it
reports the approximate halt date instead. Once zebrad reaches the height it
exits at startup with an error containing "Zebra refuses to run", and the Node
check fails. The fix is to update the package, never to restart.

## Backups and Restore

The `main` volume is backed up excluding `state/` (reproducible from the
network, and stale once restored) and `rpc/` (rewritten every start). What
remains is `zebrad.toml`. A restored node resyncs from genesis.

## Limitations and Differences

- **Mainnet only.**
- **No wallet.** Zebra has none; this package adds none.
- **Release lifetime is short.** A Zebra release halts itself about 16 days
  after release; the package must be updated on that cadence.
- **The miner address is transparent only** (`t1…`/`t3…`) in the Settings
  action, although Zebra itself also accepts shielded addresses.
- **`getblocktemplate` requires a miner address** and a synced node. Without
  an address it answers "miner parameters are required for
  get_block_template"; while syncing it answers error -10 "Zebra has not
  synced to the chain tip". Only the block time is mutable in a template
  (`"mutable": ["time"]`); zebrad builds the coinbase itself.
- **No off-server RPC credential.** The cookie is the only credential.

---

## Quick Reference for AI Consumers

```yaml
package_id: zcash
image: zebra # custom Dockerfile, official zebrad release binary
architectures: [x86_64, aarch64]
subcontainers: [zebra]
volumes:
  main: /data
file_models:
  - /data/zebrad.toml
startos_managed_env_vars: []
dependencies: none
interfaces:
  p2p: { type: p2p, port: 8233 }
  rpc: { type: api, port: 8232 } # only when shareRpc is on
actions:
  - config
tasks: []
health_checks:
  - zebrad
  - sync
  - end-of-support
rpc_auth: cookie at /data/rpc/.cookie (volume main, subpath rpc), HTTP Basic, username ignored
```

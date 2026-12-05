import { createHash } from 'node:crypto'

/* ── upstream release ──────────────────────────────────────────────────────
 *
 * Zebra (zebrad), the Zcash Foundation's Rust node. Pinned release, the commit
 * its tag resolves to, and the SHA256 of each release tarball. The Dockerfile
 * verifies the tarball it downloads against the entry for the architecture it
 * is building and fails if they disagree. These move together or not at all.
 *
 * How each hash was established for 7.2.0:
 *   - downloaded the tarball and recomputed its SHA256;
 *   - compared it with the release's SHA256SUMS asset;
 *   - compared it with the digest GitHub reports for the release asset.
 * All three agreed for both architectures.
 *
 * NOT established: the release's Sigstore signature (SHA256SUMS.sigstore.json)
 * has not been verified. It is a keyless signature, so verifying it would
 * prove that SHA256SUMS was produced by the Zcash Foundation's GitHub release
 * workflow; there is no long-lived signing key whose provenance could be
 * pinned the way bitcoin-core-startos pins its signer quorum. The `v7.2.0`
 * tag is an annotated tag created by `zebra-release[bot]`, and GitHub reports
 * it as unverified. These checksums rest on GitHub serving the release over
 * TLS.
 *
 * `zebraCommit` is what the tag resolved to when pinned, recorded so a moved
 * tag is detectable; `zebrad --version` prints its short form.
 */
export const zebraVersion = '7.2.0'
export const zebraCommit = 'd4f8d4cf8c94eab88d6e3dc54c24dbaea8db7d7a'

export const zebraSha256 = {
  x86_64: '83d2787eb4386d74d7685b0b54582aedfe9042ab3afcf885ba5015d634ae6b78',
  aarch64: '1fe7f85ca5a4e8df8257fb9bf4c5fd0fc682b6bdf28873081ae1c8e7e3c9b221',
} as const

/* ── end of support ────────────────────────────────────────────────────────
 *
 * Every Zebra release refuses to run on Mainnet past a fixed height. 7.2.0's
 * is computed in zebrad/src/components/sync/end_of_support.rs from
 * ESTIMATED_RELEASE_HEIGHT (3,629,432) plus EOS_PANIC_AFTER (16) days of
 * 25-second blocks: 3,629,432 + 16 * 86,400 / 25 = 3,684,728. It starts
 * warning EOS_PANIC_AFTER - 4 = 12 days in: 3,670,904. Both agree with the
 * release notes. They change with every release, so they are pinned beside the
 * version and bumped in the same commit.
 */
export const endOfSupportHeight = 3_684_728
export const endOfSupportWarnHeight = 3_670_904

/* The approximate calendar date of `endOfSupportHeight`, from the release
 * notes ("around 17 December 2026"). Shown only while the node is still
 * syncing, when no reliable block count to the halt is available. */
export const endOfSupportDate = '2026-12-17'

/* ── ports ─────────────────────────────────────────────────────────────────
 *
 * Zcash's conventional mainnet ports, so documentation written for Zebra (and
 * for zcashd before it) applies unchanged. P2P 8233 is zebrad's own default
 * (`network.listen_addr = "[::]:8233"` in `zebrad generate`). RPC has NO
 * default in Zebra — it is off until `rpc.listen_addr` is set — and 8232 is
 * the port Zebra's own book uses for Mainnet. The health endpoint is internal
 * only: bound to loopback and never exported.
 */
export const p2pPort = 8233
export const rpcPort = 8232
export const zebraHealthPort = 8080

export const mountpoint = '/data'

/* Paths inside the `main` volume. */
export const configSubpath = 'zebrad.toml'
export const stateSubdir = 'state'

/* ── ids ───────────────────────────────────────────────────────────────────
 *
 * These are an API. A dependent package imports them to find this node's RPC,
 * to read its cookie, and to depend on its health checks. Renaming one breaks
 * that package.
 *
 * This package is a NODE. It binds no stratum port and reserves no mining ids;
 * those belong to whatever package mines against it. See AGENTS.md for the one
 * mining-adjacent setting it does carry (the miner address) and why.
 */
export const mainVolumeId = 'main'
export const mainHostId = 'main'
export const rpcHostId = 'rpc'
export const rpcInterfaceId = 'rpc'
export const p2pInterfaceId = 'p2p'

/* The directory (inside the `main` volume) where zebrad writes its RPC auth
 * cookie, and the cookie's file name. Public API: a dependent mounts this
 * subdirectory read-only and authenticates with the cookie instead of needing
 * a credential issued to it. zebrad writes a fresh random cookie on every
 * start, so a dependent must read it on every call, never cache it. */
export const rpcCookieSubdir = 'rpc'
export const rpcCookieFile = '.cookie'

// Health check ids, also part of the cross-package contract.
export const healthCheckIds = {
  node: 'zebrad',
  sync: 'sync',
  support: 'end-of-support',
} as const

export const imageId = 'zebra'

/* ── addresses ─────────────────────────────────────────────────────────────
 *
 * Validates a Zcash MAINNET transparent address (t1… P2PKH or t3… P2SH) by
 * Base58Check. Used for the miner address before it is written to
 * zebrad.toml, because zebrad refuses to START on a value it cannot parse
 * ("Configuration error: Not a Zcash address for key `mining.miner_address`",
 * observed against 7.2.0) — a typo would otherwise take the node down.
 *
 * zebrad does NOT check the network when it loads the config: it accepted a
 * mainnet t1 address on Regtest. So the network check here is the only one
 * before getblocktemplate.
 *
 * Shielded (Sapling, unified) miner addresses are valid in Zebra but are not
 * accepted here: a unified address cannot be validated without F4Jumble, and
 * an address that passes this check but not zebrad's parser would stop the
 * node. Version bytes are from the Zcash protocol spec §5.6.1.1.
 */
const MAINNET_TRANSPARENT_PREFIXES: readonly (readonly [number, number])[] = [
  [0x1c, 0xb8], // t1… P2PKH
  [0x1c, 0xbd], // t3… P2SH
]

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function base58Decode(s: string): Uint8Array | null {
  let n = 0n
  for (const ch of s) {
    const v = BASE58.indexOf(ch)
    if (v < 0) return null
    n = n * 58n + BigInt(v)
  }
  const bytes: number[] = []
  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn))
    n >>= 8n
  }
  for (const ch of s) {
    if (ch !== '1') break
    bytes.unshift(0)
  }
  return Uint8Array.from(bytes)
}

export function isMainnetTransparentAddress(addr: string): boolean {
  const raw = base58Decode(addr.trim())
  // 2 version bytes + 20-byte hash + 4-byte checksum
  if (!raw || raw.length !== 26) return false
  const payload = raw.subarray(0, 22)
  const check = raw.subarray(22)
  const h1 = createHash('sha256').update(payload).digest()
  const h2 = createHash('sha256').update(h1).digest()
  if (!h2.subarray(0, 4).equals(Buffer.from(check))) return false
  return MAINNET_TRANSPARENT_PREFIXES.some(
    ([a, b]) => payload[0] === a && payload[1] === b,
  )
}

# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

**Start every task at the recipe index** — `../start-technologies/projects/start-sdk/docs/src/recipes.md`
(or <https://docs.start9.com/packaging/recipes.html>). It maps an intent to the constructs, the
reference pages, and a named production package to copy. Find the recipe before you read this
package's neighbours: a package you reach by grepping may be non-conformant, and the recipe
outranks it. **(inherited)**

Keep `README.md` (technical reference for an AI support or administering agent), `instructions.md`
(end-user docs) and `UPDATING.md` in sync with your changes.

Don't record work in the repo: no `TODO.md`, no `NOTES.md`, no `PLAN.md`. What you verified, tried
and decided belongs in the commit message and the PR body; anything outstanding belongs in a GitHub
issue. **(inherited)**

## Where this package came from

The node half of a pair; the miner that depends on it is a separate package. Rules marked
**(inherited)** were paid for in `litecoin-startos`, `dogecoin-startos`, `dogeltc-dashboard-startos`
or `go-quai-startos`. They are here because the same mistake is available in this code, not because
it has been made here. Do not drop one on the grounds that this package has never hit it.

Zebra is not Bitcoin Core. Several Bitcoin-family rules changed shape here; each such rule says so.

## This repo

- **Verify Zebra behaviour against the pinned tag's source or a running `zebrad`, not the Zebra
  book.** **(inherited, from go-quai-startos)** Everything README.md states about RPC auth,
  `getblocktemplate`, `/ready` and config loading was observed against the 7.2.0 binary.
- **Keep `zebraVersion`, `zebraCommit`, `zebraSha256` and the three `endOfSupport*` constants in
  `startos/utils.ts` in lockstep.** **(inherited, extended)** The end-of-support height changes with
  EVERY release; a version bump that leaves it behind makes the Release Support check lie.
  `UPDATING.md` has the derivation.
- **Never imply the release signature was verified.** **(inherited)** The hashes are recomputed and
  checked against `SHA256SUMS` and GitHub's asset digest; the Sigstore bundle is not verified. Zebra
  signs keylessly, so there is no long-lived key whose provenance could be pinned — what a
  verification would prove is the GitHub workflow identity. `utils.ts` says this; keep it true.
- **Install the release binaries; do not build Zebra from source.** **(inherited)** They are what
  the network runs. Zebra publishes x86_64 and aarch64 only, so there is no riscv64 target.
- **Never add `curl --retry` to the tarball download.** **(inherited)** On retry it restarts into
  the same partial file and corrupts it. One attempt, then the checksum decides.
- **Run zebrad in the foreground and do not shorten `sigtermTimeout`.** **(inherited; the
  `-daemon` rule)** zebrad has no daemonize flag; StartOS supervises it directly. It flushes RocksDB
  on shutdown.
- **Never report sync progress from `verificationprogress`.** **(inherited)** In Zebra it is just
  `blocks / estimatedheight`, so it adds nothing.
- **Never use `headers` in the sync check. (changed shape)** The inherited rule compares `blocks`
  with `headers` and separates the phases by how fast `headers` grows. Zebra has no headers-first
  sync: its `getblockchaininfo` returns `headers: tip_height`, so `blocks >= headers` is ALWAYS true
  and the Bitcoin-family check would report synced from the first second. Green comes from zebrad's
  `/ready` endpoint, checked first; `blocks` against `estimatedheight` only picks the message.
- **Give "at the estimate but not ready" its own branch.** **(inherited, changed shape)** The start
  and end of a sync are still not distinguishable by comparing two numbers: Zebra clamps
  `estimatedheight` to the tip when the tip's timestamp is ahead of the local clock, so a server
  with a slow clock looks exactly like a node at the tip.
- **Never count release days from `estimatedheight` while syncing.** At height 0 on Mainnet it read
  ~3.70M against a real tip of ~3.64M — past the warning height. The Release Support check counts
  days only once `/ready` is green, and shows the pinned date before that.
- **No password is stored anywhere.** **(inherited)** The only credential is the cookie zebrad
  writes itself, new on every start. Do not add `rpc.rpc_user`/`rpc_password` or a StartOS
  `proxy.auth` gate: Zebra's static credential is one shared password in plaintext, and the gate
  needs plaintext too. Per-consumer credentials would need an auth proxy that checks salted hashes;
  that is a GitHub issue, not a config line.
- **The cookie's username is ignored by zebrad.** Any username with the right secret authenticates.
  Do not build anything that relies on the username.
- **This package is a NODE. (changed shape)** **(inherited)** No stratum port, no mining ids, no
  mining imagery. The one exception is `mining.miner_address`: Zebra builds the coinbase itself and
  `getblocktemplate` refuses without it, so the address has to live in the node's config. It is an
  optional field in Settings, set by the operator — usually prompted by the mining package's task.
  Do not add a wallet or any "pay the node's own wallet" mode: there is no wallet.
- **Validate the miner address before writing it.** zebrad refuses to START on a value it cannot
  parse, and accepts a mainnet address on Regtest — it does not check the network. The schema also
  drops an invalid value, so a hand edit cannot take the node down. Shielded addresses are left out
  on purpose: a unified address cannot be checked without F4Jumble, and passing one zebrad then
  rejects would stop the node.
- **Every path zebrad writes must be on the volume.** Zebra's `network.cache_dir = true` means
  `~/.cache/zebra`, which is outside `/data` in the container, so the peer cache was lost on every
  restart until it was pinned to `/data/state`. When a Zebra bump adds a directory setting, check
  `zebrad generate` for its default and pin it if it points at `~`.
- **Clear fields with `update`, not `merge`.** `merge` skips undefined values, so clearing the miner
  address with it would silently keep paying the old one.
- **The ids, ports and paths exported from `startos/utils.ts`, the health check ids, and the
  `config` action with its field names are a PUBLISHED API.** **(inherited)** The mining package
  imports them. Renaming any of them breaks it.
- **RPC sharing is a separate opt-in, and dependents must handle it being off.** **(inherited, from
  dogeltc-dashboard-startos)** With Share RPC off, zebrad listens on loopback only and no interface
  is bound: the node is running, synced and unreachable.
- **`getDefaultString` charsets are COMMA-SEPARATED ranges (`'a-z,A-Z,0-9'`).** **(inherited)**
  Nothing here generates a string today. If something does, call the generator once in a scratch
  script first: the wrong form typechecks and fails at INSTALL with an error naming neither field nor
  file.
- **`assets/` must contain at least one file.** **(inherited)** It holds `.gitkeep`. Deleting it
  fails the build with `No rule to make target 'assets'`.
- **`icon.svg` is a flat mark that carries its own contrast.** **(inherited)** Zcash's mark from
  Simple Icons (CC0) in its brand gold `#F3B724`, over a white disc a hair smaller than the coin so
  the cut-out Z reads white on StartOS's dark UI without a fringe at the rim. No mining imagery.
- **`startos/i18n/dictionaries/default.ts` is generated: `npm run i18n`.** **(inherited)** Ids are
  STABLE and only ever appended; never renumber. Run `npm run i18n:check` after any i18n change — it
  checks every language is complete and every `${placeholder}` matches the English key.
- **There is no entrypoint script.** zebrad reads `zebrad.toml` from the volume directly, so there
  is no config to generate and no "first write" to guard. If one is ever added, test it under POSIX
  `sh`, keep it ShellCheck-clean, and run every check that can fail a start before the first write.
  **(inherited)**

## Building: four things that fail a fresh repo (inherited)

1. **`package-lock.json` must be committed.** CI runs `npm ci`, which hard-fails without one.
2. **`assets/` must contain at least one file.** See above.
3. **The `DEV_KEY` secret must be byte-exact.** Set it from the file with input redirection
   (`gh secret set DEV_KEY --repo <repo> < key.pem`), never through a Windows clipboard, editor or
   PowerShell pipe, which can produce UTF-16 or CRLF.
4. **Workflows must name the branch the repo uses.** This repo uses `main`.

CI validates what no local check does: `npm run check`, the SDK lint and the bundle can all pass
while the Docker build or `start-cli s9pk pack` fails. `make` locally also needs Docker usable by
your user and the `docker buildx` plugin.

# Updating

## What "upstream" means here

Zebra (`zebrad`), from <https://github.com/ZcashFoundation/zebra>. This
package does **not** build it: it installs the official
`zebrad-<version>-<arch>-unknown-linux-gnu.tar.gz` release tarballs for
`x86_64` and `aarch64`, verified against pinned checksums.

**Cadence is set by Zebra, not by this package.** Every Zebra release refuses
to run on Mainnet past an end-of-support height, currently about 16 days after
release. A package that is not bumped by then is a node that has stopped. Bump
on every Zebra release; do not batch them.

## Determining the upstream version

```sh
gh release view -R ZcashFoundation/zebra --json tagName,publishedAt,isPrerelease
```

Use the newest release that is not a prerelease (`vX.Y.Z`, no `-beta`/`-rc`).
The release notes state its end-of-support date and height, and list
breaking changes — read the config-related ones against
`startos/fileModels/zebrad.toml.ts`.

## Where the pin lives

All in `startos/utils.ts`, and they move together:

```ts
export const zebraVersion = '7.2.0'
export const zebraCommit = 'd4f8d4cf…'
export const zebraSha256 = { x86_64: '83d2787e…', aarch64: '1fe7f85c…' }
export const endOfSupportHeight = 3_684_728
export const endOfSupportWarnHeight = 3_670_904
export const endOfSupportDate = '2026-12-17'
```

`startos/manifest/index.ts` passes the version and both hashes to the
Dockerfile, which selects by `TARGETPLATFORM`, fails if no hash is pinned for
the platform, and fails if the download does not match.

## Applying the bump

1. **Version and commit.** `zebraVersion` without the leading `v`.
   `zebraCommit` is what the annotated tag points at:
   ```sh
   sha=$(gh api repos/ZcashFoundation/zebra/git/ref/tags/vX.Y.Z --jq .object.sha)
   gh api repos/ZcashFoundation/zebra/git/tags/$sha --jq .object.sha
   ```
2. **Checksums.** For each architecture, download the tarball and recompute
   its SHA256, then confirm it matches BOTH the release's `SHA256SUMS` asset
   and the digest GitHub reports for the asset
   (`gh api repos/ZcashFoundation/zebra/releases/tags/vX.Y.Z --jq '.assets[] | "\(.name) \(.digest)"'`).
   Never take a hash from a mirror or aggregator. These three agreeing proves
   the transfer, not authenticity: the release's Sigstore bundle
   (`SHA256SUMS.sigstore.json`) is NOT verified by this package. If you verify
   it, say so in `utils.ts`; if you do not, leave the "NOT established" note
   as it is.
3. **End-of-support heights.** In the pinned source,
   `zebrad/src/components/sync/end_of_support.rs` gives
   `ESTIMATED_RELEASE_HEIGHT` and `EOS_PANIC_AFTER` (days). Then
   `endOfSupportHeight = ESTIMATED_RELEASE_HEIGHT + EOS_PANIC_AFTER * 86400 / 25`
   and `endOfSupportWarnHeight` uses `EOS_WARN_AFTER` the same way. Check both
   against the height in the release notes, and set `endOfSupportDate` from
   the date the notes give. If Zebra changes the formula or the 25-second
   block target, re-derive rather than reuse it.
4. **Release notes** in `startos/versions/current.ts`: name the version and
   its end-of-support date.

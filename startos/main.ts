import { zebradToml } from './fileModels/zebrad.toml'
import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  configSubpath,
  endOfSupportDate,
  endOfSupportHeight,
  endOfSupportWarnHeight,
  healthCheckIds,
  imageId,
  mainVolumeId,
  mountpoint,
  rpcCookieFile,
  rpcCookieSubdir,
  rpcPort,
  zebraHealthPort,
} from './utils'

/* Zebra's mainnet block target since NU7 (POST_NU7_POW_TARGET_SPACING in
 * zebra-chain/src/parameters/network_upgrade.rs at the pinned tag). Used only
 * to turn a block count into an approximate duration for messages. */
const BLOCK_SECONDS = 25

/* The two fields of Zebra 7.2.0's getblockchaininfo this package reads.
 *
 * NOTE what is NOT here: `headers`. Zebra has no headers-first sync, and its
 * getblockchaininfo returns `headers: tip_height` — always equal to `blocks`
 * (zebra-rpc/src/methods.rs). There is no `initialblockdownload` either.
 * `estimatedheight` is Zebra's estimate of the network tip, extrapolated from
 * the timestamp of this node's own tip block; it is clamped to `blocks` when
 * that timestamp is in the future or the estimate falls below the tip. */
type ChainInfo = {
  blocks: number
  estimatedheight: number
}

/* Runs inside the zebrad container, which ships curl for this purpose. The
 * cookie is read fresh on every probe: zebrad writes a new one each start. A
 * fixed script, no interpolated input. */
const RPC_SCRIPT = `curl -s --max-time 10 -u "$(cat '${mountpoint}/${rpcCookieSubdir}/${rpcCookieFile}')" -H 'content-type: application/json' --data-binary '{"jsonrpc":"2.0","id":0,"method":"getblockchaininfo","params":[]}' http://127.0.0.1:${rpcPort}/`

/* zebrad's own readiness endpoint. Prints the body, a newline, then the HTTP
 * status. See readReady for what each body means. */
const READY_SCRIPT = `curl -s --max-time 5 -w '\\n%{http_code}' http://127.0.0.1:${zebraHealthPort}/ready`

export const main = sdk.setupMain(async ({ effects }) => {
  console.info(i18n('Starting Zebra'))

  // Restart zebrad whenever an action changes its config.
  await zebradToml.read().const(effects)

  const sub = await sdk.SubContainer.of(
    effects,
    { imageId },
    sdk.Mounts.of().mountVolume({
      volumeId: mainVolumeId,
      subpath: null,
      mountpoint,
      readonly: false,
    }),
    imageId,
  )

  const readChainInfo = async (): Promise<ChainInfo | null> => {
    try {
      const res = await sub.exec(['sh', '-c', RPC_SCRIPT], { timeout: 20_000 })
      if (res.exitCode !== 0) return null
      const body = JSON.parse(String(res.stdout ?? ''))
      const r = body?.result
      if (
        typeof r?.blocks !== 'number' ||
        typeof r?.estimatedheight !== 'number'
      )
        return null
      return { blocks: r.blocks, estimatedheight: r.estimatedheight }
    } catch {
      return null
    }
  }

  /* Zebra's /ready answers 200 "ok" only when ALL of these hold
   * (zebrad/src/components/health.rs at the pinned tag): at least one live
   * peer; the syncer reports itself close to the tip; the estimated lag is at
   * most 2 blocks; and the tip last grew within 300 s, measured on the LOCAL
   * clock since the last commit, not from block timestamps. Otherwise it is a
   * 503 whose body names the first condition that failed: "insufficient
   * peers", "syncing", "no tip", "tip_age=<n>s" or "lag=<n> blocks".
   *
   * This is the authoritative green signal — the role initialblockdownload
   * plays in the Bitcoin-family packages. Everything else in the sync check
   * only chooses a message. */
  const readReady = async (): Promise<{
    ok: boolean
    reason: string
  } | null> => {
    try {
      const res = await sub.exec(['sh', '-c', READY_SCRIPT], {
        timeout: 10_000,
      })
      const out = String(res.stdout ?? '').trimEnd()
      const nl = out.lastIndexOf('\n')
      const code = out.slice(nl + 1)
      const reason = out.slice(0, nl).trim()
      if (code === '200') return { ok: true, reason }
      if (code === '503') return { ok: false, reason }
      return null
    } catch {
      return null
    }
  }

  return sdk.Daemons.of(effects)
    .addDaemon(healthCheckIds.node, {
      subcontainer: sub,
      exec: {
        // Foreground, supervised by StartOS. zebrad has no daemonize flag.
        command: ['zebrad', '-c', `${mountpoint}/${configSubpath}`, 'start'],
        /* zebrad flushes its RocksDB state on shutdown. Cutting that short
         * risks a database it has to repair or a resync, so allow well past
         * the worst case rather than the default. */
        sigtermTimeout: 600_000,
      },
      ready: {
        display: i18n('Node'),
        // Opening a large state database takes a while before RPC binds.
        gracePeriod: 120_000,
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, rpcPort, {
            successMessage: i18n('Zebra is running'),
            errorMessage: i18n('Zebra is starting'),
          }),
      },
      requires: [],
    })
    .addHealthCheck(healthCheckIds.sync, {
      ready: {
        display: i18n('Chain Sync'),
        trigger: sdk.trigger.statusTrigger(30_000, {
          starting: 10_000,
          failure: 15_000,
        }),
        fn: async () => {
          const [info, ready] = await Promise.all([
            readChainInfo(),
            readReady(),
          ])

          if (!info || !ready) {
            return {
              result: 'starting' as const,
              message: i18n('Waiting for Zebra to answer'),
            }
          }

          const { blocks, estimatedheight } = info

          // The authoritative signal, checked FIRST. Everything below must
          // still be correct while it reads false.
          if (ready.ok) {
            return {
              result: 'success' as const,
              message: i18n('Synced at block ${height}', {
                height: String(blocks),
              }),
            }
          }

          if (ready.reason === 'insufficient peers') {
            return {
              result: 'loading' as const,
              message: i18n(
                'No peers connected yet. At block ${height}; syncing resumes once peers are found',
                { height: String(blocks) },
              ),
            }
          }

          /* At or within two blocks of the estimate, yet zebrad has not
           * declared itself ready.
           *
           * Its own branch, never folded into "syncing": blocks reaching the
           * estimate is exactly what the END of a sync looks like, and it is
           * also what a node whose clock is behind looks like, because Zebra
           * clamps the estimate to the tip when the tip's timestamp is in the
           * future. A percentage here would read 100% while the service sat
           * yellow. Say plainly what is being waited on instead. */
          if (blocks + 2 >= estimatedheight) {
            return {
              result: 'loading' as const,
              message: i18n(
                'At block ${height}, waiting for Zebra to confirm it has reached the tip (${reason})',
                { height: String(blocks), reason: ready.reason },
              ),
            }
          }

          /* Block height against Zebra's estimated tip. Deliberately NOT
           * verificationprogress: the family rule, and in Zebra it is simply
           * this same ratio, so it adds nothing. The denominator is an
           * estimate, so the message says "about". */
          const pct = ((blocks / estimatedheight) * 100).toFixed(2)
          return {
            result: 'loading' as const,
            message: i18n(
              'Syncing: block ${height} of about ${tip} (${pct}%)',
              {
                height: String(blocks),
                tip: String(estimatedheight),
                pct,
              },
            ),
          }
        },
      },
      requires: [healthCheckIds.node],
    })
    .addHealthCheck(healthCheckIds.support, {
      ready: {
        display: i18n('Release Support'),
        trigger: sdk.trigger.statusTrigger(300_000, { starting: 15_000 }),
        fn: async () => {
          const [info, ready] = await Promise.all([
            readChainInfo(),
            readReady(),
          ])
          if (!info || !ready) {
            return {
              result: 'starting' as const,
              message: i18n('Waiting for Zebra to answer'),
            }
          }

          /* Days are counted ONLY from a node at the tip, against its own
           * height — which is what zebrad itself checks.
           *
           * Not from `estimatedheight`: early in a sync it is badly wrong.
           * Observed against 7.2.0 on Mainnet at height 0, it read 3,704,052
           * when the real tip was roughly 3.64 million — past this release's
           * warning height, so a fresh install would have shown a red "update
           * now, 0 days". And not from `blocks` while syncing either, which
           * would promise years. While syncing, give the approximate date
           * from the release notes instead of a count. */
          if (!ready.ok) {
            if (info.blocks >= endOfSupportWarnHeight) {
              // Catching up, but already past the warning height: true now.
              return {
                result: 'failure' as const,
                message: i18n(
                  'Update this package now: this Zebra release stops at block ${height}, around ${date}',
                  {
                    height: String(endOfSupportHeight),
                    date: endOfSupportDate,
                  },
                ),
              }
            }
            return {
              result: 'success' as const,
              message: i18n(
                'This Zebra release runs until block ${height}, around ${date}',
                { height: String(endOfSupportHeight), date: endOfSupportDate },
              ),
            }
          }

          const left = endOfSupportHeight - info.blocks
          const days = String(
            Math.max(0, Math.floor((left * BLOCK_SECONDS) / 86_400)),
          )

          if (info.blocks >= endOfSupportWarnHeight) {
            return {
              result: 'failure' as const,
              message: i18n(
                'Update this package now: this Zebra release stops at block ${height}, about ${days} days away',
                { height: String(endOfSupportHeight), days },
              ),
            }
          }

          return {
            result: 'success' as const,
            message: i18n(
              'This Zebra release runs until block ${height}, about ${days} days away',
              { height: String(endOfSupportHeight), days },
            ),
          }
        },
      },
      requires: [healthCheckIds.node],
    })
})

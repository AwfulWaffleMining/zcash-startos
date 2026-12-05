import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import {
  configSubpath,
  isMainnetTransparentAddress,
  mountpoint,
  p2pPort,
  rpcCookieSubdir,
  rpcPort,
  stateSubdir,
  zebraHealthPort,
} from '../utils'

/**
 * Recipe: "Generate Config Files" — zebrad's own zebrad.toml, modelled
 * directly rather than through a store.json plus environment variables. It
 * lives on the `main` volume and zebrad reads it with `-c`, so an action edits
 * the file zebrad runs from and nothing has to regenerate it.
 *
 * Every table is a `looseObject`, so keys this package does not model — any
 * Zebra setting an operator adds by hand — survive every write.
 *
 * Keys this package OWNS are pinned with `z.literal(...).catch(...)`: a hand
 * edit to one of them is repaired on the next init rather than honoured,
 * because each is load-bearing for something outside zebrad:
 *
 *   network.network       Mainnet only. Testnet/Regtest would need different
 *                         ports and a different address check.
 *   network.listen_addr   The P2P port the `p2p` interface binds.
 *   network.cache_dir     The peer cache. Zebra's default (`true`) means
 *                         `~/.cache/zebra`, which is OUTSIDE the volume in
 *                         this container. Set to the state directory, which is
 *                         where upstream's default layout puts it, so the
 *                         peers file lands at `state/network/mainnet.peers`
 *                         and the backup exclusion covers it.
 *   state.cache_dir       Inside the volume, under a subdirectory the backup
 *                         excludes by name.
 *   rpc.cookie_dir        A published path: dependents mount it read-only.
 *   rpc.enable_cookie_auth  The only RPC credential this package uses. Off
 *                         would leave the RPC open to every service on the
 *                         server once shared.
 *   health.listen_addr    zebrad's /ready endpoint, read by the sync check.
 *                         Loopback only, never exported.
 *
 * `rpc.listen_addr` is one of exactly two values, chosen by the "Share RPC"
 * setting: loopback when not shared, all interfaces when shared. RPC has no
 * default in Zebra — without this key the RPC server does not start at all,
 * and the sync check would have nothing to ask.
 */

export const rpcLoopback = `127.0.0.1:${rpcPort}`
export const rpcAllInterfaces = `[::]:${rpcPort}`

/** A table that falls back to its own defaults when missing or unparseable. */
function table<T extends z.ZodRawShape>(fields: T) {
  const schema = z.looseObject(fields)
  return schema.catch(() => schema.parse({}))
}

export const shape = z.looseObject({
  network: table({
    network: z.literal('Mainnet').catch('Mainnet'),
    listen_addr: z.literal(`[::]:${p2pPort}`).catch(`[::]:${p2pPort}`),
    cache_dir: z
      .literal(`${mountpoint}/${stateSubdir}`)
      .catch(`${mountpoint}/${stateSubdir}`),
  }),
  state: table({
    cache_dir: z
      .literal(`${mountpoint}/${stateSubdir}`)
      .catch(`${mountpoint}/${stateSubdir}`),
  }),
  rpc: table({
    listen_addr: z.enum([rpcLoopback, rpcAllInterfaces]).catch(rpcLoopback),
    cookie_dir: z
      .literal(`${mountpoint}/${rpcCookieSubdir}`)
      .catch(`${mountpoint}/${rpcCookieSubdir}`),
    enable_cookie_auth: z.literal(true).catch(true),
  }),
  health: table({
    listen_addr: z
      .literal(`127.0.0.1:${zebraHealthPort}`)
      .catch(`127.0.0.1:${zebraHealthPort}`),
  }),
  /* The address getblocktemplate pays the block reward to. Unset by default,
   * in which case getblocktemplate answers "miner parameters are required"
   * and nothing else changes. An invalid value would stop zebrad from
   * starting, so anything that is not a valid mainnet transparent address is
   * dropped here rather than written back. */
  mining: table({
    miner_address: z
      .string()
      .refine(isMainnetTransparentAddress)
      .optional()
      .catch(undefined),
  }),
})

export const zebradToml = FileHelper.toml(
  { base: sdk.volumes.main, subpath: configSubpath },
  shape,
)

import { rpcAllInterfaces, zebradToml } from './fileModels/zebrad.toml'
import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  mainHostId,
  p2pInterfaceId,
  p2pPort,
  rpcHostId,
  rpcInterfaceId,
  rpcPort,
} from './utils'

/**
 * Recipe: "Expose Multiple Interfaces".
 *
 *   p2p  Always bound. This is what makes the node a participant rather than a
 *        spectator: outbound peering works without it, but nobody can sync
 *        from this node unless inbound connections land.
 *
 *   rpc  Bound and exported ONLY when "Share RPC" is on, which is also what
 *        moves zebrad's RPC listener off loopback (rpc.listen_addr in
 *        zebrad.toml). With it off, zebrad listens on 127.0.0.1 and nothing
 *        here is bound, so no other service on the server can reach it — the
 *        state a dependent sees as "running, synced, and unreachable".
 *
 * The RPC always requires zebrad's cookie. The only clients that can present
 * it are packages on this server that mount this package's `rpc` directory;
 * there is no credential to hand an off-server client.
 */
export const setInterfaces = sdk.setupInterfaces(async ({ effects }) => {
  const receipts = []

  // Inbound Zcash peers. Same external port as internal so the address this
  // node advertises to the network is the one that actually works.
  const p2pHost = sdk.MultiHost.of(effects, mainHostId)
  const p2pOrigin = await p2pHost.bindPort(p2pPort, {
    protocol: null,
    addSsl: null,
    preferredExternalPort: p2pPort,
    secure: { ssl: false },
  })
  const p2p = sdk.createInterface(effects, {
    name: i18n('Peer'),
    id: p2pInterfaceId,
    description: i18n(
      'Accepts inbound connections from other Zcash nodes. Leave this reachable to help others sync.',
    ),
    type: 'p2p',
    masked: false,
    schemeOverride: { ssl: null, noSsl: null },
    username: null,
    path: '',
    query: {},
  })
  receipts.push(await p2pOrigin.export([p2p]))

  const shared =
    (await zebradToml.read((c) => c.rpc.listen_addr).const(effects)) ===
    rpcAllInterfaces

  if (shared) {
    const rpcHost = sdk.MultiHost.of(effects, rpcHostId)
    const rpcOrigin = await rpcHost.bindPort(rpcPort, { protocol: 'http' })
    const rpc = sdk.createInterface(effects, {
      name: i18n('JSON-RPC'),
      id: rpcInterfaceId,
      description: i18n(
        "Zebra's JSON-RPC, for other packages on this server that need a trusted Zcash node. Every request must carry Zebra's auth cookie, which only packages on this server can read.",
      ),
      type: 'api',
      masked: false,
      schemeOverride: null,
      username: null,
      path: '',
      query: {},
    })
    receipts.push(await rpcOrigin.export([rpc]))
  }

  return receipts
})

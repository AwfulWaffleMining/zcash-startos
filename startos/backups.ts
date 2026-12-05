import { sdk } from './sdk'
import { mainVolumeId, rpcCookieSubdir, stateSubdir } from './utils'

/**
 * Recipe: "Back Up and Restore Data".
 *
 * What is kept is zebrad.toml — the operator's settings. The chain state is
 * excluded: it is around 300 GB, it is byte-for-byte reproducible from the
 * network, and a restored copy would be stale anyway. The RPC cookie is
 * excluded because zebrad writes a new one on every start; a restored one is
 * already wrong.
 *
 * There is no wallet to protect. Zebra holds no keys.
 */
export const { createBackup, restoreInit } = sdk.setupBackups(async () =>
  sdk.Backups.ofVolumes(mainVolumeId).setOptions({
    exclude: [`${stateSubdir}/`, `${rpcCookieSubdir}/`],
  }),
)

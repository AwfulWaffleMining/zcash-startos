import { zebradToml } from '../fileModels/zebrad.toml'
import { sdk } from '../sdk'

/**
 * Writes zebrad.toml on install, and repairs it on every init: `merge` fills
 * any key the schema has a default for and resets the keys this package owns
 * (see fileModels/zebrad.toml.ts) without touching anything an operator added.
 *
 * Deliberately generates NO credential. zebrad writes its own random RPC
 * cookie on every start; that is the only credential this package uses.
 */
export const seedFiles = sdk.setupOnInit(async (effects) => {
  await zebradToml.merge(effects, {})
})

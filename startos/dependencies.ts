import { sdk } from './sdk'

/**
 * No dependencies: a Zcash node needs nothing else on the server.
 *
 * The relationship runs the other way: other packages depend on THIS one,
 * which is why the ids in startos/utils.ts are treated as an API.
 */
export const dependencies = sdk.Dependencies.of()

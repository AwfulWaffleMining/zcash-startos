import {
  rpcAllInterfaces,
  rpcLoopback,
  zebradToml,
} from '../fileModels/zebrad.toml'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { isMainnetTransparentAddress } from '../utils'

const { InputSpec, Value } = sdk

/* The action id 'config' and these field names are a PUBLISHED API: a
 * dependent package raises a task against this action (sdk.action.createTask)
 * to ask the operator to turn on RPC sharing or set the miner address, with
 * those fields prefilled. Renaming either breaks that package. */
export const inputSpec = InputSpec.of({
  shareRpc: Value.toggle({
    name: i18n('Share RPC with other packages'),
    description: i18n(
      "Let other packages on this server call this node's RPC. Every request still needs Zebra's auth cookie, which only packages on this server can read. Leave this off unless something needs it.",
    ),
    default: false,
  }),
  minerAddress: Value.text({
    name: i18n('Miner address'),
    description: i18n(
      'The Zcash transparent address (t1… or t3…) that block templates from this node pay the block reward to. Only used if a mining package asks this node for block templates; leave it empty otherwise. This node holds no keys, so it cannot check that you control the address.',
    ),
    required: false,
    default: null,
    placeholder: 't1…',
    masked: false,
    minLength: null,
    maxLength: 40,
    patterns: [
      {
        regex: '^t[13][1-9A-HJ-NP-Za-km-z]{33}$',
        description: i18n(
          'A mainnet transparent address: t1 or t3 followed by 33 characters',
        ),
      },
    ],
    inputmode: 'text',
    generate: null,
    warning: null,
    immutable: false,
  }),
})

export const config = sdk.Action.withInput(
  'config',

  async ({ effects }) => ({
    name: i18n('Settings'),
    description: i18n('RPC sharing and the miner address'),
    warning: i18n('Saving restarts the node if it is running.'),
    // Must stay 'any': a dependent's task asks the operator to run this, and
    // it has to be runnable whether or not the node is up.
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  }),

  inputSpec,

  async ({ effects }) => {
    const c = await zebradToml.read().once()
    return {
      shareRpc: c?.rpc.listen_addr === rpcAllInterfaces,
      minerAddress: c?.mining.miner_address ?? null,
    }
  },

  async ({ effects, input }) => {
    const minerAddress = input.minerAddress?.trim() || undefined

    /* The pattern above only checks the shape. Check the checksum and the
     * network here, where the operator is looking at the form: zebrad refuses
     * to start on an address it cannot parse, and it does not check that the
     * address is for Mainnet at all. */
    if (minerAddress && !isMainnetTransparentAddress(minerAddress)) {
      throw new Error(
        'That is not a valid Zcash mainnet transparent address. Check for a typo: the checksum does not match, or it is a testnet address.',
      )
    }

    await zebradToml.merge(effects, {
      rpc: { listen_addr: input.shareRpc ? rpcAllInterfaces : rpcLoopback },
    })

    /* Not merge: a merge leaves a key alone when the new value is undefined,
     * so clearing the address would silently keep the old one — and keep
     * paying it. Replace the field explicitly, keeping any other [mining] keys
     * an operator added by hand. */
    await zebradToml.update(effects, (c) =>
      c === null
        ? null
        : { ...c, mining: { ...c.mining, miner_address: minerAddress } },
    )
  },
)

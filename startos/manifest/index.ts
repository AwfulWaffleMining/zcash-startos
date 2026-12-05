import { setupManifest } from '@start9labs/start-sdk'
import { imageId, mainVolumeId, zebraSha256, zebraVersion } from '../utils'
import { long, short } from './i18n'

export const manifest = setupManifest({
  id: 'zcash',
  title: 'Zcash',
  // Zebra is dual-licensed; the root LICENSE carries both texts.
  license: 'MIT OR Apache-2.0',
  packageRepo: 'https://github.com/AwfulWaffleMining/zcash-startos',
  upstreamRepo: 'https://github.com/ZcashFoundation/zebra',
  marketingUrl: 'https://zfnd.org/zebra/',
  donationUrl:
    'https://github.com/AwfulWaffleMining/zcash-startos/blob/main/DONATE.md',
  description: { short, long },
  volumes: [mainVolumeId],
  images: {
    [imageId]: {
      source: {
        dockerBuild: {
          buildArgs: {
            ZEBRA_VERSION: zebraVersion,
            // One checksum per architecture. The Dockerfile selects by
            // TARGETPLATFORM and fails if the matching one is empty, so a new
            // arch cannot be enabled here without pinning its hash first.
            ZEBRA_SHA256_X86_64: zebraSha256.x86_64,
            ZEBRA_SHA256_AARCH64: zebraSha256.aarch64,
          },
        },
      },
      // Zebra publishes release binaries for these two only. There is no
      // riscv64 build to install, and this package does not build from source.
      arch: ['x86_64', 'aarch64'],
    },
  },
  hardwareRequirements: {
    // Zebra's own minimum (book/src/user/requirements.md at the pinned tag):
    // 2 cores, 4 GB RAM, 300 GB disk. It recommends 16 GB RAM. Disk is
    // surfaced by StartOS separately.
    ram: 4096,
  },
})

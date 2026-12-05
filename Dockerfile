# Zebra (zebrad) for StartOS, from the pinned upstream release tarball.
#
# Not built from source. The Zcash Foundation publishes linux-gnu release
# binaries for x86_64 and aarch64, which are the artifact the network actually
# runs, so this image verifies and installs those rather than producing a
# different one.
#
# Version and checksums are passed from startos/manifest/index.ts, which reads
# them from startos/utils.ts. They move together.
ARG ZEBRA_VERSION=7.2.0
ARG ZEBRA_SHA256_X86_64
ARG ZEBRA_SHA256_AARCH64

FROM debian:trixie-slim AS fetch
ARG ZEBRA_VERSION
ARG ZEBRA_SHA256_X86_64
ARG ZEBRA_SHA256_AARCH64
# Supplied by the builder. Selects which tarball to fetch and which pinned
# checksum to verify it against.
ARG TARGETPLATFORM

RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /dl
# No curl --retry here: on retry it restarts into the same partial file and
# corrupts it. One attempt, then the checksum decides.
#
# Every arch is pinned to its OWN checksum, so a build that somehow fetched the
# wrong tarball for its platform fails on the hash rather than shipping a
# binary that cannot execute.
RUN set -eu; \
    case "${TARGETPLATFORM}" in \
      "linux/amd64") arch="x86_64";  sum="${ZEBRA_SHA256_X86_64}"  ;; \
      "linux/arm64") arch="aarch64"; sum="${ZEBRA_SHA256_AARCH64}" ;; \
      *) echo "unsupported platform: ${TARGETPLATFORM}" >&2; exit 1 ;; \
    esac; \
    [ -n "$sum" ] || { echo "no checksum pinned for ${TARGETPLATFORM}" >&2; exit 1; }; \
    tarball="zebrad-${ZEBRA_VERSION}-${arch}-unknown-linux-gnu.tar.gz"; \
    url="https://github.com/ZcashFoundation/zebra/releases/download/v${ZEBRA_VERSION}/${tarball}"; \
    echo "fetching ${url}"; \
    curl -fsSL -o zebra.tar.gz "$url"; \
    echo "${sum}  zebra.tar.gz" > SHA256; \
    sha256sum -c SHA256; \
    mkdir out; \
    tar -xzf zebra.tar.gz -C out

# Glibc base: the release binary is linux-gnu and links libstdc++, libgcc_s,
# libm and libc (verified with ldd against the 7.2.0 x86_64 release). An
# Alpine base would need a musl shim for no benefit.
#
# trixie, matching the other packages in this family. Zebra ships no riscv64
# binary, so the riscv64 reason litecoin-startos has for trixie does not apply
# here, but an explicit codename is still preferable to a tag that moves.
#
# curl is NOT for zebrad: the sync health check runs it inside this container
# to call the RPC and zebrad's loopback health endpoint.
FROM debian:trixie-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl libstdc++6 \
 && rm -rf /var/lib/apt/lists/*

COPY --from=fetch /dl/out/zebrad /usr/local/bin/zebrad
RUN chmod +x /usr/local/bin/zebrad

# Fail the build rather than ship an image whose binary will not run.
RUN zebrad --version

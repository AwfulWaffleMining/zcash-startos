# Zcash

This is a node only. It has no wallet and holds no keys or funds; to hold
Zcash you need a separate wallet.

## Documentation

- [The Zebra Book](https://zebra.zfnd.org/) — Zebra's user guide and
  configuration reference.

## Getting set up

1. Start the service. Zebra begins downloading and verifying the Zcash chain
   from the beginning. A full sync downloads about 300 GB; how long it takes
   depends mostly on your disk and connection.
2. Watch **Chain Sync**. It shows the block it has reached against an
   estimate of the current tip. The estimate is rough early on, so the
   percentage can move unevenly. It turns green when Zebra itself reports it
   has caught up.

## Using Zcash

### Peer interface

Other Zcash nodes connect to yours on this interface. Leave it reachable to
help the network: outbound syncing works either way, but only reachable nodes
can serve blocks to others.

### JSON-RPC interface

Appears only when **Share RPC with other packages** is on in **Settings**. It
is for other services on this server, such as a mining package, that need a
trusted Zcash node. Every request needs Zebra's authentication cookie, which
only services on this server can read, so the RPC cannot be used from another
computer.

### Settings

- **Share RPC with other packages** — turn on only when another service on
  this server needs this node. Off by default.
- **Miner address** — the transparent Zcash address (starting `t1` or `t3`)
  that block templates from this node pay to. Leave it empty unless you mine
  against this node. The address is checked for typos before saving, but this
  node cannot check that you control it: make sure it is yours.

Saving restarts the node. It does not resync.

### Keeping Zebra updated

Each Zebra release stops working about two weeks after it is published, on
purpose, so that old versions do not linger on the network. **Release
Support** shows when the installed release stops, and turns red a few days
before. Update the package before then.

If it does stop, **Node** fails and the logs say "Zebra refuses to run".
Restarting will not help; update the package.

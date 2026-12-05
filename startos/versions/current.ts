import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '7.2.0:0',
  releaseNotes: {
    en_US:
      'First release: Zebra 7.2.0, a Zcash full node. This Zebra release stops running around 17 December 2026 (block 3,684,728); update the package before then.',
    es_ES:
      'Primera versión: Zebra 7.2.0, un nodo completo de Zcash. Esta versión de Zebra deja de funcionar hacia el 17 de diciembre de 2026 (bloque 3.684.728); actualice el paquete antes.',
    de_DE:
      'Erste Version: Zebra 7.2.0, ein vollständiger Zcash-Knoten. Diese Zebra-Version stellt um den 17. Dezember 2026 (Block 3.684.728) den Betrieb ein; aktualisieren Sie das Paket vorher.',
    pl_PL:
      'Pierwsze wydanie: Zebra 7.2.0, pełny węzeł Zcash. Ta wersja Zebra przestaje działać około 17 grudnia 2026 r. (blok 3 684 728); zaktualizuj pakiet wcześniej.',
    fr_FR:
      'Première version : Zebra 7.2.0, un nœud complet Zcash. Cette version de Zebra cesse de fonctionner vers le 17 décembre 2026 (bloc 3 684 728) ; mettez le paquet à jour avant cette date.',
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})

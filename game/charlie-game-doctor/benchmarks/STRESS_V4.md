# Stress test Charlie Game Doctor V4.2

Date : 2026-08-05T10:24:17.593Z
Version : 4.2.0

Résultat : **5/5 scénarios réussis**

| Scénario | Opérations | Durée | Débit mesuré | Contrôle |
| --- | ---: | ---: | ---: | --- |
| Tempête d’incidents bornée | 5000 | 872.795 ms | 5728.725/s | 150 incidents et 300 breadcrumbs maximum |
| Rafale de récupérations vérifiées | 250 | 60.083 ms | 4160.889/s | 250/250 corrections validées |
| Pression snapshots et confidentialité | 1201 | 12.437 ms | 96570.105/s | Historique borné, secret masqué, checksum valide |
| Gauntlet de régressions différées | 60 | 32.565 ms | 1842.479/s | 20 rechutes détectées, 40 corrections stables |
| Orchestrateur sous tempête concurrente | 120 | 94.318 ms | 1272.297/s | 120/120, pic global 8/8, pic local 2/3, aucun timeout |

Les durées sont des mesures locales synthétiques, pas une garantie pour tous les PC. Les critères de réussite portent sur la correction, les limites mémoire, la confidentialité, l’intégrité et les plafonds de concurrence.

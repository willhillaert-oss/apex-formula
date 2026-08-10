# Diagnostic de la régression de construction V52.16

## Conclusion

Le moteur du jeu n’était pas la cause de l’échec GitHub. La régression provenait
de la chaîne de publication Windows ajoutée après les anciennes versions.

| Élément comparé | Ancienne version fonctionnelle | V52.16 en échec | Correction appliquée |
| --- | --- | --- | --- |
| Certificat | Facultatif et absent | Obligatoire | Facultatif, détecté automatiquement |
| `forceCodeSigning` | Désactivé/absent | `true` en permanence | `false` sans certificat, `true` avec certificat |
| `WIN_CSC_LINK` | Non utilisé | Son absence arrêtait le workflow | Les deux secrets absents activent le mode compatible |
| PowerShell certificat | Aucune étape bloquante | Exception immédiate sans PFX | Retour réussi en mode `unsigned` |
| Vérification Authenticode | Absente | Toujours exécutée | Exécutée uniquement en mode `signed` |
| Publication GitHub | Installateur créé | Jamais atteinte | Release créée dans les deux modes |
| Transparence | Pas de rapport explicite | Promesse de signature impossible | `BUILD-STATUS.txt` indique le mode réel |

## Lien entre les erreurs observées

1. `WINDOWS_PUBLISHER_NAME` était exigé alors qu’aucun certificat ne permettait
   de connaître son nom exact.
2. La détection automatique du nom a supprimé cette première erreur, mais elle
   a révélé l’exigence suivante : `WIN_CSC_LINK`.
3. Sans PFX/P12, le script PowerShell quittait avec le code 1 avant la création
   de l’installateur.
4. `package.json` contenait aussi `forceCodeSigning: true`, ce qui aurait bloqué
   electron-builder même en supprimant seulement l’étape PowerShell.
5. Les tests et le vérificateur imposaient eux-mêmes le mode signé. Ils ont donc
   été adaptés en même temps afin d’éviter le retour de la régression.

## Comportement final

- zéro secret de certificat : build non signé, empreinte, attestation et Release ;
- deux secrets valides : build signé, horodaté, vérifié, attesté et publié ;
- un seul secret : arrêt volontaire avec un message de configuration incomplète ;
- faux nom d’éditeur : refus en mode signé ;
- aucune désactivation de SmartScreen, de l’antivirus ou de la stratégie
  d’exécution Windows.

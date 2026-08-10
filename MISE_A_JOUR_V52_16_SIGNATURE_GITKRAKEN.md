# APEX FORMULA V52.16 — construction GitHub corrigée

La V52.16 utilise désormais un **mode automatique**. Elle reproduit le
comportement des anciennes versions lorsqu’aucun certificat n’est disponible,
sans supprimer la possibilité d’ajouter une vraie signature plus tard.

## Cas actuel : aucun fichier PFX/P12

Tu n’as rien à créer dans **Settings > Secrets and variables > Actions**.
Supprime seulement les secrets incomplets s’ils existent :

- `WIN_CSC_LINK` ;
- `WIN_CSC_KEY_PASSWORD`.

Ils doivent être soit tous les deux absents, soit tous les deux correctement
configurés. Une seule valeur présente est volontairement refusée, car elle
signalerait une configuration endommagée.

Sans ces deux secrets, GitHub :

1. sélectionne le mode `unsigned` ;
2. construit normalement l’installateur, comme avant la V52.16 ;
3. calcule son empreinte SHA-256 ;
4. ajoute une attestation de provenance GitHub ;
5. crée la Release et le canal de mise à jour.

L’installateur fonctionne, mais Windows peut afficher **Éditeur inconnu**. Une
attestation GitHub ou un nom placé dans les métadonnées ne remplace pas une
signature Authenticode reconnue.

## Envoyer la correction avec GitKraken

1. ferme GitKraken si un ancien transfert est encore en cours ;
2. copie tout le contenu du dossier corrigé dans le dossier local du dépôt ;
3. remplace les fichiers lorsqu’une confirmation apparaît ;
4. rouvre le dépôt dans GitKraken ;
5. ouvre **View changes** puis clique sur **Stage all changes** ;
6. utilise le message `Correction build automatique V52.16 sans certificat` ;
7. clique sur **Commit changes**, puis **Push** ;
8. sur GitHub, ouvre **Actions** > **Construire et publier APEX FORMULA** ;
9. lance le workflow avec `0.52.16`.

L’étape **Préparer la signature Windows en mode automatique** doit afficher que
la construction non signée est autorisée. L’étape de vérification Authenticode
sera ignorée, puis la construction, l’attestation et la Release continueront.

## Ajouter une signature reconnue plus tard

Quand un vrai certificat de signature de code sera disponible, ajoute ensemble :

- `WIN_CSC_LINK` : certificat PFX encodé en Base64 ;
- `WIN_CSC_KEY_PASSWORD` : mot de passe du certificat.

Le workflow passera automatiquement en mode `signed`, détectera le nom exact du
certificat, imposera la signature SHA-256 et l’horodatage, puis vérifiera les
deux exécutables avant la Release. La variable `WINDOWS_PUBLISHER_NAME` reste
facultative et ne doit jamais contenir un nom inventé.

## Fichiers de contrôle de la Release

- `SHA256SUMS.txt` : empreinte du téléchargement ;
- `BUILD-PROVENANCE.json` : dépôt, commit et exécution GitHub ;
- `BUILD-STATUS.txt` : indique clairement `SIGNE` ou `NON SIGNE` ;
- `SIGNATURES.txt` : présent uniquement lorsqu’un vrai certificat a été validé.

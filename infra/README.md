# Moddo en direct sur Google Cloud

```
visiteur → Cloud Run (agent/service.py) → PRIM (Île-de-France Mobilités)
                     │                  → Free AI (le modèle)
                     └→ Firestore : plafond de réponses de l'IA par jour
GitHub Actions → Artifact Registry → Cloud Run      (identité fédérée, aucune clé exportée)
```

Terraform crée tout sauf le contenu des clés. Il faut un projet Google Cloud avec la facturation activée.
Les commandes se lancent dans Cloud Shell, où `gcloud` et `terraform` sont déjà connectés.

## Première installation
```
cd infra
terraform init
terraform apply -var project_id=ID -target=google_secret_manager_secret.cles    # les coffres à clés d'abord
read -rs CLE && printf %s "$CLE" | gcloud secrets versions add moddo-prim --data-file=- --project=ID
read -rs CLE && printf %s "$CLE" | gcloud secrets versions add moddo-freeai --data-file=- --project=ID
unset CLE
terraform apply -var project_id=ID
```
`read -rs` attend qu'on colle la clé sans l'afficher ni la garder dans l'historique.

Le workflow `deploy` met ensuite en ligne à chaque changement de l'agent sur `main`, ou à la demande
(« Run workflow »). Les trois valeurs `GCP_*` affichées par Terraform sont à créer comme variables du dépôt
GitHub (Settings, Secrets and variables, Actions, Variables).

L'état Terraform reste dans le dossier `infra/` de Cloud Shell : il ne contient aucune clé, ne pas le publier.

## Coût
- Cloud Run : une instance au plus, endormie sans visiteur. Gratuit jusqu'à 2 millions de requêtes,
  180 000 secondes de processeur et 360 000 Go-secondes de mémoire par mois.
- Artifact Registry (0,5 Go), Secret Manager (6 versions) et Firestore : quotas gratuits.
- Free AI : gratuit. Ses fournisseurs peuvent s'entraîner sur les questions envoyées ; la page le dit.

Sur un compte de facturation payant, aucun réglage ne garantit 0 € : poser un
[plafond de dépenses](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps) sur Cloud Run et une
alerte par mail sur le projet. Le plafond compte au tarif brut et n'agit pas à la seconde.

## Tout retirer
```
terraform destroy -var project_id=ID
```

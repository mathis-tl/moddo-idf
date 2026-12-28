# L'installation de Moddo en direct sur Google Cloud. Mode d'emploi : infra/README.md.
terraform {
  required_version = ">= 1.5"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

resource "google_project_service" "apis" {
  for_each = toset(["run", "artifactregistry", "secretmanager", "firestore", "iam", "iamcredentials", "sts",
  "cloudresourcemanager"])
  service            = "${each.key}.googleapis.com"
  disable_on_destroy = false
}

# --- les images ---------------------------------------------------------------------------------------------

resource "google_artifact_registry_repository" "images" {
  repository_id = "moddo"
  location      = var.region
  format        = "DOCKER"

  # 0,5 Go gratuits : on ne garde que les deux dernières images
  cleanup_policies {
    id     = "garder-les-dernieres"
    action = "KEEP"
    most_recent_versions { keep_count = 2 }
  }
  cleanup_policies {
    id     = "supprimer-le-reste"
    action = "DELETE"
    condition { tag_state = "ANY" }
  }

  depends_on = [google_project_service.apis]
}

# --- les clés -----------------------------------------------------------------------------------------------
# Terraform crée les coffres, jamais leur contenu : les valeurs sont ajoutées à la main et ne passent ni par
# le dépôt ni par l'état Terraform.

resource "google_secret_manager_secret" "cles" {
  for_each  = toset(["moddo-prim", "moddo-freeai"])
  secret_id = each.key
  replication {
    auto {}
  }
  depends_on = [google_project_service.apis]
}

# --- le compteur du plafond quotidien -----------------------------------------------------------------------

resource "google_firestore_database" "compteur" {
  name        = "(default)"
  location_id = var.region
  type        = "FIRESTORE_NATIVE"
  depends_on  = [google_project_service.apis]
}

# --- le service ---------------------------------------------------------------------------------------------

resource "google_service_account" "service" {
  account_id   = "moddo-run"
  display_name = "Moddo en direct"
  depends_on   = [google_project_service.apis]
}

resource "google_project_iam_member" "compteur" {
  project = var.project_id
  role    = "roles/datastore.user"
  member  = google_service_account.service.member
}

resource "google_secret_manager_secret_iam_member" "lecture" {
  for_each  = google_secret_manager_secret.cles
  secret_id = each.value.id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.service.member
}

resource "google_cloud_run_v2_service" "moddo" {
  name                = "moddo"
  location            = var.region
  deletion_protection = false

  template {
    service_account                  = google_service_account.service.email
    timeout                          = "120s"
    max_instance_request_concurrency = 8

    # une seule instance : borne la dépense, et les limites par visiteur sont comptées en mémoire
    scaling {
      min_instance_count = 0
      max_instance_count = 1
    }

    containers {
      # la première fois, une image d'exemple ; ensuite GitHub Actions met la nôtre (voir ignore_changes)
      image = "us-docker.pkg.dev/cloudrun/container/hello"

      resources {
        limits            = { cpu = "1", memory = "512Mi" }
        cpu_idle          = true # facturé seulement pendant les requêtes
        startup_cpu_boost = true
      }

      dynamic "env" {
        for_each = {
          LLM_BASE_URL = "https://www.freeai.com/api/v1"
          LLM_MODEL    = "auto/coding:free"
          COMPTEUR     = "firestore"
          PLAFOND_JOUR = tostring(var.plafond_jour)
        }
        content {
          name  = env.key
          value = env.value
        }
      }

      dynamic "env" {
        for_each = { PRIM_API_KEY = "moddo-prim", LLM_API_KEY = "moddo-freeai" }
        content {
          name = env.key
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.cles[env.value].secret_id
              version = "latest"
            }
          }
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].containers[0].image, client, client_version, scaling]
  }

  depends_on = [google_secret_manager_secret_iam_member.lecture, google_firestore_database.compteur]
}

# page publique
resource "google_cloud_run_v2_service_iam_member" "public" {
  name     = google_cloud_run_v2_service.moddo.name
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# --- la mise en ligne par GitHub Actions, sans clé de compte de service -------------------------------------

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github"
  depends_on                = [google_project_service.apis]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.repository" = "assertion.repository"
  }
  # seul ce dépôt, et seulement sa branche principale
  attribute_condition = "assertion.repository == '${var.github_repository}' && assertion.ref == 'refs/heads/main'"
}

resource "google_service_account" "deploiement" {
  account_id   = "moddo-deploy"
  display_name = "Mise en ligne par GitHub Actions"
  depends_on   = [google_project_service.apis]
}

resource "google_service_account_iam_member" "github" {
  service_account_id = google_service_account.deploiement.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${var.github_repository}"
}

resource "google_artifact_registry_repository_iam_member" "envoi" {
  repository = google_artifact_registry_repository.images.name
  location   = var.region
  role       = "roles/artifactregistry.writer"
  member     = google_service_account.deploiement.member
}

resource "google_cloud_run_v2_service_iam_member" "mise_en_ligne" {
  name     = google_cloud_run_v2_service.moddo.name
  location = var.region
  role     = "roles/run.developer"
  member   = google_service_account.deploiement.member
}

resource "google_service_account_iam_member" "agir_comme_le_service" {
  service_account_id = google_service_account.service.name
  role               = "roles/iam.serviceAccountUser"
  member             = google_service_account.deploiement.member
}

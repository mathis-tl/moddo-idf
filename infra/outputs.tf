output "url" {
  value = google_cloud_run_v2_service.moddo.uri
}

# à reporter dans .github/workflows/deploy.yml
output "GCP_PROJECT_ID" {
  value = var.project_id
}

output "GCP_WIF_PROVIDER" {
  value = google_iam_workload_identity_pool_provider.github.name
}

output "GCP_DEPLOY_SA" {
  value = google_service_account.deploiement.email
}

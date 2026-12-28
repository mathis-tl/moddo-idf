variable "project_id" {
  description = "Identifiant du projet Google Cloud."
  type        = string
}

variable "region" {
  description = "Paris : au tarif le plus bas de Cloud Run."
  type        = string
  default     = "europe-west9"
}

variable "github_repository" {
  description = "Le seul dépôt autorisé à mettre en ligne."
  type        = string
  default     = "mathis-tl/moddo-idfm"
}

variable "plafond_jour" {
  description = "Nombre maximal de réponses de l'IA par jour, tous visiteurs confondus."
  type        = number
  default     = 100
}

#!/bin/sh
# Usage : regenerer_csv.sh <clone de wincelau/ratpstatus> <dossier de travail> <jour AAAAMMJJ>...
# Recalcule le CSV d'un jour avec le code de RATPstatus (AGPL-3.0), sans le copier dans ce projet.
set -eu
src=$(cd "$1" && pwd); work=$2; shift 2
mkdir -p "$work/datas" "$work/out"
cp -r "$src/app" "$src/csvincidents.php" "$src/day.php" "$work/"
for d in json jsonlines disruptions_ids json_userinfos; do [ -e "$work/datas/$d" ] || ln -s "$src/datas/$d" "$work/datas/$d"; done
cd "$work"
for day in "$@"; do php -d date.timezone=Europe/Paris -d memory_limit=1G csvincidents.php "$day" > "out/$day.csv"; done

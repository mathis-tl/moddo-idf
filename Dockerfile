# Le service en direct (agent/service.py). Seuls les fichiers dont il a besoin sont copiés.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY requirements.txt requirements-service.txt ./
RUN pip install --no-cache-dir -r requirements-service.txt

COPY agent/*.py agent/service.html ./agent/
COPY agent/data ./agent/data
COPY reconstruction/causes.py ./reconstruction/

# seul dossier écrit : les habitudes apprises, perdues à chaque redémarrage
RUN useradd --no-create-home moddo && mkdir agent/sortie && chown moddo agent/sortie
USER moddo

WORKDIR /app/agent
# Cloud Run donne le port dans PORT
CMD ["sh", "-c", "exec uvicorn service:app --host 0.0.0.0 --port ${PORT:-8080}"]

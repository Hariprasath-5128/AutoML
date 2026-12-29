# AutoML

An end-to-end AutoML platform covering data ingestion, feature engineering, model training, evaluation, export, and deployment.

## Core Structure

- `backend/` — FastAPI & Celery API service for ingestion, pipelines, experiments, registry, and project export.
- `automl-core/` — Core machine learning library (preprocessing, modeling, evaluation, inference).
- `frontend/ml-canvas/` — Visual pipeline canvas frontend (React + TypeScript).
- `static/ml_canvas/` — Pre-built frontend bundle served by the backend.
- `run_automl.py` / `celery_worker.py` — Application and worker entry points.
- `tests/` — Unit and integration test suites.

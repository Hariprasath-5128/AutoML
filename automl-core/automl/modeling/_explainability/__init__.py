"""Explainability module for AutoML models."""

from .shap_explanation import compute_shap_explanation

__all__ = [
    "compute_shap_explanation",
]

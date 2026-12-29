"""Pipeline orchestration package.

Groups the top-level :class:`AutoMLPipeline` with the concerns split out of it
in F-19:

- ``_pipeline`` — the pipeline orchestrator (fitting, persistence, model card).
- ``seal`` — the semantic reproducibility digest (:func:`artifact_digest`).
- ``diagram`` — Mermaid topology rendering (:func:`build_mermaid_diagram`).

``AutoMLPipeline`` is re-exported here so ``from automl.pipeline import
AutoMLPipeline`` keeps working — that import path is the public contract used
by downstream code and the generated notebook exports.
"""

from ._pipeline import AutoMLPipeline

__all__ = ["AutoMLPipeline"]

"""Core utilities for AutoML."""

from .compute import (
    ComputeBackend,
    LocalComputeBackend,
    compute_backend,
    get_compute_backend,
    set_compute_backend,
)
from .deprecation import deprecated, warn_deprecated
from .model_registry import InMemoryModelRegistry, ModelRegistry, ModelVersion
from .protocols import ApplierProtocol, CalculatorProtocol, PipelineStep
from .schema import SchemaMismatchError, AutoMLSchema, validate_schema
from .serialization import (
    JoblibModelSerializer,
    ModelSerializer,
    get_model_serializer,
    model_serializer,
    set_model_serializer,
)
from .warnings import AutoMLWarning, WarningCategory

__all__ = [
    "ApplierProtocol",
    "CalculatorProtocol",
    "ComputeBackend",
    "InMemoryModelRegistry",
    "JoblibModelSerializer",
    "LocalComputeBackend",
    "ModelRegistry",
    "ModelSerializer",
    "ModelVersion",
    "PipelineStep",
    "SchemaMismatchError",
    "AutoMLSchema",
    "AutoMLWarning",
    "WarningCategory",
    "compute_backend",
    "deprecated",
    "get_compute_backend",
    "get_model_serializer",
    "model_serializer",
    "set_compute_backend",
    "set_model_serializer",
    "validate_schema",
    "warn_deprecated",
]

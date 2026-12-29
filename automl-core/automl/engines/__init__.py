"""Local and distributed dataframe protocols, adapters and engine registry."""

from .pandas_engine import PandasEngine
from .polars_engine import (
    POLARS_NUMERIC_BOOL_DTYPES,
    POLARS_NUMERIC_DTYPES,
    PolarsEngine,
    AutoMLPolarsWrapper,
)
from .protocol import DistributedDataFrame, PandasBackedFrame, PolarsBackedFrame, AutoMLDataFrame
from .registry import BaseEngine, EngineName, EngineRegistry, get_engine
from .spark_engine import DistributedMaterializationError, AutoMLSparkWrapper, SparkEngine

__all__ = [
    "POLARS_NUMERIC_BOOL_DTYPES",
    "POLARS_NUMERIC_DTYPES",
    "BaseEngine",
    "DistributedDataFrame",
    "DistributedMaterializationError",
    "EngineName",
    "EngineRegistry",
    "PandasBackedFrame",
    "PandasEngine",
    "PolarsBackedFrame",
    "PolarsEngine",
    "AutoMLDataFrame",
    "AutoMLPolarsWrapper",
    "AutoMLSparkWrapper",
    "SparkEngine",
    "get_engine",
]

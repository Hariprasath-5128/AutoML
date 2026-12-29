"""Metadata extractor combining PyMFE (when installed) with a deterministic custom extractor."""

from __future__ import annotations

import logging
import math
from typing import Any

import numpy as np
import pandas as pd

from .schemas import DatasetMetaFeatures, TaskType

logger = logging.getLogger(__name__)


def is_pymfe_available() -> bool:
    """Return True when the ``pymfe`` package can be imported."""
    try:
        import pymfe.mfe  # noqa: F401
        return True
    except Exception:
        return False


def _detect_task_type(
    df: pd.DataFrame,
    target_column: str | None,
    explicit_task: TaskType | None,
) -> tuple[TaskType, int | None, float | None]:
    if not target_column or target_column not in df.columns:
        return (explicit_task or "unknown", None, None)

    series = df[target_column].dropna()
    if series.empty:
        return (explicit_task or "unknown", None, None)

    nunique = int(series.nunique())
    is_numeric = pd.api.types.is_numeric_dtype(series) and not pd.api.types.is_bool_dtype(series)

    if explicit_task in ("classification", "regression"):
        task: TaskType = explicit_task
    elif not is_numeric or nunique <= min(20, max(2, int(len(series) * 0.05))):
        task = "classification"
    else:
        task = "regression"

    if task == "classification":
        counts = series.value_counts()
        min_count = int(counts.min()) if len(counts) > 0 else 1
        max_count = int(counts.max()) if len(counts) > 0 else 1
        imbalance = float(max_count / max(min_count, 1))
        return (task, nunique, round(imbalance, 4))

    return (task, None, None)


def _classify_columns(df: pd.DataFrame, target_column: str | None) -> dict[str, list[str]]:
    numeric_cols: list[str] = []
    categorical_cols: list[str] = []
    datetime_cols: list[str] = []
    text_cols: list[str] = []
    boolean_cols: list[str] = []

    for col in df.columns:
        if col == target_column:
            continue
        series = df[col]
        if pd.api.types.is_bool_dtype(series):
            boolean_cols.append(col)
        elif pd.api.types.is_datetime64_any_dtype(series):
            datetime_cols.append(col)
        elif pd.api.types.is_numeric_dtype(series):
            numeric_cols.append(col)
        else:
            non_null = series.dropna().astype(str)
            avg_len = float(non_null.str.len().mean()) if not non_null.empty else 0.0
            nunique = int(non_null.nunique()) if not non_null.empty else 0
            # Heuristic: long free-form strings with high uniqueness are text columns
            if avg_len >= 30.0 and nunique > max(5, int(0.3 * len(non_null))):
                text_cols.append(col)
            else:
                categorical_cols.append(col)

    return {
        "numeric": numeric_cols,
        "categorical": categorical_cols,
        "datetime": datetime_cols,
        "text": text_cols,
        "boolean": boolean_cols,
    }


def _try_extract_pymfe(
    df: pd.DataFrame,
    target_column: str | None,
) -> dict[str, float]:
    """Attempt real PyMFE extraction; return empty dict when PyMFE is unavailable."""
    try:
        from pymfe.mfe import MFE
    except Exception:
        return {}

    try:
        if target_column and target_column in df.columns:
            X = df.drop(columns=[target_column])
            y = df[target_column].to_numpy()
        else:
            X = df
            y = None

        num_df = X.select_dtypes(include=[np.number]).fillna(0.0)
        if num_df.empty or len(num_df) < 4:
            return {}

        groups = ["general", "statistical"]
        if y is not None and len(np.unique(pd.Series(y).dropna())) >= 2:
            groups.append("info-theory")

        mfe = MFE(groups=groups, summary=["mean", "sd"])
        if y is not None:
            mfe.fit(num_df.to_numpy(dtype=float), y)
        else:
            mfe.fit(num_df.to_numpy(dtype=float))
        names, values = mfe.extract(suppress_warnings=True)

        extracted: dict[str, float] = {}
        for name, val in zip(names, values, strict=False):
            if val is not None and isinstance(val, (int, float, np.floating, np.integer)):
                fval = float(val)
                if math.isfinite(fval):
                    extracted[str(name)] = round(fval, 6)
        return extracted
    except Exception as exc:  # pragma: no cover - depends on optional pymfe runtime
        logger.warning("PyMFE extraction failed; continuing with custom extractor: %s", exc)
        return {}


def extract_meta_features(
    df: pd.DataFrame,
    target_column: str | None = None,
    task_type: TaskType | None = None,
    use_pymfe: bool = True,
) -> DatasetMetaFeatures:
    """Extract mixed-type metadata from a DataFrame using PyMFE (if available) + custom metrics."""
    n_rows = int(len(df))
    feature_cols = [c for c in df.columns if c != target_column]
    n_features = len(feature_cols)

    col_groups = _classify_columns(df, target_column)
    numeric_cols = col_groups["numeric"]
    categorical_cols = col_groups["categorical"]
    datetime_cols = col_groups["datetime"]
    text_cols = col_groups["text"]
    boolean_cols = col_groups["boolean"]

    denom_feat = max(n_features, 1)
    numeric_ratio = len(numeric_cols) / denom_feat
    categorical_ratio = len(categorical_cols) / denom_feat

    # Missingness
    if n_rows > 0 and n_features > 0:
        feat_df = df[feature_cols]
        missing_per_col = feat_df.isna().mean()
        missing_ratio = float(missing_per_col.mean())
        max_missing_col_ratio = float(missing_per_col.max())
        duplicate_ratio = float(df.duplicated().mean())
        constant_col_count = int((feat_df.nunique(dropna=True) <= 1).sum())
    else:
        missing_ratio = 0.0
        max_missing_col_ratio = 0.0
        duplicate_ratio = 0.0
        constant_col_count = 0

    # High-cardinality categoricals
    high_cardinality_count = 0
    for col in categorical_cols:
        nunique = int(df[col].nunique(dropna=True))
        if nunique > 20 or (n_rows > 0 and (nunique / n_rows) > 0.3 and nunique > 10):
            high_cardinality_count += 1

    # Skewness, outliers, correlation on numeric features
    skew_vals: list[float] = []
    outlier_counts = 0
    numeric_cells = 0
    for col in numeric_cols:
        s = df[col].dropna().astype(float)
        if len(s) < 4:
            continue
        if s.std(ddof=1) > 0:
            sk = float(s.skew())
            if math.isfinite(sk):
                skew_vals.append(abs(sk))
        q1 = float(s.quantile(0.25))
        q3 = float(s.quantile(0.75))
        iqr = q3 - q1
        if iqr > 0:
            lower = q1 - 1.5 * iqr
            upper = q3 + 1.5 * iqr
            outlier_counts += int(((s < lower) | (s > upper)).sum())
        elif s.nunique() > 2:
            # Degenerate bulk (IQR == 0): compare deviations against mean absolute deviation from median
            median = float(s.median())
            mean_ad = float((s - median).abs().mean())
            if mean_ad > 0:
                outlier_counts += int((((s - median).abs()) > 1.5 * mean_ad).sum())
        numeric_cells += len(s)

    mean_abs_skewness = float(np.mean(skew_vals)) if skew_vals else 0.0
    skewed_ratio = float(sum(1 for v in skew_vals if v >= 1.0) / len(skew_vals)) if skew_vals else 0.0
    outlier_ratio = float(outlier_counts / numeric_cells) if numeric_cells > 0 else 0.0

    mean_abs_correlation = 0.0
    high_corr_pair_count = 0
    if len(numeric_cols) >= 2 and n_rows >= 3:
        corr = df[numeric_cols].corr().abs()
        upper_vals: list[float] = []
        cols_list = list(corr.columns)
        for i in range(len(cols_list)):
            for j in range(i + 1, len(cols_list)):
                val = corr.iloc[i, j]
                if pd.notna(val) and math.isfinite(float(val)):
                    fval = float(val)
                    upper_vals.append(fval)
                    if fval >= 0.85:
                        high_corr_pair_count += 1
        if upper_vals:
            mean_abs_correlation = float(np.mean(upper_vals))

    detected_task, n_classes, class_imbalance = _detect_task_type(df, target_column, task_type)

    pymfe_avail = is_pymfe_available() if use_pymfe else False
    pymfe_features = _try_extract_pymfe(df, target_column) if pymfe_avail else {}
    sources = ["pymfe", "custom"] if pymfe_features else ["custom"]

    return DatasetMetaFeatures(
        n_rows=n_rows,
        n_features=n_features,
        n_rows_log=round(math.log10(max(n_rows, 1)), 4),
        n_features_log=round(math.log10(max(n_features, 1)), 4),
        numeric_count=len(numeric_cols),
        categorical_count=len(categorical_cols),
        datetime_count=len(datetime_cols),
        text_count=len(text_cols),
        boolean_count=len(boolean_cols),
        numeric_ratio=round(numeric_ratio, 4),
        categorical_ratio=round(categorical_ratio, 4),
        missing_ratio=round(min(max(missing_ratio, 0.0), 1.0), 4),
        max_missing_col_ratio=round(min(max(max_missing_col_ratio, 0.0), 1.0), 4),
        duplicate_ratio=round(min(max(duplicate_ratio, 0.0), 1.0), 4),
        constant_col_count=constant_col_count,
        high_cardinality_count=high_cardinality_count,
        mean_abs_skewness=round(mean_abs_skewness, 4),
        skewed_ratio=round(skewed_ratio, 4),
        outlier_ratio=round(min(max(outlier_ratio, 0.0), 1.0), 4),
        mean_abs_correlation=round(min(max(mean_abs_correlation, 0.0), 1.0), 4),
        high_corr_pair_count=high_corr_pair_count,
        class_imbalance_ratio=class_imbalance,
        n_classes=n_classes,
        has_missing=missing_ratio > 0.0,
        has_outliers=outlier_ratio >= 0.02,
        has_high_cardinality=high_cardinality_count > 0,
        has_text_columns=len(text_cols) > 0,
        has_datetime_columns=len(datetime_cols) > 0,
        task_type=detected_task,
        target_column=target_column,
        extractor_sources=sources,
        pymfe_available=pymfe_avail,
        pymfe_features=pymfe_features,
    )


def meta_features_from_dict(raw: dict[str, Any]) -> DatasetMetaFeatures:
    """Build a normalized ``DatasetMetaFeatures`` instance from a partial caller dict."""
    n_rows = int(raw.get("n_rows", 100))
    n_features = int(raw.get("n_features", 10))
    missing_ratio = float(raw.get("missing_ratio", 0.0))
    outlier_ratio = float(raw.get("outlier_ratio", 0.0))
    high_card = int(raw.get("high_cardinality_count", 0))
    numeric_ratio = float(raw.get("numeric_ratio", 0.7))
    categorical_ratio = float(raw.get("categorical_ratio", max(0.0, 1.0 - numeric_ratio)))
    return DatasetMetaFeatures(
        n_rows=n_rows,
        n_features=n_features,
        n_rows_log=round(math.log10(max(n_rows, 1)), 4),
        n_features_log=round(math.log10(max(n_features, 1)), 4),
        numeric_count=int(raw.get("numeric_count", round(n_features * numeric_ratio))),
        categorical_count=int(raw.get("categorical_count", round(n_features * categorical_ratio))),
        datetime_count=int(raw.get("datetime_count", 0)),
        text_count=int(raw.get("text_count", 0)),
        boolean_count=int(raw.get("boolean_count", 0)),
        numeric_ratio=round(min(max(numeric_ratio, 0.0), 1.0), 4),
        categorical_ratio=round(min(max(categorical_ratio, 0.0), 1.0), 4),
        missing_ratio=round(min(max(missing_ratio, 0.0), 1.0), 4),
        max_missing_col_ratio=round(min(max(float(raw.get("max_missing_col_ratio", missing_ratio)), 0.0), 1.0), 4),
        duplicate_ratio=round(min(max(float(raw.get("duplicate_ratio", 0.0)), 0.0), 1.0), 4),
        constant_col_count=int(raw.get("constant_col_count", 0)),
        high_cardinality_count=high_card,
        mean_abs_skewness=round(max(float(raw.get("mean_abs_skewness", 0.0)), 0.0), 4),
        skewed_ratio=round(min(max(float(raw.get("skewed_ratio", 0.0)), 0.0), 1.0), 4),
        outlier_ratio=round(min(max(outlier_ratio, 0.0), 1.0), 4),
        mean_abs_correlation=round(min(max(float(raw.get("mean_abs_correlation", 0.0)), 0.0), 1.0), 4),
        high_corr_pair_count=int(raw.get("high_corr_pair_count", 0)),
        class_imbalance_ratio=float(raw["class_imbalance_ratio"]) if raw.get("class_imbalance_ratio") is not None else None,
        n_classes=int(raw["n_classes"]) if raw.get("n_classes") is not None else None,
        has_missing=bool(raw.get("has_missing", missing_ratio > 0.0)),
        has_outliers=bool(raw.get("has_outliers", outlier_ratio >= 0.02)),
        has_high_cardinality=bool(raw.get("has_high_cardinality", high_card > 0)),
        has_text_columns=bool(raw.get("has_text_columns", int(raw.get("text_count", 0)) > 0)),
        has_datetime_columns=bool(raw.get("has_datetime_columns", int(raw.get("datetime_count", 0)) > 0)),
        task_type=raw.get("task_type", "unknown"),
        target_column=raw.get("target_column"),
        extractor_sources=["provided"],
        pymfe_available=is_pymfe_available(),
    )

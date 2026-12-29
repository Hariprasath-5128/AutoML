"""Deterministic rule-based validator for preprocessing workflow safety and compatibility.

Controls operation ordering, compatibility with dataset/task metadata, and data leakage
safety. Qwen3.5-4B explains these verdicts but must never override them.
"""

from __future__ import annotations

from .schemas import (
    DatasetMetaFeatures,
    PipelineStepSpec,
    ValidationCheck,
    WorkflowValidationResult,
)

# Steps that learn statistics from data and must run strictly inside training folds
_LEAKAGE_SENSITIVE_CATEGORIES = frozenset(
    {"imputation", "encoding", "scaling", "transformation", "outliers", "feature_selection", "resampling", "vectorization"}
)


def validate_workflow(
    steps: list[PipelineStepSpec],
    meta: DatasetMetaFeatures,
) -> WorkflowValidationResult:
    """Validate ordering, compatibility, leakage safety, and dataset applicability."""
    checks: list[ValidationCheck] = []

    split_indices = [i for i, s in enumerate(steps) if s.category == "split"]
    split_idx = split_indices[0] if split_indices else None

    # 1. Leakage check: split must precede all fitted / leakage-sensitive steps
    if split_idx is None:
        has_fitted = any(s.fit_on_train_only or s.category in _LEAKAGE_SENSITIVE_CATEGORIES for s in steps)
        checks.append(
            ValidationCheck(
                rule_id="leakage.split_present",
                category="leakage",
                severity="warning" if has_fitted else "info",
                passed=not has_fitted,
                message=(
                    "No train/test split node present; ensure fitted steps run inside cross-validation folds."
                    if has_fitted
                    else "Workflow has no fitted steps requiring a split guard."
                ),
            )
        )
    else:
        violations = [
            s for i, s in enumerate(steps)
            if i < split_idx and (s.fit_on_train_only or s.category in _LEAKAGE_SENSITIVE_CATEGORIES)
        ]
        if violations:
            for v in violations:
                checks.append(
                    ValidationCheck(
                        rule_id="leakage.fit_before_split",
                        category="leakage",
                        severity="error",
                        passed=False,
                        step_id=v.step_id,
                        message=(
                            f"Potential data leakage: '{v.label}' ({v.category}) runs before Train/Test Split."
                        ),
                    )
                )
        else:
            checks.append(
                ValidationCheck(
                    rule_id="leakage.fit_after_split",
                    category="leakage",
                    severity="info",
                    passed=True,
                    message="All fitted preprocessing steps run after the train/test split.",
                )
            )

    # 2. Ordering check: imputation must precede scaling, outliers, transforms, and feature selection
    impute_indices = [i for i, s in enumerate(steps) if s.category == "imputation"]
    first_impute = impute_indices[0] if impute_indices else None
    post_impute_cats = {"scaling", "outliers", "transformation", "feature_selection"}
    if meta.has_missing and first_impute is not None:
        out_of_order = [
            s for i, s in enumerate(steps) if s.category in post_impute_cats and i < first_impute
        ]
        if out_of_order:
            for s in out_of_order:
                checks.append(
                    ValidationCheck(
                        rule_id="ordering.impute_before_numeric_ops",
                        category="ordering",
                        severity="error",
                        passed=False,
                        step_id=s.step_id,
                        message=(
                            f"Ordering error: '{s.label}' must run after imputation when missing values are present."
                        ),
                    )
                )
        else:
            checks.append(
                ValidationCheck(
                    rule_id="ordering.impute_before_numeric_ops",
                    category="ordering",
                    severity="info",
                    passed=True,
                    message="Imputation executes before scaling, outlier handling, transforms, and feature selection.",
                )
            )

    # 3. Compatibility: resampling is invalid for regression or balanced datasets
    for s in steps:
        if s.category == "resampling":
            if meta.task_type == "regression":
                checks.append(
                    ValidationCheck(
                        rule_id="compat.resampling_regression",
                        category="compatibility",
                        severity="error",
                        passed=False,
                        step_id=s.step_id,
                        message="Resampling (e.g. SMOTE) is incompatible with regression tasks.",
                    )
                )
            elif meta.class_imbalance_ratio is not None and meta.class_imbalance_ratio < 2.0:
                checks.append(
                    ValidationCheck(
                        rule_id="applicability.resampling_balanced",
                        category="applicability",
                        severity="warning",
                        passed=False,
                        step_id=s.step_id,
                        message=(
                            f"Classes are nearly balanced (ratio {meta.class_imbalance_ratio:.2f}); "
                            "oversampling may be unnecessary."
                        ),
                    )
                )
            else:
                checks.append(
                    ValidationCheck(
                        rule_id="compat.resampling_ok",
                        category="compatibility",
                        severity="info",
                        passed=True,
                        step_id=s.step_id,
                        message="Resampling is compatible with imbalanced classification inside training folds.",
                    )
                )

    # 4. Compatibility: encoding requires categorical columns
    if any(s.category == "encoding" for s in steps) and meta.categorical_count == 0:
        checks.append(
            ValidationCheck(
                rule_id="applicability.encoding_no_cats",
                category="applicability",
                severity="warning",
                passed=False,
                message="Dataset has no categorical columns; encoding step is optional/no-op.",
            )
        )

    # 5. Compatibility: TF-IDF / vectorization requires text columns
    if any(s.category == "vectorization" for s in steps) and not meta.has_text_columns:
        checks.append(
            ValidationCheck(
                rule_id="compat.vectorization_no_text",
                category="compatibility",
                severity="error",
                passed=False,
                message="Text vectorization requires at least one detected free-text column.",
            )
        )

    # 6. Applicability: imputation when dataset has zero missing values
    if any(s.category == "imputation" for s in steps) and not meta.has_missing:
        checks.append(
            ValidationCheck(
                rule_id="applicability.impute_clean_data",
                category="applicability",
                severity="warning",
                passed=False,
                message="No missing values detected in current sample; imputation is optional (retained for inference safety).",
            )
        )

    # 7. Applicability: missing imputation when dataset has missing values
    if meta.has_missing and first_impute is None:
        checks.append(
            ValidationCheck(
                rule_id="applicability.missing_needs_imputation",
                category="applicability",
                severity="error",
                passed=False,
                message=(
                    f"Dataset contains {meta.missing_ratio * 100:.1f}% missing values, "
                    "but this workflow has no imputation step."
                ),
            )
        )

    # 8. Applicability: datetime feature extraction without datetime columns
    if any(s.automl_node == "DateTimeFeatures" for s in steps) and not meta.has_datetime_columns:
        checks.append(
            ValidationCheck(
                rule_id="applicability.datetime_absent",
                category="applicability",
                severity="warning",
                passed=False,
                message="No datetime columns detected; datetime extraction step can be skipped.",
            )
        )

    # 9. Applicability: duplicate step IDs check
    seen_ids: set[str] = set()
    dup_ids: list[str] = []
    for s in steps:
        if s.step_id in seen_ids:
            dup_ids.append(s.step_id)
        seen_ids.add(s.step_id)
    if dup_ids:
        checks.append(
            ValidationCheck(
                rule_id="ordering.unique_step_ids",
                category="ordering",
                severity="error",
                passed=False,
                message=f"Duplicate step IDs found in workflow: {', '.join(dup_ids)}.",
            )
        )

    errors_count = sum(1 for c in checks if not c.passed and c.severity == "error")
    warnings_count = sum(1 for c in checks if not c.passed and c.severity == "warning")
    leakage_safe = not any(not c.passed and c.category == "leakage" and c.severity == "error" for c in checks)
    is_valid = errors_count == 0
    status = "failed" if errors_count > 0 else ("warnings" if warnings_count > 0 else "passed")

    return WorkflowValidationResult(
        is_valid=is_valid,
        leakage_safe=leakage_safe,
        status=status,
        checks=checks,
        warnings_count=warnings_count,
        errors_count=errors_count,
    )

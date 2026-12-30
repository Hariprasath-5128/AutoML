"""Permission-gated AI Assist resolver for Pipeline Canvas validation issues.

Inspects a concrete canvas validation issue alongside real dataset column types
(when available) and proposes safe, typed canvas actions that the user must
explicitly approve one by one before anything on the canvas is changed.

Never hallucinates column names: every column name proposed by the LLM is
strictly filtered against the real dataset/available schema.
"""

from __future__ import annotations

import json
import logging
from typing import Any

import httpx
import pandas as pd

from .groq_chat import (
    DEFAULT_GROQ_BASE_URL,
    DEFAULT_GROQ_MODEL,
    get_groq_runtime_config,
)
from .schemas import CanvasAssistRequest, CanvasAssistResponse, CanvasFixAction

logger = logging.getLogger(__name__)

_SYSTEM_PROMPT = (
    "You are AutoML's Canvas Repair Assistant. Given a single canvas validation issue, "
    "the real column schema, and a list of safe deterministic repair actions (`candidate_actions`), "
    "improve the human-readable `summary` and each action's `title`, `question`, and `reason` so the "
    "user understands exactly why each canvas change is being requested.\n"
    "STRICT RULES:\n"
    "1. NEVER invent column names, node IDs, or actions outside `candidate_actions`.\n"
    "2. Return the exact same `action_id` values from `candidate_actions`.\n"
    "3. Keep `question` short, direct, and phrased as a permission request (e.g., 'Allow AI to select 4 numeric columns on Scaling?').\n"
    "4. Respond strictly as valid JSON with schema:\n"
    '{"summary": str, "explanations": [{"action_id": str, "title": str, "question": str, "reason": str}]}'
)


def _extract_schema(
    df: pd.DataFrame | None,
    available_columns: list[str],
    numeric_columns: list[str],
    categorical_columns: list[str],
    target_column: str | None,
) -> dict[str, Any]:
    if df is not None and not df.empty:
        all_cols = [str(c) for c in df.columns]
        num_cols = [str(c) for c in df.select_dtypes(include=["number"]).columns]
        dt_cols = [str(c) for c in df.select_dtypes(include=["datetime", "datetimetz"]).columns]
        cat_cols = [
            str(c)
            for c in df.columns
            if str(c) not in num_cols and str(c) not in dt_cols
        ]
        missing_cols = [str(c) for c in all_cols if int(df[c].isna().sum()) > 0]
        target = target_column if (target_column and target_column in all_cols) else None
        return {
            "all": all_cols,
            "numeric": num_cols,
            "categorical": cat_cols,
            "datetime": dt_cols,
            "missing": missing_cols,
            "target": target,
            "rows": int(len(df)),
        }

    all_cols = list(dict.fromkeys(available_columns))
    num_cols = [c for c in numeric_columns if not all_cols or c in all_cols]
    cat_cols = [c for c in categorical_columns if not all_cols or c in all_cols]
    if not num_cols and not cat_cols and all_cols:
        num_cols = all_cols[:]
    target = target_column if (target_column and (not all_cols or target_column in all_cols)) else None
    return {
        "all": all_cols,
        "numeric": num_cols,
        "categorical": cat_cols,
        "datetime": [],
        "missing": [],
        "target": target,
        "rows": None,
    }


def _exclude_target(cols: list[str], target: str | None) -> list[str]:
    if not target:
        return cols
    filtered = [c for c in cols if c != target]
    return filtered or cols


def _build_candidate_actions(
    req: CanvasAssistRequest,
    schema: dict[str, Any],
) -> tuple[str, list[CanvasFixAction]]:
    issue = req.issue
    node_id = issue.node_id
    node_type = issue.node_type
    label = issue.node_label
    msg_lower = issue.message.lower()
    target = schema["target"]
    all_features = _exclude_target(schema["all"], target)
    num_features = _exclude_target(schema["numeric"], target)
    cat_features = _exclude_target(schema["categorical"], target)
    dt_features = _exclude_target(schema["datetime"], target)
    missing_features = _exclude_target(schema["missing"], target)

    # 1. Disconnected / connection issues
    if issue.category == "connection" or "not connected" in msg_lower or "disconnected" in msg_lower or "missing input" in msg_lower or "downstream" in msg_lower:
        # 1a. Dataset node needs a downstream node connected to it.
        if node_type == "dataset_node" and "downstream" in msg_lower:
            chosen_target = target or (schema["all"][-1] if schema["all"] else None)
            splitter_config: dict[str, Any] = {
                "label": "Train-Test Split",
                "definitionType": "TrainTestSplitter",
                "test_size": 0.2,
                "validation_size": 0.0,
                "random_state": 42,
                "shuffle": True,
                "stratify": False,
            }
            if chosen_target:
                splitter_config["target_column"] = chosen_target
            preview_lines = [
                f"Add node: Train-Test Split ({f'target: {chosen_target}, ' if chosen_target else ''}test_size: 0.2)",
                f"Connect: {label} (out) → Train-Test Split (in)",
            ]
            return (
                f"{label} is already bound, but has no downstream node connected yet.",
                [
                    CanvasFixAction(
                        action_id="add-downstream-splitter",
                        type="add_downstream_node",
                        node_id=node_id,
                        node_label=label,
                        title="Add Train-Test Split downstream",
                        question=f"Allow AI to add a Train-Test Split node connected to {label}?",
                        reason=(
                            "Resolves the missing downstream connection and sets up a leakage-safe "
                            "train/test split before preprocessing or modeling."
                        ),
                        patch={"definitionType": "TrainTestSplitter", "config": splitter_config},
                        source_node_id=node_id,
                        source_handle="out",
                        target_handle="in",
                        preview_lines=preview_lines,
                    )
                ],
            )

        source_id = req.upstream_node_id or req.dataset_node_id
        if source_id and source_id != node_id:
            source_handle = req.upstream_output_handle or "out"
            return (
                f"{label} needs an upstream input connection before running preview.",
                [
                    CanvasFixAction(
                        action_id="connect-upstream",
                        type="connect_nodes",
                        node_id=node_id,
                        node_label=label,
                        title=f"Connect input to {label}",
                        question=f"Allow AI to connect the upstream node to {label}?",
                        reason=f"Links an active upstream output ({source_handle}) into {label}'s input so data flows through the pipeline.",
                        source_node_id=source_id,
                        source_handle=source_handle,
                        target_handle="in",
                        preview_lines=[f"{source_handle} → {label} (in)"],
                    )
                ],
            )

    # 2. Missing dataset on dataset_node (only when datasetId is actually unset)
    if node_type == "dataset_node" and req.dataset_id and not req.node_config.get("datasetId"):
        return (
            f"Bind dataset '{req.dataset_id}' to the Dataset node.",
            [
                CanvasFixAction(
                    action_id="bind-dataset",
                    type="update_node_data",
                    node_id=node_id,
                    node_label=label,
                    title=f"Bind dataset to {label}",
                    question=f"Allow AI to bind '{req.dataset_id}' to {label}?",
                    reason="Selects the active workspace dataset so downstream nodes can read its schema and rows.",
                    patch={"datasetId": req.dataset_id},
                    preview_lines=[f"datasetId: {req.dataset_id}"],
                )
            ],
        )

    # 3. TrainTestSplitter configuration
    if node_type == "TrainTestSplitter":
        patch: dict[str, Any] = {}
        preview: list[str] = []
        if "test size" in msg_lower:
            patch["test_size"] = 0.2
            preview.append("test_size: 0.2")
        if "validation" in msg_lower:
            patch["validation_size"] = 0.0
            preview.append("validation_size: 0.0")
        if "target" in msg_lower and schema["all"]:
            chosen_target = target or schema["all"][-1]
            patch["target_column"] = chosen_target
            preview.append(f"target_column: {chosen_target}")
        if not patch and req.dataset_id and not req.node_config.get("datasetId"):
            patch["datasetId"] = req.dataset_id
            preview.append(f"datasetId: {req.dataset_id}")
        if patch:
            return (
                f"Update {label} settings so the split configuration is valid.",
                [
                    CanvasFixAction(
                        action_id="fix-splitter",
                        type="update_node_data",
                        node_id=node_id,
                        node_label=label,
                        title=f"Update {label} settings",
                        question=f"Allow AI to update {', '.join(patch.keys())} on {label}?",
                        reason="Applies safe split defaults so TrainTestSplitter passes validation and avoids leakage.",
                        patch=patch,
                        preview_lines=preview,
                    )
                ],
            )

    # 4. Scaling / Outlier nodes missing columns
    if node_type in ("scale_numeric_features", "outlier"):
        cols = num_features or all_features
        if cols:
            action_verb = "scale" if node_type == "scale_numeric_features" else "check outliers on"
            target_note = f" (excluding target '{target}')" if target and target in schema["all"] else ""
            return (
                f"{label} requires at least one numeric column.",
                [
                    CanvasFixAction(
                        action_id="select-numeric-cols",
                        type="update_node_data",
                        node_id=node_id,
                        node_label=label,
                        title=f"Select {len(cols)} numeric column{'s' if len(cols) != 1 else ''} on {label}",
                        question=f"Allow AI to select {len(cols)} numeric column{'s' if len(cols) != 1 else ''} on {label}?",
                        reason=f"Automatically picks real numeric features to {action_verb}{target_note}.",
                        patch={"columns": cols},
                        preview_lines=[f"columns: {', '.join(cols)}"],
                    )
                ],
            )

    # 5. Encoding node missing columns
    if node_type == "encoding":
        cols = cat_features or all_features
        if cols:
            target_note = f" (excluding target '{target}')" if target and target in schema["all"] else ""
            patch = {"columns": cols}
            preview = [f"columns: {', '.join(cols)}"]
            if req.node_config.get("method") == "woe" and not req.node_config.get("target_column") and target:
                patch["target_column"] = target
                preview.append(f"target_column: {target}")
            return (
                f"{label} requires categorical columns to encode.",
                [
                    CanvasFixAction(
                        action_id="select-encoding-cols",
                        type="update_node_data",
                        node_id=node_id,
                        node_label=label,
                        title=f"Select {len(cols)} column{'s' if len(cols) != 1 else ''} on {label}",
                        question=f"Allow AI to select {len(cols)} categorical column{'s' if len(cols) != 1 else ''} on {label}?",
                        reason=f"Chooses categorical feature columns from your dataset{target_note}.",
                        patch=patch,
                        preview_lines=preview,
                    )
                ],
            )

    # 6. Imputation node missing columns
    if node_type == "imputation_node":
        strategy = str(req.node_config.get("strategy") or "median")
        if missing_features:
            cols = (
                [c for c in missing_features if c in num_features]
                if strategy in ("mean", "median")
                else missing_features
            ) or missing_features
        else:
            cols = num_features if strategy in ("mean", "median") else all_features
        if cols:
            reason = (
                f"Targets the {len(missing_features)} column(s) with detected missing values."
                if missing_features
                else "No missing values were found right now, so selects compatible feature columns as a safe safeguard."
            )
            return (
                f"{label} needs target columns configured.",
                [
                    CanvasFixAction(
                        action_id="select-impute-cols",
                        type="update_node_data",
                        node_id=node_id,
                        node_label=label,
                        title=f"Select {len(cols)} column{'s' if len(cols) != 1 else ''} on {label}",
                        question=f"Allow AI to apply {strategy} imputation columns on {label}?",
                        reason=reason,
                        patch={"columns": cols},
                        preview_lines=[f"columns: {', '.join(cols)}"],
                    )
                ],
            )

    # 7. Transformation node missing rule columns
    if node_type == "TransformationNode":
        cols = num_features or all_features
        if cols:
            existing_rules = req.node_config.get("transformations")
            method = "yeo-johnson"
            if isinstance(existing_rules, list) and existing_rules and isinstance(existing_rules[0], dict):
                raw_method = existing_rules[0].get("method")
                if isinstance(raw_method, str) and raw_method:
                    method = raw_method
            return (
                f"{label} needs numeric columns in its transformation rule.",
                [
                    CanvasFixAction(
                        action_id="set-transform-cols",
                        type="update_node_data",
                        node_id=node_id,
                        node_label=label,
                        title=f"Assign {len(cols)} numeric column{'s' if len(cols) != 1 else ''} to {method}",
                        question=f"Allow AI to configure {method} on {len(cols)} numeric columns?",
                        reason="Populates the transformation rule with numeric feature columns from the dataset.",
                        patch={"transformations": [{"columns": cols, "method": method, "params": {}}]},
                        preview_lines=[f"method: {method}", f"columns: {', '.join(cols)}"],
                    )
                ],
            )

    # 8. Drop columns missing selection/threshold
    if node_type == "drop_missing_columns":
        return (
            f"{label} needs either columns or a missing-value threshold.",
            [
                CanvasFixAction(
                    action_id="set-drop-threshold",
                    type="update_node_data",
                    node_id=node_id,
                    node_label=label,
                    title="Set 50% missing-value threshold",
                    question=f"Allow AI to set missing_threshold to 50% on {label}?",
                    reason="Drops only columns where more than half of rows are missing, preventing accidental loss of useful features.",
                    patch={"missing_threshold": 50},
                    preview_lines=["missing_threshold: 50%"],
                )
            ],
        )

    # 9. Feature selection missing target column
    if node_type == "feature_selection" and ("target" in msg_lower or issue.field == "target_column"):
        chosen_target = target or (schema["all"][-1] if schema["all"] else None)
        if chosen_target:
            return (
                f"{label} requires a target column for this selection method.",
                [
                    CanvasFixAction(
                        action_id="set-fs-target",
                        type="update_node_data",
                        node_id=node_id,
                        node_label=label,
                        title=f"Set target column to '{chosen_target}'",
                        question=f"Allow AI to set target_column to '{chosen_target}' on {label}?",
                        reason="Links feature selection to your target column so scores can be computed safely.",
                        patch={"target_column": chosen_target},
                        preview_lines=[f"target_column: {chosen_target}"],
                    )
                ],
            )

    # 10. TimeSeriesNode missing columns
    if node_type == "TimeSeriesNode":
        cols = dt_features or all_features
        if cols:
            return (
                f"{label} needs at least one column selected.",
                [
                    CanvasFixAction(
                        action_id="select-ts-cols",
                        type="update_node_data",
                        node_id=node_id,
                        node_label=label,
                        title=f"Select {len(cols)} column{'s' if len(cols) != 1 else ''} on {label}",
                        question=f"Allow AI to select {', '.join(cols[:3])} on {label}?",
                        reason=(
                            "Detected datetime column(s) in your dataset."
                            if dt_features
                            else "No datetime columns detected — selects available feature columns."
                        ),
                        patch={"columns": cols[:3] if not dt_features else cols},
                        preview_lines=[f"columns: {', '.join(cols[:3] if not dt_features else cols)}"],
                    )
                ],
            )

    # 11. TextCleaning / TF-IDF missing columns
    if node_type in ("TextCleaning", "tfidf_vectorizer"):
        cols = cat_features or all_features
        if cols:
            return (
                f"{label} needs a text/categorical column selected.",
                [
                    CanvasFixAction(
                        action_id="select-text-cols",
                        type="update_node_data",
                        node_id=node_id,
                        node_label=label,
                        title=f"Select {len(cols)} text column{'s' if len(cols) != 1 else ''} on {label}",
                        question=f"Allow AI to select {', '.join(cols)} on {label}?",
                        reason="Selects string/categorical feature columns suitable for text processing.",
                        patch={"columns": cols},
                        preview_lines=[f"columns: {', '.join(cols)}"],
                    )
                ],
            )

    # 12. Generic "select at least one column" fallback for any preprocessing node
    if "column" in msg_lower and all_features:
        cols = num_features or all_features
        return (
            f"{label} requires at least one column before running preview.",
            [
                CanvasFixAction(
                    action_id="select-cols-generic",
                    type="update_node_data",
                    node_id=node_id,
                    node_label=label,
                    title=f"Select {len(cols)} column{'s' if len(cols) != 1 else ''} on {label}",
                    question=f"Allow AI to select {len(cols)} column{'s' if len(cols) != 1 else ''} on {label}?",
                    reason="Selects valid feature columns from the dataset schema so this step can run.",
                    patch={"columns": cols},
                    preview_lines=[f"columns: {', '.join(cols)}"],
                )
            ],
        )

    # 13. Fallback: offer safe removal if unfixable automatically
    return (
        f"No automatic column/config patch matched '{issue.message}'. You can optionally remove {label} from the pipeline.",
        [
            CanvasFixAction(
                action_id="remove-node",
                type="remove_node",
                node_id=node_id,
                node_label=label,
                title=f"Remove {label} from canvas",
                question=f"Allow AI to remove {label} from the canvas?",
                reason="Removes this blocked node so you can preview the rest of the pipeline immediately. Undoable with Ctrl+Z.",
                preview_lines=[f"Remove node: {label}"],
            )
        ],
    )


def resolve_canvas_issue(
    req: CanvasAssistRequest,
    df: pd.DataFrame | None = None,
) -> CanvasAssistResponse:
    """Propose safe, permission-gated canvas actions for a single validation issue."""
    schema = _extract_schema(
        df=df,
        available_columns=req.available_columns,
        numeric_columns=req.numeric_columns,
        categorical_columns=req.categorical_columns,
        target_column=req.target_column,
    )
    summary, actions = _build_candidate_actions(req, schema)

    cfg = get_groq_runtime_config()
    api_key = cfg.get("api_key", "")
    model_id = cfg.get("model", DEFAULT_GROQ_MODEL)
    base_url = cfg.get("base_url", DEFAULT_GROQ_BASE_URL).rstrip("/")

    if not api_key or not actions:
        return CanvasAssistResponse(
            summary=summary,
            provider="deterministic_fallback",
            model_id="deterministic-rules",
            llm_used=False,
            actions=actions,
        )

    user_payload = {
        "issue": req.issue.model_dump(),
        "schema": {
            "all_columns": schema["all"][:40],
            "numeric_columns": schema["numeric"][:40],
            "categorical_columns": schema["categorical"][:40],
            "missing_columns": schema["missing"][:40],
            "target_column": schema["target"],
            "rows": schema["rows"],
        },
        "candidate_actions": [
            {
                "action_id": a.action_id,
                "type": a.type,
                "title": a.title,
                "question": a.question,
                "reason": a.reason,
                "preview_lines": a.preview_lines,
            }
            for a in actions
        ],
    }

    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(
                f"{base_url}/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model_id,
                    "temperature": 0.2,
                    "max_tokens": 450,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": _SYSTEM_PROMPT},
                        {"role": "user", "content": json.dumps(user_payload)},
                    ],
                },
            )
        if resp.status_code != 200:
            logger.warning("Groq assist-fix returned %s; using deterministic fallback.", resp.status_code)
            return CanvasAssistResponse(
                summary=summary,
                provider="deterministic_fallback",
                model_id=model_id,
                llm_used=False,
                actions=actions,
            )

        content = resp.json()["choices"][0]["message"]["content"]
        parsed = json.loads(content)
        if isinstance(parsed.get("summary"), str) and parsed["summary"].strip():
            summary = parsed["summary"].strip()

        by_id = {
            item["action_id"]: item
            for item in parsed.get("explanations", [])
            if isinstance(item, dict) and isinstance(item.get("action_id"), str)
        }
        updated_actions: list[CanvasFixAction] = []
        for a in actions:
            enh = by_id.get(a.action_id)
            if enh:
                updated_actions.append(
                    a.model_copy(
                        update={
                            "title": str(enh.get("title") or a.title).strip()[:120],
                            "question": str(enh.get("question") or a.question).strip()[:160],
                            "reason": str(enh.get("reason") or a.reason).strip()[:320],
                        }
                    )
                )
            else:
                updated_actions.append(a)

        return CanvasAssistResponse(
            summary=summary,
            provider="groq",
            model_id=model_id,
            llm_used=True,
            actions=updated_actions,
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning("Groq assist-fix failed (%s); using deterministic fallback.", exc)
        return CanvasAssistResponse(
            summary=summary,
            provider="deterministic_fallback",
            model_id=model_id,
            llm_used=False,
            actions=actions,
        )

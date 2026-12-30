"""Seed ready-to-use sample datasets into the local AutoML database and upload directory.

Run with:
    py -3.12 scripts/seed_sample_datasets.py

Creates/refreshes:
1. Iris Flower Dataset (iris-demo) — 150 rows, clean numeric multiclass classification.
2. Customer Churn Sample (customer-churn-sample) — 400 rows, mixed numeric/categorical/date
   features with realistic missing values, duplicates, outliers, and casing noise so every
   Data Cleaning, EDA, Transformation, Feature Engineering, Pipeline, and AI Assistant flow
   can be tested immediately.
"""

from __future__ import annotations

import asyncio
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

# Allow running directly via `py -3.12 scripts/seed_sample_datasets.py`.
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import numpy as np
import polars as pl
from sqlalchemy import select

from backend.config import get_settings
from backend.data_ingestion.demo import seed_demo_iris
from backend.data_ingestion.engine.profiler import DataProfiler
from backend.database import engine
from backend.database.models import DataSource

CHURN_SOURCE_ID = "customer-churn-sample"
CHURN_NAME = "Customer Churn (Sample)"


def _build_churn_frame(n_rows: int = 394, seed: int = 42) -> pl.DataFrame:
    """Build a deterministic, realistic mixed-type dataset for preparation & classification."""
    rng = np.random.default_rng(seed)
    base_date = datetime(2023, 1, 1, tzinfo=UTC)

    customer_ids = [f"CUST-{1000 + i}" for i in range(n_rows)]
    age = rng.integers(18, 76, size=n_rows).astype(float)
    tenure_months = rng.integers(1, 72, size=n_rows).astype(float)
    monthly_charges = np.round(rng.normal(68.0, 26.0, size=n_rows).clip(18.0, 145.0), 2)
    support_tickets = rng.poisson(1.8, size=n_rows).astype(float)

    contract_type = rng.choice(
        ["Month-to-month", "One year", "Two year"],
        size=n_rows,
        p=[0.52, 0.26, 0.22],
    ).astype(object)
    region = rng.choice(
        ["North", "South", "East", "West"],
        size=n_rows,
        p=[0.27, 0.25, 0.24, 0.24],
    ).astype(object)
    payment_method = rng.choice(
        ["Credit card", "Bank transfer", "Electronic check", "Mailed check"],
        size=n_rows,
        p=[0.30, 0.25, 0.30, 0.15],
    ).astype(object)
    internet_service = rng.choice(
        ["Fiber optic", "DSL", "No"],
        size=n_rows,
        p=[0.46, 0.34, 0.20],
    ).astype(object)

    signup_dates = [
        (base_date + timedelta(days=int(d))).strftime("%Y-%m-%d")
        for d in rng.integers(0, 900, size=n_rows)
    ]

    total_charges = np.round(
        monthly_charges * tenure_months + rng.normal(0.0, 45.0, size=n_rows), 2
    ).clip(18.0, None)

    # Realistic logistic churn signal driven by contract, tenure, charges, and tickets.
    logit = (
        -0.9
        + 1.15 * np.where(contract_type == "Month-to-month", 1.0, 0.0)
        - 0.75 * np.where(contract_type == "Two year", 1.0, 0.0)
        - 0.032 * tenure_months
        + 0.018 * (monthly_charges - 60.0)
        + 0.42 * support_tickets
        + 0.45 * np.where(internet_service == "Fiber optic", 1.0, 0.0)
        + rng.normal(0.0, 0.65, size=n_rows)
    )
    prob = 1.0 / (1.0 + np.exp(-logit))
    churned = np.where(prob >= 0.5, "Yes", "No")

    # Inject realistic data quality issues for Data Cleaning & AI Assistant testing.
    missing_age_idx = rng.choice(n_rows, size=24, replace=False)
    missing_charges_idx = rng.choice(n_rows, size=28, replace=False)
    missing_region_idx = rng.choice(n_rows, size=18, replace=False)
    missing_payment_idx = rng.choice(n_rows, size=14, replace=False)

    age_list: list[float | None] = age.tolist()
    total_list: list[float | None] = total_charges.tolist()
    region_list: list[str | None] = [str(v) for v in region]
    payment_list: list[str | None] = [str(v) for v in payment_method]
    contract_list: list[str] = [str(v) for v in contract_type]

    for idx in missing_age_idx:
        age_list[int(idx)] = None
    for idx in missing_charges_idx:
        total_list[int(idx)] = None
    for idx in missing_region_idx:
        region_list[int(idx)] = None
    for idx in missing_payment_idx:
        payment_list[int(idx)] = None

    # A few numeric outliers in monthly_charges.
    outlier_idx = rng.choice(n_rows, size=6, replace=False)
    monthly_list = monthly_charges.tolist()
    for idx, val in zip(outlier_idx, [289.5, 312.0, 355.9, 274.2, 398.4, 265.0], strict=True):
        monthly_list[int(idx)] = val

    # Minor whitespace / casing inconsistencies for text cleaning demos.
    for idx in rng.choice(n_rows, size=10, replace=False):
        i = int(idx)
        if region_list[i] is not None:
            region_list[i] = f" {region_list[i].lower()} "
    for idx in rng.choice(n_rows, size=8, replace=False):
        i = int(idx)
        contract_list[i] = f" {contract_list[i]} "

    df = pl.DataFrame(
        {
            "customer_id": customer_ids,
            "signup_date": signup_dates,
            "age": age_list,
            "tenure_months": tenure_months.astype(int).tolist(),
            "monthly_charges": monthly_list,
            "total_charges": total_list,
            "support_tickets": support_tickets.astype(int).tolist(),
            "contract_type": contract_list,
            "internet_service": [str(v) for v in internet_service],
            "payment_method": payment_list,
            "region": region_list,
            "churn": churned.tolist(),
        }
    )

    # Append 6 exact duplicate rows (total = 400 rows).
    dupes = df.head(6)
    return pl.concat([df, dupes], how="vertical")


def _completed_metadata(frame: pl.DataFrame, csv_path: Path) -> dict[str, Any]:
    profile = DataProfiler.profile(frame)
    return {
        "ingestion_status": {
            "status": "completed",
            "progress": 1.0,
            "updated_at": datetime.now(UTC).isoformat(),
        },
        "original_filename": csv_path.name,
        "file_size": csv_path.stat().st_size,
        "schema": {col: stats["type"] for col, stats in profile["columns"].items()},
        "row_count": profile["row_count"],
        "column_count": profile["column_count"],
        "profile": profile,
    }


async def seed_customer_churn(upload_dir: Path) -> DataSource:
    assert engine.async_session_factory is not None
    upload_dir.mkdir(parents=True, exist_ok=True)
    csv_path = (upload_dir / f"{CHURN_SOURCE_ID}.csv").absolute()
    frame = _build_churn_frame()
    frame.write_csv(csv_path)

    async with engine.async_session_factory() as session:
        source = await session.scalar(
            select(DataSource).where(DataSource.source_id == CHURN_SOURCE_ID)
        )
        if source is None:
            source = DataSource(source_id=CHURN_SOURCE_ID)
            session.add(source)
        source.name = CHURN_NAME
        source.type = "file"
        source.config = {"file_path": str(csv_path)}
        source.description = (
            "Synthetic telecom customer churn dataset (400 rows, 12 columns) with "
            "missing values, duplicates, outliers, and casing noise for testing AutoML workflows."
        )
        source.is_active = True
        source.test_status = "success"
        source.source_metadata = _completed_metadata(frame, csv_path)
        await session.commit()
        await session.refresh(source)
        return source


async def main() -> None:
    settings = get_settings()
    upload_dir = Path(settings.UPLOAD_DIR).expanduser()

    await engine.init_db()
    await engine.create_tables()
    try:
        assert engine.async_session_factory is not None
        async with engine.async_session_factory() as session:
            iris = await seed_demo_iris(session, upload_dir)
        churn = await seed_customer_churn(upload_dir)
        print(
            f"Seeded: id={iris.id} source_id={iris.source_id} name={iris.name!r} "
            f"rows={iris.source_metadata['row_count']} cols={iris.source_metadata['column_count']}"
        )
        print(
            f"Seeded: id={churn.id} source_id={churn.source_id} name={churn.name!r} "
            f"rows={churn.source_metadata['row_count']} cols={churn.source_metadata['column_count']}"
        )
    finally:
        await engine.close_db()


if __name__ == "__main__":
    asyncio.run(main())

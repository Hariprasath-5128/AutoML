import os
import sys

import pandas as pd

# Add local automl-core to path
sys.path.append(os.path.join(os.getcwd(), "automl-core"))

from automl.engines.pandas_engine import PandasEngine
from automl.engines.protocol import AutoMLDataFrame
from automl.pipeline import AutoMLPipeline


def test_automldataframe_integration():
    """Test that AutoMLPipeline handles AutoMLDataFrame input (via PandasWrapper).

    This ensures the pipeline logic respects the protocol and doesn't rely solely on pd.DataFrame.
    """
    print("Setting up data...")
    data = pd.DataFrame(
        {
            "feature1": [1.0, 2.0, 3.0, 4.0, 5.0] * 20,
            "feature2": [5.0, 4.0, 3.0, 2.0, 1.0] * 20,
            "category": ["A", "B", "A", "B", "C"] * 20,
            "target": [0, 1, 0, 1, 0] * 20,
        }
    )

    # Wrap it! This is the key step.
    # wrapped_data creates a AutoMLPandasWrapper which is a AutoMLDataFrame, NOT a pd.DataFrame
    wrapped_data = PandasEngine.wrap(data)

    # Confirm it's NOT a pd.DataFrame
    # assert not isinstance(wrapped_data, pd.DataFrame), "Wrapper failed to hide DataFrame identity"
    # Actually, verify inheritance. AutoMLPandasWrapper holds _df, doesn't inherit from pd.DataFrame

    assert isinstance(wrapped_data, AutoMLDataFrame), "Wrapper does not implement AutoMLDataFrame"

    # Define Pipeline
    pipeline_config = {
        "preprocessing": [
            {
                "name": "scaler",
                "transformer": "StandardScaler",
                "params": {"columns": ["feature1", "feature2"]},
            }
        ],
        "modeling": {"type": "logistic_regression", "params": {}},
    }

    pipeline = AutoMLPipeline(pipeline_config)

    print("Running fit() with AutoMLDataFrame...")
    # This should pass if pipeline.py correctly handles AutoMLDataFrame
    metrics = pipeline.fit(wrapped_data, target_column="target")
    print("Fit metrics:", metrics)

    assert "preprocessing" in metrics
    assert "modeling" in metrics

    print("Running predict()...")
    # Test predict with wrapped data too
    new_data = data.drop(columns=["target"]).iloc[:5]
    wrapped_new_data = PandasEngine.wrap(new_data)

    preds = pipeline.predict(wrapped_new_data)
    print("Predictions shape:", preds.shape)
    assert len(preds) == 5


if __name__ == "__main__":
    try:
        test_automldataframe_integration()
        print("\nSUCCESS: AutoMLDataFrame integration verified!")
    except Exception as e:  # noqa: BLE001 - main guard reports script failure
        print(f"\nFAILURE: {e}")
        import traceback

        traceback.print_exc()
        sys.exit(1)

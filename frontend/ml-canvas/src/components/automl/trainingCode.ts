/** Helper to map any recommended model label to runnable, leakage-safe scikit-learn code. */

export interface TrainingCodeInput {
  datasetName?: string | null | undefined;
  datasetId?: string | null | undefined;
  targetColumn?: string | null | undefined;
  taskType: 'classification' | 'regression';
  modelName: string;
  splitRatio?: string | undefined;
  cvFolds?: number | undefined;
  searchStrategy?: 'none' | 'random' | 'grid' | string | undefined;
  imbalanced?: boolean | undefined;
}

interface EstimatorSpec {
  importLine: string;
  initExpr: string;
  needsScaling: boolean;
  paramGrid: string;
}

function resolveEstimator(
  modelName: string,
  taskType: 'classification' | 'regression',
  imbalanced: boolean,
): EstimatorSpec {
  const n = modelName.toLowerCase();
  const cw = imbalanced ? 'class_weight="balanced", ' : '';

  if (taskType === 'regression') {
    if (n.includes('ridge')) {
      return {
        importLine: 'from sklearn.linear_model import Ridge',
        initExpr: 'Ridge(alpha=1.0)',
        needsScaling: true,
        paramGrid: '{"model__alpha": [0.1, 1.0, 10.0]}',
      };
    }
    if (n.includes('lasso')) {
      return {
        importLine: 'from sklearn.linear_model import Lasso',
        initExpr: 'Lasso(alpha=0.1, max_iter=5000)',
        needsScaling: true,
        paramGrid: '{"model__alpha": [0.01, 0.1, 1.0]}',
      };
    }
    if (n.includes('linear')) {
      return {
        importLine: 'from sklearn.linear_model import LinearRegression',
        initExpr: 'LinearRegression()',
        needsScaling: true,
        paramGrid: '{}',
      };
    }
    if (n.includes('random forest')) {
      return {
        importLine: 'from sklearn.ensemble import RandomForestRegressor',
        initExpr: 'RandomForestRegressor(n_estimators=200, random_state=42, n_jobs=-1)',
        needsScaling: false,
        paramGrid: '{"model__n_estimators": [100, 200, 300], "model__max_depth": [None, 8, 16]}',
      };
    }
    if (n.includes('svr') || n.includes('support vector')) {
      return {
        importLine: 'from sklearn.svm import SVR',
        initExpr: 'SVR(kernel="rbf", C=1.0)',
        needsScaling: true,
        paramGrid: '{"model__C": [0.5, 1.0, 5.0], "model__gamma": ["scale", "auto"]}',
      };
    }
    if (n.includes('knn') || n.includes('nearest')) {
      return {
        importLine: 'from sklearn.neighbors import KNeighborsRegressor',
        initExpr: 'KNeighborsRegressor(n_neighbors=5)',
        needsScaling: true,
        paramGrid: '{"model__n_neighbors": [3, 5, 7, 11]}',
      };
    }
    if (n.includes('lightgbm') || n.includes('hist') || n.includes('xgboost')) {
      return {
        importLine: 'from sklearn.ensemble import HistGradientBoostingRegressor',
        initExpr: 'HistGradientBoostingRegressor(max_iter=200, learning_rate=0.05, random_state=42)',
        needsScaling: false,
        paramGrid: '{"model__max_depth": [4, 6, 10], "model__learning_rate": [0.03, 0.05, 0.1]}',
      };
    }
    return {
      importLine: 'from sklearn.ensemble import GradientBoostingRegressor',
      initExpr: 'GradientBoostingRegressor(n_estimators=200, learning_rate=0.05, random_state=42)',
      needsScaling: false,
      paramGrid: '{"model__n_estimators": [100, 200], "model__max_depth": [3, 5]}',
    };
  }

  // Classification
  if (n.includes('logistic') || n.includes('linear')) {
    return {
      importLine: 'from sklearn.linear_model import LogisticRegression',
      initExpr: `LogisticRegression(${cw}max_iter=1000, random_state=42)`,
      needsScaling: true,
      paramGrid: '{"model__C": [0.1, 1.0, 10.0]}',
    };
  }
  if (n.includes('svm') || n.includes('support vector')) {
    return {
      importLine: 'from sklearn.svm import SVC',
      initExpr: `SVC(${cw}kernel="rbf", probability=True, random_state=42)`,
      needsScaling: true,
      paramGrid: '{"model__C": [0.5, 1.0, 5.0], "model__gamma": ["scale", "auto"]}',
    };
  }
  if (n.includes('knn') || n.includes('nearest')) {
    return {
      importLine: 'from sklearn.neighbors import KNeighborsClassifier',
      initExpr: 'KNeighborsClassifier(n_neighbors=5)',
      needsScaling: true,
      paramGrid: '{"model__n_neighbors": [3, 5, 7, 11], "model__weights": ["uniform", "distance"]}',
    };
  }
  if (n.includes('random forest')) {
    return {
      importLine: 'from sklearn.ensemble import RandomForestClassifier',
      initExpr: `RandomForestClassifier(${cw}n_estimators=200, random_state=42, n_jobs=-1)`,
      needsScaling: false,
      paramGrid: '{"model__n_estimators": [100, 200, 300], "model__max_depth": [None, 8, 16]}',
    };
  }
  if (n.includes('lightgbm') || n.includes('hist') || n.includes('xgboost')) {
    return {
      importLine: 'from sklearn.ensemble import HistGradientBoostingClassifier',
      initExpr: `HistGradientBoostingClassifier(${cw}max_iter=200, learning_rate=0.05, random_state=42)`,
      needsScaling: false,
      paramGrid: '{"model__max_depth": [4, 6, 10], "model__learning_rate": [0.03, 0.05, 0.1]}',
    };
  }
  return {
    importLine: 'from sklearn.ensemble import GradientBoostingClassifier',
    initExpr: 'GradientBoostingClassifier(n_estimators=200, learning_rate=0.05, random_state=42)',
    needsScaling: false,
    paramGrid: '{"model__n_estimators": [100, 200], "model__max_depth": [3, 5]}',
  };
}

function parseTestSize(splitRatio?: string): number {
  if (!splitRatio) return 0.2;
  const parts = splitRatio.split('/').map((p) => Number(p.trim()));
  if (parts.length === 2 && parts[1] !== undefined && !Number.isNaN(parts[1]) && parts[1] > 0 && parts[1] < 100) {
    return Number((parts[1] / 100).toFixed(2));
  }
  return 0.2;
}

export function generateTrainingCode(input: TrainingCodeInput): string {
  const {
    datasetName,
    datasetId,
    targetColumn,
    taskType,
    modelName,
    splitRatio = '80 / 20',
    cvFolds = 5,
    searchStrategy = 'none',
    imbalanced = false,
  } = input;

  const target = targetColumn || 'target';
  const fileSlug = datasetId || 'dataset';
  const testSize = parseTestSize(splitRatio);
  const est = resolveEstimator(modelName, taskType, imbalanced);
  const isCls = taskType === 'classification';

  const cvImport = isCls ? 'StratifiedKFold' : 'KFold';
  const scoring = isCls ? 'f1_weighted' : 'neg_root_mean_squared_error';
  const stratifyArg = isCls ? ',\n    stratify=y,' : ',';
  const metricsImport = isCls
    ? 'from sklearn.metrics import accuracy_score, classification_report, f1_score'
    : 'from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score';

  const numSteps = est.needsScaling
    ? `    ("imputer", SimpleImputer(strategy="median")),\n    ("scaler", StandardScaler()),`
    : `    ("imputer", SimpleImputer(strategy="median")),`;

  const searchImport =
    searchStrategy === 'grid'
      ? '\nfrom sklearn.model_selection import GridSearchCV'
      : searchStrategy === 'random'
        ? '\nfrom sklearn.model_selection import RandomizedSearchCV'
        : '';

  const fitBlock =
    searchStrategy === 'grid' && est.paramGrid !== '{}'
      ? `param_grid = ${est.paramGrid}
search = GridSearchCV(pipeline, param_grid, cv=cv, scoring="${scoring}", n_jobs=-1)
search.fit(X_train, y_train)
best_model = search.best_estimator_
print("Best params:", search.best_params_)
print(f"Best CV (${scoring}): {search.best_score_:.4f}")`
      : searchStrategy === 'random' && est.paramGrid !== '{}'
        ? `param_distributions = ${est.paramGrid}
search = RandomizedSearchCV(pipeline, param_distributions, n_iter=8, cv=cv, scoring="${scoring}", random_state=42, n_jobs=-1)
search.fit(X_train, y_train)
best_model = search.best_estimator_
print("Best params:", search.best_params_)
print(f"Best CV (${scoring}): {search.best_score_:.4f}")`
        : `cv_scores = cross_val_score(pipeline, X_train, y_train, cv=cv, scoring="${scoring}", n_jobs=-1)
print(f"CV (${scoring}): {cv_scores.mean():.4f} +/- {cv_scores.std():.4f}")
best_model = pipeline.fit(X_train, y_train)`;

  const evalBlock = isCls
    ? `y_pred = best_model.predict(X_test)
print(f"Test Accuracy: {accuracy_score(y_test, y_pred):.4f}")
print(f"Test F1 (weighted): {f1_score(y_test, y_pred, average='weighted'):.4f}")
print("\\nClassification Report:\\n", classification_report(y_test, y_pred))`
    : `y_pred = best_model.predict(X_test)
rmse = mean_squared_error(y_test, y_pred) ** 0.5
print(f"Test MAE:  {mean_absolute_error(y_test, y_pred):.4f}")
print(f"Test RMSE: {rmse:.4f}")
print(f"Test R2:   {r2_score(y_test, y_pred):.4f}")`;

  return `# AutoML — Leakage-safe training script
# Dataset: ${datasetName || fileSlug} | Target: ${target} | Model: ${modelName}
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.model_selection import ${cvImport}, cross_val_score, train_test_split${searchImport}
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder${est.needsScaling ? ', StandardScaler' : ''}
${est.importLine}
${metricsImport}

# 1. Load dataset and split BEFORE fitting any preprocessing step (prevents leakage)
df = pd.read_csv("uploads/data/${fileSlug}.csv")
df = df.drop_duplicates()

target_col = "${target}"
df = df.dropna(subset=[target_col])
X = df.drop(columns=[target_col])
y = df[target_col]

numeric_cols = X.select_dtypes(include=["number", "bool"]).columns.tolist()
categorical_cols = [c for c in X.columns if c not in numeric_cols]

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=${testSize}, random_state=42${stratifyArg}
)

# 2. Preprocessing pipeline (fit strictly on training folds)
numeric_pipe = Pipeline([
${numSteps}
])

categorical_pipe = Pipeline([
    ("imputer", SimpleImputer(strategy="most_frequent")),
    ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
])

preprocessor = ColumnTransformer([
    ("num", numeric_pipe, numeric_cols),
    ("cat", categorical_pipe, categorical_cols),
])

# 3. Full training pipeline
pipeline = Pipeline([
    ("preprocessor", preprocessor),
    ("model", ${est.initExpr}),
])

# 4. Cross-validation & training
cv = ${cvImport}(n_splits=${cvFolds}, shuffle=True, random_state=42)
${fitBlock}

# 5. Held-out test evaluation
${evalBlock}
`;
}

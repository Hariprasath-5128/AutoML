function v(s,r,a){const e=s.toLowerCase(),t=a?'class_weight="balanced", ':"";return r==="regression"?e.includes("ridge")?{importLine:"from sklearn.linear_model import Ridge",initExpr:"Ridge(alpha=1.0)",needsScaling:!0,paramGrid:'{"model__alpha": [0.1, 1.0, 10.0]}'}:e.includes("lasso")?{importLine:"from sklearn.linear_model import Lasso",initExpr:"Lasso(alpha=0.1, max_iter=5000)",needsScaling:!0,paramGrid:'{"model__alpha": [0.01, 0.1, 1.0]}'}:e.includes("linear")?{importLine:"from sklearn.linear_model import LinearRegression",initExpr:"LinearRegression()",needsScaling:!0,paramGrid:"{}"}:e.includes("random forest")?{importLine:"from sklearn.ensemble import RandomForestRegressor",initExpr:"RandomForestRegressor(n_estimators=200, random_state=42, n_jobs=-1)",needsScaling:!1,paramGrid:'{"model__n_estimators": [100, 200, 300], "model__max_depth": [None, 8, 16]}'}:e.includes("svr")||e.includes("support vector")?{importLine:"from sklearn.svm import SVR",initExpr:'SVR(kernel="rbf", C=1.0)',needsScaling:!0,paramGrid:'{"model__C": [0.5, 1.0, 5.0], "model__gamma": ["scale", "auto"]}'}:e.includes("knn")||e.includes("nearest")?{importLine:"from sklearn.neighbors import KNeighborsRegressor",initExpr:"KNeighborsRegressor(n_neighbors=5)",needsScaling:!0,paramGrid:'{"model__n_neighbors": [3, 5, 7, 11]}'}:e.includes("lightgbm")||e.includes("hist")||e.includes("xgboost")?{importLine:"from sklearn.ensemble import HistGradientBoostingRegressor",initExpr:"HistGradientBoostingRegressor(max_iter=200, learning_rate=0.05, random_state=42)",needsScaling:!1,paramGrid:'{"model__max_depth": [4, 6, 10], "model__learning_rate": [0.03, 0.05, 0.1]}'}:{importLine:"from sklearn.ensemble import GradientBoostingRegressor",initExpr:"GradientBoostingRegressor(n_estimators=200, learning_rate=0.05, random_state=42)",needsScaling:!1,paramGrid:'{"model__n_estimators": [100, 200], "model__max_depth": [3, 5]}'}:e.includes("logistic")||e.includes("linear")?{importLine:"from sklearn.linear_model import LogisticRegression",initExpr:`LogisticRegression(${t}max_iter=1000, random_state=42)`,needsScaling:!0,paramGrid:'{"model__C": [0.1, 1.0, 10.0]}'}:e.includes("svm")||e.includes("support vector")?{importLine:"from sklearn.svm import SVC",initExpr:`SVC(${t}kernel="rbf", probability=True, random_state=42)`,needsScaling:!0,paramGrid:'{"model__C": [0.5, 1.0, 5.0], "model__gamma": ["scale", "auto"]}'}:e.includes("knn")||e.includes("nearest")?{importLine:"from sklearn.neighbors import KNeighborsClassifier",initExpr:"KNeighborsClassifier(n_neighbors=5)",needsScaling:!0,paramGrid:'{"model__n_neighbors": [3, 5, 7, 11], "model__weights": ["uniform", "distance"]}'}:e.includes("random forest")?{importLine:"from sklearn.ensemble import RandomForestClassifier",initExpr:`RandomForestClassifier(${t}n_estimators=200, random_state=42, n_jobs=-1)`,needsScaling:!1,paramGrid:'{"model__n_estimators": [100, 200, 300], "model__max_depth": [None, 8, 16]}'}:e.includes("lightgbm")||e.includes("hist")||e.includes("xgboost")?{importLine:"from sklearn.ensemble import HistGradientBoostingClassifier",initExpr:`HistGradientBoostingClassifier(${t}max_iter=200, learning_rate=0.05, random_state=42)`,needsScaling:!1,paramGrid:'{"model__max_depth": [4, 6, 10], "model__learning_rate": [0.03, 0.05, 0.1]}'}:{importLine:"from sklearn.ensemble import GradientBoostingClassifier",initExpr:"GradientBoostingClassifier(n_estimators=200, learning_rate=0.05, random_state=42)",needsScaling:!1,paramGrid:'{"model__n_estimators": [100, 200], "model__max_depth": [3, 5]}'}}function x(s){if(!s)return .2;const r=s.split("/").map(a=>Number(a.trim()));return r.length===2&&r[1]!==void 0&&!Number.isNaN(r[1])&&r[1]>0&&r[1]<100?Number((r[1]/100).toFixed(2)):.2}function C(s){const{datasetName:r,datasetId:a,targetColumn:e,taskType:t,modelName:l,splitRatio:c="80 / 20",cvFolds:g=5,searchStrategy:m="none",imbalanced:f=!1}=s,d=e||"target",p=a||"dataset",u=x(c),i=v(l,t,f),o=t==="classification",_=o?"StratifiedKFold":"KFold",n=o?"f1_weighted":"neg_root_mean_squared_error",b=o?`,
    stratify=y,`:",",h=o?"from sklearn.metrics import accuracy_score, classification_report, f1_score":"from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score",S=i.needsScaling?`    ("imputer", SimpleImputer(strategy="median")),
    ("scaler", StandardScaler()),`:'    ("imputer", SimpleImputer(strategy="median")),',y=m==="grid"?`
from sklearn.model_selection import GridSearchCV`:m==="random"?`
from sklearn.model_selection import RandomizedSearchCV`:"",k=m==="grid"&&i.paramGrid!=="{}"?`param_grid = ${i.paramGrid}
search = GridSearchCV(pipeline, param_grid, cv=cv, scoring="${n}", n_jobs=-1)
search.fit(X_train, y_train)
best_model = search.best_estimator_
print("Best params:", search.best_params_)
print(f"Best CV (${n}): {search.best_score_:.4f}")`:m==="random"&&i.paramGrid!=="{}"?`param_distributions = ${i.paramGrid}
search = RandomizedSearchCV(pipeline, param_distributions, n_iter=8, cv=cv, scoring="${n}", random_state=42, n_jobs=-1)
search.fit(X_train, y_train)
best_model = search.best_estimator_
print("Best params:", search.best_params_)
print(f"Best CV (${n}): {search.best_score_:.4f}")`:`cv_scores = cross_val_score(pipeline, X_train, y_train, cv=cv, scoring="${n}", n_jobs=-1)
print(f"CV (${n}): {cv_scores.mean():.4f} +/- {cv_scores.std():.4f}")
best_model = pipeline.fit(X_train, y_train)`,$=o?`y_pred = best_model.predict(X_test)
print(f"Test Accuracy: {accuracy_score(y_test, y_pred):.4f}")
print(f"Test F1 (weighted): {f1_score(y_test, y_pred, average='weighted'):.4f}")
print("\\nClassification Report:\\n", classification_report(y_test, y_pred))`:`y_pred = best_model.predict(X_test)
rmse = mean_squared_error(y_test, y_pred) ** 0.5
print(f"Test MAE:  {mean_absolute_error(y_test, y_pred):.4f}")
print(f"Test RMSE: {rmse:.4f}")
print(f"Test R2:   {r2_score(y_test, y_pred):.4f}")`;return`# AutoML — Leakage-safe training script
# Dataset: ${r||p} | Target: ${d} | Model: ${l}
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.model_selection import ${_}, cross_val_score, train_test_split${y}
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder${i.needsScaling?", StandardScaler":""}
${i.importLine}
${h}

# 1. Load dataset and split BEFORE fitting any preprocessing step (prevents leakage)
df = pd.read_csv("uploads/data/${p}.csv")
df = df.drop_duplicates()

target_col = "${d}"
df = df.dropna(subset=[target_col])
X = df.drop(columns=[target_col])
y = df[target_col]

numeric_cols = X.select_dtypes(include=["number", "bool"]).columns.tolist()
categorical_cols = [c for c in X.columns if c not in numeric_cols]

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=${u}, random_state=42${b}
)

# 2. Preprocessing pipeline (fit strictly on training folds)
numeric_pipe = Pipeline([
${S}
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
    ("model", ${i.initExpr}),
])

# 4. Cross-validation & training
cv = ${_}(n_splits=${g}, shuffle=True, random_state=42)
${k}

# 5. Held-out test evaluation
${$}
`}export{C as g};

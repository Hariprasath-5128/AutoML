import{j as t}from"./vendor-flow-Dhk0PMqi.js";import{a as h,f as w,i as $}from"./vendor-utils-zSLg5aq2.js";const E=new Set(["import","from","as","def","class","return","if","elif","else","for","while","in","not","and","or","is","with","try","except","finally","raise","pass","break","continue","lambda","yield","global","nonlocal","assert","del","async","await"]),R=new Set(["True","False","None"]),G=new Set(["print","len","range","list","dict","set","tuple","str","int","float","bool","enumerate","zip","sorted","min","max","sum","round","abs","isinstance","type","open"]),b=/(#[^\n]*)|([rRbBuUfF]{0,2}(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'))|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|([=+\-*/%<>!&|^~]+|[()[\]{}:.,;@])/g;function L(s){var _;const r=[];let a=[];const e=(p,o)=>{const l=o.split(`
`);l.forEach((d,n)=>{d.length>0&&a.push({kind:p,value:d}),n<l.length-1&&(r.push(a),a=[])})};let i=0;b.lastIndex=0;let m;for(;(m=b.exec(s))!==null;){m.index>i&&e("plain",s.slice(i,m.index));const[p,o,l,d,n,g]=m;o?e("comment",o):l?e("string",l):d?e("number",d):n?R.has(n)?e("const",n):E.has(n)?e("keyword",n):G.has(n)?e("builtin",n):s.slice(b.lastIndex).startsWith("(")?e("call",n):e("plain",n):g?e("operator",g):e("plain",p),i=b.lastIndex}return i<s.length&&e("plain",s.slice(i)),r.push(a),r.length>1&&((_=r[r.length-1])==null?void 0:_.length)===0&&r.pop(),r}const j={comment:"text-[#dd0000] dark:text-[#f87171] italic",string:"text-[#008800] dark:text-[#4ade80]",keyword:"text-[#e66000] dark:text-[#fb923c] font-semibold",const:"text-[#900090] dark:text-[#c084fc] font-semibold",builtin:"text-[#900090] dark:text-[#d8b4fe]",number:"text-[#0f766e] dark:text-[#2dd4bf]",call:"text-[#0040cc] dark:text-[#60a5fa]",operator:"text-[#475569] dark:text-[#cbd5e1]",plain:"text-[#1f2937] dark:text-[#e5e7eb]"},z=({code:s,filename:r,maxHeightClass:a="max-h-[32rem]"})=>{const[e,i]=h.useState(!1),m=h.useMemo(()=>L(s),[s]),_=async()=>{try{await navigator.clipboard.writeText(s),i(!0),window.setTimeout(()=>i(!1),1800)}catch{}};return t.jsxs("div",{className:"rounded-lg border border-border bg-white dark:bg-[#0f172a] overflow-hidden",children:[t.jsxs("div",{className:"flex items-center justify-between px-3.5 py-2 border-b border-border bg-slate-50 dark:bg-slate-900",children:[t.jsxs("div",{className:"flex items-center gap-2 min-w-0",children:[t.jsx("span",{className:"inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-semibold uppercase tracking-wide shrink-0",children:"Python"}),t.jsx("span",{className:"text-[11.5px] font-mono text-slate-600 dark:text-slate-300 truncate",children:r})]}),t.jsx("button",{type:"button",onClick:()=>void _(),className:"inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-border bg-white dark:bg-slate-800 text-[11px] font-medium text-foreground hover:bg-muted shrink-0",children:e?t.jsxs(t.Fragment,{children:[t.jsx(w,{size:12,className:"text-emerald-600"})," Copied"]}):t.jsxs(t.Fragment,{children:[t.jsx($,{size:12})," Copy code"]})})]}),t.jsx("div",{className:`overflow-auto ${a} bg-white dark:bg-[#0f172a]`,children:t.jsx("pre",{className:"py-3 text-[12px] leading-[1.6] font-mono",children:t.jsx("code",{className:"block min-w-max",children:m.map((p,o)=>t.jsxs("div",{className:"flex hover:bg-slate-50 dark:hover:bg-slate-800/40 px-3",children:[t.jsx("span",{"aria-hidden":"true",className:"select-none w-8 pr-3 text-right text-[11px] text-slate-400 dark:text-slate-600 shrink-0 tabular-nums",children:o+1}),t.jsx("span",{className:"whitespace-pre",children:p.length===0?" ":p.map((l,d)=>t.jsx("span",{className:j[l.kind],children:l.value},d))})]},o))})})})]})};function T(s,r,a){const e=s.toLowerCase(),i=a?'class_weight="balanced", ':"";return r==="regression"?e.includes("ridge")?{importLine:"from sklearn.linear_model import Ridge",initExpr:"Ridge(alpha=1.0)",needsScaling:!0,paramGrid:'{"model__alpha": [0.1, 1.0, 10.0]}'}:e.includes("lasso")?{importLine:"from sklearn.linear_model import Lasso",initExpr:"Lasso(alpha=0.1, max_iter=5000)",needsScaling:!0,paramGrid:'{"model__alpha": [0.01, 0.1, 1.0]}'}:e.includes("linear")?{importLine:"from sklearn.linear_model import LinearRegression",initExpr:"LinearRegression()",needsScaling:!0,paramGrid:"{}"}:e.includes("random forest")?{importLine:"from sklearn.ensemble import RandomForestRegressor",initExpr:"RandomForestRegressor(n_estimators=200, random_state=42, n_jobs=-1)",needsScaling:!1,paramGrid:'{"model__n_estimators": [100, 200, 300], "model__max_depth": [None, 8, 16]}'}:e.includes("svr")||e.includes("support vector")?{importLine:"from sklearn.svm import SVR",initExpr:'SVR(kernel="rbf", C=1.0)',needsScaling:!0,paramGrid:'{"model__C": [0.5, 1.0, 5.0], "model__gamma": ["scale", "auto"]}'}:e.includes("knn")||e.includes("nearest")?{importLine:"from sklearn.neighbors import KNeighborsRegressor",initExpr:"KNeighborsRegressor(n_neighbors=5)",needsScaling:!0,paramGrid:'{"model__n_neighbors": [3, 5, 7, 11]}'}:e.includes("lightgbm")||e.includes("hist")||e.includes("xgboost")?{importLine:"from sklearn.ensemble import HistGradientBoostingRegressor",initExpr:"HistGradientBoostingRegressor(max_iter=200, learning_rate=0.05, random_state=42)",needsScaling:!1,paramGrid:'{"model__max_depth": [4, 6, 10], "model__learning_rate": [0.03, 0.05, 0.1]}'}:{importLine:"from sklearn.ensemble import GradientBoostingRegressor",initExpr:"GradientBoostingRegressor(n_estimators=200, learning_rate=0.05, random_state=42)",needsScaling:!1,paramGrid:'{"model__n_estimators": [100, 200], "model__max_depth": [3, 5]}'}:e.includes("logistic")||e.includes("linear")?{importLine:"from sklearn.linear_model import LogisticRegression",initExpr:`LogisticRegression(${i}max_iter=1000, random_state=42)`,needsScaling:!0,paramGrid:'{"model__C": [0.1, 1.0, 10.0]}'}:e.includes("svm")||e.includes("support vector")?{importLine:"from sklearn.svm import SVC",initExpr:`SVC(${i}kernel="rbf", probability=True, random_state=42)`,needsScaling:!0,paramGrid:'{"model__C": [0.5, 1.0, 5.0], "model__gamma": ["scale", "auto"]}'}:e.includes("knn")||e.includes("nearest")?{importLine:"from sklearn.neighbors import KNeighborsClassifier",initExpr:"KNeighborsClassifier(n_neighbors=5)",needsScaling:!0,paramGrid:'{"model__n_neighbors": [3, 5, 7, 11], "model__weights": ["uniform", "distance"]}'}:e.includes("random forest")?{importLine:"from sklearn.ensemble import RandomForestClassifier",initExpr:`RandomForestClassifier(${i}n_estimators=200, random_state=42, n_jobs=-1)`,needsScaling:!1,paramGrid:'{"model__n_estimators": [100, 200, 300], "model__max_depth": [None, 8, 16]}'}:e.includes("lightgbm")||e.includes("hist")||e.includes("xgboost")?{importLine:"from sklearn.ensemble import HistGradientBoostingClassifier",initExpr:`HistGradientBoostingClassifier(${i}max_iter=200, learning_rate=0.05, random_state=42)`,needsScaling:!1,paramGrid:'{"model__max_depth": [4, 6, 10], "model__learning_rate": [0.03, 0.05, 0.1]}'}:{importLine:"from sklearn.ensemble import GradientBoostingClassifier",initExpr:"GradientBoostingClassifier(n_estimators=200, learning_rate=0.05, random_state=42)",needsScaling:!1,paramGrid:'{"model__n_estimators": [100, 200], "model__max_depth": [3, 5]}'}}function B(s){if(!s)return .2;const r=s.split("/").map(a=>Number(a.trim()));return r.length===2&&r[1]!==void 0&&!Number.isNaN(r[1])&&r[1]>0&&r[1]<100?Number((r[1]/100).toFixed(2)):.2}function X(s){const{datasetName:r,datasetId:a,targetColumn:e,taskType:i,modelName:m,splitRatio:_="80 / 20",cvFolds:p=5,searchStrategy:o="none",imbalanced:l=!1}=s,d=e||"target",n=a||"dataset",g=B(_),c=T(m,i,l),u=i==="classification",x=u?"StratifiedKFold":"KFold",f=u?"f1_weighted":"neg_root_mean_squared_error",k=u?`,
    stratify=y,`:",",y=u?"from sklearn.metrics import accuracy_score, classification_report, f1_score":"from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score",S=c.needsScaling?`    ("imputer", SimpleImputer(strategy="median")),
    ("scaler", StandardScaler()),`:'    ("imputer", SimpleImputer(strategy="median")),',v=o==="grid"?`
from sklearn.model_selection import GridSearchCV`:o==="random"?`
from sklearn.model_selection import RandomizedSearchCV`:"",C=o==="grid"&&c.paramGrid!=="{}"?`param_grid = ${c.paramGrid}
search = GridSearchCV(pipeline, param_grid, cv=cv, scoring="${f}", n_jobs=-1)
search.fit(X_train, y_train)
best_model = search.best_estimator_
print("Best params:", search.best_params_)
print(f"Best CV (${f}): {search.best_score_:.4f}")`:o==="random"&&c.paramGrid!=="{}"?`param_distributions = ${c.paramGrid}
search = RandomizedSearchCV(pipeline, param_distributions, n_iter=8, cv=cv, scoring="${f}", random_state=42, n_jobs=-1)
search.fit(X_train, y_train)
best_model = search.best_estimator_
print("Best params:", search.best_params_)
print(f"Best CV (${f}): {search.best_score_:.4f}")`:`cv_scores = cross_val_score(pipeline, X_train, y_train, cv=cv, scoring="${f}", n_jobs=-1)
print(f"CV (${f}): {cv_scores.mean():.4f} +/- {cv_scores.std():.4f}")
best_model = pipeline.fit(X_train, y_train)`,N=u?`y_pred = best_model.predict(X_test)
print(f"Test Accuracy: {accuracy_score(y_test, y_pred):.4f}")
print(f"Test F1 (weighted): {f1_score(y_test, y_pred, average='weighted'):.4f}")
print("\\nClassification Report:\\n", classification_report(y_test, y_pred))`:`y_pred = best_model.predict(X_test)
rmse = mean_squared_error(y_test, y_pred) ** 0.5
print(f"Test MAE:  {mean_absolute_error(y_test, y_pred):.4f}")
print(f"Test RMSE: {rmse:.4f}")
print(f"Test R2:   {r2_score(y_test, y_pred):.4f}")`;return`# AutoML — Leakage-safe training script
# Dataset: ${r||n} | Target: ${d} | Model: ${m}
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.model_selection import ${x}, cross_val_score, train_test_split${v}
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder${c.needsScaling?", StandardScaler":""}
${c.importLine}
${y}

# 1. Load dataset and split BEFORE fitting any preprocessing step (prevents leakage)
df = pd.read_csv("uploads/data/${n}.csv")
df = df.drop_duplicates()

target_col = "${d}"
df = df.dropna(subset=[target_col])
X = df.drop(columns=[target_col])
y = df[target_col]

numeric_cols = X.select_dtypes(include=["number", "bool"]).columns.tolist()
categorical_cols = [c for c in X.columns if c not in numeric_cols]

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=${g}, random_state=42${k}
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
    ("model", ${c.initExpr}),
])

# 4. Cross-validation & training
cv = ${x}(n_splits=${p}, shuffle=True, random_state=42)
${C}

# 5. Held-out test evaluation
${N}
`}export{z as P,X as g};

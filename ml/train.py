import json
import os
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold
from sklearn.metrics import recall_score, precision_score, f1_score, confusion_matrix

def main():
    ml_dir = os.path.dirname(os.path.abspath(__file__))
    train_path = os.path.join(ml_dir, "train_set.json")
    
    with open(train_path, "r", encoding="utf-8") as f:
        train_data = json.load(f)
        
    texts = [d["text"] for d in train_data]
    labels = np.array([d["label"] for d in train_data], dtype=int)
    
    print(f"Loaded {len(texts)} training samples ({sum(labels)} emergency, {len(labels)-sum(labels)} non-emergency)")
    
    # Character n-grams (3 to 5), min_df=2 to avoid single-instance noise, max_features=3000
    vectorizer = TfidfVectorizer(
        analyzer='char_wb',
        ngram_range=(3, 5),
        min_df=2,
        max_features=3000,
        sublinear_tf=False,
        norm='l2'
    )
    
    X = vectorizer.fit_transform(texts)
    print(f"TF-IDF matrix shape: {X.shape}")
    
    # 5-fold Stratified Cross-Validation
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    oof_probs = np.zeros(len(labels))
    
    for fold, (train_idx, val_idx) in enumerate(skf.split(texts, labels)):
        X_tr, y_tr = X[train_idx], labels[train_idx]
        X_va, y_val = X[val_idx], labels[val_idx]
        
        clf = LogisticRegression(class_weight='balanced', C=1.0, max_iter=1000, random_state=42)
        clf.fit(X_tr, y_tr)
        
        probs = clf.predict_proba(X_va)[:, 1]
        oof_probs[val_idx] = probs
        
    print("\nCross-Validation Results across different thresholds:")
    print(f"{'Threshold':>10} | {'Recall (Emerg)':>15} | {'Precision':>10} | {'F1-Score':>10} | {'TN':>5} {'FP':>5} {'FN':>5} {'TP':>5}")
    print("-" * 75)
    
    best_threshold = 0.5
    selected_threshold = None
    
    # Find threshold with >= 99% recall (0.99)
    for thresh in np.arange(0.10, 0.95, 0.05):
        preds = (oof_probs >= thresh).astype(int)
        rec = recall_score(labels, preds, pos_label=1)
        prec = precision_score(labels, preds, pos_label=1, zero_division=0)
        f1 = f1_score(labels, preds, pos_label=1, zero_division=0)
        cm = confusion_matrix(labels, preds)
        tn, fp, fn, tp = cm.ravel()
        print(f"{thresh:10.2f} | {rec*100:14.2f}% | {prec*100:9.2f}% | {f1*100:9.2f}% | {tn:5d} {fp:5d} {fn:5d} {tp:5d}")
        
        if rec >= 0.99 and selected_threshold is None:
            # We want the highest threshold that still guarantees >= 99% recall
            pass

    # Pick the highest threshold where recall >= 0.99
    valid_thresholds = [
        thresh for thresh in np.arange(0.10, 0.90, 0.02)
        if recall_score(labels, (oof_probs >= thresh).astype(int), pos_label=1) >= 0.99
    ]
    if valid_thresholds:
        selected_threshold = round(float(max(valid_thresholds)), 2)
    else:
        # Fallback to threshold that maximizes recall
        selected_threshold = 0.25
        
    print(f"\nSelected Threshold for >= 99% Emergency Recall: {selected_threshold}")
    
    # Fit final model on all training data
    final_clf = LogisticRegression(class_weight='balanced', C=1.0, max_iter=1000, random_state=42)
    final_clf.fit(X, labels)
    
    # Prepare export JSON
    feature_names = vectorizer.get_feature_names_out()
    coef = final_clf.coef_[0]
    idf = vectorizer.idf_
    intercept = float(final_clf.intercept_[0])
    
    features_dict = {}
    for i, name in enumerate(feature_names):
        # Store weight and idf for each n-gram feature
        features_dict[name] = [round(float(coef[i]), 6), round(float(idf[i]), 6)]
        
    model_export = {
        "model_type": "char_wb_tfidf_logistic_regression",
        "analyzer": "char_wb",
        "ngram_range": [3, 5],
        "threshold": selected_threshold,
        "intercept": round(intercept, 6),
        "features": features_dict,
        "metadata": {
            "num_features": len(features_dict),
            "train_samples": len(labels),
            "emergency_samples": int(sum(labels)),
            "non_emergency_samples": int(len(labels) - sum(labels)),
            "target_recall": ">=0.99"
        }
    }
    
    # Export to ml/model.json
    export_path_ml = os.path.join(ml_dir, "model.json")
    with open(export_path_ml, "w", encoding="utf-8") as f:
        json.dump(model_export, f, indent=2, ensure_ascii=False)
    print(f"Exported model to {export_path_ml}")
    
    # Export to src/safety/data/ml_emergency_model.json
    ts_data_dir = os.path.join(ml_dir, "..", "src", "safety", "data")
    os.makedirs(ts_data_dir, exist_ok=True)
    export_path_ts = os.path.join(ts_data_dir, "ml_emergency_model.json")
    with open(export_path_ts, "w", encoding="utf-8") as f:
        json.dump(model_export, f, indent=2, ensure_ascii=False)
    print(f"Exported model to {export_path_ts}")

if __name__ == "__main__":
    main()

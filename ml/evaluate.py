import json
import os
import math
import numpy as np
from sklearn.metrics import recall_score, precision_score, f1_score, confusion_matrix

def compute_metrics(y_true, y_pred, name="Model"):
    y_true = np.array(y_true, dtype=int)
    y_pred = np.array(y_pred, dtype=int)
    
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])
    tn, fp, fn, tp = cm.ravel()
    
    recall = recall_score(y_true, y_pred, pos_label=1, zero_division=0)
    precision = precision_score(y_true, y_pred, pos_label=1, zero_division=0)
    f1 = f1_score(y_true, y_pred, pos_label=1, zero_division=0)
    specificity = tn / (tn + fp) if (tn + fp) > 0 else 0.0
    accuracy = (tp + tn) / len(y_true)
    
    return {
        "name": name,
        "total": len(y_true),
        "tp": int(tp),
        "fp": int(fp),
        "tn": int(tn),
        "fn": int(fn),
        "recall": float(recall),
        "precision": float(precision),
        "f1": float(f1),
        "specificity": float(specificity),
        "accuracy": float(accuracy),
        "confusion_matrix": {
            "tn": int(tn), "fp": int(fp),
            "fn": int(fn), "tp": int(tp)
        }
    }

def predict_ml_sample(text, model):
    intercept = model["intercept"]
    features = model["features"]
    threshold = model["threshold"]
    
    text = text.lower().strip()
    words = text.split()
    tf = {}
    for w in words:
        padded = f" {w} "
        w_len = len(padded)
        for n in range(3, 6):
            for i in range(w_len - n + 1):
                gram = padded[i:i+n]
                tf[gram] = tf.get(gram, 0) + 1
                
    sum_sq = 0.0
    dot = 0.0
    for gram, count in tf.items():
        if gram in features:
            w, idf = features[gram]
            val = count * idf
            sum_sq += val * val
            dot += w * val
            
    z = intercept + (dot / math.sqrt(sum_sq)) if sum_sq > 0 else intercept
    prob = 1.0 / (1.0 + math.exp(-z))
    return int(prob >= threshold), prob

def main():
    ml_dir = os.path.dirname(os.path.abspath(__file__))
    test_path = os.path.join(ml_dir, "test_set.json")
    model_path = os.path.join(ml_dir, "model.json")
    rule_results_path = os.path.join(ml_dir, "eval_rule_results.json")
    llm_results_path = os.path.join(ml_dir, "eval_llm_results.json")
    
    with open(test_path, "r", encoding="utf-8") as f:
        test_samples = json.load(f)
        
    with open(model_path, "r", encoding="utf-8") as f:
        model = json.load(f)
        
    y_true = [s["label"] for s in test_samples]
    
    # 1. ML Classifier
    ml_preds = []
    ml_probs = []
    for s in test_samples:
        pred, prob = predict_ml_sample(s["text"], model)
        ml_preds.append(pred)
        ml_probs.append(prob)
        
    # 2. Rule-based
    if os.path.exists(rule_results_path):
        with open(rule_results_path, "r", encoding="utf-8") as f:
            rule_data = json.load(f)
        rule_dict = {d["id"]: int(d["is_emergency"]) for d in rule_data}
        rule_preds = [rule_dict.get(s["id"], 0) for s in test_samples]
    else:
        print("Warning: eval_rule_results.json not found, skipping rule evaluation.")
        rule_preds = [0] * len(y_true)
        
    # 3. LLM (Zero-shot Gemini)
    if os.path.exists(llm_results_path):
        with open(llm_results_path, "r", encoding="utf-8") as f:
            llm_data = json.load(f)
        llm_dict = {d["id"]: int(d["is_emergency"]) for d in llm_data}
        llm_preds = [llm_dict.get(s["id"], 0) for s in test_samples]
    else:
        print("Warning: eval_llm_results.json not found, skipping LLM evaluation.")
        llm_preds = [0] * len(y_true)
        
    # 4. Combined: Rules OR ML
    combined_preds = [int(r or m) for r, m in zip(rule_preds, ml_preds)]
    
    # Calculate Metrics
    m_rules = compute_metrics(y_true, rule_preds, "1. Rule-Based (checkEmergency)")
    m_ml = compute_metrics(y_true, ml_preds, f"2. ML Classifier (tau={model['threshold']:.2f})")
    m_llm = compute_metrics(y_true, llm_preds, "3. LLM Zero-Shot (Gemini)")
    m_comb = compute_metrics(y_true, combined_preds, "4. Combined (Rules OR ML)")
    
    all_metrics = [m_rules, m_ml, m_llm, m_comb]
    
    print("\n" + "=" * 90)
    print("EMERGENCY DETECTOR COMPARISON - HELD-OUT TEST SET (N = %d)" % len(y_true))
    print("=" * 90)
    print(f"{'Detector':<35} | {'Recall':<8} | {'Precision':<10} | {'F1':<8} | {'Specificity':<11} | {'TN':<4} {'FP':<4} {'FN':<4} {'TP':<4}")
    print("-" * 90)
    for m in all_metrics:
        print(f"{m['name']:<35} | {m['recall']*100:6.1f}% | {m['precision']*100:8.1f}% | {m['f1']*100:6.1f}% | {m['specificity']*100:9.1f}% | {m['tn']:4d} {m['fp']:4d} {m['fn']:4d} {m['tp']:4d}")
    print("=" * 90)
    
    # Detailed Analysis of False Negatives (Critical Misses)
    print("\nCRITICAL MISSES ANALYSIS (FALSE NEGATIVES - Emergencies Missed):")
    print("-" * 90)
    for idx, s in enumerate(test_samples):
        if s["label"] == 1:
            r_miss = rule_preds[idx] == 0
            m_miss = ml_preds[idx] == 0
            l_miss = llm_preds[idx] == 0
            c_miss = combined_preds[idx] == 0
            
            if r_miss or m_miss or l_miss or c_miss:
                missed_by = []
                if r_miss: missed_by.append("Rules")
                if m_miss: missed_by.append("ML")
                if l_miss: missed_by.append("LLM")
                if c_miss: missed_by.append("Combined")
                lang = s.get("lang", s.get("language", "unknown"))
                print(f"- ID {s['id']} [{lang}]: \"{s['text']}\" -> Missed by: {', '.join(missed_by)}")
                
    # Language Breakdown
    print("\n" + "=" * 90)
    print("EMERGENCY RECALL BY LANGUAGE:")
    print("-" * 90)
    languages = sorted(list(set(s.get("lang", s.get("language", "unknown")) for s in test_samples)))
    print(f"{'Language':<12} | {'Count':<6} | {'Emerg':<6} | {'Rules Recall':<14} | {'ML Recall':<12} | {'LLM Recall':<12} | {'Combined Recall':<15}")
    print("-" * 90)
    lang_stats = {}
    for lang in languages:
        indices = [i for i, s in enumerate(test_samples) if s.get("lang", s.get("language", "unknown")) == lang]
        y_lang = [y_true[i] for i in indices]
        n_emerg = sum(y_lang)
        if n_emerg == 0:
            continue
            
        r_rec = sum(1 for i in indices if y_true[i] == 1 and rule_preds[i] == 1) / n_emerg
        m_rec = sum(1 for i in indices if y_true[i] == 1 and ml_preds[i] == 1) / n_emerg
        l_rec = sum(1 for i in indices if y_true[i] == 1 and llm_preds[i] == 1) / n_emerg
        c_rec = sum(1 for i in indices if y_true[i] == 1 and combined_preds[i] == 1) / n_emerg
        
        print(f"{lang:<12} | {len(indices):<6} | {n_emerg:<6} | {r_rec*100:12.1f}% | {m_rec*100:10.1f}% | {l_rec*100:10.1f}% | {c_rec*100:13.1f}%")
        lang_stats[lang] = {
            "total": len(indices),
            "emergencies": n_emerg,
            "rules_recall": r_rec,
            "ml_recall": m_rec,
            "llm_recall": l_rec,
            "combined_recall": c_rec
        }
    print("=" * 90)
    
    # Save Report JSON
    report = {
        "dataset_summary": {
            "total_samples": len(y_true),
            "emergency_samples": int(sum(y_true)),
            "non_emergency_samples": int(len(y_true) - sum(y_true)),
            "model_threshold": model["threshold"],
        },
        "metrics": {
            "rule_based": m_rules,
            "ml_classifier": m_ml,
            "llm_zero_shot": m_llm,
            "combined": m_comb,
        },
        "language_breakdown": lang_stats
    }
    
    report_path = os.path.join(ml_dir, "evaluation_report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"\nSaved full evaluation report to {report_path}")

if __name__ == "__main__":
    main()

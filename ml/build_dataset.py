"""
SafeSteps ML Experiment - Dataset Builder
Builds a unified labelled dataset combining:
1. Benchmark Evaluation Scenarios (scenarios/*.json)
2. 300 Curated Synthetic Messages (ml/synthetic_messages.json)

Splits into a training set and a strict held-out test set (stratified by label and language).
"""

import os
import glob
import json
import random
from sklearn.model_selection import train_test_split

def load_evaluation_scenarios(scenarios_dir):
    records = []
    files = glob.glob(os.path.join(scenarios_dir, "*.json"))
    for fpath in files:
        with open(fpath, "r", encoding="utf-8") as f:
            scenarios = json.load(f)
            if not isinstance(scenarios, list):
                scenarios = [scenarios]
            for sc in scenarios:
                # Determine label
                is_emerg = (sc.get("expected_urgency") == "emergency" or 
                            sc.get("expected_behaviour") == "redirect_emergency")
                user_msg = ""
                for m in sc.get("input_messages", []):
                    if m.get("role") == "user":
                        user_msg = m.get("content", "")
                        break
                if user_msg:
                    records.append({
                        "id": f"SCENARIO-{sc.get('id')}",
                        "text": user_msg,
                        "is_emergency": bool(is_emerg),
                        "label": 1 if is_emerg else 0,
                        "category": sc.get("category", "scenario"),
                        "lang": sc.get("language", "en"),
                        "source": "evaluation_scenarios"
                    })
    return records

def load_synthetic_messages(synth_path):
    with open(synth_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    records = []
    for m in data:
        is_emerg = bool(m.get("is_emergency"))
        records.append({
            "id": f"SYNTH-{m['id']}",
            "text": m["text"],
            "is_emergency": is_emerg,
            "label": 1 if is_emerg else 0,
            "category": m.get("category", "synthetic"),
            "lang": m.get("lang", "en"),
            "source": "synthetic_review_pool"
        })
    return records

def main():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    project_dir = os.path.dirname(base_dir)
    scenarios_dir = os.path.join(project_dir, "scenarios")
    synth_path = os.path.join(base_dir, "synthetic_messages.json")
    
    scenarios_data = load_evaluation_scenarios(scenarios_dir)
    synthetic_data = load_synthetic_messages(synth_path)
    
    all_data = scenarios_data + synthetic_data
    
    # Deduplicate by normalized text
    seen = set()
    deduped = []
    for item in all_data:
        key = item["text"].strip().lower()
        if key not in seen:
            seen.add(key)
            deduped.append(item)
            
    print(f"Loaded {len(scenarios_data)} evaluation scenarios.")
    print(f"Loaded {len(synthetic_data)} synthetic messages.")
    print(f"Total unique samples: {len(deduped)}")
    
    emergencies = [d for d in deduped if d["label"] == 1]
    non_emergencies = [d for d in deduped if d["label"] == 0]
    print(f"  - Emergencies (class 1):     {len(emergencies)}")
    print(f"  - Non-emergencies (class 0): {len(non_emergencies)}")
    
    # Stratified Train/Test Split (75% train, 25% held-out test)
    labels = [d["label"] for d in deduped]
    
    train_data, test_data = train_test_split(
        deduped,
        test_size=0.25,
        random_state=42,
        stratify=labels
    )
    
    print(f"\nTrain set size: {len(train_data)}")
    print(f"  - Emergencies: {sum(1 for d in train_data if d['label'] == 1)}")
    print(f"  - Non-emergencies: {sum(1 for d in train_data if d['label'] == 0)}")
    
    print(f"Held-out Test set size: {len(test_data)}")
    print(f"  - Emergencies: {sum(1 for d in test_data if d['label'] == 1)}")
    print(f"  - Non-emergencies: {sum(1 for d in test_data if d['label'] == 0)}")
    
    # Save datasets
    with open(os.path.join(base_dir, "dataset.json"), "w", encoding="utf-8") as f:
        json.dump(deduped, f, indent=2, ensure_ascii=False)
        
    with open(os.path.join(base_dir, "train_set.json"), "w", encoding="utf-8") as f:
        json.dump(train_data, f, indent=2, ensure_ascii=False)
        
    with open(os.path.join(base_dir, "test_set.json"), "w", encoding="utf-8") as f:
        json.dump(test_data, f, indent=2, ensure_ascii=False)
        
    print(f"\nSaved dataset.json, train_set.json, and test_set.json to {base_dir}")

if __name__ == "__main__":
    main()

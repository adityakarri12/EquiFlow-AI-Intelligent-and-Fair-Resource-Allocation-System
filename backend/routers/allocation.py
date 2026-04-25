from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Dict, Any
import pandas as pd
from backend.services.model_cache import get_model_bundle

router = APIRouter()

class AllocationRequest(BaseModel):
    total_resources: int
    resource_type: str
    
def load_models():
    try:
        bundle = get_model_bundle()
        return bundle["rf"], bundle["feature_importance"], bundle["dataframe"].copy(), bundle["domain"]
    except Exception as e:
        print(f"Error loading models: {e}")
        return None, None, None, None

@router.get("/priority-ranking")
def get_priority_ranking():
    rf, feat_imp, df, domain = load_models()
    if df is None:
        return {"error": "Models not loaded"}
    
    # We will score them based on predicted demand + vulnerability (dynamic)
    features = list(feat_imp.keys())
    df["predicted_demand"] = rf.predict(df[features])
    
    # Calculate a composite priority score dynamically
    df["priority_score"] = df["predicted_demand"]
    if "vulnerability_index" in df.columns:
        df["priority_score"] += (df["vulnerability_index"] * 1000)
    elif "starvation_index" in df.columns:
        df["priority_score"] += (df["starvation_index"] * 500)
    elif "disease_severity" in df.columns:
        df["priority_score"] += (df["disease_severity"] * 800)
        
    df = df.sort_values(by="priority_score", ascending=False)
    top_regions = df.head(50).to_dict(orient="records")
    return {"ranking": top_regions, "feature_importance": feat_imp, "domain": domain}

@router.post("/allocate-resources")
def allocate_resources(req: AllocationRequest):
    rf, feat_imp, df, domain = load_models()
    if df is None:
        return {"error": "Models not loaded"}
        
    features = list(feat_imp.keys())
    df["predicted_demand"] = rf.predict(df[features])
    df["priority_score"] = df["predicted_demand"]
    
    if "vulnerability_index" in df.columns: df["priority_score"] += (df["vulnerability_index"] * 1000)
    elif "starvation_index" in df.columns: df["priority_score"] += (df["starvation_index"] * 500)
    elif "disease_severity" in df.columns: df["priority_score"] += (df["disease_severity"] * 800)
    
    df = df.sort_values(by="priority_score", ascending=False).head(50)

    total_avail = req.total_resources
    allocations = []
    
    # Basic proportional allocation based on priority
    total_priority = df["priority_score"].sum()
    
    for _, row in df.iterrows():
        allocated = int((row["priority_score"] / total_priority) * total_avail)
        # Explainable component
        top_reason = "High Demand"
        if "vulnerability_index" in row and row["vulnerability_index"] > 0.8: top_reason = "High Vulnerability"
        elif "disease_severity" in row and row["disease_severity"] > 7: top_reason = "Severe Health Crisis"
        elif "starvation_index" in row and row["starvation_index"] > 7: top_reason = "Critical Famine"
        elif "disaster_severity" in row and row["disaster_severity"] > 7: top_reason = "Severe Disaster"
        
        allocations.append({
            "region_id": row["region_id"],
            "requested": row["predicted_demand"],
            "allocated": allocated,
            "met_percentage": min(100, round((allocated / max(1, row["predicted_demand"])) * 100, 2)),
            "reason": top_reason
        })
    
    # Calculate fairness (Gini index or simple variance of met_percentage)
    met_percentages = [a["met_percentage"] for a in allocations]
    fairness_score = 100 - (pd.Series(met_percentages).std() if len(met_percentages)>0 else 0)
    
    return {
        "allocations": allocations,
        "fairness_score": round(max(0, fairness_score), 2),
        "domain": domain
    }

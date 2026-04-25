from fastapi import APIRouter
from pydantic import BaseModel
import pandas as pd
from backend.services.model_cache import get_model_bundle

router = APIRouter()

class SimulationParams(BaseModel):
    disaster_spike_multiplier: float
    resources_available: int
    focus_vulnerable: bool
    compare_with_baseline: bool = True

def load_models():
    try:
        bundle = get_model_bundle()
        return bundle["rf"], bundle["feature_importance"], bundle["dataframe"].copy(), bundle["domain"]
    except Exception as e:
        print(f"Error loading models: {e}")
        return None, None, None, None

@router.post("/run")
def simulate_scenario(params: SimulationParams):
    rf, feat_imp, df, domain = load_models()
    if df is None:
        return {"error": "Models not loaded"}
        
    features = list(feat_imp.keys())

    def compute_run(multiplier: float, focus_vulnerable: bool):
        run_df = df.copy()

        if "disaster_severity" in run_df.columns:
            run_df["disaster_severity"] = run_df["disaster_severity"] * multiplier
        elif "disease_severity" in run_df.columns:
            run_df["disease_severity"] = run_df["disease_severity"] * multiplier
        elif "starvation_index" in run_df.columns:
            run_df["starvation_index"] = run_df["starvation_index"] * multiplier
        elif "historical_demand" in run_df.columns:
            run_df["historical_demand"] = run_df["historical_demand"] * multiplier

        if focus_vulnerable:
            if "vulnerability_index" in run_df.columns:
                run_df["vulnerability_index"] = run_df["vulnerability_index"] * 1.5
            elif "patient_density" in run_df.columns:
                run_df["patient_density"] = run_df["patient_density"] * 1.5

        run_df["predicted_demand"] = rf.predict(run_df[features])
        run_df["priority_score"] = run_df["predicted_demand"]
        if "vulnerability_index" in run_df.columns:
            run_df["priority_score"] += (run_df["vulnerability_index"] * 1000)
        elif "starvation_index" in run_df.columns:
            run_df["priority_score"] += (run_df["starvation_index"] * 500)
        elif "disease_severity" in run_df.columns:
            run_df["priority_score"] += (run_df["disease_severity"] * 800)

        run_df = run_df.sort_values(by="priority_score", ascending=False).head(50)

        allocations = []
        total_priority = run_df["priority_score"].sum()

        for _, row in run_df.iterrows():
            allocated = int((row["priority_score"] / max(1, total_priority)) * params.resources_available)
            allocations.append({
                "region_id": row["region_id"],
                "requested": row["predicted_demand"],
                "allocated": allocated,
                "met_percentage": min(100, round((allocated / max(1, row["predicted_demand"])) * 100, 2))
            })

        total_requested = run_df["predicted_demand"].sum()
        total_allocated = sum([a["allocated"] for a in allocations])
        avg_met = round((total_allocated / max(1, total_requested)) * 100, 2)

        return {
            "allocations": allocations,
            "total_demand": int(total_requested),
            "average_demand_met": min(100, avg_met),
        }

    scenario = compute_run(params.disaster_spike_multiplier, params.focus_vulnerable)
    response = {
        "scenario_results": scenario["allocations"],
        "simulated_total_demand": scenario["total_demand"],
        "average_demand_met": scenario["average_demand_met"],
        "domain": domain,
    }

    if params.compare_with_baseline:
        baseline = compute_run(1.0, False)
        response["baseline"] = {
            "total_demand": baseline["total_demand"],
            "average_demand_met": baseline["average_demand_met"],
        }
        response["comparison"] = {
            "delta_total_demand": int(scenario["total_demand"] - baseline["total_demand"]),
            "delta_average_demand_met": round(scenario["average_demand_met"] - baseline["average_demand_met"], 2),
        }

    return response

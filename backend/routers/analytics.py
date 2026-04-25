from fastapi import APIRouter
import pandas as pd
from backend.services.model_cache import get_model_bundle

router = APIRouter()

@router.get("/overview")
def get_analytics_overview():
    try:
        bundle = get_model_bundle()
        df = bundle["dataframe"].copy()
        domain = bundle["domain"]
        
        total_demand = int(df["actual_demand"].sum())
        
        avg_indicator = 0
        high_risk_regions = 0
        indicator_name = "Vulnerability"
        if "vulnerability_index" in df.columns:
            avg_indicator = float(df["vulnerability_index"].mean())
            high_risk_regions = int(len(df[df["vulnerability_index"] > 0.7]))
        elif "starvation_index" in df.columns:
            avg_indicator = float(df["starvation_index"].mean())
            high_risk_regions = int(len(df[df["starvation_index"] > 6]))
            indicator_name = "Starvation Index"
        elif "disease_severity" in df.columns:
            avg_indicator = float(df["disease_severity"].mean())
            high_risk_regions = int(len(df[df["disease_severity"] > 7]))
            indicator_name = "Disease Severity"
        
        cluster_summary = df.groupby("cluster")["actual_demand"].mean().to_dict()

        domain_kpis = []
        if "vulnerability_index" in df.columns:
            severe_share = float((df["disaster_severity"] >= 7).mean() * 100) if "disaster_severity" in df.columns else 0
            infra_damage_avg = float(df["infrastructure_damage"].mean()) if "infrastructure_damage" in df.columns else 0
            domain_kpis = [
                {"label": "Severe Hazard Share", "value": round(severe_share, 2), "unit": "%"},
                {"label": "Avg Infrastructure Damage", "value": round(infra_damage_avg, 3), "unit": "index"},
                {"label": "High Vulnerability Nodes", "value": int(len(df[df["vulnerability_index"] > 0.8])), "unit": "regions"},
            ]
        elif "disease_severity" in df.columns:
            peak_density = float(df["patient_density"].max()) if "patient_density" in df.columns else 0
            avg_hospital_volume = float(df["hospital_volume"].mean()) if "hospital_volume" in df.columns else 0
            domain_kpis = [
                {"label": "Peak Patient Density", "value": round(peak_density, 2), "unit": "patients"},
                {"label": "Avg Hospital Capacity Proxy", "value": round(avg_hospital_volume, 2), "unit": "volume"},
                {"label": "Critical Severity Regions", "value": int(len(df[df["disease_severity"] >= 8])), "unit": "regions"},
            ]
        elif "starvation_index" in df.columns:
            logistics_burden = float(df["food_logistics_cost"].mean()) if "food_logistics_cost" in df.columns else 0
            spoilage_avg = float(df["food_spoilage_rate"].mean()) if "food_spoilage_rate" in df.columns else 0
            domain_kpis = [
                {"label": "Avg Logistics Cost", "value": round(logistics_burden, 2), "unit": "cost"},
                {"label": "Avg Spoilage Rate", "value": round(spoilage_avg, 3), "unit": "rate"},
                {"label": "Severe Hunger Regions", "value": int(len(df[df["starvation_index"] >= 8])), "unit": "regions"},
            ]
        
        return {
            "total_demand": total_demand,
            "avg_vulnerability": round(avg_indicator, 2),
            "indicator_name": indicator_name,
            "high_risk_regions": high_risk_regions,
            "region_count": len(df),
            "cluster_demand": cluster_summary,
            "operational_domain": domain,
            "domain_kpis": domain_kpis,
        }
    except Exception as e:
        return {"error": str(e)}

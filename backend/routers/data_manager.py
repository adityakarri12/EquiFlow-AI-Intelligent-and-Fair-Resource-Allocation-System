from fastapi import APIRouter, UploadFile, File, HTTPException
import io
import os
import pickle
import time
from typing import Dict, Any, List, Tuple

from fastapi import Depends
import numpy as np
import pandas as pd
import requests
from sklearn.ensemble import RandomForestRegressor
from sklearn.cluster import KMeans
from backend.routers.auth import require_roles
from backend.services.model_cache import invalidate_model_cache

router = APIRouter()
MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "models")
DATA_FILE = os.path.join(MODEL_DIR, "real_data.csv")
REQUEST_TIMEOUT = 20
REQUEST_TIMEOUT_TUPLE = (8, 40)
WORLD_BANK_RETRIES = 3
WORLD_BANK_MAX_PAGES = 8

DOMAIN_SOURCE_CATALOG: Dict[str, Dict[str, Dict[str, str]]] = {
    "DISASTER": {
        "NASA_EONET": {
            "kind": "api",
            "name": "NASA EONET Open Events",
            "description": "Active natural hazard events enriched to relief-priority indicators.",
        },
        "USGS_EARTHQUAKE": {
            "kind": "api",
            "name": "USGS Earthquake Feed",
            "description": "Recent global earthquake incidents transformed into disaster allocation features.",
        },
        "DEMO_DISASTER": {
            "kind": "demo",
            "name": "Demo Disaster Scenario Matrix",
            "description": "Synthetic disaster regions for offline demonstrations and stress testing.",
        },
    },
    "HEALTHCARE": {
        "DISEASESH_COUNTRIES": {
            "kind": "api",
            "name": "disease.sh Country Health Events",
            "description": "Country-level outbreak and healthcare pressure metrics.",
        },
        "WORLD_BANK_HEALTH": {
            "kind": "api",
            "name": "World Bank Health Indicators",
            "description": "Hospital beds and health expenditure proxies by country.",
        },
        "DEMO_HEALTHCARE": {
            "kind": "demo",
            "name": "Demo Healthcare Pressure Matrix",
            "description": "Synthetic healthcare demand data for testing and demos.",
        },
    },
    "FOOD": {
        "WORLD_BANK_FOOD_SECURITY": {
            "kind": "api",
            "name": "World Bank Food Security Indicators",
            "description": "Undernourishment and population vectors transformed into food demand signals.",
        },
        "WORLD_BANK_AGRI_OUTPUT": {
            "kind": "api",
            "name": "World Bank Agricultural Output Indicators",
            "description": "Food production index and population proxies mapped to logistics and spoilage factors.",
        },
        "DEMO_FOOD": {
            "kind": "demo",
            "name": "Demo Food Distribution Matrix",
            "description": "Synthetic famine and logistics scenarios for controlled simulation.",
        },
    },
}

DEFAULT_SOURCE_BY_DOMAIN = {
    "DISASTER": "NASA_EONET",
    "HEALTHCARE": "DISEASESH_COUNTRIES",
    "FOOD": "WORLD_BANK_FOOD_SECURITY",
}


def _safe_numeric(value: Any, default: float = 0.0) -> float:
    try:
        if value is None:
            return default
        return float(value)
    except (TypeError, ValueError):
        return default


def _normalize_domain(domain: str) -> str:
    normalized = (domain or "DISASTER").strip().upper()
    if normalized not in DOMAIN_SOURCE_CATALOG:
        raise HTTPException(status_code=400, detail=f"Unsupported domain: {domain}")
    return normalized


def _required_domain_features(domain: str) -> List[str]:
    if domain == "DISASTER":
        return ["population", "disaster_severity", "vulnerability_index", "infrastructure_damage"]
    if domain == "HEALTHCARE":
        return ["population", "hospital_volume", "disease_severity", "patient_density"]
    return ["population", "starvation_index", "food_logistics_cost", "food_spoilage_rate"]


def validate_and_clean_dataframe(df: pd.DataFrame, domain: str) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    report: Dict[str, Any] = {
        "rows_before": int(len(df)),
        "rows_after": 0,
        "duplicate_region_ids_removed": 0,
        "invalid_population_rows_removed": 0,
        "missing_feature_columns_added": [],
        "missing_value_imputations": {},
        "quality_score": 0.0,
    }

    cleaned = df.copy()

    if "region_id" not in cleaned.columns:
        cleaned["region_id"] = [f"Region_{i + 1}" for i in range(len(cleaned))]
        report["missing_feature_columns_added"].append("region_id")

    required_features = _required_domain_features(domain)
    for feature_name in required_features:
        if feature_name not in cleaned.columns:
            cleaned[feature_name] = 0.5
            report["missing_feature_columns_added"].append(feature_name)

    before_dupes = len(cleaned)
    cleaned = cleaned.drop_duplicates(subset=["region_id"], keep="first")
    report["duplicate_region_ids_removed"] = int(before_dupes - len(cleaned))

    if "population" in cleaned.columns:
        cleaned["population"] = pd.to_numeric(cleaned["population"], errors="coerce")
        before_pop = len(cleaned)
        cleaned = cleaned[cleaned["population"].fillna(0) > 0]
        report["invalid_population_rows_removed"] = int(before_pop - len(cleaned))

    for feature_name in required_features:
        cleaned[feature_name] = pd.to_numeric(cleaned[feature_name], errors="coerce")
        missing_count = int(cleaned[feature_name].isna().sum())
        if missing_count > 0:
            median_val = float(cleaned[feature_name].median()) if not cleaned[feature_name].dropna().empty else 0.5
            cleaned[feature_name] = cleaned[feature_name].fillna(median_val)
            report["missing_value_imputations"][feature_name] = missing_count

    cleaned = cleaned.reset_index(drop=True)
    report["rows_after"] = int(len(cleaned))

    base = 100.0
    base -= min(30.0, report["duplicate_region_ids_removed"] * 0.3)
    base -= min(35.0, report["invalid_population_rows_removed"] * 0.5)
    base -= min(20.0, len(report["missing_feature_columns_added"]) * 2.0)
    base -= min(15.0, sum(report["missing_value_imputations"].values()) * 0.08)
    report["quality_score"] = round(max(0.0, base), 2)

    return cleaned, report


def calculate_source_reliability(
    source_meta: Dict[str, str],
    quality_report: Dict[str, Any],
    fetch_ms: float,
    row_count: int,
) -> Dict[str, Any]:
    latency_score = max(0.0, 100 - (fetch_ms / 120))
    coverage_score = min(100.0, row_count / 6)
    quality_score = float(quality_report.get("quality_score", 0))
    source_kind_bonus = 8.0 if source_meta.get("kind") == "api" else 2.0

    reliability = (quality_score * 0.45) + (latency_score * 0.25) + (coverage_score * 0.20) + source_kind_bonus

    return {
        "overall_score": round(min(100.0, reliability), 2),
        "quality_score": round(quality_score, 2),
        "latency_score": round(latency_score, 2),
        "coverage_score": round(coverage_score, 2),
        "fetch_latency_ms": round(fetch_ms, 1),
        "row_count": int(row_count),
    }


def _request_json_with_retries(url: str, params: Dict[str, Any], retries: int = WORLD_BANK_RETRIES) -> Any:
    last_error = None
    for attempt in range(retries):
        try:
            response = requests.get(url, params=params, timeout=REQUEST_TIMEOUT_TUPLE)
            if response.status_code == 200:
                return response.json()
            last_error = Exception(f"HTTP {response.status_code}")
        except requests.exceptions.RequestException as exc:
            last_error = exc

        if attempt < retries - 1:
            # Exponential backoff to reduce transient timeout pressure.
            time.sleep(1.5 * (attempt + 1))

    raise Exception(f"Request failed after retries: {last_error}")


def train_and_save_pipeline(df: pd.DataFrame, domain: str = "DISASTER") -> Dict[str, Any]:
    domain = _normalize_domain(domain)

    if domain == "DISASTER":
        features = ["population", "disaster_severity", "vulnerability_index", "infrastructure_damage"]
        df["actual_demand"] = (
            (df["population"] * 0.005)
            + (df["disaster_severity"] * 800)
            + (df["vulnerability_index"] * 2000)
            + (df["infrastructure_damage"] * 3000)
        )
    elif domain == "HEALTHCARE":
        features = ["population", "hospital_volume", "disease_severity", "patient_density"]
        df["actual_demand"] = (
            (df["patient_density"] * 10)
            + (df["disease_severity"] * 1500)
            + (df["population"] * 0.002)
            - (df["hospital_volume"] * 500)
        )
    else:
        features = ["population", "starvation_index", "food_logistics_cost", "food_spoilage_rate"]
        df["actual_demand"] = (
            (df["starvation_index"] * 2500)
            + (df["population"] * 0.008)
            + (df["food_logistics_cost"] * 300)
            - (df["food_spoilage_rate"] * 1000)
        )

    for feature_name in features:
        if feature_name not in df.columns:
            df[feature_name] = 0.5

    df["actual_demand"] = df["actual_demand"].clip(lower=100)

    X = df[features]
    y = df["actual_demand"]

    rf_model = RandomForestRegressor(n_estimators=120, random_state=42)
    rf_model.fit(X, y)

    feature_importance_dict = dict(zip(features, rf_model.feature_importances_))

    kmeans = KMeans(n_clusters=4, random_state=42, n_init="auto")
    df["cluster"] = kmeans.fit_predict(X)

    with open(os.path.join(MODEL_DIR, "rf_model.pkl"), "wb") as f:
        pickle.dump(rf_model, f)
    with open(os.path.join(MODEL_DIR, "kmeans_model.pkl"), "wb") as f:
        pickle.dump(kmeans, f)
    with open(os.path.join(MODEL_DIR, "feature_importance.pkl"), "wb") as f:
        pickle.dump(feature_importance_dict, f)
    with open(os.path.join(MODEL_DIR, "active_domain.txt"), "w") as f:
        f.write(domain)

    df.to_csv(DATA_FILE, index=False)
    df.to_csv(os.path.join(MODEL_DIR, "simulated_data.csv"), index=False)
    invalidate_model_cache()

    return {
        "domain": domain,
        "rows": int(len(df)),
        "feature_set": features,
    }


# -------------------------------
# DISASTER SOURCES
# -------------------------------
def fetch_disaster_nasa_eonet() -> pd.DataFrame:
    response = requests.get(
        "https://eonet.gsfc.nasa.gov/api/v3/events",
        params={"limit": 200, "status": "open"},
        timeout=REQUEST_TIMEOUT,
    )
    if response.status_code != 200:
        raise Exception("NASA EONET request failed")

    events = response.json().get("events", [])
    rows: List[Dict[str, Any]] = []
    for idx, event in enumerate(events):
        category_count = len(event.get("categories", []))
        geometry_count = len(event.get("geometry", []))
        title = event.get("title") or f"Hazard Zone {idx + 1}"

        rows.append(
            {
                "region_id": title,
                "population": 80000 + (len(title) * 12000),
                "disaster_severity": min(10, 4 + category_count + (geometry_count * 0.2)),
                "vulnerability_index": min(1.0, 0.45 + (category_count * 0.08)),
                "infrastructure_damage": min(1.0, 0.35 + (geometry_count * 0.05)),
            }
        )

    if not rows:
        raise Exception("No usable NASA EONET events found")
    return pd.DataFrame(rows)


def fetch_disaster_usgs_earthquake() -> pd.DataFrame:
    response = requests.get(
        "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_month.geojson",
        timeout=REQUEST_TIMEOUT,
    )
    if response.status_code != 200:
        raise Exception("USGS earthquake request failed")

    features = response.json().get("features", [])
    rows: List[Dict[str, Any]] = []

    for idx, feature in enumerate(features[:250]):
        props = feature.get("properties", {})
        magnitude = _safe_numeric(props.get("mag"), 3.0)
        place = props.get("place") or f"Seismic Region {idx + 1}"

        # Magnitude-based proxy transforms for allocation features.
        severity = min(10, max(1.0, magnitude * 1.25))
        vulnerability = min(1.0, 0.30 + (severity / 14.0))
        infra_damage = min(1.0, 0.22 + (severity / 12.0))

        rows.append(
            {
                "region_id": place,
                "population": int(50000 + (severity * 30000)),
                "disaster_severity": round(severity, 2),
                "vulnerability_index": round(vulnerability, 3),
                "infrastructure_damage": round(infra_damage, 3),
            }
        )

    if not rows:
        raise Exception("No usable USGS earthquake events found")
    return pd.DataFrame(rows)


def generate_demo_disaster() -> pd.DataFrame:
    rows = []
    for i in range(140):
        population = np.random.randint(20000, 1300000)
        rows.append(
            {
                "region_id": f"Disaster Corridor {i + 1}",
                "population": population,
                "disaster_severity": np.random.randint(2, 10),
                "vulnerability_index": round(np.random.uniform(0.12, 1.0), 3),
                "infrastructure_damage": round(np.random.uniform(0.10, 1.0), 3),
            }
        )
    return pd.DataFrame(rows)


# -------------------------------
# HEALTHCARE SOURCES
# -------------------------------
def fetch_health_diseasesh() -> pd.DataFrame:
    response = requests.get("https://disease.sh/v3/covid-19/countries", timeout=REQUEST_TIMEOUT)
    if response.status_code != 200:
        raise Exception("disease.sh request failed")

    countries = response.json()
    rows: List[Dict[str, Any]] = []
    for item in countries:
        population = int(_safe_numeric(item.get("population"), 0))
        if population < 10000:
            continue

        country = item.get("country") or "Unknown"
        active_cases = _safe_numeric(item.get("active"), 0)
        critical = _safe_numeric(item.get("critical"), 0)
        recovered = _safe_numeric(item.get("recovered"), 0)

        patient_density = (active_cases / max(1, population)) * 100000 + (critical * 0.2)
        disease_severity = min(10.0, (critical / max(1, active_cases + recovered)) * 600 + 2)
        hospital_volume = max(1.0, population / 12000)

        rows.append(
            {
                "region_id": country,
                "population": population,
                "hospital_volume": round(hospital_volume, 2),
                "disease_severity": round(disease_severity, 2),
                "patient_density": round(patient_density, 2),
            }
        )

    if not rows:
        raise Exception("No usable disease.sh country records found")
    return pd.DataFrame(rows)


def fetch_health_world_bank() -> pd.DataFrame:
    url = "https://api.worldbank.org/v2/country/all/indicator/SH.MED.BEDS.ZS"
    response = requests.get(
        url,
        params={"format": "json", "date": "2021", "per_page": 1200},
        timeout=REQUEST_TIMEOUT,
    )
    if response.status_code != 200:
        raise Exception("World Bank health indicator request failed")

    payload = response.json()
    if not isinstance(payload, list) or len(payload) < 2:
        raise Exception("Unexpected World Bank health response")

    rows: List[Dict[str, Any]] = []
    for item in payload[1]:
        country = item.get("country", {}).get("value")
        beds_per_1k = _safe_numeric(item.get("value"), -1)
        if not country or beds_per_1k < 0:
            continue

        # Convert indicator into healthcare demand proxies.
        population = int(250000 + (max(0.2, 4.0 - min(4.0, beds_per_1k)) * 400000))
        hospital_volume = max(1.0, beds_per_1k * 180)
        disease_severity = min(10.0, max(1.5, (4.0 - min(4.0, beds_per_1k)) * 2.1))
        patient_density = min(1800.0, 280 + (disease_severity * 110))

        rows.append(
            {
                "region_id": country,
                "population": population,
                "hospital_volume": round(hospital_volume, 2),
                "disease_severity": round(disease_severity, 2),
                "patient_density": round(patient_density, 2),
            }
        )

    if not rows:
        raise Exception("No usable World Bank health records found")
    return pd.DataFrame(rows)


def generate_demo_healthcare() -> pd.DataFrame:
    rows = []
    for i in range(140):
        population = np.random.randint(70000, 7000000)
        rows.append(
            {
                "region_id": f"Healthcare Network {i + 1}",
                "population": population,
                "hospital_volume": np.random.randint(20, 900),
                "disease_severity": round(np.random.uniform(1.0, 10.0), 2),
                "patient_density": round(np.random.uniform(45.0, 1900.0), 2),
            }
        )
    return pd.DataFrame(rows)


# -------------------------------
# FOOD SOURCES
# -------------------------------
def _fetch_world_bank_indicator(indicator: str, date: str = "2022", per_page: int = 1500) -> List[Dict[str, Any]]:
    base_url = f"https://api.worldbank.org/v2/country/all/indicator/{indicator}"
    params = {"format": "json", "date": date, "per_page": min(per_page, 600), "page": 1}

    first_payload = _request_json_with_retries(base_url, params)
    if not isinstance(first_payload, list) or len(first_payload) < 2:
        return []

    meta = first_payload[0] if isinstance(first_payload[0], dict) else {}
    total_pages = int(_safe_numeric(meta.get("pages"), 1))
    total_pages = max(1, min(total_pages, WORLD_BANK_MAX_PAGES))

    rows: List[Dict[str, Any]] = list(first_payload[1])

    for page in range(2, total_pages + 1):
        params["page"] = page
        payload = _request_json_with_retries(base_url, params)
        if not isinstance(payload, list) or len(payload) < 2:
            continue
        rows.extend(payload[1])

    return rows


def fetch_food_world_bank_security() -> pd.DataFrame:
    population_items = _fetch_world_bank_indicator("SP.POP.TOTL")
    undernourished_items = _fetch_world_bank_indicator("SN.ITK.DEFC.ZS")

    undernourished_by_code: Dict[str, float] = {}
    for item in undernourished_items:
        code = item.get("countryiso3code")
        value = _safe_numeric(item.get("value"), -1)
        if code and value >= 0:
            undernourished_by_code[code] = value

    rows: List[Dict[str, Any]] = []
    for item in population_items:
        code = item.get("countryiso3code")
        country = item.get("country", {}).get("value")
        population = int(_safe_numeric(item.get("value"), 0))
        if not code or not country or population < 20000:
            continue

        hunger_pct = undernourished_by_code.get(code, 8.0)
        starvation_index = min(10.0, max(1.0, hunger_pct / 2.0))
        logistics_cost = min(95.0, 8 + (starvation_index * 4.2))
        spoilage_rate = min(0.55, 0.04 + (starvation_index * 0.03))

        rows.append(
            {
                "region_id": country,
                "population": population,
                "starvation_index": round(starvation_index, 2),
                "food_logistics_cost": round(logistics_cost, 2),
                "food_spoilage_rate": round(spoilage_rate, 3),
            }
        )

    if not rows:
        raise Exception("No usable World Bank food-security records found")
    return pd.DataFrame(rows)


def fetch_food_world_bank_agri_output() -> pd.DataFrame:
    population_items = _fetch_world_bank_indicator("SP.POP.TOTL")
    food_production_items = _fetch_world_bank_indicator("AG.PRD.FOOD.XD")

    food_prod_by_code: Dict[str, float] = {}
    for item in food_production_items:
        code = item.get("countryiso3code")
        value = _safe_numeric(item.get("value"), -1)
        if code and value >= 0:
            food_prod_by_code[code] = value

    rows: List[Dict[str, Any]] = []
    for item in population_items:
        code = item.get("countryiso3code")
        country = item.get("country", {}).get("value")
        population = int(_safe_numeric(item.get("value"), 0))
        if not code or not country or population < 20000:
            continue

        food_output_index = food_prod_by_code.get(code)
        if food_output_index is None:
            continue

        starvation_index = min(10.0, max(1.0, (130 - min(180, food_output_index)) / 14.0))
        logistics_cost = min(100.0, 9 + (starvation_index * 4.8))
        spoilage_rate = min(0.6, 0.05 + (starvation_index * 0.03))

        rows.append(
            {
                "region_id": country,
                "population": population,
                "starvation_index": round(starvation_index, 2),
                "food_logistics_cost": round(logistics_cost, 2),
                "food_spoilage_rate": round(spoilage_rate, 3),
            }
        )

    if not rows:
        raise Exception("No usable World Bank agriculture records found")
    return pd.DataFrame(rows)


def generate_demo_food() -> pd.DataFrame:
    rows = []
    for i in range(140):
        population = np.random.randint(20000, 2800000)
        rows.append(
            {
                "region_id": f"Food Logistics Zone {i + 1}",
                "population": population,
                "starvation_index": round(np.random.uniform(1.2, 10.0), 2),
                "food_logistics_cost": round(np.random.uniform(8.0, 90.0), 2),
                "food_spoilage_rate": round(np.random.uniform(0.04, 0.55), 3),
            }
        )
    return pd.DataFrame(rows)


def _resolve_domain_source(domain: str, source: str) -> Tuple[pd.DataFrame, str]:
    domain = _normalize_domain(domain)
    source = (source or "").strip().upper()

    if not source:
        source = DEFAULT_SOURCE_BY_DOMAIN[domain]

    if domain == "DISASTER":
        handlers = {
            "NASA_EONET": fetch_disaster_nasa_eonet,
            "USGS_EARTHQUAKE": fetch_disaster_usgs_earthquake,
            "DEMO_DISASTER": generate_demo_disaster,
        }
    elif domain == "HEALTHCARE":
        handlers = {
            "DISEASESH_COUNTRIES": fetch_health_diseasesh,
            "WORLD_BANK_HEALTH": fetch_health_world_bank,
            "DEMO_HEALTHCARE": generate_demo_healthcare,
        }
    else:
        handlers = {
            "WORLD_BANK_FOOD_SECURITY": fetch_food_world_bank_security,
            "WORLD_BANK_AGRI_OUTPUT": fetch_food_world_bank_agri_output,
            "DEMO_FOOD": generate_demo_food,
        }

    if source not in handlers:
        raise HTTPException(status_code=400, detail=f"Source '{source}' is not valid for domain '{domain}'")

    return handlers[source](), source


@router.get("/sources")
def get_domain_sources() -> Dict[str, Any]:
    return {
        "default_source_by_domain": DEFAULT_SOURCE_BY_DOMAIN,
        "catalog": DOMAIN_SOURCE_CATALOG,
    }


@router.post("/switch-api")
def switch_api(
    payload: Dict[str, Any],
    _: Dict[str, Any] = Depends(require_roles({"Admin", "Analyst"})),
) -> Dict[str, Any]:
    domain = _normalize_domain(payload.get("domain", "DISASTER"))
    source = (payload.get("source") or "").strip().upper()

    try:
        fetch_started = time.time()
        df, resolved_source = _resolve_domain_source(domain, source)
        fetch_elapsed_ms = (time.time() - fetch_started) * 1000

        cleaned_df, quality_report = validate_and_clean_dataframe(df, domain)
        training_summary = train_and_save_pipeline(cleaned_df, domain)

        source_meta = DOMAIN_SOURCE_CATALOG[domain][resolved_source]
        reliability = calculate_source_reliability(
            source_meta,
            quality_report,
            fetch_elapsed_ms,
            len(cleaned_df),
        )

        return {
            "message": f"Pipeline retrained successfully for {domain}",
            "domain": domain,
            "source": resolved_source,
            "rows": training_summary["rows"],
            "feature_set": training_summary["feature_set"],
            "source_meta": source_meta,
            "quality_report": quality_report,
            "reliability": reliability,
        }
    except HTTPException:
        raise
    except Exception as exc:
        requested_source = source or DEFAULT_SOURCE_BY_DOMAIN.get(domain, "")
        if domain == "FOOD" and requested_source == "WORLD_BANK_FOOD_SECURITY":
            try:
                fallback_source = "WORLD_BANK_AGRI_OUTPUT"
                fallback_df, fallback_resolved = _resolve_domain_source(domain, fallback_source)
                fetch_elapsed_ms = (time.time() - fetch_started) * 1000
                cleaned_df, quality_report = validate_and_clean_dataframe(fallback_df, domain)
                training_summary = train_and_save_pipeline(cleaned_df, domain)
                source_meta = DOMAIN_SOURCE_CATALOG[domain][fallback_resolved]
                reliability = calculate_source_reliability(
                    source_meta,
                    quality_report,
                    fetch_elapsed_ms,
                    len(cleaned_df),
                )
                return {
                    "message": "Primary source timed out; automatically switched to fallback food API.",
                    "domain": domain,
                    "source": fallback_resolved,
                    "rows": training_summary["rows"],
                    "feature_set": training_summary["feature_set"],
                    "source_meta": source_meta,
                    "quality_report": quality_report,
                    "reliability": reliability,
                    "fallback_from": "WORLD_BANK_FOOD_SECURITY",
                    "fallback_reason": str(exc),
                }
            except Exception:
                pass
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/upload-dataset")
async def upload_dataset(
    file: UploadFile = File(...),
    _: Dict[str, Any] = Depends(require_roles({"Admin", "Analyst"})),
) -> Dict[str, Any]:
    try:
        contents = await file.read()
        df = pd.read_csv(io.StringIO(contents.decode("utf-8")))

        domain = "DISASTER"
        if "starvation_index" in df.columns:
            domain = "FOOD"
        if "disease_severity" in df.columns:
            domain = "HEALTHCARE"

        cleaned_df, quality_report = validate_and_clean_dataframe(df, domain)
        training_summary = train_and_save_pipeline(cleaned_df, domain)
        return {
            "message": f"CSV uploaded and model retrained for {domain}",
            "rows": training_summary["rows"],
            "domain": domain,
            "feature_set": training_summary["feature_set"],
            "source": "UPLOADED_DATASET",
            "quality_report": quality_report,
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))

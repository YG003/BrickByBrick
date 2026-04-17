"""BrickByBrick — FastAPI backend for London Property Price Dashboard."""
from fastapi import FastAPI, Query, Depends
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional
import pandas as pd
import numpy as np
from pydantic import BaseModel
from data import load_data, apply_filters

app = FastAPI(title="BrickByBrick API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["GET"],
    allow_headers=["*"],
)


class FilterParams(BaseModel):
    year_start: Optional[int] = None
    year_end: Optional[int] = None
    boroughs: Optional[str] = None
    property_types: Optional[str] = None
    tenures: Optional[str] = None


def get_params(
    year_start: Optional[int] = Query(None),
    year_end: Optional[int] = Query(None),
    boroughs: Optional[str] = Query(None),
    property_types: Optional[str] = Query(None),
    tenures: Optional[str] = Query(None),
) -> FilterParams:
    return FilterParams(
        year_start=year_start, year_end=year_end,
        boroughs=boroughs, property_types=property_types, tenures=tenures
    )


def safe_float(v):
    if v is None:
        return None
    try:
        f = float(v)
        return None if (f != f or abs(f) == float('inf')) else f
    except (TypeError, ValueError):
        return None


# ── /api/filters/options ──────────────────────────────────────────────────────

@app.get("/api/filters/options")
def filter_options():
    df = load_data()
    return {
        "boroughs": sorted(df["borough"].dropna().unique().tolist()),
        "property_types": sorted(df["property_type"].dropna().unique().tolist()),
        "tenures": sorted(df["tenure"].dropna().unique().tolist()),
        "year_min": int(df["year"].min()),
        "year_max": int(df["year"].max()),
    }


# ── /api/summary ─────────────────────────────────────────────────────────────

@app.get("/api/summary")
def summary(params: FilterParams = Query(...)):
    df = apply_filters(load_data(), params)
    if df.empty:
        return {"total_transactions": 0, "median_price": None, "average_price": None,
                "yoy_change_percent": None, "volume_change_percent": None, "recent_year": None}

    recent_year = int(df["year"].max())
    prev_year = recent_year - 1

    recent = df[df["year"] == recent_year]["price"]
    prev = df[df["year"] == prev_year]["price"]

    yoy = None
    vol_change = None
    if len(prev) > 0:
        yoy = safe_float(((recent.median() - prev.median()) / prev.median()) * 100)
        vol_change = safe_float(((len(recent) - len(prev)) / len(prev)) * 100)

    return {
        "total_transactions": len(df),
        "median_price": safe_float(df["price"].median()),
        "average_price": safe_float(df["price"].mean()),
        "yoy_change_percent": yoy,
        "volume_change_percent": vol_change,
        "recent_year": recent_year,
    }


# ── /api/trends/yearly ───────────────────────────────────────────────────────

@app.get("/api/trends/yearly")
def trends_yearly(params: FilterParams = Query(...)):
    df = apply_filters(load_data(), params)
    grouped = df.groupby("year", observed=True)["price"].agg(
        median="median", average="mean", count="count"
    ).reset_index()
    return [
        {"year": int(r.year), "median": safe_float(r.median),
         "average": safe_float(r.average), "count": int(r.count)}
        for r in grouped.itertuples()
    ]


# ── /api/trends/by-type ──────────────────────────────────────────────────────

@app.get("/api/trends/by-type")
def trends_by_type(params: FilterParams = Query(...)):
    df = apply_filters(load_data(), params)
    grouped = df.groupby(["year", "property_type"], observed=True)["price"].median().reset_index()
    grouped.columns = ["year", "property_type", "median"]
    return [
        {"year": int(r.year), "property_type": r.property_type, "median": safe_float(r.median)}
        for r in grouped.itertuples()
    ]


# ── /api/boroughs/map ────────────────────────────────────────────────────────

@app.get("/api/boroughs/map")
def boroughs_map(params: FilterParams = Query(...)):
    """All 33 boroughs with median price — used by the choropleth map."""
    df = apply_filters(load_data(), params)
    result = (
        df.groupby("borough", observed=True)["price"]
        .agg(median="median", count="count")
        .reset_index()
    )
    return [
        {"borough": r.borough, "median": safe_float(r.median), "count": int(r.count)}
        for r in result.itertuples()
    ]


# ── /api/boroughs/rankings ───────────────────────────────────────────────────

@app.get("/api/boroughs/rankings")
def borough_rankings(
    sort_by: str = Query("highest"),
    limit: int = Query(15),
    params: FilterParams = Depends(get_params),
):
    df = apply_filters(load_data(), params)

    if sort_by == "growth":
        recent = int(df["year"].max())
        prev = recent - 5
        r = df[df["year"] == recent].groupby("borough", observed=True)["price"].median()
        p = df[df["year"] == prev].groupby("borough", observed=True)["price"].median()
        growth = ((r - p) / p * 100).dropna().sort_values(ascending=False).head(limit)
        return [{"borough": str(b), "value": safe_float(v), "rank": i+1}
                for i, (b, v) in enumerate(growth.items())]

    if sort_by == "entry":
        ranked = df.groupby("borough", observed=True)["price"].quantile(0.25).sort_values().head(limit)
    else:  # highest
        ranked = df.groupby("borough", observed=True)["price"].median().sort_values(ascending=False).head(limit)

    return [{"borough": str(b), "value": safe_float(v), "rank": i+1}
            for i, (b, v) in enumerate(ranked.items())]


# ── /api/distribution/brackets ──────────────────────────────────────────────

@app.get("/api/distribution/brackets")
def distribution_brackets(params: FilterParams = Query(...)):
    df = apply_filters(load_data(), params)
    brackets = [0, 100_000, 200_000, 300_000, 500_000, 750_000, 1_000_000, 2_000_000, float("inf")]
    labels = ["<100k", "100-200k", "200-300k", "300-500k", "500-750k", "750k-1m", "1m-2m", ">2m"]
    df["bracket"] = pd.cut(df["price"], bins=brackets, labels=labels, right=False)
    counts = df["bracket"].value_counts().reindex(labels, fill_value=0)
    total = counts.sum()
    return [{"bracket": lbl, "count": int(c), "percentage": safe_float(c / total * 100) if total else 0}
            for lbl, c in counts.items()]


# ── /api/distribution/stats ─────────────────────────────────────────────────

@app.get("/api/distribution/stats")
def distribution_stats(params: FilterParams = Query(...)):
    df = apply_filters(load_data(), params)
    s = df["price"]
    return {
        "mean": safe_float(s.mean()),
        "median": safe_float(s.median()),
        "std_dev": safe_float(s.std()),
        "skewness": safe_float(s.skew()),
        "kurtosis": safe_float(s.kurt()),
        "volatility": safe_float(s.std() / s.mean() * 100) if s.mean() else None,
        "min": safe_float(s.min()),
        "max": safe_float(s.max()),
        "q1": safe_float(s.quantile(0.25)),
        "q3": safe_float(s.quantile(0.75)),
    }


# ── /api/tenure/by-borough ──────────────────────────────────────────────────

@app.get("/api/tenure/by-borough")
def tenure_by_borough(params: FilterParams = Query(...)):
    df = apply_filters(load_data(), params)
    # Normalise tenure values
    df = df.copy()
    df["tenure_norm"] = df["tenure"].str.lower().map(
        lambda x: "freehold" if "freehold" in str(x) else "leasehold"
    )
    pivot = (
        df.groupby(["borough", "tenure_norm"], observed=True)
        .size()
        .unstack(fill_value=0)
    )
    pivot["total"] = pivot.sum(axis=1)
    pivot["freehold"] = (pivot.get("freehold", 0) / pivot["total"] * 100).round(1)
    pivot["leasehold"] = (pivot.get("leasehold", 0) / pivot["total"] * 100).round(1)
    pivot = pivot.sort_values("leasehold", ascending=False).head(20)
    return [
        {"borough": b, "freehold": safe_float(r["freehold"]), "leasehold": safe_float(r["leasehold"])}
        for b, r in pivot.iterrows()
    ]


# ── /api/boroughs/trends ────────────────────────────────────────────────────

@app.get("/api/boroughs/trends")
def boroughs_trends(
    boroughs: str = Query(...),
    year_start: Optional[int] = Query(None),
    year_end: Optional[int] = Query(None),
):
    """Yearly median price per borough for a list of boroughs (comma-separated)."""
    df = load_data()
    if year_start:
        df = df[df["year"] >= year_start]
    if year_end:
        df = df[df["year"] <= year_end]
    borough_list = [b.strip() for b in boroughs.split(",")]
    df = df[df["borough"].isin(borough_list)]
    for col in df.select_dtypes("category").columns:
        df[col] = df[col].cat.remove_unused_categories()
    grouped = (
        df.groupby(["year", "borough"], observed=True)["price"]
        .median()
        .reset_index()
    )
    grouped.columns = ["year", "borough", "median"]
    return [
        {"year": int(r.year), "borough": r.borough, "median": safe_float(r.median)}
        for r in grouped.itertuples()
    ]


# ── /api/growth/yoy ─────────────────────────────────────────────────────────

@app.get("/api/growth/yoy")
def growth_yoy(params: FilterParams = Query(...)):
    df = apply_filters(load_data(), params)
    yearly = df.groupby("year", observed=True)["price"].median().sort_index()
    yoy = yearly.pct_change() * 100
    return [
        {"year": int(yr), "growth_percent": safe_float(g)}
        for yr, g in yoy.items()
        if safe_float(g) is not None
    ]

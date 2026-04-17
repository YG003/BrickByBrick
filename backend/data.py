"""Data loading and filtering for BrickByBrick."""
import pandas as pd
from pathlib import Path

DATA_PATH = Path(__file__).parent.parent / "london_property_data.parquet"

# Only the 5 columns the API actually uses — drops unused string columns
# so pandas doesn't allocate memory for them.
_COLUMNS = ["price", "year", "borough", "property_type_label", "duration_label"]


def _load() -> pd.DataFrame:
    df = pd.read_parquet(DATA_PATH, columns=_COLUMNS)
    # Rename label columns to the names used throughout main.py
    df = df.rename(columns={
        "property_type_label": "property_type",
        "duration_label": "tenure",
    })
    # Convert string columns to categoricals — ~10x less memory, faster groupby
    for col in ("borough", "property_type", "tenure"):
        df[col] = df[col].astype("category")
    return df


# Eager load once at import time so the first HTTP request isn't slow
_DF: pd.DataFrame = _load()


def load_data() -> pd.DataFrame:
    return _DF


def apply_filters(df: pd.DataFrame, params) -> pd.DataFrame:
    if params.year_start:
        df = df[df["year"] >= params.year_start]
    if params.year_end:
        df = df[df["year"] <= params.year_end]
    if params.boroughs:
        borough_list = [b.strip() for b in params.boroughs.split(",")]
        df = df[df["borough"].isin(borough_list)]
    if params.property_types:
        pt_list = [p.strip() for p in params.property_types.split(",")]
        df = df[df["property_type"].isin(pt_list)]
    if params.tenures:
        t_list = [t.strip() for t in params.tenures.split(",")]
        df = df[df["tenure"].isin(t_list)]
    # Remove unused categories so groupby() only returns actually-present values
    for col in df.select_dtypes("category").columns:
        df[col] = df[col].cat.remove_unused_categories()
    return df

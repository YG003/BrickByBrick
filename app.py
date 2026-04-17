"""
BrickByBrick - London Property Price Dashboard
================================================
Interactive Streamlit dashboard analysing HM Land Registry
Price Paid data for London boroughs (1995-2026).

Usage:
    streamlit run app.py

Data source: HM Land Registry Price Paid Data
Contains HM Land Registry data © Crown copyright and database right 2021.
Licensed under the Open Government Licence v3.0.
"""

import streamlit as st
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go

# ──────────────────────────────────────────────
# Page Configuration
# ──────────────────────────────────────────────

st.set_page_config(
    page_title="BrickByBrick — London Property Prices",
    page_icon="🧱",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ──────────────────────────────────────────────
# Custom Styling
# ──────────────────────────────────────────────

st.markdown("""
<style>
    /* Import fonts */
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=DM+Serif+Display&display=swap');

    /* Main background and text */
    .stApp {
        font-family: 'DM Sans', sans-serif;
    }

    /* Title styling */
    h1 {
        font-family: 'DM Serif Display', serif !important;
        letter-spacing: -0.02em;
    }

    h2, h3 {
        font-family: 'DM Sans', sans-serif !important;
        font-weight: 700 !important;
    }

    /* Metric cards */
    [data-testid="stMetric"] {
        background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
        padding: 1rem 1.25rem;
        border-radius: 12px;
        border-left: 4px solid #e94560;
    }

    [data-testid="stMetricLabel"] {
        color: #a0a0b8 !important;
        font-size: 0.85rem !important;
        font-weight: 500 !important;
    }

    [data-testid="stMetricValue"] {
        color: #ffffff !important;
        font-family: 'DM Sans', sans-serif !important;
        font-weight: 700 !important;
    }

    [data-testid="stMetricDelta"] {
        font-weight: 500 !important;
    }

    /* Sidebar styling */
    [data-testid="stSidebar"] {
        background: linear-gradient(180deg, #0f0f1a 0%, #1a1a2e 100%);
    }

    [data-testid="stSidebar"] h1 {
        color: #e94560 !important;
        font-size: 1.8rem !important;
    }

    /* Divider */
    hr {
        border-color: #2a2a4a !important;
    }
</style>
""", unsafe_allow_html=True)

# ──────────────────────────────────────────────
# Data Loading (cached for performance)
# ──────────────────────────────────────────────

@st.cache_data
def load_data():
    """Load and prepare the London property dataset."""
    df = pd.read_parquet("london_property_data.parquet")
    df["date_of_transfer"] = pd.to_datetime(df["date_of_transfer"])
    return df


df = load_data()

# ──────────────────────────────────────────────
# Sidebar — Filters
# ──────────────────────────────────────────────

with st.sidebar:
    st.title("🧱 BrickByBrick")
    st.caption("London Property Price Analysis")
    st.divider()

    # Year range filter
    st.subheader("📅 Time Period")
    year_min, year_max = int(df["year"].min()), int(df["year"].max())
    year_range = st.slider(
        "Select year range",
        min_value=year_min,
        max_value=year_max,
        value=(2015, year_max),
        help="Filter transactions by year",
    )

    st.divider()

    # Borough filter
    st.subheader("📍 Boroughs")
    all_boroughs = sorted(df["borough"].unique())

    borough_preset = st.radio(
        "Quick select",
        ["All Boroughs", "Inner London", "Outer London", "Custom"],
        horizontal=True,
    )

    # Define inner/outer London
    inner_london = [
        "Camden", "City Of London", "City Of Westminster",
        "Hackney", "Hammersmith And Fulham", "Haringey", "Islington",
        "Kensington And Chelsea", "Lambeth", "Lewisham", "Newham",
        "Southwark", "Tower Hamlets", "Wandsworth",
    ]
    outer_london = [b for b in all_boroughs if b not in inner_london]

    if borough_preset == "All Boroughs":
        selected_boroughs = all_boroughs
    elif borough_preset == "Inner London":
        selected_boroughs = inner_london
    elif borough_preset == "Outer London":
        selected_boroughs = outer_london
    else:
        selected_boroughs = st.multiselect(
            "Choose boroughs",
            options=all_boroughs,
            default=["Hackney", "Camden", "Croydon", "Bromley"],
        )

    st.divider()

    # Property type filter
    st.subheader("🏠 Property Type")
    all_types = sorted(df["property_type_label"].unique())
    selected_types = st.multiselect(
        "Select property types",
        options=all_types,
        default=all_types,
    )

    st.divider()

    # Tenure filter
    st.subheader("📋 Tenure")
    all_tenures = sorted(df["duration_label"].dropna().unique())
    selected_tenures = st.multiselect(
        "Select tenure type",
        options=all_tenures,
        default=all_tenures,
    )

    st.divider()
    st.caption(
        "Data: HM Land Registry Price Paid Data\n\n"
        "© Crown copyright and database right 2021.\n"
        "Licensed under the Open Government Licence v3.0."
    )

# ──────────────────────────────────────────────
# Apply Filters
# ──────────────────────────────────────────────

filtered_df = df[
    (df["year"] >= year_range[0])
    & (df["year"] <= year_range[1])
    & (df["borough"].isin(selected_boroughs))
    & (df["property_type_label"].isin(selected_types))
    & (df["duration_label"].isin(selected_tenures))
].copy()

# ──────────────────────────────────────────────
# Main Dashboard
# ──────────────────────────────────────────────

st.title("London Property Prices")
st.markdown(
    f"Analysing **{len(filtered_df):,}** transactions across "
    f"**{filtered_df['borough'].nunique()}** boroughs "
    f"({year_range[0]}–{year_range[1]})"
)

# ── Key Metrics Row ──
if len(filtered_df) > 0:
    avg_price = filtered_df["price"].mean()
    median_price = filtered_df["price"].median()
    total_transactions = len(filtered_df)

    # Calculate YoY change for the most recent complete year
    recent_year = year_range[1] if year_range[1] < 2026 else 2025
    prev_year = recent_year - 1
    recent_median = filtered_df[filtered_df["year"] == recent_year]["price"].median()
    prev_median = filtered_df[filtered_df["year"] == prev_year]["price"].median()

    if pd.notna(recent_median) and pd.notna(prev_median) and prev_median > 0:
        yoy_change = ((recent_median - prev_median) / prev_median) * 100
        yoy_delta = f"{yoy_change:+.1f}%"
    else:
        yoy_delta = None

    col1, col2, col3, col4 = st.columns(4)
    with col1:
        st.metric("Median Price", f"£{median_price:,.0f}")
    with col2:
        st.metric("Average Price", f"£{avg_price:,.0f}")
    with col3:
        st.metric("Total Transactions", f"{total_transactions:,}")
    with col4:
        st.metric(
            f"YoY Change ({recent_year})",
            f"£{recent_median:,.0f}" if pd.notna(recent_median) else "N/A",
            delta=yoy_delta,
        )

    st.divider()

    # ──────────────────────────────────────────
    # Chart 1: Price Trends Over Time
    # ──────────────────────────────────────────

    st.subheader("Price Trends Over Time")

    trend_tab1, trend_tab2 = st.tabs(["Overall Trend", "By Property Type"])

    with trend_tab1:
        yearly_stats = (
            filtered_df.groupby("year")["price"]
            .agg(["median", "mean", "count"])
            .reset_index()
        )
        yearly_stats.columns = ["Year", "Median Price", "Average Price", "Transactions"]

        fig_trend = go.Figure()
        fig_trend.add_trace(
            go.Scatter(
                x=yearly_stats["Year"],
                y=yearly_stats["Median Price"],
                mode="lines+markers",
                name="Median Price",
                line=dict(color="#e94560", width=3),
                marker=dict(size=6),
            )
        )
        fig_trend.add_trace(
            go.Scatter(
                x=yearly_stats["Year"],
                y=yearly_stats["Average Price"],
                mode="lines+markers",
                name="Average Price",
                line=dict(color="#0f3460", width=2, dash="dot"),
                marker=dict(size=4),
            )
        )
        fig_trend.update_layout(
            yaxis_title="Price (£)",
            xaxis_title="Year",
            hovermode="x unified",
            template="plotly_dark",
            paper_bgcolor="rgba(0,0,0,0)",
            plot_bgcolor="rgba(26,26,46,0.3)",
            font=dict(family="DM Sans"),
            legend=dict(orientation="h", yanchor="bottom", y=1.02),
            yaxis=dict(tickformat="£,.0f", gridcolor="rgba(255,255,255,0.05)"),
            xaxis=dict(gridcolor="rgba(255,255,255,0.05)"),
            height=450,
        )
        st.plotly_chart(fig_trend, use_container_width=True)

    with trend_tab2:
        yearly_by_type = (
            filtered_df.groupby(["year", "property_type_label"])["price"]
            .median()
            .reset_index()
        )
        yearly_by_type.columns = ["Year", "Property Type", "Median Price"]

        type_colors = {
            "Detached": "#e94560",
            "Semi-Detached": "#0f3460",
            "Terraced": "#533483",
            "Flat": "#16213e",
        }

        fig_type_trend = px.line(
            yearly_by_type,
            x="Year",
            y="Median Price",
            color="Property Type",
            color_discrete_map=type_colors,
            markers=True,
        )
        fig_type_trend.update_layout(
            yaxis_title="Median Price (£)",
            xaxis_title="Year",
            hovermode="x unified",
            template="plotly_dark",
            paper_bgcolor="rgba(0,0,0,0)",
            plot_bgcolor="rgba(26,26,46,0.3)",
            font=dict(family="DM Sans"),
            legend=dict(orientation="h", yanchor="bottom", y=1.02),
            yaxis=dict(tickformat="£,.0f", gridcolor="rgba(255,255,255,0.05)"),
            xaxis=dict(gridcolor="rgba(255,255,255,0.05)"),
            height=450,
        )
        st.plotly_chart(fig_type_trend, use_container_width=True)

    st.divider()

    # ──────────────────────────────────────────
    # Chart 2: Borough Comparison
    # ──────────────────────────────────────────

    st.subheader("Borough Comparison")

    borough_tab1, borough_tab2 = st.tabs(["Median Prices", "Transaction Volume"])

    with borough_tab1:
        borough_median = (
            filtered_df.groupby("borough")["price"]
            .median()
            .sort_values(ascending=True)
            .reset_index()
        )
        borough_median.columns = ["Borough", "Median Price"]

        fig_borough = px.bar(
            borough_median,
            x="Median Price",
            y="Borough",
            orientation="h",
            color="Median Price",
            color_continuous_scale=["#16213e", "#0f3460", "#533483", "#e94560"],
        )
        fig_borough.update_layout(
            xaxis_title="Median Price (£)",
            yaxis_title="",
            template="plotly_dark",
            paper_bgcolor="rgba(0,0,0,0)",
            plot_bgcolor="rgba(26,26,46,0.3)",
            font=dict(family="DM Sans"),
            xaxis=dict(tickformat="£,.0f", gridcolor="rgba(255,255,255,0.05)"),
            coloraxis_showscale=False,
            height=max(400, len(borough_median) * 28),
        )
        st.plotly_chart(fig_borough, use_container_width=True)

    with borough_tab2:
        borough_volume = (
            filtered_df.groupby("borough")
            .size()
            .sort_values(ascending=True)
            .reset_index(name="Transactions")
        )

        fig_volume = px.bar(
            borough_volume,
            x="Transactions",
            y="borough",
            orientation="h",
            color="Transactions",
            color_continuous_scale=["#16213e", "#0f3460", "#533483", "#e94560"],
        )
        fig_volume.update_layout(
            xaxis_title="Number of Transactions",
            yaxis_title="",
            template="plotly_dark",
            paper_bgcolor="rgba(0,0,0,0)",
            plot_bgcolor="rgba(26,26,46,0.3)",
            font=dict(family="DM Sans"),
            xaxis=dict(gridcolor="rgba(255,255,255,0.05)"),
            coloraxis_showscale=False,
            height=max(400, len(borough_volume) * 28),
        )
        st.plotly_chart(fig_volume, use_container_width=True)

    st.divider()

    # ──────────────────────────────────────────
    # Chart 3: Price Distribution
    # ──────────────────────────────────────────

    st.subheader("Price Distribution")

    dist_tab1, dist_tab2 = st.tabs(["By Price Bracket", "By Property Type"])

    with dist_tab1:
        bracket_counts = (
            filtered_df["price_bracket"]
            .value_counts()
            .sort_index()
            .reset_index()
        )
        bracket_counts.columns = ["Price Bracket", "Count"]

        fig_brackets = px.bar(
            bracket_counts,
            x="Price Bracket",
            y="Count",
            color="Count",
            color_continuous_scale=["#16213e", "#0f3460", "#533483", "#e94560"],
        )
        fig_brackets.update_layout(
            xaxis_title="Price Bracket",
            yaxis_title="Number of Transactions",
            template="plotly_dark",
            paper_bgcolor="rgba(0,0,0,0)",
            plot_bgcolor="rgba(26,26,46,0.3)",
            font=dict(family="DM Sans"),
            yaxis=dict(gridcolor="rgba(255,255,255,0.05)"),
            coloraxis_showscale=False,
            height=400,
        )
        st.plotly_chart(fig_brackets, use_container_width=True)

    with dist_tab2:
        fig_box = px.box(
            filtered_df[filtered_df["price"] <= 2_000_000],
            x="property_type_label",
            y="price",
            color="property_type_label",
            color_discrete_map=type_colors,
        )
        fig_box.update_layout(
            xaxis_title="Property Type",
            yaxis_title="Price (£)",
            template="plotly_dark",
            paper_bgcolor="rgba(0,0,0,0)",
            plot_bgcolor="rgba(26,26,46,0.3)",
            font=dict(family="DM Sans"),
            yaxis=dict(tickformat="£,.0f", gridcolor="rgba(255,255,255,0.05)"),
            showlegend=False,
            height=450,
        )
        st.plotly_chart(fig_box, use_container_width=True)

    st.divider()

    # ──────────────────────────────────────────
    # Chart 4: Statistical Insights
    # ──────────────────────────────────────────

    st.subheader("Statistical Insights")

    stats_tab1, stats_tab2, stats_tab3 = st.tabs([
        "Year-on-Year Growth",
        "Borough Growth Ranking",
        "Tenure Split by Borough",
    ])

    with stats_tab1:
        yoy_data = (
            filtered_df.groupby("year")["price"]
            .median()
            .pct_change()
            .mul(100)
            .reset_index()
        )
        yoy_data.columns = ["Year", "YoY Growth (%)"]
        yoy_data = yoy_data.dropna()

        fig_yoy = go.Figure()
        fig_yoy.add_trace(
            go.Bar(
                x=yoy_data["Year"],
                y=yoy_data["YoY Growth (%)"],
                marker_color=[
                    "#e94560" if v >= 0 else "#0f3460"
                    for v in yoy_data["YoY Growth (%)"]
                ],
            )
        )
        fig_yoy.add_hline(
            y=0, line_dash="dash", line_color="rgba(255,255,255,0.3)"
        )
        fig_yoy.update_layout(
            yaxis_title="Year-on-Year Growth (%)",
            xaxis_title="Year",
            template="plotly_dark",
            paper_bgcolor="rgba(0,0,0,0)",
            plot_bgcolor="rgba(26,26,46,0.3)",
            font=dict(family="DM Sans"),
            yaxis=dict(ticksuffix="%", gridcolor="rgba(255,255,255,0.05)"),
            xaxis=dict(gridcolor="rgba(255,255,255,0.05)"),
            height=400,
        )
        st.plotly_chart(fig_yoy, use_container_width=True)

    with stats_tab2:
        # Compare first and last year in the selected range
        start_year = year_range[0]
        end_year = year_range[1] if year_range[1] < 2026 else 2025

        start_prices = (
            filtered_df[filtered_df["year"] == start_year]
            .groupby("borough")["price"]
            .median()
        )
        end_prices = (
            filtered_df[filtered_df["year"] == end_year]
            .groupby("borough")["price"]
            .median()
        )

        growth_df = pd.DataFrame({
            f"Median {start_year}": start_prices,
            f"Median {end_year}": end_prices,
        }).dropna()

        growth_df["Growth (%)"] = (
            (growth_df[f"Median {end_year}"] - growth_df[f"Median {start_year}"])
            / growth_df[f"Median {start_year}"]
            * 100
        )
        growth_df = growth_df.sort_values("Growth (%)", ascending=True).reset_index()
        growth_df.columns = ["Borough", f"Median {start_year}", f"Median {end_year}", "Growth (%)"]

        fig_growth = px.bar(
            growth_df,
            x="Growth (%)",
            y="Borough",
            orientation="h",
            color="Growth (%)",
            color_continuous_scale=["#0f3460", "#533483", "#e94560"],
        )
        fig_growth.update_layout(
            xaxis_title=f"Price Growth {start_year}–{end_year} (%)",
            yaxis_title="",
            template="plotly_dark",
            paper_bgcolor="rgba(0,0,0,0)",
            plot_bgcolor="rgba(26,26,46,0.3)",
            font=dict(family="DM Sans"),
            xaxis=dict(ticksuffix="%", gridcolor="rgba(255,255,255,0.05)"),
            coloraxis_showscale=False,
            height=max(400, len(growth_df) * 28),
        )
        st.plotly_chart(fig_growth, use_container_width=True)

    with stats_tab3:
        tenure_split = (
            filtered_df.groupby(["borough", "duration_label"])
            .size()
            .reset_index(name="Count")
        )

        fig_tenure = px.bar(
            tenure_split,
            x="Count",
            y="borough",
            color="duration_label",
            orientation="h",
            barmode="stack",
            color_discrete_map={
                "Freehold": "#e94560",
                "Leasehold": "#0f3460",
            },
        )
        fig_tenure.update_layout(
            xaxis_title="Number of Transactions",
            yaxis_title="",
            template="plotly_dark",
            paper_bgcolor="rgba(0,0,0,0)",
            plot_bgcolor="rgba(26,26,46,0.3)",
            font=dict(family="DM Sans"),
            xaxis=dict(gridcolor="rgba(255,255,255,0.05)"),
            legend_title="Tenure",
            legend=dict(orientation="h", yanchor="bottom", y=1.02),
            height=max(400, filtered_df["borough"].nunique() * 28),
        )
        st.plotly_chart(fig_tenure, use_container_width=True)

else:
    st.warning("No data matches your current filters. Try adjusting the sidebar filters.")

# ──────────────────────────────────────────────
# Footer
# ──────────────────────────────────────────────

st.divider()
st.caption(
    "**BrickByBrick** — Built by Yaseen | "
    "Data: HM Land Registry Price Paid Data | "
    "Contains HM Land Registry data © Crown copyright and database right 2021"
)

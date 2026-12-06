from sklearn.ensemble import IsolationForest, RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sqlalchemy import create_engine
from pathlib import Path
import pandas as pd
import numpy as np


def train_anomaly_model():
    db_path = Path(__file__).resolve().parents[2] / "ecopulse.db"
    engine = create_engine(f"sqlite:///{db_path}")
    df = pd.read_sql_table("sensor_readings", engine)
    feature_columns = ["electricity_kwh", "operating_hours", "temperature", "vibration", "production_output"]
    df = df[feature_columns].replace([np.inf, -np.inf], np.nan).dropna()
    model = IsolationForest(n_estimators=200, contamination=0.08, random_state=42)
    model.fit(df)
    baseline = {
        "electricity_kwh": float(df["electricity_kwh"].quantile(0.75)),
        "temperature": float(df["temperature"].quantile(0.75)),
        "vibration": float(df["vibration"].quantile(0.75)),
    }
    return model, feature_columns, baseline


def train_energy_model(df: pd.DataFrame):
    data = df.copy()
    data["timestamp"] = pd.to_datetime(data["timestamp"])
    data["hour"] = data["timestamp"].dt.hour
    data["day_of_week"] = data["timestamp"].dt.dayofweek
    data["machine_code"] = data["machine"].astype("category").cat.codes
    features = ["operating_hours", "production_volume", "hour", "day_of_week", "machine_code"]
    clean = data[features + ["kwh"]].replace([np.inf, -np.inf], np.nan).dropna()
    if len(clean) < 20:
        return {"error": "Insufficient records for reliable model evaluation"}
    X = clean[features]
    y = clean["kwh"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    model = RandomForestRegressor(n_estimators=180, random_state=42, min_samples_leaf=2)
    model.fit(X_train, y_train)
    predictions = model.predict(X_test)
    mae = float(mean_absolute_error(y_test, predictions))
    rmse = float(mean_squared_error(y_test, predictions) ** 0.5)
    forecast = []
    last = data.sort_values("timestamp").iloc[-1]
    for hours in range(1, 13):
        ts = last["timestamp"] + pd.Timedelta(hours=hours)
        row = pd.DataFrame([{
            "operating_hours": last["operating_hours"],
            "production_volume": last["production_volume"],
            "hour": ts.hour,
            "day_of_week": ts.dayofweek,
            "machine_code": last["machine_code"] if "machine_code" in last else 0,
        }])
        forecast.append({"period": ts.strftime("%Y-%m-%d %H:00"), "predicted_kwh": round(float(model.predict(row)[0]), 2)})
    actual_vs_predicted = [
        {"actual": round(float(actual), 2), "predicted": round(float(predicted), 2)}
        for actual, predicted in list(zip(y_test, predictions))[-24:]
    ]
    return {
        "model": "Random Forest Regressor",
        "mae": round(mae, 2),
        "rmse": round(rmse, 2),
        "training_rows": len(X_train),
        "test_rows": len(X_test),
        "actual_vs_predicted": actual_vs_predicted,
        "forecast": forecast,
        "limitation": "Demonstration model trained on the current synthetic dataset.",
    }


def detect_water_anomaly(df: pd.DataFrame):
    if df.empty:
        return []
    values = df["litres"].fillna(0)
    q1, q3 = values.quantile([0.25, 0.75])
    upper = q3 + 1.5 * (q3 - q1)
    median = values.median()
    results = []
    previous = None
    for _, row in df.sort_values("timestamp").iterrows():
        litres = float(row["litres"])
        flow = float(row["flow_lpm"])
        anomalies = []
        if litres > upper:
            anomalies.append("consumption above statistical upper bound")
        if previous is not None and litres > previous * 1.35:
            anomalies.append("sudden increase from previous reading")
        if flow > median / 30 * 1.5:
            anomalies.append("elevated continuous flow")
        if anomalies:
            excess = max(0, litres - median)
            results.append({
                "timestamp": pd.Timestamp(row["timestamp"]).isoformat(),
                "machine": row["machine"],
                "litres": round(litres, 2),
                "flow_lpm": round(flow, 2),
                "reason": "; ".join(anomalies),
                "excess_litres": round(float(excess), 2),
            })
        previous = litres
    return results

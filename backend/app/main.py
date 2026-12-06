from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import create_engine, Column, Integer, String, Float, DateTime, Boolean, Text
from sqlalchemy.orm import declarative_base, sessionmaker
from datetime import datetime, timedelta, timezone
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from io import BytesIO, StringIO
from pathlib import Path
import csv
import pandas as pd
import numpy as np

from app.ml.models import train_anomaly_model, train_energy_model, detect_water_anomaly

DB_PATH = Path(__file__).resolve().parents[1] / "ecopulse.db"
engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine)
Base = declarative_base()


class Machine(Base):
    __tablename__ = "machines"
    id = Column(Integer, primary_key=True)
    machine_id = Column(String, unique=True)
    name = Column(String)
    status = Column(String, default="Active")


class EnergyReading(Base):
    __tablename__ = "energy_readings"
    id = Column(Integer, primary_key=True)
    machine_id = Column(String)
    timestamp = Column(DateTime)
    kwh = Column(Float)
    operating_hours = Column(Float)
    production_volume = Column(Float)


class WaterReading(Base):
    __tablename__ = "water_readings"
    id = Column(Integer, primary_key=True)
    machine_id = Column(String)
    timestamp = Column(DateTime)
    litres = Column(Float)
    flow_lpm = Column(Float)


class SensorReading(Base):
    __tablename__ = "sensor_readings"
    id = Column(Integer, primary_key=True)
    machine_id = Column(String)
    timestamp = Column(DateTime)
    temperature = Column(Float)
    vibration = Column(Float)
    production_output = Column(Float)
    operating_hours = Column(Float)
    electricity_kwh = Column(Float)


class Alert(Base):
    __tablename__ = "alerts"
    id = Column(Integer, primary_key=True)
    machine_id = Column(String)
    timestamp = Column(DateTime)
    severity = Column(String)
    title = Column(String)
    description = Column(Text)
    action = Column(Text)
    status = Column(String, default="Pending")


class Recommendation(Base):
    __tablename__ = "recommendations"
    id = Column(Integer, primary_key=True)
    machine_id = Column(String)
    issue = Column(Text)
    supporting_data = Column(Text)
    priority = Column(String)
    action = Column(Text)
    benefit = Column(Text)
    status = Column(String, default="Pending")


class Anomaly(Base):
    __tablename__ = "anomalies"
    id = Column(Integer, primary_key=True)
    machine_id = Column(String)
    timestamp = Column(DateTime)
    status = Column(String)
    score = Column(Float)
    explanation = Column(Text)
    action = Column(Text)


class EmissionFactor(Base):
    __tablename__ = "emission_factors"
    id = Column(Integer, primary_key=True)
    factor = Column(Float)
    assumptions = Column(Text)


Base.metadata.create_all(engine)


def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def seed():
    session = SessionLocal()
    if session.query(Machine).count() == 0:
        for mid in ("Machine A", "Machine B", "Machine C"):
            session.add(Machine(machine_id=mid, name=mid))
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        rng = np.random.default_rng(42)
        for machine_index, mid in enumerate(("Machine A", "Machine B", "Machine C")):
            base_energy = (62, 88, 72)[machine_index]
            base_water = (510, 680, 560)[machine_index]
            for hour in range(168):
                ts = now - timedelta(hours=168-hour)
                hour_of_day = ts.hour
                load = 0.8 + 0.35 * (1 if 8 <= hour_of_day <= 18 else 0)
                energy = base_energy * load + rng.normal(0, 3)
                production = 18 * load + rng.normal(0, 1.2)
                temperature = 58 + 8 * load + rng.normal(0, 1.5)
                vibration = 2.1 + 0.8 * load + rng.normal(0, 0.12)
                abnormal = mid == "Machine B" and hour in (53, 54, 118)
                if abnormal:
                    energy *= 1.55
                    temperature += 14
                    vibration += 2.2
                    production *= 0.75
                operating = rng.uniform(0.7, 1.0)
                session.add(EnergyReading(machine_id=mid, timestamp=ts, kwh=round(float(energy), 2),
                                          operating_hours=round(float(operating), 2),
                                          production_volume=round(float(production), 2)))
                water = base_water * load + rng.normal(0, 22)
                flow = water / 60
                if mid == "Machine B" and hour in (77, 78):
                    water *= 1.8
                    flow *= 1.8
                session.add(WaterReading(machine_id=mid, timestamp=ts, litres=round(float(water), 2),
                                         flow_lpm=round(float(flow), 2)))
                session.add(SensorReading(machine_id=mid, timestamp=ts, temperature=round(float(temperature), 2),
                                          vibration=round(float(vibration), 2),
                                          production_output=round(float(production), 2),
                                          operating_hours=round(float(operating), 2),
                                          electricity_kwh=round(float(energy), 2)))
        session.add(EmissionFactor(factor=0.71, assumptions="Illustrative estimate using 0.71 kg CO2e/kWh."))

        session.add(Alert(machine_id="Machine B", timestamp=now-timedelta(hours=2),
                          severity="Critical", title="Abnormal energy consumption",
                          description="Machine B exceeded its recent energy baseline.",
                          action="Inspect load, bearings, and operating settings.",
                          status="Pending"))
        session.add(Alert(machine_id="Machine B", timestamp=now-timedelta(hours=5),
                          severity="Warning", title="Continuous water flow detected",
                          description="Unusually high flow persisted across consecutive readings.",
                          action="Inspect valves and production water lines.",
                          status="Pending"))
        session.add(Recommendation(machine_id="Machine B",
                                   issue="Elevated electricity and temperature readings",
                                   supporting_data="Recent readings exceeded the established machine baseline.",
                                   priority="High",
                                   action="Inspect bearings and cooling system; schedule maintenance.",
                                   benefit="Potentially avoid further efficiency loss.",
                                   status="Pending"))
        session.commit()
    session.close()


seed()
app = FastAPI(title="EcoPulse AI", version="1.0.0", description="AI-powered industrial resource optimization API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])


class LoginRequest(BaseModel):
    email: str
    password: str


class AnomalyRequest(BaseModel):
    machine_id: str
    electricity_kwh: float
    operating_hours: float
    temperature: float
    vibration: float
    production_output: float


class EmissionRequest(BaseModel):
    factor: float
    assumptions: str = "Illustrative electricity emission factor."


@app.post("/api/auth/login")
def login(payload: LoginRequest):
    demo = {"demo@ecopulse.ai": "demo1234", "admin@ecopulse.ai": "admin1234"}
    if payload.email not in demo or demo[payload.email] != payload.password:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    role = "administrator" if payload.email.startswith("admin") else "factory_manager"
    return {"access_token": "demo-token", "role": role, "name": "Alex Morgan", "email": payload.email}


@app.get("/api/dashboard")
def dashboard(machine: str = "All"):
    session = SessionLocal()
    ef = session.query(EmissionFactor).order_by(EmissionFactor.id.desc()).first()
    factor = ef.factor if ef else 0.71
    energy = session.query(EnergyReading)
    water = session.query(WaterReading)
    sensors = session.query(SensorReading)
    if machine != "All":
        energy = energy.filter(EnergyReading.machine_id == machine)
        water = water.filter(WaterReading.machine_id == machine)
        sensors = sensors.filter(SensorReading.machine_id == machine)
    energy_rows = energy.all()
    water_rows = water.all()
    sensor_rows = sensors.all()

    machine_totals = []
    for mid in ("Machine A", "Machine B", "Machine C"):
        if machine == "All" or machine == mid:
            erows = [r for r in energy_rows if r.machine_id == mid]
            wrows = [r for r in water_rows if r.machine_id == mid]
            machine_totals.append({
                "machine": mid,
                "kwh": round(sum(r.kwh for r in erows), 2),
                "litres": round(sum(r.litres for r in wrows), 2),
                "co2": round(sum(r.kwh for r in erows) * factor, 2),
            })

    trend = []
    by_day = {}
    for r in energy_rows:
        day = r.timestamp.strftime("%Y-%m-%d")
        by_day.setdefault(day, 0)
        by_day[day] += r.kwh
    for day in sorted(by_day)[-14:]:
        trend.append({"date": day, "kwh": round(by_day[day], 2)})

    water_trend = []
    by_day_water = {}
    for r in water_rows:
        day = r.timestamp.strftime("%Y-%m-%d")
        by_day_water.setdefault(day, 0)
        by_day_water[day] += r.litres
    for day in sorted(by_day_water)[-14:]:
        water_trend.append({"date": day, "litres": round(by_day_water[day], 2)})

    anomaly_count = session.query(Anomaly).count()
    if not anomaly_count:
        anomaly_count = sum(1 for r in sensor_rows if r.machine_id == "Machine B" and r.electricity_kwh > 130)
    alerts = session.query(Alert).order_by(Alert.timestamp.desc()).limit(8).all()
    recs = session.query(Recommendation).order_by(Recommendation.id.desc()).limit(6).all()
    result = {
        "electricity_kwh": round(sum(r.kwh for r in energy_rows), 2),
        "water_litres": round(sum(r.litres for r in water_rows), 2),
        "carbon_kg": round(sum(r.kwh for r in energy_rows) * factor, 2),
        "anomaly_count": anomaly_count,
        "emission_factor": factor,
        "machine_totals": machine_totals,
        "energy_trend": trend,
        "water_trend": water_trend,
        "alerts": [{"id": a.id, "machine_id": a.machine_id, "timestamp": a.timestamp.isoformat(),
                    "severity": a.severity, "title": a.title, "description": a.description,
                    "action": a.action, "status": a.status} for a in alerts],
        "recommendations": [{"id": r.id, "machine_id": r.machine_id, "issue": r.issue,
                             "supporting_data": r.supporting_data, "priority": r.priority,
                             "action": r.action, "benefit": r.benefit, "status": r.status} for r in recs],
    }
    session.close()
    return result


@app.get("/api/machines")
def machines():
    session = SessionLocal()
    rows = session.query(Machine).all()
    result = [{"id": r.machine_id, "name": r.name, "status": r.status} for r in rows]
    session.close()
    return result


@app.get("/api/energy")
def energy(machine: str = "All", period: str = "weekly"):
    session = SessionLocal()
    q = session.query(EnergyReading)
    if machine != "All":
        q = q.filter(EnergyReading.machine_id == machine)
    rows = q.order_by(EnergyReading.timestamp.asc()).all()
    session.close()
    grouped = {}
    fmt = "%Y-%m-%d"
    for r in rows:
        key = r.timestamp.strftime(fmt)
        grouped.setdefault(key, {"date": key, "kwh": 0})
        grouped[key]["kwh"] += r.kwh
    data = [{"date": k, "kwh": round(v["kwh"], 2)} for k, v in sorted(grouped.items())]
    return {"period": period, "data": data[-42:], "peak": max(data, key=lambda x: x["kwh"]) if data else None}


@app.get("/api/water")
def water(machine: str = "All"):
    session = SessionLocal()
    q = session.query(WaterReading)
    if machine != "All":
        q = q.filter(WaterReading.machine_id == machine)
    rows = q.order_by(WaterReading.timestamp.asc()).all()
    session.close()
    anomalies = detect_water_anomaly(pd.DataFrame([{"machine": r.machine_id, "litres": r.litres,
                                                    "flow_lpm": r.flow_lpm, "timestamp": r.timestamp}
                                                   for r in rows]))
    grouped = {}
    for r in rows:
        day = r.timestamp.strftime("%Y-%m-%d")
        grouped.setdefault(day, 0)
        grouped[day] += r.litres
    trend = [{"date": k, "litres": round(v, 2)} for k, v in sorted(grouped.items())[-14:]]
    return {"trend": trend, "anomalies": anomalies[-10:], "wastage_litres": round(sum(a["excess_litres"] for a in anomalies), 2)}


@app.post("/api/anomalies/detect")
def detect(payload: AnomalyRequest):
    df = pd.DataFrame([payload.model_dump()])
    model, feature_columns, baseline = train_anomaly_model()
    features = df[feature_columns].fillna(0)
    prediction = model.predict(features)[0]
    score = float(-model.score_samples(features)[0])
    is_anomaly = bool(prediction == -1)
    explanations = []
    if payload.electricity_kwh > baseline["electricity_kwh"]:
        explanations.append(f"Electricity ({payload.electricity_kwh:.1f} kWh) exceeds baseline "
                            f"({baseline['electricity_kwh']:.1f} kWh)")
    if payload.temperature > baseline["temperature"]:
        explanations.append(f"Temperature ({payload.temperature:.1f} C) is above baseline "
                            f"({baseline['temperature']:.1f} C)")
    if payload.vibration > baseline["vibration"]:
        explanations.append(f"Vibration ({payload.vibration:.2f}) is above baseline "
                            f"({baseline['vibration']:.2f})")
    explanation = "; ".join(explanations) or "Readings are within the learned normal operating pattern."
    action = "Schedule inspection and verify cooling, bearings, and operating load." if is_anomaly else "Continue normal monitoring."
    session = SessionLocal()
    anomaly = Anomaly(machine_id=payload.machine_id, timestamp=datetime.now(timezone.utc).replace(tzinfo=None),
                      status="Anomalous" if is_anomaly else "Normal", score=score,
                      explanation=explanation, action=action)
    session.add(anomaly)
    if is_anomaly:
        session.add(Alert(machine_id=payload.machine_id, timestamp=datetime.now(timezone.utc).replace(tzinfo=None),
                          severity="Critical", title="Anomaly detected from manual sensor simulation",
                          description=explanation, action=action, status="Pending"))
        session.add(Recommendation(machine_id=payload.machine_id, issue="Abnormal sensor behaviour",
                                   supporting_data=explanation, priority="High", action=action,
                                   benefit="Potential efficiency improvement; exact savings require measurement.",
                                   status="Pending"))
    session.commit()
    status_value = "Anomalous" if is_anomaly else "Normal"
    session.close()
    return {"machine_id": payload.machine_id, "status": status_value, "anomaly_score": round(score, 4),
            "timestamp": datetime.now(timezone.utc).replace(tzinfo=None).isoformat(), "explanation": explanation, "suggested_action": action,
            "model": "Isolation Forest"}


@app.get("/api/predictions/energy")
def energy_predictions(machine: str = "All"):
    session = SessionLocal()
    q = session.query(EnergyReading)
    if machine != "All":
        q = q.filter(EnergyReading.machine_id == machine)
    rows = q.order_by(EnergyReading.timestamp.asc()).all()
    session.close()
    if len(rows) < 20:
        raise HTTPException(status_code=422, detail="Insufficient energy history for model training")
    df = pd.DataFrame([{"machine": r.machine_id, "kwh": r.kwh, "operating_hours": r.operating_hours,
                        "production_volume": r.production_volume, "timestamp": r.timestamp} for r in rows])
    model_result = train_energy_model(df)
    return model_result


@app.get("/api/carbon")
def carbon():
    session = SessionLocal()
    ef = session.query(EmissionFactor).order_by(EmissionFactor.id.desc()).first()
    factor = ef.factor if ef else 0.71
    rows = session.query(EnergyReading).all()
    totals = {}
    for r in rows:
        totals[r.machine_id] = totals.get(r.machine_id, 0) + r.kwh
    session.close()
    return {"factor": factor, "assumptions": ef.assumptions if ef else "Illustrative 0.71 kg CO2e/kWh",
            "total_kg": round(sum(totals.values()) * factor, 2),
            "machines": [{"machine": k, "kg": round(v * factor, 2)} for k, v in totals.items()],
            "label": "Estimated emissions"}


@app.post("/api/carbon/factor")
def set_carbon_factor(payload: EmissionRequest):
    if payload.factor <= 0:
        raise HTTPException(status_code=422, detail="Emission factor must be greater than zero")
    session = SessionLocal()
    session.add(EmissionFactor(factor=payload.factor, assumptions=payload.assumptions))
    session.commit()
    session.close()
    return {"factor": payload.factor, "assumptions": payload.assumptions}


@app.post("/api/upload/energy")
async def upload_energy(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are accepted")
    content = await file.read()
    try:
        df = pd.read_csv(BytesIO(content))
    except Exception:
        raise HTTPException(status_code=400, detail="Could not parse CSV")
    required = {"machine_id", "timestamp", "kwh", "operating_hours", "production_volume"}
    missing = required - set(df.columns)
    if missing:
        raise HTTPException(status_code=422, detail=f"Missing columns: {', '.join(sorted(missing))}")
    session = SessionLocal()
    inserted = 0
    for row in df.to_dict("records"):
        try:
            ts = pd.to_datetime(row["timestamp"], errors="raise").to_pydatetime()
            if pd.isna(row["kwh"]) or float(row["kwh"]) < 0:
                continue
            session.add(EnergyReading(machine_id=str(row["machine_id"]), timestamp=ts,
                                      kwh=float(row["kwh"]), operating_hours=float(row["operating_hours"]),
                                      production_volume=float(row["production_volume"])))
            inserted += 1
        except Exception:
            continue
    session.commit()
    session.close()
    if inserted == 0:
        raise HTTPException(status_code=422, detail="No valid records found")
    return {"filename": file.filename, "inserted": inserted, "skipped": len(df) - inserted}


@app.get("/api/alerts")
def alerts():
    session = SessionLocal()
    rows = session.query(Alert).order_by(Alert.timestamp.desc()).all()
    result = [{"id": r.id, "machine_id": r.machine_id, "timestamp": r.timestamp.isoformat(),
               "severity": r.severity, "title": r.title, "description": r.description,
               "action": r.action, "status": r.status} for r in rows]
    session.close()
    return result


@app.post("/api/alerts/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: int):
    session = SessionLocal()
    alert = session.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = "Acknowledged"
    session.commit()
    session.close()
    return {"id": alert_id, "status": "Acknowledged"}


@app.post("/api/alerts/{alert_id}/resolve")
def resolve_alert(alert_id: int):
    session = SessionLocal()
    alert = session.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = "Resolved"
    session.commit()
    session.close()
    return {"id": alert_id, "status": "Resolved"}


@app.get("/api/recommendations")
def recommendations():
    session = SessionLocal()
    rows = session.query(Recommendation).order_by(Recommendation.id.desc()).all()
    result = [{"id": r.id, "machine_id": r.machine_id, "issue": r.issue,
               "supporting_data": r.supporting_data, "priority": r.priority,
               "action": r.action, "benefit": r.benefit, "status": r.status} for r in rows]
    session.close()
    return result


@app.post("/api/recommendations/{recommendation_id}/status")
def recommendation_status(recommendation_id: int, status: str):
    if status not in {"Pending", "In Progress", "Resolved"}:
        raise HTTPException(status_code=422, detail="Invalid status")
    session = SessionLocal()
    row = session.query(Recommendation).filter(Recommendation.id == recommendation_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    row.status = status
    session.commit()
    session.close()
    return {"id": recommendation_id, "status": status}


@app.post("/api/assistant")
def assistant(payload: dict):
    question = str(payload.get("message", "")).lower()
    session = SessionLocal()
    energy_rows = session.query(EnergyReading).all()
    water_rows = session.query(WaterReading).all()
    anomaly_rows = session.query(Anomaly).all()
    if "most" in question and ("electric" in question or "energy" in question):
        totals = {}
        for r in energy_rows:
            totals[r.machine_id] = totals.get(r.machine_id, 0) + r.kwh
        machine = max(totals, key=totals.get)
        answer = f"{machine} has the highest recorded electricity consumption at {totals[machine]:.1f} kWh."
    elif "abnormal" in question or "why" in question or "machine b" in question:
        answer = "Machine B is associated with recent high-energy, high-temperature, and high-vibration readings. Open the Anomaly Detection module to inspect the latest evidence."
    elif "water" in question:
        answer = f"Total recorded water consumption is {sum(r.litres for r in water_rows):.1f} litres."
    elif "maintenance" in question or "which machines" in question:
        answer = "Machine B currently has the strongest maintenance indicators due to abnormal energy, temperature, and vibration readings."
    elif "carbon" in question or "emission" in question:
        ef = session.query(EmissionFactor).order_by(EmissionFactor.id.desc()).first()
        factor = ef.factor if ef else 0.71
        answer = f"Estimated total emissions are {sum(r.kwh for r in energy_rows) * factor:.1f} kg CO2e using {factor:.2f} kg CO2e/kWh."
    elif "reduce" in question or "wast" in question:
        answer = "Review idle operating hours, optimize peak-load scheduling, inspect Machine B for mechanical issues, and investigate continuous water flow."
    else:
        answer = ("I can explain electricity consumption, water usage, Machine B anomalies, carbon estimates, "
                  "and maintenance priorities using stored application data.")
    session.close()
    return {"answer": answer}


@app.get("/api/reports/csv")
def report_csv(machine: str = "All"):
    session = SessionLocal()
    energy = session.query(EnergyReading)
    water = session.query(WaterReading)
    if machine != "All":
        energy = energy.filter(EnergyReading.machine_id == machine)
        water = water.filter(WaterReading.machine_id == machine)
    erows = energy.all()
    wrows = water.all()
    ef = session.query(EmissionFactor).order_by(EmissionFactor.id.desc()).first()
    factor = ef.factor if ef else 0.71
    session.close()
    output = StringIO()
    writer = csv.writer(output)
    writer.writerow(["Machine", "Electricity kWh", "Water litres", "Estimated kg CO2e"])
    for mid in ("Machine A", "Machine B", "Machine C"):
        if machine != "All" and machine != mid:
            continue
        ekwh = sum(r.kwh for r in erows if r.machine_id == mid)
        litres = sum(r.litres for r in wrows if r.machine_id == mid)
        writer.writerow([mid, round(ekwh, 2), round(litres, 2), round(ekwh * factor, 2)])
    return StreamingResponse(iter([output.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=ecopulse-report.csv"})


@app.get("/api/reports/pdf")
def report_pdf(machine: str = "All"):
    session = SessionLocal()
    energy = session.query(EnergyReading)
    if machine != "All":
        energy = energy.filter(EnergyReading.machine_id == machine)
    rows = energy.all()
    ef = session.query(EmissionFactor).order_by(EmissionFactor.id.desc()).first()
    factor = ef.factor if ef else 0.71
    session.close()
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=letter)
    pdf.setTitle("EcoPulse AI Sustainability Report")
    pdf.setFont("Helvetica-Bold", 18)
    pdf.drawString(50, 750, "EcoPulse AI Sustainability Report")
    pdf.setFont("Helvetica", 10)
    pdf.drawString(50, 730, f"Scope: {machine} | Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')}")
    pdf.drawString(50, 710, f"Estimated carbon factor: {factor:.2f} kg CO2e/kWh")
    y = 680
    for mid in ("Machine A", "Machine B", "Machine C"):
        if machine != "All" and machine != mid:
            continue
        kwh = sum(r.kwh for r in rows if r.machine_id == mid)
        pdf.drawString(50, y, f"{mid}: {kwh:.2f} kWh | Estimated emissions: {kwh * factor:.2f} kg CO2e")
        y -= 24
    pdf.drawString(50, y-20, "This report contains simulated operational data and estimate-based analytics.")
    pdf.save()
    buffer.seek(0)
    return StreamingResponse(buffer, media_type="application/pdf",
                             headers={"Content-Disposition": "attachment; filename=ecopulse-report.pdf"})


@app.get("/api/health")
def health():
    return {"status": "healthy", "database": str(DB_PATH), "simulation": True}

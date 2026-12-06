from fastapi.testclient import TestClient
from app.main import app


client = TestClient(app)


def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["simulation"] is True


def test_login_and_dashboard():
    login = client.post("/api/auth/login", json={"email": "demo@ecopulse.ai", "password": "demo1234"})
    assert login.status_code == 200
    dashboard = client.get("/api/dashboard")
    assert dashboard.status_code == 200
    body = dashboard.json()
    assert body["electricity_kwh"] > 0
    assert body["water_litres"] > 0


def test_anomaly_detection():
    response = client.post("/api/anomalies/detect", json={
        "machine_id": "Machine B",
        "electricity_kwh": 190,
        "operating_hours": 1,
        "temperature": 82,
        "vibration": 5.2,
        "production_output": 9,
    })
    assert response.status_code == 200
    assert response.json()["status"] in {"Normal", "Anomalous"}


def test_csv_upload_validation():
    response = client.post("/api/upload/energy", files={
        "file": ("energy.csv", b"machine_id,timestamp,kwh\nMachine A,2026-12-01,90\n", "text/csv")
    })
    assert response.status_code == 422

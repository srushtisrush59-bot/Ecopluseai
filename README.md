# EcoPulse AI

EcoPulse AI is a functional simulated industrial sustainability dashboard built with Next.js, Tailwind CSS, Recharts, FastAPI, SQLite, and scikit-learn.

## Demo credentials

- Factory manager: `demo@ecopulse.ai` / `demo1234`
- Administrator: `admin@ecopulse.ai` / `admin1234`

All seed sensor and consumption records are simulated. No physical IoT hardware is required.

## Start the backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

API documentation: `http://localhost:8000/docs`

## Start the frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

## Interactive demo

1. Sign in with the demo factory-manager account.
2. Open **Anomaly Detection**.
3. Use the prefilled Machine B abnormal reading or change the sensor values.
4. Run detection to create an anomaly, alert, and recommendation.
5. Open **Assistant** and ask about Machine B.
6. Open **Reports** to export CSV or PDF.

## ML implementation

- Isolation Forest: normal/anomalous machine readings using electricity, operating hours, temperature, vibration, and production output.
- Random Forest Regressor: energy forecasting with held-out train/test evaluation and MAE/RMSE metrics.
- Water analysis: transparent statistical upper-bound and sudden-increase rules.

Metrics are reported for the synthetic/held-out demonstration data only and must not be presented as real factory model accuracy.

## CSV energy format

```csv
machine_id,timestamp,kwh,operating_hours,production_volume
Machine A,2026-12-01 08:00:00,68.5,0.9,19
```

A sample is available at `backend/data/energy_sample.csv`.

## Carbon estimates

Carbon is estimated as `electricity kWh × configurable emission factor`. The seed factor is illustrative at `0.71 kg CO2e/kWh`. Administrators can update it from the Carbon module.

## Tests

```powershell
cd backend
.venv\Scripts\python.exe -m pytest -q
```

## Deployment

- Frontend: deploy `frontend` to Vercel and set `NEXT_PUBLIC_API_URL` to the public FastAPI URL.
- Backend: deploy `backend` to Render as a Python web service with `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
- Use persistent storage or PostgreSQL for production; SQLite is the MVP database.

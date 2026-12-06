# EcoPulse AI Showcase

An alternate, polished frontend for EcoPulse AI. This lives separately from the original application in `frontend/`; it does not modify that app or the FastAPI backend.

## Run locally

```powershell
cd frontend-showcase
npm install
npm run dev -- --port 3001
```

Open `http://localhost:3001`. The FastAPI backend can run at `http://localhost:8000`; copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL` if the backend is hosted elsewhere.

Without a reachable API the app automatically uses local, clearly labelled demonstration data. The AI assistant uses transparent demo queries, not a connected language model. CSV imports and emission-factor edits are held in page state for the current visit.

## Demo interactions

- Switch between all six pages from the sidebar.
- Filter machine and reporting period from the page header.
- Open the notification panel and acknowledge or resolve alerts.
- Use **AI Detection → Simulate anomaly** to add a Machine B alert.
- Upload an energy CSV with `machine_id` and `kwh` columns.
- Update the illustrative carbon factor and export the sustainability CSV.
- Ask the assistant questions from the suggestions or type a custom question.

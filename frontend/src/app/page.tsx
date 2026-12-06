"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Activity, AlertTriangle, BarChart3, Bell, Bot, ChevronDown, CircleGauge,
  Download, Droplets, Factory, LayoutDashboard, LogOut, Menu, Play,
  Settings, ShieldCheck, Upload, UserRound, Zap,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type Dashboard = {
  electricity_kwh: number;
  water_litres: number;
  carbon_kg: number;
  anomaly_count: number;
  emission_factor: number;
  machine_totals: { machine: string; kwh: number; litres: number; co2: number }[];
  energy_trend: { date: string; kwh: number }[];
  water_trend: { date: string; litres: number }[];
  alerts: AlertItem[];
  recommendations: Recommendation[];
};
type AlertItem = {
  id: number; machine_id: string; timestamp: string; severity: string;
  title: string; description: string; action: string; status: string;
};
type Recommendation = {
  id: number; machine_id: string; issue: string; supporting_data: string;
  priority: string; action: string; benefit: string; status: string;
};

const nav = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Energy", icon: Zap },
  { label: "Water", icon: Droplets },
  { label: "Anomaly Detection", icon: ShieldCheck },
  { label: "Predictions", icon: CircleGauge },
  { label: "Carbon", icon: BarChart3 },
  { label: "Alerts", icon: Bell },
  { label: "Assistant", icon: Bot },
  { label: "Reports", icon: Download },
];

function Login({ onLogin }: { onLogin: (role: string) => void }) {
  const [email, setEmail] = useState("demo@ecopulse.ai");
  const [password, setPassword] = useState("demo1234");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API}/api/auth/login`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) throw new Error("Invalid email or password");
      const data = await response.json();
      localStorage.setItem("ecopulse-session", JSON.stringify(data));
      onLogin(data.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand">
        <div className="brand-mark"><LeafIcon /></div>
        <div><h1>EcoPulse AI</h1><p>Industrial Resource Intelligence</p></div>
      </section>
      <section className="login-card">
        <div className="login-heading">
          <span className="eyebrow">SECURE PORTAL</span>
          <h2>Welcome back</h2>
          <p>Sign in to monitor your factory operations.</p>
        </div>
        <form onSubmit={submit}>
          <label>Email address<input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required /></label>
          <label>Password<input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required /></label>
          {error && <div className="form-error">{error}</div>}
          <button className="primary-button" disabled={loading}>{loading ? "Signing in..." : "Sign in"}</button>
        </form>
        <div className="demo-credentials">
          <strong>Demo credentials</strong>
          <span>demo@ecopulse.ai / demo1234</span>
          <button type="button" onClick={() => { setEmail("admin@ecopulse.ai"); setPassword("admin1234"); }}>Use administrator account</button>
        </div>
      </section>
    </main>
  );
}

function LeafIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5C13 3.7 7 6.7 5.2 11.2c-1.4 3.5.2 6.7 3.4 7.7 4.7 1.5 9.4-3.1 11.9-15.4Z" fill="currentColor"/><path d="M4 21c3.3-5.2 7.2-8.4 12.8-11.4" fill="none" stroke="#10251c" strokeWidth="1.8" strokeLinecap="round"/></svg>;
}

export default function Home() {
  const [authenticated, setAuthenticated] = useState(false);
  const [role, setRole] = useState("");
  const [active, setActive] = useState("Overview");
  const [machine, setMachine] = useState("All");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenu, setMobileMenu] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const response = await fetch(`${API}/api/dashboard?machine=${encodeURIComponent(machine)}`);
      if (!response.ok) throw new Error("Dashboard data unavailable");
      setDashboard(await response.json());
    } catch {
      setDashboard(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const session = localStorage.getItem("ecopulse-session");
    if (session) {
      const parsed = JSON.parse(session);
      setAuthenticated(true);
      setRole(parsed.role || "factory_manager");
    }
  }, []);

  useEffect(() => { if (authenticated) load(); }, [authenticated, machine]);

  if (!authenticated) return <Login onLogin={(nextRole) => { setRole(nextRole); setAuthenticated(true); }} />;

  return (
    <main className="app-shell">
      <aside className={`sidebar ${mobileMenu ? "open" : ""}`}>
        <div className="sidebar-brand"><div className="brand-mark small"><LeafIcon /></div><div><strong>EcoPulse</strong><span>AI</span></div></div>
        <nav>
          {nav.map(({ label, icon: Icon }) => (
            <button key={label} className={active === label ? "active" : ""} onClick={() => { setActive(label); setMobileMenu(false); }}>
              <Icon size={18}/><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button><Settings size={18}/><span>Settings</span></button>
          <button onClick={() => { localStorage.removeItem("ecopulse-session"); setAuthenticated(false); }}><LogOut size={18}/><span>Log out</span></button>
        </div>
      </aside>
      {mobileMenu && <button className="menu-backdrop" aria-label="Close menu" onClick={() => setMobileMenu(false)} />}

      <section className="main-area">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMobileMenu(true)}><Menu size={20}/></button>
          <div className="breadcrumb"><span>Factory 01</span><ChevronDown size={14}/></div>
          <div className="top-actions">
            <span className="live-pill"><i /> Demo data</span>
            <button className="icon-button"><Bell size={18}/>{dashboard?.alerts?.length ? <b>{dashboard.alerts.length}</b> : null}</button>
            <div className="profile"><div><strong>Alex Morgan</strong><span>{role.replace("_", " ")}</span></div><div className="avatar"><UserRound size={18}/></div></div>
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div><span className="eyebrow">OPERATIONS CONTROL</span><h1>{active}</h1></div>
            <div className="filters">
              <select value={machine} onChange={(e) => setMachine(e.target.value)}>
                <option>All</option><option>Machine A</option><option>Machine B</option><option>Machine C</option>
              </select>
              <button className="secondary-button" onClick={() => window.open(`${API}/api/reports/csv?machine=${encodeURIComponent(machine)}`, "_blank")}><Download size={16}/> Export</button>
            </div>
          </div>

          {loading && <div className="loading-state">Loading simulated industrial data...</div>}
          {!loading && !dashboard && <div className="empty-state"><AlertTriangle/><div><strong>Unable to load dashboard</strong><p>Confirm that the FastAPI backend is running on port 8000.</p></div></div>}

          {!loading && dashboard && (
            <>
              {active === "Overview" && <Overview dashboard={dashboard} />}
              {active === "Energy" && <Energy machine={machine} />}
              {active === "Water" && <Water machine={machine} />}
              {active === "Anomaly Detection" && <Anomaly machine={machine} onChanged={load} />}
              {active === "Predictions" && <Predictions machine={machine} />}
              {active === "Carbon" && <Carbon dashboard={dashboard} onChanged={load} />}
              {active === "Alerts" && <Alerts />}
              {active === "Assistant" && <Assistant />}
              {active === "Reports" && <Reports machine={machine} />}
            </>
          )}
        </div>
      </section>
    </main>
  );
}

function KpiCard({ title, value, unit, icon: Icon, tone }: { title: string; value: string; unit?: string; icon: typeof Zap; tone: string }) {
  return (
    <article className="kpi-card">
      <div className={`kpi-icon ${tone}`}><Icon size={20}/></div>
      <div><span>{title}</span><strong>{value}<small>{unit}</small></strong></div>
    </article>
  );
}

function Overview({ dashboard }: { dashboard: Dashboard }) {
  return (
    <>
      <section className="kpi-grid">
        <KpiCard title="Electricity" value={dashboard.electricity_kwh.toLocaleString()} unit=" kWh" icon={Zap} tone="lime"/>
        <KpiCard title="Water" value={dashboard.water_litres.toLocaleString()} unit=" L" icon={Droplets} tone="blue"/>
        <KpiCard title="Carbon estimate" value={dashboard.carbon_kg.toLocaleString()} unit=" kg CO2e" icon={Activity} tone="green"/>
        <KpiCard title="Detected anomalies" value={String(dashboard.anomaly_count)} icon={AlertTriangle} tone="amber"/>
      </section>
      <section className="chart-grid">
        <article className="panel trend-panel">
          <PanelTitle title="Energy consumption" subtitle="Recorded kWh by day"/>
          <div className="chart-box"><ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dashboard.energy_trend}><defs><linearGradient id="energy" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#91bc45" stopOpacity={0.35}/><stop offset="95%" stopColor="#91bc45" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf1ed" vertical={false}/><XAxis dataKey="date" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip/><Area type="monotone" dataKey="kwh" stroke="#668a32" strokeWidth={2.5} fill="url(#energy)"/></AreaChart>
          </ResponsiveContainer></div>
        </article>
        <article className="panel machine-panel">
          <PanelTitle title="Machine efficiency" subtitle="Recorded consumption"/>
          <div className="machine-bars">
            {dashboard.machine_totals.map((item) => (
              <div className="machine-row" key={item.machine}>
                <div><span className="machine-dot"/><strong>{item.machine}</strong><b>{item.kwh.toLocaleString()} kWh</b></div>
                <div className="bar-track"><i style={{width: `${Math.min(100, item.kwh / Math.max(...dashboard.machine_totals.map(m => m.kwh)) * 100)}%`}} /></div>
              </div>
            ))}
          </div>
        </article>
      </section>
      <section className="bottom-grid">
        <article className="panel">
          <PanelTitle title="Recent alerts" subtitle="Latest detection events"/>
          <div className="alert-list">{dashboard.alerts.slice(0,5).map((alert) => (
            <div className="alert-row" key={alert.id}>
              <div className={`severity ${alert.severity.toLowerCase()}`}>{alert.severity === "Critical" ? <AlertTriangle size={16}/> : <Activity size={16}/>}</div>
              <div><strong>{alert.title}</strong><span>{alert.machine_id} • {new Date(alert.timestamp).toLocaleString()}</span></div>
              <b>{alert.status}</b>
            </div>
          ))}</div>
        </article>
        <article className="panel">
          <PanelTitle title="AI recommendations" subtitle="Evidence-based actions"/>
          <div className="recommendation-list">{dashboard.recommendations.slice(0,4).map((rec) => (
            <div className="recommendation-row" key={rec.id}>
              <div><span className={`priority ${rec.priority.toLowerCase()}`}>{rec.priority}</span><strong>{rec.issue}</strong><p>{rec.action}</p></div>
              <b>{rec.status}</b>
            </div>
          ))}</div>
        </article>
      </section>
    </>
  );
}

function PanelTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return <div className="panel-title"><div><h3>{title}</h3><p>{subtitle}</p></div><button aria-label="Panel options">•••</button></div>;
}

function Energy({ machine }: { machine: string }) {
  const [data, setData] = useState<{date:string;kwh:number}[]>([]);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  async function load() {
    const response = await fetch(`${API}/api/energy?machine=${encodeURIComponent(machine)}`);
    const json = await response.json();
    setData(json.data || []);
  }
  useEffect(() => { load(); }, [machine]);
  async function upload(file?: File) {
    if (!file) return;
    setUploading(true); setMessage("");
    const form = new FormData(); form.append("file", file);
    const response = await fetch(`${API}/api/upload/energy`, { method:"POST", body:form });
    const json = await response.json();
    setMessage(response.ok ? `Imported ${json.inserted} records (${json.skipped} skipped)` : json.detail);
    setUploading(false); if (response.ok) load();
  }
  return (
    <section className="module-grid">
      <article className="panel wide"><PanelTitle title="Daily energy consumption" subtitle="Aggregated readings"/><div className="chart-box tall"><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid stroke="#edf1ed" vertical={false}/><XAxis dataKey="date"/><YAxis/><Tooltip/><Bar dataKey="kwh" fill="#78a33b" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div></article>
      <article className="panel"><PanelTitle title="Data upload" subtitle="CSV energy records"/><div className="upload-card"><Upload size={28}/><strong>Upload energy CSV</strong><p>Required: machine_id, timestamp, kwh, operating_hours, production_volume</p><label className="secondary-button"><input type="file" accept=".csv" onChange={(e)=>upload(e.target.files?.[0])}/>{uploading ? "Uploading..." : "Choose CSV"}</label>{message && <div className="form-message">{message}</div>}</div></article>
    </section>
  );
}

function Water({ machine }: { machine: string }) {
  const [data, setData] = useState<any>(null);
  useEffect(() => { fetch(`${API}/api/water?machine=${encodeURIComponent(machine)}`).then(r=>r.json()).then(setData); }, [machine]);
  return (
    <section className="module-grid">
      <article className="panel wide"><PanelTitle title="Water consumption trend" subtitle="Daily litres"/><div className="chart-box tall"><ResponsiveContainer width="100%" height="100%"><LineChart data={data?.trend || []}><CartesianGrid stroke="#edf1ed" vertical={false}/><XAxis dataKey="date"/><YAxis/><Tooltip/><Line type="monotone" dataKey="litres" stroke="#4e91a8" strokeWidth={3}/></LineChart></ResponsiveContainer></div></article>
      <article className="panel"><PanelTitle title="Wastage analysis" subtitle="Rule-based detection"/><div className="wastage"><Droplets/><strong>{data?.wastage_litres?.toLocaleString() || 0} L</strong><span>Estimated excess above local median</span><p>Transparent statistical rules: upper-bound outliers and sudden increase detection.</p></div></article>
    </section>
  );
}

function Anomaly({ machine, onChanged }: { machine:string; onChanged:()=>void }) {
  const [form, setForm] = useState({machine_id: machine === "All" ? "Machine B" : machine, electricity_kwh: 142, operating_hours: 1, temperature: 72, vibration: 4.1, production_output: 12});
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    const response = await fetch(`${API}/api/anomalies/detect`, {method:"POST", headers:{'Content-Type':'application/json'}, body:JSON.stringify(form)});
    setResult(await response.json()); setBusy(false); onChanged();
  }
  return (
    <section className="module-grid">
      <article className="panel"><PanelTitle title="Sensor simulator" subtitle="Send an unseen reading to Isolation Forest"/><div className="form-grid">
        <label>Machine<select value={form.machine_id} onChange={e=>setForm({...form,machine_id:e.target.value})}><option>Machine A</option><option>Machine B</option><option>Machine C</option></select></label>
        {[
          ["electricity_kwh","Electricity (kWh)"],["operating_hours","Operating hours"],["temperature","Temperature (C)"],["vibration","Vibration"],["production_output","Production output"]
        ].map(([key,label]) => <label key={key}>{label}<input type="number" value={(form as any)[key]} onChange={e=>setForm({...form,[key]:Number(e.target.value)})}/></label>)}
        <button className="primary-button" onClick={run} disabled={busy}><Play size={16}/>{busy ? "Detecting..." : "Run anomaly detection"}</button>
      </div></article>
      <article className="panel"><PanelTitle title="Detection result" subtitle="Isolation Forest output"/>{result ? <div className={`result-card ${result.status === "Anomalous" ? "bad" : "good"}`}><div><strong>{result.status}</strong><span>Score {result.anomaly_score}</span></div><p>{result.explanation}</p><b>{result.suggested_action}</b></div> : <div className="empty-inline"><ShieldCheck/><p>Run the simulator to classify a reading.</p></div>}</article>
    </section>
  );
}

function Predictions({ machine }: { machine:string }) {
  const [data, setData] = useState<any>(null);
  useEffect(() => { fetch(`${API}/api/predictions/energy?machine=${encodeURIComponent(machine)}`).then(r=>r.json()).then(setData); }, [machine]);
  return (
    <section>
      {data?.error ? <div className="empty-state">{data.error}</div> : data && <>
        <section className="metrics-grid"><div><span>MAE</span><strong>{data.mae} kWh</strong></div><div><span>RMSE</span><strong>{data.rmse} kWh</strong></div><div><span>Test rows</span><strong>{data.test_rows}</strong></div></section>
        <section className="module-grid">
          <article className="panel wide"><PanelTitle title="Actual vs predicted" subtitle="Held-out test dataset"/><div className="chart-box tall"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.actual_vs_predicted}><CartesianGrid stroke="#edf1ed" vertical={false}/><XAxis/><YAxis/><Tooltip/><Line type="monotone" dataKey="actual" stroke="#21372b" strokeWidth={2}/><Line type="monotone" dataKey="predicted" stroke="#91bc45" strokeWidth={2}/></LineChart></ResponsiveContainer></div></article>
          <article className="panel"><PanelTitle title="Upcoming forecast" subtitle="12-hour model estimate"/><div className="forecast-list">{data.forecast.map((item:any) => <div key={item.period}><span>{item.period}</span><strong>{item.predicted_kwh} kWh</strong></div>)}</div></article>
        </section>
      </>}
    </section>
  );
}

function Carbon({ dashboard, onChanged }: { dashboard:Dashboard; onChanged:()=>void }) {
  const [factor,setFactor] = useState(dashboard.emission_factor);
  const [saved,setSaved] = useState("");
  async function save() {
    const response = await fetch(`${API}/api/carbon/factor`, {method:"POST", headers:{'Content-Type':'application/json'},body:JSON.stringify({factor, assumptions:"Administrator-configured electricity emission factor."})});
    setSaved(response.ok ? "Emission factor saved" : "Unable to save factor"); onChanged();
  }
  return (
    <section className="module-grid">
      <article className="panel wide"><PanelTitle title="Machine emission estimates" subtitle={`${factor} kg CO2e per kWh`}/><div className="chart-box tall"><ResponsiveContainer width="100%" height="100%"><BarChart data={dashboard.machine_totals.map(m=>({machine:m.machine,kg:Math.round(m.kwh*factor)}))}><CartesianGrid stroke="#edf1ed" vertical={false}/><XAxis dataKey="machine"/><YAxis/><Tooltip/><Bar dataKey="kg" fill="#55765f" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></article>
      <article className="panel"><PanelTitle title="Emission factor" subtitle="Administrative setting"/><div className="factor-card"><span>kg CO2e/kWh</span><input type="number" step="0.01" value={factor} onChange={e=>setFactor(Number(e.target.value))}/><button className="primary-button" onClick={save}>Save factor</button>{saved && <div className="form-message">{saved}</div>}<p>Estimate only. Replace with a documented regional or supplier factor for reporting.</p></div></article>
    </section>
  );
}

function Alerts() {
  const [alerts,setAlerts] = useState<AlertItem[]>([]);
  const load=()=>fetch(`${API}/api/alerts`).then(r=>r.json()).then(setAlerts);
  useEffect(()=>{load()},[]);
  async function action(id:number,kind:"acknowledge"| "resolve") {
    await fetch(`${API}/api/alerts/${id}/${kind}`,{method:"POST"}); load();
  }
  return <article className="panel"><PanelTitle title="Alert centre" subtitle="Acknowledgement and resolution history"/><div className="table-wrap"><table><thead><tr><th>Severity</th><th>Machine</th><th>Event</th><th>Time</th><th>Status</th><th>Actions</th></tr></thead><tbody>{alerts.map(a=><tr key={a.id}><td><span className={`severity-text ${a.severity.toLowerCase()}`}>{a.severity}</span></td><td>{a.machine_id}</td><td><strong>{a.title}</strong><small>{a.description}</small></td><td>{new Date(a.timestamp).toLocaleString()}</td><td>{a.status}</td><td><div className="row-actions"><button onClick={()=>action(a.id,"acknowledge")} disabled={a.status==="Resolved"}>Acknowledge</button><button onClick={()=>action(a.id,"resolve")} disabled={a.status==="Resolved"}>Resolve</button></div></td></tr>)}</tbody></table></div></article>;
}

function Assistant() {
  const [messages,setMessages]=useState<{role:"user"|"assistant";text:string}[]>([{role:"assistant",text:"Hello. Ask me about your machines, consumption, anomalies, or carbon estimates."}]);
  const [text,setText]=useState("");
  async function send(e:FormEvent) {
    e.preventDefault(); if(!text.trim()) return;
    const question=text; setText(""); setMessages(m=>[...m,{role:"user",text:question}]);
    const response=await fetch(`${API}/api/assistant`,{method:"POST",headers:{'Content-Type':'application/json'},body:JSON.stringify({message:question})});
    const json=await response.json(); setMessages(m=>[...m,{role:"assistant",text:json.answer}]);
  }
  return <section className="assistant-layout"><aside className="panel suggestion-panel"><h3>Suggested questions</h3>{["Which machine consumes the most electricity?","Why was Machine B marked abnormal?","What is our total water consumption?","Which machines require maintenance inspection?","How can we reduce energy wastage?","Show machines with highest carbon emissions."].map(q=><button key={q} onClick={()=>setText(q)}>{q}</button>)}</aside><article className="panel chat-panel"><div className="chat-messages">{messages.map((m,i)=><div className={`chat-message ${m.role}`} key={i}><div className="chat-avatar">{m.role==="assistant"?<LeafIcon/>:<UserRound size={16}/>}</div><p>{m.text}</p></div>)}</div><form onSubmit={send}><input value={text} onChange={e=>setText(e.target.value)} placeholder="Ask EcoPulse AI..."/><button aria-label="Send"><Bot size={18}/></button></form></article></section>;
}

function Reports({ machine }: {machine:string}) {
  return <section className="report-grid"><article className="panel report-card"><div className="report-icon"><Download/></div><div><h3>Sustainability summary</h3><p>Energy, water, carbon, anomalies, and recommendations.</p><div><button className="primary-button" onClick={()=>window.open(`${API}/api/reports/csv?machine=${encodeURIComponent(machine)}`,"_blank")}>Download CSV</button><button className="secondary-button" onClick={()=>window.open(`${API}/api/reports/pdf?machine=${encodeURIComponent(machine)}`,"_blank")}>Download PDF</button></div></div></article><article className="panel assumptions"><h3>Reporting assumptions</h3><p>Data shown in the dashboard is simulated and is not connected to physical sensors.</p><p>Carbon estimates use an adjustable emission factor and must not be represented as measured emissions.</p></article></section>;
}

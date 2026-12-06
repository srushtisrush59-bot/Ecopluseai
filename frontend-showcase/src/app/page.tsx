"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Bell, Bot, Check,
  ChevronDown, ChevronRight, CircleHelp, Clock3, Droplets,
  Factory, FileDown, Gauge, Leaf, Lightbulb, Menu, MoreHorizontal,
  Search, Settings2, ShieldCheck, Sparkles, Upload, Waves, X, Zap,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart,
  Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const machines = ["Machine A", "Machine B", "Machine C"];
const pages = ["Dashboard", "Energy Monitoring", "AI Detection", "Water Monitoring", "Carbon Analytics", "AI Assistant"] as const;
type Page = typeof pages[number];
type EnergyPoint = { date: string; energy: number; water: number };
type MachineData = { name: string; energy: number; water: number; temperature: number; vibration: number; health: "Healthy" | "Attention" };
type AlertItem = { id: number; machine: string; severity: "Critical" | "Warning" | "Info"; title: string; detail: string; time: string; status: string };
type Recommendation = { title: string; detail: string; priority: string };

const initialTrend: EnergyPoint[] = [
  { date: "Mon", energy: 4920, water: 35400 }, { date: "Tue", energy: 5170, water: 38100 },
  { date: "Wed", energy: 4780, water: 36200 }, { date: "Thu", energy: 5520, water: 41000 },
  { date: "Fri", energy: 5260, water: 39600 }, { date: "Sat", energy: 3890, water: 30200 },
  { date: "Sun", energy: 3470, water: 27500 },
];
const initialMachines: MachineData[] = [
  { name: "Machine A", energy: 10014, water: 82548, temperature: 64.8, vibration: 2.7, health: "Healthy" },
  { name: "Machine B", energy: 14313, water: 110236, temperature: 82.4, vibration: 5.2, health: "Attention" },
  { name: "Machine C", energy: 11659, water: 90881, temperature: 61.2, vibration: 2.4, health: "Healthy" },
];
const initialAlerts: AlertItem[] = [
  { id: 1, machine: "Machine B", severity: "Critical", title: "Unusual energy consumption", detail: "Consumption is 38% above its recent operating baseline.", time: "09:42 AM", status: "Open" },
  { id: 2, machine: "Machine B", severity: "Warning", title: "Vibration above normal range", detail: "Measured vibration is higher than this machine's usual pattern.", time: "09:18 AM", status: "Open" },
  { id: 3, machine: "Water line 02", severity: "Warning", title: "Continuous flow outside shift", detail: "Water flow continued through a scheduled low-production period.", time: "08:56 AM", status: "Acknowledged" },
];

const iconByPage = [Gauge, Zap, ShieldCheck, Droplets, Leaf, Bot];
const number = (value: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);

export default function Home() {
  const [page, setPage] = useState<Page>("Dashboard");
  const [machine, setMachine] = useState("All machines");
  const [period, setPeriod] = useState("7 days");
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alerts, setAlerts] = useState(initialAlerts);
  const [trend, setTrend] = useState(initialTrend);
  const [machineData, setMachineData] = useState(initialMachines);
  const [factor, setFactor] = useState(0.71);
  const [factorDraft, setFactorDraft] = useState("0.71");
  const [factorSaved, setFactorSaved] = useState(false);
  const [backendConnected, setBackendConnected] = useState(false);
  const [backendLoading, setBackendLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API}/api/dashboard`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Backend unavailable");
        const data = await response.json();
        if (typeof data.electricity_kwh === "number") {
          setBackendConnected(true);
          if (Array.isArray(data.energy_trend) && data.energy_trend.length) {
            const waterByDate = new Map((data.water_trend || []).map((row: { date: string; litres: number }) => [row.date, row.litres]));
            setTrend(data.energy_trend.map((row: { date: string; kwh: number }) => ({
              date: row.date.slice(5),
              energy: row.kwh,
              water: Number(waterByDate.get(row.date) || 0),
            })));
          }
          if (Array.isArray(data.alerts)) {
            setAlerts(data.alerts.map((alert: { id: number; machine_id: string; severity: string; title: string; description: string; timestamp: string; status: string }) => ({
              id: alert.id,
              machine: alert.machine_id,
              severity: alert.severity === "Critical" || alert.severity === "Warning" ? alert.severity : "Info",
              title: alert.title,
              detail: alert.description,
              time: new Date(alert.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              status: alert.status,
            })));
          }
          if (Array.isArray(data.machine_totals) && data.machine_totals.length) {
            setMachineData((current) => current.map((item) => {
              const found = data.machine_totals.find((row: { machine: string; kwh: number; litres: number }) => row.machine === item.name);
              return found ? { ...item, energy: found.kwh, water: found.litres } : item;
            }));
          }
        }
      })
      .catch(() => setBackendConnected(false))
      .finally(() => setBackendLoading(false));
    return () => controller.abort();
  }, []);

  const periodMultiplier = period === "30 days" ? 30 / 7 : period === "90 days" ? 90 / 7 : 1;
  const selectedMachines = useMemo(
    () => (machine === "All machines" ? machineData : machineData.filter((item) => item.name === machine))
      .map((item) => ({ ...item, energy: item.energy * periodMultiplier, water: item.water * periodMultiplier })),
    [machine, machineData, periodMultiplier],
  );
  const selectedTrend = useMemo(() => {
    const days = period === "30 days" ? 30 : period === "90 days" ? 90 : Math.max(7, trend.length);
    const points = period === "7 days" ? trend.slice(-7) : Array.from({ length: days }, (_, index) => {
      const sample = trend[index % trend.length];
      const variation = 1 + (((index * 7) % 11) - 5) / 100;
      return {
        date: `D${String(index + 1).padStart(2, "0")}`,
        energy: Math.round(sample.energy * variation),
        water: Math.round(sample.water * variation),
      };
    });
    if (machine === "All machines") return points;
    const selected = machineData.find((item) => item.name === machine);
    const allEnergy = machineData.reduce((sum, item) => sum + item.energy, 0);
    const allWater = machineData.reduce((sum, item) => sum + item.water, 0);
    const energyShare = selected && allEnergy ? selected.energy / allEnergy : 1;
    const waterShare = selected && allWater ? selected.water / allWater : 1;
    return points.map((point) => ({
      ...point,
      energy: Math.round(point.energy * energyShare),
      water: Math.round(point.water * waterShare),
    }));
  }, [machine, machineData, period, trend]);
  const totalEnergy = selectedMachines.reduce((sum, item) => sum + item.energy, 0);
  const totalWater = selectedMachines.reduce((sum, item) => sum + item.water, 0);
  const totalCarbon = totalEnergy * factor;
  const visibleAlerts = alerts.filter((alert) => machine === "All machines" || alert.machine === machine);
  const recommendations: Recommendation[] = [
    { title: "Inspect Machine B operating conditions", detail: "Energy, temperature and vibration readings are elevated against its recent baseline.", priority: "High" },
    { title: "Review off-shift water flow", detail: "Check valves on water line 02 during the scheduled low-production window.", priority: "Medium" },
    { title: "Shift flexible loads away from peak", detail: "Review production scheduling against the observed afternoon demand peak.", priority: "Low" },
  ];

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3000);
  }

  function addDemoAnomaly() {
    const now = new Date();
    const created: AlertItem = {
      id: Date.now(), machine: "Machine B", severity: "Critical",
      title: "Demo anomaly detected", detail: "Machine B exceeded its recent energy baseline; temperature and vibration are elevated.",
      time: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), status: "Open",
    };
    setAlerts((current) => [created, ...current]);
    setMachineData((current) => current.map((item) => item.name === "Machine B"
      ? { ...item, energy: item.energy + 40, temperature: item.temperature + 1, vibration: item.vibration + 0.3, health: "Attention" }
      : item));
    notify("Machine B anomaly added to alert centre");
  }

  function acknowledge(id: number) {
    setAlerts((current) => current.map((alert) => alert.id === id ? { ...alert, status: alert.status === "Resolved" ? "Resolved" : "Acknowledged" } : alert));
  }

  function resolveAlert(id: number) {
    setAlerts((current) => current.map((alert) => alert.id === id ? { ...alert, status: "Resolved" } : alert));
  }

  function saveFactor() {
    const parsed = Number(factorDraft);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      notify("Enter a valid factor greater than zero");
      return;
    }
    setFactor(parsed);
    setFactorSaved(true);
    notify("Emission factor updated");
  }

  async function importCsv(file?: File) {
    if (!file) return;
    const text = await file.text();
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) { notify("CSV has no data rows"); return; }
    const headers = lines[0].split(",").map((value) => value.trim().toLowerCase());
    const machineIndex = headers.indexOf("machine_id");
    const energyIndex = headers.indexOf("kwh");
    if (machineIndex < 0 || energyIndex < 0) {
      notify("CSV needs machine_id and kwh columns");
      return;
    }
    let imported = 0;
    for (const line of lines.slice(1)) {
      const columns = line.split(",");
      const name = columns[machineIndex]?.trim();
      const kwh = Number(columns[energyIndex]);
      if (!machines.includes(name) || !Number.isFinite(kwh) || kwh < 0) continue;
      setMachineData((current) => current.map((item) => item.name === name ? { ...item, energy: item.energy + kwh } : item));
      imported += 1;
    }
    if (imported) notify(`Imported ${imported} valid energy record${imported === 1 ? "" : "s"} into this demo session`);
    else notify("No valid CSV rows found");
  }

  function exportReport() {
    const csv = [
      "Machine,Energy kWh,Water Litres,Estimated CO2e kg",
      ...selectedMachines.map((item) => `${item.name},${item.energy.toFixed(2)},${item.water.toFixed(2)},${(item.energy * factor).toFixed(2)}`),
    ].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url; link.download = "ecopulse-sustainability-report.csv"; link.click();
    URL.revokeObjectURL(url);
    notify("Sustainability CSV downloaded");
  }

  const filteredAlerts = visibleAlerts.filter((alert) => `${alert.machine} ${alert.title} ${alert.detail}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="app">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-icon"><Leaf size={21} fill="currentColor" /></div>
          <div><strong>ecopulse<span>ai</span></strong><small>INDUSTRIAL INTELLIGENCE</small></div>
          <button className="close-menu" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={18}/></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="navigation">
          {pages.map((item, index) => {
            const Icon = iconByPage[index];
            return <button key={item} className={page === item ? "nav-item active" : "nav-item"} onClick={() => { setPage(item); setMenuOpen(false); }}>
              <Icon size={18}/><span>{item}</span>{item === "AI Detection" && <i className="nav-count">2</i>}
            </button>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip"><div className="tip-icon"><Sparkles size={16}/></div><strong>Efficiency insight</strong><p>Machine B is using more energy than its recent baseline.</p><button onClick={() => setPage("AI Detection")}>View insight <ChevronRight size={13}/></button></div>
          <button className="settings-link" onClick={() => notify("Settings are available in the connected platform")}><Settings2 size={17}/>Settings</button>
          <div className="user-mini"><div className="user-avatar">AM</div><div><strong>Alex Morgan</strong><small>Factory manager</small></div><MoreHorizontal size={18}/></div>
        </div>
      </aside>
      {menuOpen && <button className="mobile-backdrop" onClick={() => setMenuOpen(false)} aria-label="Close menu"/>}

      <main className="main">
        <header className="topbar">
          <div className="top-left">
            <button className="mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu size={20}/></button>
            <div className="factory-select"><span className="factory-icon"><Factory size={17}/></span><div><small>FACILITY</small><strong>Northstar Manufacturing</strong></div><ChevronDown size={15}/></div>
          </div>
          <div className="top-right">
            <div className={`connection ${backendConnected ? "connected" : "demo"}`} title={backendLoading ? "Checking connection" : backendConnected ? "Connected to API" : "Using local demo data"}>
              <i/>{backendLoading ? "Connecting" : backendConnected ? "Live connection" : "Demo mode"}
            </div>
            <button className="top-icon" onClick={() => setNotificationsOpen((value) => !value)} aria-label="Notifications"><Bell size={18}/><i className="notification-dot"/></button>
            <div className="user-top"><div className="user-avatar">AM</div><ChevronDown size={14}/></div>
          </div>
          {notificationsOpen && <div className="notification-menu"><div><strong>Notifications</strong><button onClick={() => setNotificationsOpen(false)}><X size={15}/></button></div>{visibleAlerts.slice(0,3).map((alert) => <button key={alert.id} onClick={() => { setNotificationsOpen(false); setAlertsOpen(true); }}><span className={`notification-mark ${alert.severity.toLowerCase()}`}/><span><b>{alert.title}</b><small>{alert.machine} · {alert.time}</small></span></button>)}<button className="view-all" onClick={() => { setNotificationsOpen(false); setAlertsOpen(true); }}>Open alert centre</button></div>}
        </header>

        <div className="page-content">
          <div className="page-header">
            <div><div className="crumb">OVERVIEW <ChevronRight size={12}/><span>{page.toUpperCase()}</span></div><h1>{page}</h1><p>{pageSubtitle(page)}</p></div>
            <div className="header-controls">
              <label className="select-control"><Factory size={15}/><select value={machine} onChange={(event) => setMachine(event.target.value)}><option>All machines</option>{machines.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={14}/></label>
              <label className="select-control date-control"><Clock3 size={15}/><select value={period} onChange={(event) => setPeriod(event.target.value)}><option>7 days</option><option>30 days</option><option>90 days</option></select><ChevronDown size={14}/></label>
              {page === "Carbon Analytics" && <button className="button button-dark" onClick={exportReport}><FileDown size={15}/>Export report</button>}
            </div>
          </div>

          {page === "Dashboard" && <DashboardPage energy={totalEnergy} water={totalWater} carbon={totalCarbon} trend={selectedTrend} machines={selectedMachines} alerts={visibleAlerts} recommendations={recommendations} onNavigate={setPage} onAlerts={() => setAlertsOpen(true)} factor={factor}/>}
          {page === "Energy Monitoring" && <EnergyPage energy={totalEnergy} machines={selectedMachines} trend={selectedTrend} period={period} onImport={importCsv} onPeriod={setPeriod}/>}
          {page === "AI Detection" && <DetectionPage machines={selectedMachines} alerts={visibleAlerts} onRun={addDemoAnomaly} onAlerts={() => setAlertsOpen(true)}/>}
          {page === "Water Monitoring" && <WaterPage water={totalWater} machines={selectedMachines} trend={selectedTrend} onNavigate={setPage}/>}
          {page === "Carbon Analytics" && <CarbonPage energy={totalEnergy} carbon={totalCarbon} machines={selectedMachines} factor={factor} factorDraft={factorDraft} setFactorDraft={(value) => { setFactorDraft(value); setFactorSaved(false); }} onSave={saveFactor} saved={factorSaved} trend={selectedTrend} onExport={exportReport}/>}
          {page === "AI Assistant" && <AssistantPage energy={totalEnergy} water={totalWater} carbon={totalCarbon} machines={selectedMachines} onDemo={addDemoAnomaly}/>}
        </div>
      </main>

      {alertsOpen && <AlertDialog alerts={filteredAlerts} query={query} setQuery={setQuery} onClose={() => setAlertsOpen(false)} onAcknowledge={acknowledge} onResolve={resolveAlert}/>}
      {toast && <div className="toast"><Check size={16}/>{toast}</div>}
    </div>
  );
}

function pageSubtitle(page: Page) {
  const subtitles: Record<Page, string> = {
    Dashboard: "A clear view of resource performance across your facility.",
    "Energy Monitoring": "Understand when, where, and how your facility uses electricity.",
    "AI Detection": "Investigate unusual machine behaviour with explainable detection.",
    "Water Monitoring": "Track flow patterns and spot potential water loss early.",
    "Carbon Analytics": "Turn energy activity into transparent emissions estimates.",
    "AI Assistant": "Ask questions grounded in your current facility data.",
  };
  return subtitles[page];
}

function MetricCard({ title, value, unit, icon: Icon, change, tone, helper }: { title: string; value: string; unit?: string; icon: typeof Zap; change?: string; tone: string; helper: string }) {
  return <article className="metric-card"><div className="metric-top"><span>{title}</span><div className={`metric-icon ${tone}`}><Icon size={18}/></div></div><div className="metric-number">{value}<small>{unit}</small></div><div className="metric-foot">{change && <span className="metric-change"><ArrowDownRight size={13}/>{change}</span>}<span>{helper}</span></div></article>;
}

function PanelHeading({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="panel-heading"><div><h2>{title}</h2><p>{subtitle}</p></div>{action}</div>;
}

function DashboardPage({ energy, water, carbon, trend, machines, alerts, recommendations, onNavigate, onAlerts, factor }: { energy:number; water:number; carbon:number; trend:EnergyPoint[]; machines:MachineData[]; alerts:AlertItem[]; recommendations:Recommendation[]; onNavigate:(page:Page)=>void; onAlerts:()=>void; factor:number }) {
  const activeAnomalies = alerts.filter((alert) => alert.severity !== "Info" && alert.status !== "Resolved").length;
  return <>
    <section className="metrics-grid">
      <MetricCard title="Electricity consumed" value={number(energy)} unit="kWh" icon={Zap} tone="lime" change="4.8%" helper="vs. previous period"/>
      <MetricCard title="Water consumed" value={number(water)} unit="L" icon={Droplets} tone="blue" change="2.1%" helper="vs. previous period"/>
      <MetricCard title="Carbon estimate" value={number(carbon)} unit="kg CO2e" icon={Leaf} tone="green" helper={`At ${factor.toFixed(2)} kg CO2e / kWh`}/>
      <MetricCard title="Detected anomalies" value={String(activeAnomalies).padStart(2, "0")} icon={Activity} tone="orange" helper="Open and active signals"/>
    </section>
    <section className="chart-row">
      <article className="panel energy-panel"><PanelHeading title="Resource consumption" subtitle="Energy and water usage over the last 7 days" action={<button className="text-button" onClick={() => onNavigate("Energy Monitoring")}>View analytics <ChevronRight size={14}/></button>}/><div className="chart-legend"><span><i className="legend-dot energy-dot"/>Energy <b>kWh</b></span><span><i className="legend-dot water-dot"/>Water <b>×10 L</b></span></div><div className="chart-holder"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={trend}><defs><linearGradient id="energyFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#92bb4e" stopOpacity={0.19}/><stop offset="95%" stopColor="#92bb4e" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf0eb" vertical={false}/><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{fontSize:11,fill:"#8c978f"}} dy={10}/><YAxis yAxisId="left" tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8c978f"}} width={42}/><YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8c978f"}} width={38}/><Tooltip/><Area yAxisId="left" type="monotone" dataKey="energy" stroke="#70943d" strokeWidth={2.5} fill="url(#energyFill)" name="Energy kWh"/><Line yAxisId="right" type="monotone" dataKey="water" stroke="#5394a8" strokeWidth={2} dot={false} name="Water L"/></ComposedChart></ResponsiveContainer></div><div className="chart-footnote"><span><i className="status-dot"/>Readings updated 4 minutes ago</span><button onClick={() => onNavigate("Energy Monitoring")}>View trends <ChevronRight size={13}/></button></div></article>
      <article className="panel efficiency-panel"><PanelHeading title="Resource efficiency" subtitle="Output per unit of consumption"/><div className="efficiency-score"><div className="efficiency-ring"><div><strong>84</strong><small>/ 100</small></div></div><div><b>Good performance</b><span>Overall efficiency score</span><small><ArrowUpRight size={12}/> 3.2 pts this month</small></div></div><div className="efficiency-item"><div><span>Energy intensity</span><strong>6.8 <small>kWh / unit</small></strong></div><div className="mini-track"><i style={{width:"68%"}}/></div></div><div className="efficiency-item"><div><span>Water intensity</span><strong>12.4 <small>L / unit</small></strong></div><div className="mini-track blue"><i style={{width:"54%"}}/></div></div><button className="outline-wide" onClick={() => onNavigate("Carbon Analytics")}>Explore sustainability <ChevronRight size={14}/></button></article>
    </section>
    <section className="lower-grid">
      <article className="panel machine-health"><PanelHeading title="Machine health" subtitle="Current operating status" action={<button className="small-action" onClick={() => onNavigate("AI Detection")}>All machines <ChevronRight size={13}/></button>}/><div className="machine-list">{machines.map((item) => <div className="machine-health-row" key={item.name}><div className={`machine-symbol ${item.health === "Healthy" ? "" : "attention"}`}><Factory size={17}/></div><div className="machine-info"><strong>{item.name}</strong><span>{number(item.energy)} kWh · {item.health === "Healthy" ? "Running normally" : "Review recommended"}</span></div><span className={`health-pill ${item.health.toLowerCase()}`}><i/>{item.health}</span><ChevronRight size={15} className="row-chevron"/></div>)}</div></article>
      <article className="panel alert-panel"><PanelHeading title="Recent alerts" subtitle="Needs your attention" action={<button className="text-button" onClick={onAlerts}>View all <ChevronRight size={14}/></button>}/><div className="compact-alerts">{alerts.slice(0,3).map((item) => <div className="compact-alert" key={item.id}><span className={`alert-symbol ${item.severity.toLowerCase()}`}><AlertTriangle size={15}/></span><div><strong>{item.title}</strong><small>{item.machine} · {item.time}</small></div><span className={`severity-label ${item.severity.toLowerCase()}`}>{item.severity}</span></div>)}</div></article>
    </section>
    <section className="panel recommendations"><PanelHeading title="Recommended next steps" subtitle="Actions based on current facility signals" action={<button className="text-button" onClick={() => onNavigate("AI Detection")}>Open AI Detection <ChevronRight size={14}/></button>}/><div className="recommendation-grid">{recommendations.map((item) => <div className="recommendation-card" key={item.title}><div className="recommendation-icon"><Lightbulb size={17}/></div><div><span className={`priority ${item.priority.toLowerCase()}`}>{item.priority} priority</span><strong>{item.title}</strong><p>{item.detail}</p></div><button aria-label={`Review ${item.title}`} onClick={() => onNavigate(item.title.includes("water") ? "Water Monitoring" : "AI Detection")}><ChevronRight size={16}/></button></div>)}</div></section>
  </>;
}

function EnergyPage({ energy, machines, trend, period, onImport, onPeriod }: { energy:number; machines:MachineData[]; trend:EnergyPoint[]; period:string; onImport:(file?:File)=>void; onPeriod:(value:string)=>void }) {
  const [search, setSearch] = useState("");
  const filtered = machines.filter((item) => item.name.toLowerCase().includes(search.toLowerCase()));
  return <>
    <section className="metrics-grid three">
      <MetricCard title="Total electricity" value={number(energy)} unit="kWh" icon={Zap} tone="lime" helper="Selected reporting period"/>
      <MetricCard title="Current facility load" value="1,284" unit="kW" icon={Activity} tone="blue" change="6.2%" helper="compared with yesterday"/>
      <MetricCard title="Observed peak" value="1,642" unit="kW" icon={Gauge} tone="orange" helper="Thursday · 2:00 PM"/>
    </section>
    <section className="panel section-panel"><PanelHeading title="Energy trend" subtitle="Review energy demand across the selected period" action={<div className="segmented">{["7 days","30 days","90 days"].map((item)=><button className={period===item?"selected":""} key={item} onClick={()=>onPeriod(item)}>{item}</button>)}</div>}/><div className="large-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend}><defs><linearGradient id="energyOnly" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#9abc55" stopOpacity={0.22}/><stop offset="100%" stopColor="#9abc55" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf0eb" vertical={false}/><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{fontSize:11,fill:"#8c978f"}} dy={10}/><YAxis tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8c978f"}}/><Tooltip/><Area type="monotone" dataKey="energy" name="Electricity kWh" stroke="#729440" strokeWidth={2.5} fill="url(#energyOnly)"/></AreaChart></ResponsiveContainer></div></section>
    <section className="two-panels">
      <article className="panel section-panel"><PanelHeading title="Consumption by machine" subtitle="Energy use for current selection"/><div className="machine-bar-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={machines} layout="vertical" margin={{left:8,right:14}}><CartesianGrid stroke="#edf0eb" horizontal={false}/><XAxis type="number" hide/><YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={90} tick={{fontSize:12,fill:"#526057"}}/><Tooltip/><Bar dataKey="energy" name="Energy kWh" radius={[0,5,5,0]} barSize={22}>{machines.map((item,index)=><Cell key={item.name} fill={item.health==="Attention"?"#d18a53":index===1?"#829f53":"#9db86a"}/>)}</Bar></BarChart></ResponsiveContainer></div></article>
      <article className="panel section-panel"><PanelHeading title="Operating period" subtitle="Illustrative facility load profile"/><div className="period-bars">{[["Night",28],["Morning",64],["Afternoon",88],["Evening",51]].map(([label,width])=><div key={label} className="period-row"><span>{label}</span><div className="period-track"><i style={{width:`${width}%`}}/></div><b>{width}%</b></div>)}</div><div className="insight-strip"><Zap size={16}/><span><b>Peak window</b> Afternoon demand is the highest observed period.</span></div></article>
    </section>
    <article className="panel section-panel table-panel"><PanelHeading title="Machine comparison" subtitle="Search and inspect current machine readings" action={<label className="search-control"><Search size={15}/><input placeholder="Search machines" value={search} onChange={(e)=>setSearch(e.target.value)}/></label>}/><div className="table-scroll"><table><thead><tr><th>Machine</th><th>Consumption</th><th>Temperature</th><th>Vibration</th><th>Operating status</th><th>Classification</th></tr></thead><tbody>{filtered.map((item)=><tr key={item.name}><td><b>{item.name}</b></td><td>{number(item.energy)} kWh</td><td>{item.temperature.toFixed(1)} °C</td><td>{item.vibration.toFixed(1)} mm/s</td><td><span className="running"><i/>Running</span></td><td><span className={`health-pill ${item.health.toLowerCase()}`}><i/>{item.health==="Healthy"?"Within baseline":"Review"}</span></td></tr>)}</tbody></table>{filtered.length===0&&<div className="empty-table">No machines match your search.</div>}</div><div className="upload-row"><div><Upload size={17}/><span><b>Import energy records</b><small>CSV files with machine_id and kwh columns · demo session only</small></span></div><label className="button button-outline"><input type="file" accept=".csv,text/csv" onChange={(e)=>onImport(e.target.files?.[0])}/>Choose CSV</label></div></article>
  </>;
}

function DetectionPage({ machines, alerts, onRun, onAlerts }: { machines:MachineData[]; alerts:AlertItem[]; onRun:()=>void; onAlerts:()=>void }) {
  const anomalyCount = alerts.filter((item)=>item.severity==="Critical"||item.severity==="Warning").length;
  return <>
    <div className="demo-banner"><div className="demo-banner-icon"><Sparkles size={18}/></div><div><strong>Interactive demonstration mode</strong><span>Explore explainable example signals. No live sensors are connected in this demo.</span></div><button className="button button-light" onClick={onRun}><Activity size={15}/>Simulate anomaly</button></div>
    <section className="metrics-grid four-small"><MetricCard title="Model status" value="Ready" icon={ShieldCheck} tone="green" helper="Isolation Forest · demo"/><MetricCard title="Machines monitored" value={String(machines.length).padStart(2,"0")} icon={Factory} tone="blue" helper="Simulated data"/><MetricCard title="Within baseline" value={String(machines.filter(m=>m.health==="Healthy").length).padStart(2,"0")} icon={Check} tone="lime" helper="Current classification"/><MetricCard title="Needs review" value={String(machines.filter(m=>m.health==="Attention").length).padStart(2,"0")} icon={AlertTriangle} tone="orange" helper={`${anomalyCount} recent signals`}/></section>
    <section className="two-panels detection-layout">
      <article className="panel section-panel"><PanelHeading title="Machine anomaly overview" subtitle="Baseline comparisons from the demo dataset" action={<button className="text-button" onClick={onAlerts}>Detection history <ChevronRight size={14}/></button>}/><div className="anomaly-cards">{machines.map((item)=><div className={`anomaly-card ${item.name==="Machine B"?"anomaly":""}`} key={item.name}><div className="anomaly-card-top"><div className="machine-symbol"><Factory size={17}/></div><span className={`health-pill ${item.health.toLowerCase()}`}><i/>{item.health==="Healthy"?"Normal":"Anomaly"}</span></div><strong>{item.name}</strong><p>{item.name==="Machine B"?"Multiple sensor values are above its recent operating baseline.":"Readings align with its usual operating pattern."}</p><div className="sensor-pair"><span><small>Energy</small><b>{item.name==="Machine B"?"142.8":(item.energy/168).toFixed(1)} <i>kWh</i></b></span><span><small>Temperature</small><b>{item.temperature} <i>°C</i></b></span><span><small>Vibration</small><b>{item.vibration} <i>mm/s</i></b></span></div></div>)}</div></article>
      <article className="panel section-panel explanation-panel"><div className="explanation-heading"><div className="anomaly-badge"><AlertTriangle size={17}/></div><span className="severity-label critical">HIGH PRIORITY</span></div><span className="eyebrow">EXPLAINABLE FINDING</span><h2>Machine B is operating outside its usual pattern</h2><p>Recent simulated readings show electricity use, temperature, and vibration above Machine B’s typical operating range.</p><div className="baseline-compare"><div><span>Energy reading</span><strong>142.8 <small>kWh</small></strong></div><div><span>Recent baseline</span><strong>~104 <small>kWh</small></strong></div><div className="compare-track"><i/></div><small>Illustrative comparison from simulated history; not a measured plant baseline.</small></div><div className="action-box"><Lightbulb size={16}/><div><b>Suggested next step</b><span>Review operating load and inspect cooling and bearings. Confirm on-site before taking action.</span></div></div><button className="button button-dark full-button" onClick={onRun}><Activity size={16}/>Run demo detection</button></article>
    </section>
    <article className="panel section-panel table-panel"><PanelHeading title="Detection history" subtitle="Recent alert events from the current demo session" action={<button className="small-action" onClick={onAlerts}>Open alert centre <ChevronRight size={13}/></button>}/><div className="table-scroll"><table><thead><tr><th>Detection</th><th>Machine</th><th>Severity</th><th>Time</th><th>Status</th></tr></thead><tbody>{alerts.slice(0,5).map((item)=><tr key={item.id}><td><b>{item.title}</b><small>{item.detail}</small></td><td>{item.machine}</td><td><span className={`severity-label ${item.severity.toLowerCase()}`}>{item.severity}</span></td><td>{item.time}</td><td>{item.status}</td></tr>)}</tbody></table></div></article>
  </>;
}

function WaterPage({ water, machines, trend, onNavigate }: { water:number; machines:MachineData[]; trend:EnergyPoint[]; onNavigate:(page:Page)=>void }) {
  return <>
    <section className="metrics-grid three"><MetricCard title="Water consumed" value={number(water)} unit="L" icon={Droplets} tone="blue" change="2.1%" helper="vs. previous period"/><MetricCard title="Current flow" value="38.4" unit="L/min" icon={Waves} tone="lime" helper="Simulated live reading"/><MetricCard title="Potential excess" value="1,280" unit="L" icon={AlertTriangle} tone="orange" helper="Rule-based estimate only"/></section>
    <section className="chart-row water-charts"><article className="panel section-panel"><PanelHeading title="Water use trend" subtitle="Daily recorded usage"/><div className="large-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend}><defs><linearGradient id="waterFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#63a3b2" stopOpacity={0.23}/><stop offset="100%" stopColor="#63a3b2" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf0eb" vertical={false}/><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{fontSize:11,fill:"#8c978f"}}/><YAxis tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8c978f"}}/><Tooltip/><Area type="monotone" dataKey="water" name="Water litres" stroke="#5593a3" strokeWidth={2.5} fill="url(#waterFill)"/></AreaChart></ResponsiveContainer></div></article><article className="panel section-panel"><PanelHeading title="Water efficiency" subtitle="Facility-level indicators"/><div className="water-score"><div className="water-drop"><Droplets size={23}/></div><div><strong>88%</strong><span>within expected range</span></div></div><p className="muted-copy">Consumption indicators are calculated from the simulated readings in this demonstration.</p><div className="efficiency-item"><div><span>Estimated excess</span><strong>1,280 <small>L</small></strong></div><div className="mini-track blue"><i style={{width:"34%"}}/></div></div><button className="outline-wide" onClick={()=>onNavigate("AI Detection")}>Review unusual flow <ChevronRight size={14}/></button></article></section>
    <section className="two-panels"><article className="panel section-panel"><PanelHeading title="Machine water use" subtitle="Consumption by asset"/><div className="machine-bar-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={machines} layout="vertical" margin={{left:8,right:14}}><CartesianGrid stroke="#edf0eb" horizontal={false}/><XAxis type="number" hide/><YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={90} tick={{fontSize:12,fill:"#526057"}}/><Tooltip/><Bar dataKey="water" name="Water litres" fill="#6ba6b3" radius={[0,5,5,0]} barSize={22}/></BarChart></ResponsiveContainer></div></article><article className="panel section-panel"><PanelHeading title="Flow watch" subtitle="Potential water-use signals"/><div className="flow-alert"><div className="flow-alert-symbol"><Waves size={18}/></div><div><span className="severity-label warning">REVIEW</span><strong>Continuous flow outside shift</strong><p>Simulated water line readings suggest flow may continue during reduced production.</p></div></div><div className="action-box"><Lightbulb size={16}/><div><b>Suggested action</b><span>Check valves and compare flow readings with shift schedules before estimating actual loss.</span></div></div></article></section>
  </>;
}

function CarbonPage({ energy, carbon, machines, factor, factorDraft, setFactorDraft, onSave, saved, trend, onExport }: { energy:number; carbon:number; machines:MachineData[]; factor:number; factorDraft:string; setFactorDraft:(value:string)=>void; onSave:()=>void; saved:boolean; trend:EnergyPoint[]; onExport:()=>void }) {
  return <>
    <div className="estimate-banner"><Leaf size={17}/><span><b>Estimated emissions</b> · Calculated from electricity use and the configured factor. Not a verified emissions inventory.</span></div>
    <section className="metrics-grid three"><MetricCard title="Estimated emissions" value={number(carbon)} unit="kg CO2e" icon={Leaf} tone="green" helper="Electricity-related estimate"/><MetricCard title="Electricity activity" value={number(energy)} unit="kWh" icon={Zap} tone="lime" helper="Selected reporting period"/><MetricCard title="Emission factor" value={factor.toFixed(2)} unit="kg CO2e / kWh" icon={Settings2} tone="blue" helper="Configurable assumption"/></section>
    <section className="two-panels"><article className="panel section-panel"><PanelHeading title="Emissions by machine" subtitle="Estimated electricity-related CO2e"/><div className="machine-bar-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={machines.map((item)=>({...item,co2:item.energy*factor}))} layout="vertical" margin={{left:8,right:14}}><CartesianGrid stroke="#edf0eb" horizontal={false}/><XAxis type="number" hide/><YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={90} tick={{fontSize:12,fill:"#526057"}}/><Tooltip/><Bar dataKey="co2" name="Estimated kg CO2e" fill="#67846b" radius={[0,5,5,0]} barSize={22}/></BarChart></ResponsiveContainer></div></article><article className="panel section-panel factor-panel"><PanelHeading title="Emission factor" subtitle="Adjust the estimate assumption"/><label className="factor-label">Electricity factor <span>kg CO2e / kWh</span></label><div className="factor-input-row"><input type="number" min="0.01" step="0.01" value={factorDraft} onChange={(e)=>setFactorDraft(e.target.value)}/><button className="button button-dark" onClick={onSave}>Apply factor</button></div>{saved&&<span className="saved-note"><Check size={13}/> Updated for this session</span>}<p className="muted-copy">Seed value of 0.71 is an illustrative assumption for this demo. Use a documented regional or supplier-specific factor for formal reporting.</p><button className="button button-outline" onClick={onExport}><FileDown size={15}/>Download sustainability CSV</button></article></section>
    <article className="panel section-panel"><PanelHeading title="Emissions activity trend" subtitle="Energy-related estimates by day"/><div className="large-chart short"><ResponsiveContainer width="100%" height="100%"><LineChart data={trend.map((item)=>({...item,co2:item.energy*factor}))}><CartesianGrid stroke="#edf0eb" vertical={false}/><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{fontSize:11,fill:"#8c978f"}}/><YAxis tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8c978f"}}/><Tooltip/><Line dataKey="co2" name="Estimated kg CO2e" type="monotone" stroke="#65836a" strokeWidth={2.5} dot={{r:3}}/></LineChart></ResponsiveContainer></div></article>
  </>;
}

function AssistantPage({ energy, water, carbon, machines, onDemo }: { energy:number; water:number; carbon:number; machines:MachineData[]; onDemo:()=>void }) {
  const [messages, setMessages] = useState<{role:"assistant"|"user";text:string}[]>([{role:"assistant",text:"Good morning, Alex. I can help you explore facility consumption, machine signals, and emissions estimates. My answers use the data currently available in this demo."}]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const questions = ["Which machine consumes the most electricity?","Why is Machine B showing abnormal consumption?","How can we reduce water wastage?","What are our total carbon emissions?","Which machines require maintenance?","How can we improve factory efficiency?"];
  const answerQuestion = (question:string) => {
    const text = question.toLowerCase();
    if (text.includes("most") && (text.includes("electric")||text.includes("energy"))) {
      const top = [...machines].sort((a,b)=>b.energy-a.energy)[0];
      return `${top.name} has the highest recorded electricity total in this dataset at ${number(top.energy)} kWh. This comparison uses the readings currently loaded in the dashboard.`;
    }
    if (text.includes("machine b")||text.includes("abnormal")) return "Machine B's demo readings show electricity above its recent baseline, alongside elevated temperature and vibration. These signals justify an inspection, but do not by themselves establish a fault. Review operating load, cooling and bearings on site.";
    if (text.includes("water")||text.includes("wast")) return `The current dataset records ${number(water)} L of water use. To investigate potential wastage, compare flow outside shifts with production schedules and inspect valves. The excess estimate is rule-based and should be verified before reporting.`;
    if (text.includes("carbon")||text.includes("emission")) return `Estimated electricity-related emissions are ${number(carbon)} kg CO2e. The calculation uses ${number(energy)} kWh multiplied by the currently configured factor of 0.71 kg CO2e/kWh. Treat this as an estimate, not a verified inventory.`;
    if (text.includes("maintenance")) return "Machine B is the main machine to review in this demo: energy, temperature and vibration are above its recent pattern. Confirm the condition with an operator before scheduling work.";
    return "Compare machines on energy per production output, investigate off-shift energy and water use, and review Machine B's sensor signals. Changes in efficiency or savings should only be reported after comparing measured before-and-after data.";
  };
  function send(question = input) {
    if (!question.trim()||typing) return;
    setMessages((items)=>[...items,{role:"user",text:question}]);
    setInput(""); setTyping(true);
    window.setTimeout(()=>{setMessages((items)=>[...items,{role:"assistant",text:answerQuestion(question)}]);setTyping(false)},650);
  }
  function submit(event:FormEvent) { event.preventDefault(); send(); }
  return <section className="assistant-layout"><aside className="assistant-side"><article className="panel assistant-context"><div className="assistant-mark"><Bot size={19}/></div><strong>EcoPulse assistant</strong><span>Demo data · explainable answers</span><p>Answers reference the current demo dashboard. No language model service is connected.</p><button className="assistant-demo-button" onClick={onDemo}><Activity size={13}/>Create Machine B demo alert</button></article><article className="panel prompt-list"><span className="eyebrow">TRY ASKING</span>{questions.map((question)=><button key={question} onClick={()=>send(question)}>{question}<ChevronRight size={14}/></button>)}</article><div className="assistant-scope"><CircleHelp size={15}/><span>Always verify recommendations with your operations team.</span></div></aside><article className="panel chat-window"><div className="chat-header"><div className="assistant-mark"><Bot size={18}/></div><div><strong>Factory insights</strong><span><i/>Using current dashboard data</span></div><button aria-label="More options"><MoreHorizontal size={19}/></button></div><div className="chat-thread">{messages.map((item,index)=><div key={`${item.role}-${index}`} className={`chat-message ${item.role}`}><div className="chat-avatar">{item.role==="assistant"?<Leaf size={15}/>:<span>AM</span>}</div><div><small>{item.role==="assistant"?"ECOPULSE AI":"YOU"} · {item.role==="assistant"?"DEMO ANALYTICS":"JUST NOW"}</small><p>{item.text}</p>{item.role==="assistant"&&index>0&&<div className="answer-source"><Activity size={12}/>Based on current facility readings</div>}</div></div>)}{typing&&<div className="chat-message assistant"><div className="chat-avatar"><Leaf size={15}/></div><div className="typing-indicator"><i/><i/><i/></div></div>}</div><form className="chat-composer" onSubmit={submit}><input placeholder="Ask about your factory data..." value={input} onChange={(e)=>setInput(e.target.value)}/><button disabled={!input.trim()||typing} aria-label="Send message"><ChevronRight size={19}/></button></form><div className="chat-disclaimer"><Sparkles size={12}/> Demo assistant uses transparent, predefined analytical queries.</div></article></section>;
}

function AlertDialog({ alerts, query, setQuery, onClose, onAcknowledge, onResolve }: { alerts:AlertItem[]; query:string; setQuery:(value:string)=>void; onClose:()=>void; onAcknowledge:(id:number)=>void; onResolve:(id:number)=>void }) {
  return <div className="modal-backdrop" onClick={onClose}><section className="alert-dialog" onClick={(event)=>event.stopPropagation()}><div className="dialog-heading"><div><span className="eyebrow">OPERATIONS</span><h2>Alert centre</h2><p>Review and update facility alerts.</p></div><button onClick={onClose} aria-label="Close alerts"><X size={19}/></button></div><label className="search-control alert-search"><Search size={15}/><input placeholder="Search alerts and machines" value={query} onChange={(e)=>setQuery(e.target.value)}/></label><div className="dialog-alert-list">{alerts.map((alert)=><article className="dialog-alert" key={alert.id}><span className={`alert-symbol ${alert.severity.toLowerCase()}`}><AlertTriangle size={15}/></span><div className="dialog-alert-main"><div><span className={`severity-label ${alert.severity.toLowerCase()}`}>{alert.severity}</span><span className="alert-time">{alert.time}</span></div><strong>{alert.title}</strong><small>{alert.machine} · {alert.detail}</small><span className="alert-status">Status: {alert.status}</span></div><div className="dialog-actions"><button disabled={alert.status!=="Open"} onClick={()=>onAcknowledge(alert.id)}>Acknowledge</button><button disabled={alert.status==="Resolved"} onClick={()=>onResolve(alert.id)}>Resolve</button></div></article>)}{alerts.length===0&&<div className="empty-state">No alerts match that search.</div>}</div><div className="dialog-footer"><span>{alerts.length} matching alert{alerts.length===1?"":"s"}</span><button className="button button-dark" onClick={onClose}>Done</button></div></section></div>;
}

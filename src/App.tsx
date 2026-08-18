import { useEffect, useMemo, useRef, useState, createContext, useContext, type ReactNode } from "react";
import { Link, Route, Switch, Router as WouterRouter, useLocation } from "wouter";
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, ArrowRight, BarChart3, Check, ChevronRight, Clock3, Cpu, ExternalLink, Gauge, Globe2, Info, Lightbulb, ListRestart, Moon, Network, Play, RotateCcw, Search, Server, Settings as SettingsIcon, ShieldCheck, SlidersHorizontal, Sparkles, Square, Sun, Zap } from "lucide-react";

import "./index.css";

type Theme = "dark" | "light";
type Speed = "fast" | "normal" | "slow";
type Congestion = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
type NodeState = { id: string; kind: "router" | "server"; traffic: number; status: Congestion };
type OriginServer = { id: string; name: string; location: string; load: number; latency: number; status: Congestion; availability: number };
type Metrics = {
  url: string; domain: string; seed: number; traffic: number; congestion: Congestion; health: number;
  latency: number; availability: number; requests: number; servers: OriginServer[];
  trafficTrend: { time: string; traffic: number; congestion: number }[];
};

const defaultUrl = "https://example.com";
const navItems = [
  { href: "/", label: "Intake", icon: Search },
  { href: "/analysis", label: "Website Analysis", icon: Activity },
  { href: "/dashboard", label: "Network Dashboard", icon: Network },
  { href: "/simulation", label: "Simulation Lab", icon: Cpu },
  { href: "/about", label: "Research", icon: Info },
];

function hashString(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return Math.abs(hash >>> 0);
}

function normalizeUrl(raw: string) {
  const value = raw.trim();
  if (!value) return "";
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const parsed = new URL(withProtocol);
    if (!parsed.hostname || !parsed.hostname.includes(".")) return "";
    return `https://${parsed.hostname}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return "";
  }
}

function statusFrom(value: number): Congestion {
  if (value >= 86) return "CRITICAL";
  if (value >= 70) return "HIGH";
  if (value >= 48) return "MEDIUM";
  return "LOW";
}

function buildMetrics(input: string): Metrics {
  const url = normalizeUrl(input) || defaultUrl;
  const domain = new URL(url).hostname.replace(/^www\./, "");
  const seed = hashString(domain);
  const traffic = 42 + (seed % 48);
  const latency = 62 + ((seed >> 4) % 94);
  const availability = 97.2 + ((seed >> 8) % 18) / 10;
  const serverOne = Math.min(94, traffic + 9 - ((seed >> 2) % 12));
  const serverTwo = Math.max(24, traffic - 14 + ((seed >> 6) % 11));
  const serverThree = Math.max(18, traffic - 5 + ((seed >> 10) % 9));
  const serverFour = Math.max(20, Math.min(92, traffic - 2 + ((seed >> 12) % 15)));
  const serverFive = Math.max(16, Math.min(88, traffic - 18 + ((seed >> 14) % 17)));
  const serverSix = Math.max(22, Math.min(90, traffic + 4 - ((seed >> 16) % 14)));
  const serverAvailability = (load: number, offset: number) => Number(Math.max(96.8, availability - load / 38 - offset).toFixed(1));
  const trend = Array.from({ length: 14 }, (_, index) => {
    const wave = Math.round(Math.sin(index * .75 + seed / 80) * 7);
    const n = Math.max(18, Math.min(94, traffic + wave + ((seed >> (index % 12)) % 7) - 3));
    return { time: `${String(12 + Math.floor(index / 2)).padStart(2, "0")}:${index % 2 ? "30" : "00"}`, traffic: n, congestion: Math.max(8, Math.min(100, n - 11 + (index % 3) * 3)) };
  });
  return {
    url, domain, seed, traffic, congestion: statusFrom(traffic), health: Math.max(54, 98 - Math.round(traffic * .42)),
    latency, availability: Number(availability.toFixed(1)), requests: Number((.8 + traffic / 46).toFixed(1)),
    servers: [
      { id: "S1", name: "S1 / primary", location: "US East", load: serverOne, latency: latency + 6, status: statusFrom(serverOne), availability: serverAvailability(serverOne, .2) },
      { id: "S2", name: "S2 / edge", location: "US West", load: serverTwo, latency: Math.max(38, latency - 19), status: statusFrom(serverTwo), availability: serverAvailability(serverTwo, .1) },
      { id: "S3", name: "S3 / reserve", location: "EU West", load: serverThree, latency: Math.max(45, latency - 8), status: statusFrom(serverThree), availability: serverAvailability(serverThree, .3) },
      { id: "S4", name: "S4 / regional", location: "AP Southeast", load: serverFour, latency: Math.max(44, latency - 4), status: statusFrom(serverFour), availability: serverAvailability(serverFour, .4) },
      { id: "S5", name: "S5 / failover", location: "EU Central", load: serverFive, latency: Math.max(41, latency - 11), status: statusFrom(serverFive), availability: serverAvailability(serverFive, .2) },
      { id: "S6", name: "S6 / overflow", location: "South America", load: serverSix, latency: Math.max(49, latency + 2), status: statusFrom(serverSix), availability: serverAvailability(serverSix, .5) },
    ], trafficTrend: trend,
  };
}

function useAppState() {
  const context = useContext(AppContext);
  if (!context) throw new Error("QuantumNet context is not available");
  return context;
}

type AppContextValue = {
  url: string; metrics: Metrics; theme: Theme; speed: Speed; demoMode: boolean; autoSimulation: boolean; showData: boolean;
  setUrl: (url: string) => void; setTheme: (theme: Theme) => void; setSpeed: (speed: Speed) => void;
  setDemoMode: (enabled: boolean) => void; setAutoSimulation: (enabled: boolean) => void; setShowData: (enabled: boolean) => void;
  reset: () => void;
};
const AppContext = createContext<AppContextValue | null>(null);

function AppProvider({ children }: { children: ReactNode }) {
  const [url, setUrlState] = useState(() => localStorage.getItem("qnet-url") || "");
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("qnet-theme") as Theme) || "dark");
  const [speed, setSpeed] = useState<Speed>(() => (localStorage.getItem("qnet-speed") as Speed) || "normal");
  const [demoMode, setDemoMode] = useState(() => localStorage.getItem("qnet-demo") !== "false");
  const [autoSimulation, setAutoSimulation] = useState(() => localStorage.getItem("qnet-auto") === "true");
  const [showData, setShowData] = useState(() => localStorage.getItem("qnet-show") !== "false");
  useEffect(() => { document.documentElement.classList.toggle("light", theme === "light"); localStorage.setItem("qnet-theme", theme); }, [theme]);
  useEffect(() => { localStorage.setItem("qnet-url", url); }, [url]);
  useEffect(() => { localStorage.setItem("qnet-speed", speed); }, [speed]);
  useEffect(() => { localStorage.setItem("qnet-demo", String(demoMode)); }, [demoMode]);
  useEffect(() => { localStorage.setItem("qnet-auto", String(autoSimulation)); }, [autoSimulation]);
  useEffect(() => { localStorage.setItem("qnet-show", String(showData)); }, [showData]);
  const metrics = useMemo(() => buildMetrics(url || defaultUrl), [url]);
  const reset = () => { setUrlState(""); setSpeed("normal"); setDemoMode(true); setAutoSimulation(false); setShowData(true); };
  return <AppContext.Provider value={{ url, metrics, theme, speed, demoMode, autoSimulation, showData, setUrl: setUrlState, setTheme, setSpeed, setDemoMode, setAutoSimulation, setShowData, reset }}>{children}</AppContext.Provider>;
}

function Brand({ compact = false }: { compact?: boolean }) {
  return <div className="flex items-center gap-3">
    <div className="grid h-9 w-9 place-items-center rounded-lg border border-cyan-300/30 bg-cyan-300/10 text-cyan-300"><Network size={19} /></div>
    {!compact && <div><div className="q-mono text-[12px] font-bold tracking-[.14em] text-foreground">QUANTUMNET<span className="text-cyan-300"> AI</span></div><div className="text-[10px] text-muted-foreground">NETWORK INTELLIGENCE</div></div>}
  </div>;
}

function Topbar() {
  const { theme, setTheme, url, demoMode, setDemoMode } = useAppState();
  const [, navigate] = useLocation();
  return <header className="q-nav sticky top-0 z-30">
    <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-4 py-3 lg:px-7">
      <Link href="/" data-testid="link-brand"><Brand /></Link>
      <nav className="hidden items-center gap-1 xl:flex">
        {navItems.map(({ href, label, icon: Icon }) => <Link key={href} href={href} data-testid={`link-nav-${label.toLowerCase().replaceAll(" ", "-")}`} className="rounded-md px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground">{<Icon size={14} className="mr-2 inline" />}{label}</Link>)}
      </nav>
      <div className="flex items-center gap-2">
        <button className={`q-button hidden px-2.5 py-2 text-[11px] sm:inline-flex ${demoMode ? "q-button-primary" : "q-button-ghost"}`} onClick={() => setDemoMode(!demoMode)} data-testid="button-demo-mode"><Sparkles size={13} /> Demo Mode</button>
        <button className="q-button q-button-ghost px-2.5 py-2" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label="Toggle theme" data-testid="button-theme-toggle">{theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}</button>
        <Link href="/settings" className="q-button q-button-ghost px-2.5 py-2" data-testid="link-settings"><SettingsIcon size={15} /></Link>
        <button className="q-button q-button-primary hidden sm:inline-flex px-3 py-2 text-[11px]" onClick={() => navigate(url ? "/dashboard" : "/")} data-testid="button-system-online"><span className="q-status-dot" /> System Online</button>
      </div>
    </div>
    <div className="flex gap-1 overflow-x-auto border-t border-border/60 px-4 py-2 xl:hidden">
      {navItems.map(({ href, label }) => <Link key={href} href={href} className="shrink-0 rounded-md bg-secondary/50 px-3 py-1.5 text-[11px] text-muted-foreground" data-testid={`link-mobile-${label.toLowerCase().replaceAll(" ", "-")}`}>{label}</Link>)}
    </div>
  </header>;
}

function PageFrame({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`q-shell ${className}`}><Topbar />{children}<Footer /></div>;
}

function Footer() {
  return <footer className="mx-auto mt-16 flex max-w-[1500px] flex-col gap-2 border-t border-border px-4 py-7 text-xs text-muted-foreground lg:flex-row lg:items-center lg:justify-between lg:px-7"><div className="q-mono font-bold text-foreground">QUANTUMNET AI <span className="font-normal text-muted-foreground">/ UC-079</span></div><div>AI-powered network intelligence and optimization · Simulated / Estimated Prototype Data</div></footer>;
}

function MetricCard({ label, value, detail, icon: Icon, tone = "cyan" }: { label: string; value: string; detail: string; icon: typeof Activity; tone?: "cyan" | "amber" | "green" | "red" }) {
  const colors = { cyan: "text-cyan-300", amber: "text-amber-300", green: "text-emerald-300", red: "text-red-300" };
  return <div className="q-panel q-kpi q-fade p-4"><div className="mb-4 flex items-center justify-between"><span className="q-eyebrow">{label}</span><Icon size={16} className={colors[tone]} /></div><div className={`q-mono text-2xl font-bold ${colors[tone]}`}>{value}</div><div className="mt-1 text-xs text-muted-foreground">{detail}</div></div>;
}

function Home() {
  const { url, setUrl, demoMode, setDemoMode, metrics } = useAppState();
  const [, navigate] = useLocation();
  const [value, setValue] = useState(url || "");
  const [error, setError] = useState("");
  const submit = (mode: "traffic" | "congestion") => {
    if (!value.trim()) { setError("Please enter a website URL."); return; }
    const normalized = normalizeUrl(value);
    if (!normalized) { setError("Please enter a valid URL."); return; }
    setError(""); setUrl(normalized); navigate("/analysis");
  };
  const demo = () => { setUrl(defaultUrl); setValue(defaultUrl); setDemoMode(true); setError(""); navigate("/analysis"); };
  return <PageFrame>
    <main className="q-grid relative overflow-hidden">
      <section className="mx-auto grid max-w-[1500px] gap-10 px-4 pb-16 pt-14 lg:grid-cols-[1.15fr_.85fr] lg:px-12 lg:pb-24 lg:pt-24">
        <div className="q-fade self-center"><div className="mb-5 flex items-center gap-2"><span className="q-status-dot" /><span className="q-eyebrow text-cyan-300">UC-079 · RESEARCH PROTOTYPE</span></div><h1 className="q-display max-w-3xl text-5xl font-bold text-foreground sm:text-7xl">See the network<br /><span className="text-cyan-300">before it slows.</span></h1><p className="mt-7 max-w-xl text-base leading-7 text-muted-foreground">QuantumNet AI models website traffic, detects congestion, and compares routing decisions in a controlled network operations room.</p>
          <div className="mt-9 flex flex-wrap gap-3 text-xs text-muted-foreground"><span className="rounded-full border border-border px-3 py-1.5">Deterministic simulation</span><span className="rounded-full border border-border px-3 py-1.5">No external data access</span><span className="rounded-full border border-border px-3 py-1.5">Presentation ready</span></div>
        </div>
        <div className="q-panel q-glow q-fade p-5 sm:p-7"><div className="mb-6 flex items-start justify-between"><div><div className="q-eyebrow text-cyan-300">01 / URL INTAKE</div><h2 className="mt-2 text-xl font-semibold">Inspect a destination</h2></div><Globe2 size={22} className="text-cyan-300" /></div><label className="q-eyebrow mb-2 block" htmlFor="website-url">Website URL</label><div className="relative"><Globe2 size={16} className="absolute left-3 top-3.5 text-muted-foreground" /><input id="website-url" className="q-input pl-10" value={value} onChange={(event) => { setValue(event.target.value); setError(""); }} placeholder="https://example.com" data-testid="input-website-url" /></div>{error && <p className="mt-2 text-xs text-red-300" data-testid="status-url-error">{error}</p>}<div className="mt-5 grid gap-2 sm:grid-cols-2"><button className="q-button q-button-primary" onClick={() => submit("traffic")} data-testid="button-analyze-traffic"><Activity size={15} /> Analyze Traffic</button><button className="q-button q-button-ghost" onClick={() => submit("congestion")} data-testid="button-view-congestion"><Gauge size={15} /> View Congestion</button></div><button className="q-button q-button-warn mt-3 w-full" onClick={demo} data-testid="button-try-demo"><Play size={15} /> Try Demo · example.com</button><div className="mt-6 flex items-center justify-between border-t border-border pt-4 text-xs"><span className="text-muted-foreground">Presentation mode</span><button className={`relative h-5 w-10 rounded-full transition ${demoMode ? "bg-cyan-300" : "bg-secondary"}`} onClick={() => setDemoMode(!demoMode)} aria-label="Toggle Demo Mode" data-testid="toggle-demo-mode"><span className={`absolute top-1 h-3 w-3 rounded-full bg-slate-950 transition ${demoMode ? "left-6" : "left-1"}`} /></button></div></div>
      </section>
      <section className="mx-auto max-w-[1500px] px-4 pb-20 lg:px-12"><div className="mb-5 flex items-end justify-between"><div><div className="q-eyebrow">Signal pipeline</div><h2 className="mt-2 text-2xl font-semibold">From URL to route decision</h2></div><span className="hidden text-xs text-muted-foreground sm:block">A controlled, repeatable model · {metrics.domain}</span></div><div className="grid gap-3 md:grid-cols-4">{[{ icon: Activity, n: "01", t: "Traffic analysis", d: "Estimate load and request pressure." }, { icon: Gauge, n: "02", t: "Congestion detection", d: "Locate stress before it becomes latency." }, { icon: Network, n: "03", t: "Network modeling", d: "Map a virtual seven-node topology." }, { icon: Zap, n: "04", t: "Routing optimization", d: "Compare classical and aware paths." }].map(({ icon: Icon, n, t, d }) => <div key={n} className="q-panel-soft p-5"><div className="flex justify-between text-cyan-300"><Icon size={20} /><span className="q-mono text-xs">{n}</span></div><h3 className="mt-7 font-semibold">{t}</h3><p className="mt-2 text-xs leading-5 text-muted-foreground">{d}</p></div>)}</div></section>
    </main>
  </PageFrame>;
}

function ChartCard({ title, data, type = "traffic" }: { title: string; data: { time: string; traffic: number; congestion: number }[]; type?: "traffic" | "congestion" }) {
  return <div className="q-panel p-4 sm:p-5"><div className="mb-4 flex items-center justify-between"><div><div className="q-eyebrow">{title}</div><div className="mt-1 text-sm font-semibold">Last 7 minutes · estimated</div></div><BarChart3 size={17} className="text-cyan-300" /></div><div className="h-48"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data}><defs><linearGradient id={`fill-${type}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={type === "traffic" ? "#67e8f9" : "#fbbf24"} stopOpacity={.3} /><stop offset="100%" stopColor={type === "traffic" ? "#67e8f9" : "#fbbf24"} stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="hsl(215 20% 23% / .55)" vertical={false} /><XAxis dataKey="time" tick={{ fill: "hsl(215 15% 62%)", fontSize: 10 }} tickLine={false} axisLine={false} /><YAxis domain={[0, 100]} tick={{ fill: "hsl(215 15% 62%)", fontSize: 10 }} tickLine={false} axisLine={false} width={26} /><Tooltip contentStyle={{ background: "hsl(220 26% 13%)", border: "1px solid hsl(215 20% 23%)", borderRadius: 8, fontSize: 11 }} /><Area type="monotone" dataKey={type} stroke={type === "traffic" ? "#67e8f9" : "#fbbf24"} fill={`url(#fill-${type})`} strokeWidth={2} /></AreaChart></ResponsiveContainer></div></div>;
}

function StatusPill({ status }: { status: Congestion }) {
  const color = status === "LOW" ? "text-emerald-300 bg-emerald-300/10" : status === "MEDIUM" ? "text-amber-300 bg-amber-300/10" : "text-red-300 bg-red-300/10";
  return <span className={`q-mono inline-flex rounded px-2 py-1 text-[10px] font-bold ${color}`}>{status}</span>;
}

function OriginPool({ servers, targetUrl }: { servers: OriginServer[]; targetUrl: string }) {
  return <div className="q-panel mt-4 p-5">
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="q-eyebrow">Origin pool</div>
        <div className="mt-1 text-sm font-semibold">Six modeled origins available for route inspection</div>
      </div>
      <Server size={18} className="text-cyan-300" />
    </div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {servers.map((server) => <div key={server.id} className="rounded-lg border border-border bg-secondary/20 p-4 transition hover:border-cyan-300/35 hover:bg-cyan-300/[.04]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="q-mono text-xs font-bold text-cyan-300">{server.id}</div>
            <div className="mt-1 text-sm font-semibold">{server.name.replace(`${server.id} / `, "")}</div>
          </div>
          <StatusPill status={server.status} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div><div className="text-muted-foreground">Region</div><div className="mt-1 font-medium">{server.location}</div></div>
          <div><div className="text-muted-foreground">Latency</div><div className="q-mono mt-1 font-medium">{server.latency} ms</div></div>
          <div><div className="text-muted-foreground">Availability</div><div className="q-mono mt-1 font-medium text-emerald-300">{server.availability}%</div></div>
          <div><div className="text-muted-foreground">Load</div><div className="q-mono mt-1 font-medium text-cyan-300">{server.load}%</div></div>
        </div>
        <div className="q-progress mt-4"><span style={{ width: `${server.load}%`, background: server.status === "LOW" ? "hsl(var(--primary))" : server.status === "MEDIUM" ? "hsl(var(--accent))" : "hsl(0 75% 64%)" }} /></div>
        <button className="q-button q-button-ghost mt-4 w-full justify-center text-xs" onClick={() => window.open(targetUrl, "_blank", "noopener,noreferrer")} data-testid={`button-open-from-${server.id.toLowerCase()}`}><ExternalLink size={14} /> Open from this server</button>
      </div>)}
    </div>
  </div>;
}

function Analysis() {
  const { metrics, url } = useAppState();
  const [, navigate] = useLocation();
  const [stage, setStage] = useState(0);
  useEffect(() => { setStage(0); const timers = [400, 800, 1200, 1550].map((delay, index) => window.setTimeout(() => setStage(index + 1), delay)); return () => timers.forEach(window.clearTimeout); }, [url]);
  const loading = stage < 4;
  const stages = ["Analyzing website signal", "Collecting prototype network metrics", "Analyzing traffic pressure", "Detecting congestion", "Analysis complete"];
  return <PageFrame><main className="mx-auto max-w-[1500px] px-4 py-8 lg:px-12 lg:py-12"><div className="mb-8 flex flex-wrap items-center justify-between gap-4"><div><div className="q-eyebrow">02 / WEBSITE ANALYSIS</div><h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Traffic intelligence brief</h1><p className="mt-2 text-muted-foreground">A deterministic view of <span className="q-mono text-cyan-300">{metrics.domain}</span></p></div><div className="q-panel-soft flex items-center gap-3 px-4 py-3 text-xs"><span className={`q-status-dot ${loading ? "warn q-pulse" : ""}`} /><span>{loading ? stages[stage] : "Analysis complete"}</span></div></div>{loading ? <div className="q-panel q-fade grid min-h-[440px] place-items-center p-8"><div className="w-full max-w-md text-center"><div className="mx-auto mb-6 grid h-16 w-16 place-items-center rounded-2xl border border-cyan-300/30 bg-cyan-300/10 text-cyan-300"><Activity size={29} className="q-pulse" /></div><h2 className="text-xl font-semibold">Building the prototype brief</h2><p className="mt-2 text-sm text-muted-foreground">{stages[stage]}</p><div className="q-progress mt-8"><span style={{ width: `${Math.min(100, stage * 25)}%` }} /></div><div className="mt-3 flex justify-between q-mono text-[10px] text-muted-foreground"><span>SIMULATION ENGINE</span><span>{Math.min(100, stage * 25)}%</span></div></div></div> : <div className="q-fade"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="q-panel-soft flex items-center gap-3 px-4 py-3"><Globe2 size={17} className="text-cyan-300" /><div><div className="q-eyebrow">Analyzed destination</div><div className="q-mono mt-1 text-sm">{metrics.url}</div></div></div><span className="rounded-full border border-amber-300/25 bg-amber-300/10 px-3 py-2 text-[11px] text-amber-200">Simulated / Estimated Prototype Data</span></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><MetricCard label="Traffic load" value={`${metrics.traffic}%`} detail={`${metrics.requests}K requests / sec`} icon={Activity} /><MetricCard label="Congestion index" value={metrics.congestion} detail="Network pressure classification" icon={Gauge} tone={metrics.congestion === "LOW" ? "green" : "amber"} /><MetricCard label="Network health" value={`${metrics.health}%`} detail="Estimated service resilience" icon={ShieldCheck} tone="green" /><MetricCard label="Estimated latency" value={`${metrics.latency} ms`} detail="Round-trip response model" icon={Clock3} tone="amber" /><MetricCard label="Availability" value={`${metrics.availability}%`} detail="Modeled server availability" icon={Server} tone="green" /></div><div className="mt-4 grid gap-4 lg:grid-cols-2"><ChartCard title="Traffic over time" data={metrics.trafficTrend} /><ChartCard title="Congestion trend" data={metrics.trafficTrend} type="congestion" /></div><div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.4fr]"><div className="q-panel p-5"><div className="q-eyebrow">Congestion classification</div><div className="mt-5 flex items-end justify-between"><div><div className="q-mono text-3xl font-bold text-amber-300">{metrics.congestion}</div><div className="mt-2 text-sm text-muted-foreground">Estimated network pressure</div></div><div className="grid h-20 w-20 place-items-center rounded-full border-8 border-amber-300/20 text-xl font-bold text-amber-300">{metrics.traffic}%</div></div><div className="q-progress mt-7"><span style={{ width: `${metrics.traffic}%`, background: "hsl(var(--accent))" }} /></div><p className="mt-4 text-xs leading-5 text-muted-foreground">This signal is generated from the domain seed and is intended for repeatable demonstration, not production observability.</p></div><div className="q-panel p-5"><div className="mb-4 flex items-center justify-between"><div><div className="q-eyebrow">Server status</div><div className="mt-1 text-sm font-semibold">Modeled origin pool</div></div><Server size={18} className="text-cyan-300" /></div><div className="space-y-3">{metrics.servers.map((server) => <div key={server.name} className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0"><div className="flex items-center gap-3"><span className={`q-status-dot ${server.status === "HIGH" || server.status === "CRITICAL" ? "danger" : server.status === "MEDIUM" ? "warn" : ""}`} /><div><div className="text-sm font-medium">{server.name}</div><div className="text-xs text-muted-foreground">{server.latency} ms response · {server.load}% load</div></div></div><StatusPill status={server.status} /></div>)}</div></div></div><div className="q-panel q-glow mt-4 flex flex-col items-start justify-between gap-5 p-5 sm:flex-row sm:items-center"><div><div className="q-eyebrow text-cyan-300">Next stage</div><h2 className="mt-1 text-lg font-semibold">Model the network behind {metrics.domain}</h2><p className="mt-1 text-xs text-muted-foreground">Compare paths, visualize pressure, and run a quantum-inspired optimization pass.</p></div><button className="q-button q-button-primary shrink-0" onClick={() => navigate("/dashboard")} data-testid="button-open-dashboard">Open QuantumNet Analysis <ArrowRight size={16} /></button></div></div>}</main></PageFrame>;
}

const nodeBase: NodeState[] = [
  { id: "R1", kind: "router", traffic: 37, status: "LOW" }, { id: "R2", kind: "router", traffic: 58, status: "MEDIUM" }, { id: "R3", kind: "router", traffic: 45, status: "LOW" }, { id: "R4", kind: "router", traffic: 78, status: "HIGH" }, { id: "R5", kind: "router", traffic: 64, status: "MEDIUM" }, { id: "S1", kind: "server", traffic: 72, status: "HIGH" }, { id: "S2", kind: "server", traffic: 42, status: "LOW" },
];
const nodePositions: Record<string, { x: number; y: number }> = { R1: { x: 8, y: 42 }, R2: { x: 29, y: 17 }, R3: { x: 29, y: 69 }, R4: { x: 52, y: 42 }, R5: { x: 70, y: 42 }, S1: { x: 88, y: 27 }, S2: { x: 88, y: 64 } };
const edges: [string, string][] = [["R1", "R2"], ["R1", "R3"], ["R2", "R4"], ["R3", "R4"], ["R4", "R5"], ["R5", "S1"], ["R5", "S2"]];
const routeClassical = ["R1", "R2", "R4", "R5", "S2"];
const routeAware = ["R1", "R3", "R4", "R5", "S2"];

function routeHasEdge(route: string[], a: string, b: string) { return route.some((id, index) => (id === a && route[index + 1] === b) || (id === b && route[index + 1] === a)); }

function NetworkTopology({ nodes, selectedRoute, onSelect }: { nodes: NodeState[]; selectedRoute: string[]; onSelect: (id: string) => void }) {
  const [zoom, setZoom] = useState(1);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  return <div className="q-panel p-4"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><div className="q-eyebrow">Live topology</div><div className="mt-1 text-sm font-semibold">R1–R5 router fabric · S1–S2 origin pool</div></div><div className="flex items-center gap-1"><button className="q-button q-button-ghost px-2 py-1.5" onClick={() => setZoom(Math.min(1.35, zoom + .1))} aria-label="Zoom in" data-testid="button-topology-zoom-in">+</button><button className="q-button q-button-ghost px-2 py-1.5" onClick={() => setZoom(Math.max(.75, zoom - .1))} aria-label="Zoom out" data-testid="button-topology-zoom-out">−</button><button className="q-button q-button-ghost px-2 py-1.5" onClick={() => setZoom(1)} data-testid="button-topology-reset">Reset</button></div></div><div className="q-graph" style={{ transform: `scale(${zoom})`, transformOrigin: "center", margin: zoom !== 1 ? `${(zoom - 1) * 15}px` : undefined }}><svg viewBox="0 0 100 100" preserveAspectRatio="none">{edges.map(([a, b]) => <line key={`${a}-${b}`} className={routeHasEdge(selectedRoute, a, b) ? "route" : ""} x1={nodePositions[a].x + 5} y1={nodePositions[a].y + 8} x2={nodePositions[b].x + 5} y2={nodePositions[b].y + 8} />)}</svg>{nodes.map((node) => <button key={node.id} className={`q-node ${node.status.toLowerCase()} ${selectedNode === node.id ? "selected" : ""}`} style={{ left: `${nodePositions[node.id].x}%`, top: `${nodePositions[node.id].y}%` }} onClick={() => { setSelectedNode(node.id); onSelect(node.id); }} data-testid={`button-node-${node.id}`}><span className="q-node-label">{node.id} <span className="text-[9px] text-cyan-300">{node.kind === "server" ? "S" : "R"}</span></span><span className="q-node-meta">{node.traffic}% traffic</span><span className="q-mono text-[9px]">{node.status}</span></button>)}</div><div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted-foreground"><span>Click a node to inspect its current state · use + / − to zoom</span><span className="flex gap-3"><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-300" />LOW</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-300" />MEDIUM</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-red-300" />HIGH</span></span></div></div>;
}

function Dashboard({ focusOnly = false }: { focusOnly?: boolean }) {
  const { metrics, speed, setSpeed, autoSimulation } = useAppState();
  const [running, setRunning] = useState(autoSimulation);
  const [nodes, setNodes] = useState<NodeState[]>(() => nodeBase.map((node, index) => ({ ...node, traffic: Math.max(24, Math.min(94, node.traffic + ((metrics.seed >> index) % 13) - 5)) })));
  const [route, setRoute] = useState<string[]>(routeAware);
  const [routeLabel, setRouteLabel] = useState("Congestion-aware route");
  const [history, setHistory] = useState(() => metrics.trafficTrend.slice(-9).map((point) => ({ time: point.time, traffic: Math.round((point.traffic + metrics.traffic) / 2), congestion: point.congestion })));
  const [serverOptimized, setServerOptimized] = useState(false);
  const [optimization, setOptimization] = useState(0);
  const [optimizationDone, setOptimizationDone] = useState(false);
  const intervalRef = useRef<number | null>(null);
  const tick = () => setNodes((current) => current.map((node, index) => { const drift = Math.round(Math.sin(Date.now() / 1200 + index * 1.7) * 5); const traffic = Math.max(20, Math.min(95, node.traffic + drift)); return { ...node, traffic, status: statusFrom(traffic) }; }));
  useEffect(() => { if (!running) return undefined; const ms = speed === "fast" ? 1000 : speed === "slow" ? 4000 : 2000; intervalRef.current = window.setInterval(() => { tick(); setHistory((items) => { const average = Math.round(nodes.reduce((sum, node) => sum + node.traffic, 0) / nodes.length); return [...items.slice(-8), { time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), traffic: average, congestion: Math.min(100, average + 4) }]; }); }, ms); return () => { if (intervalRef.current) window.clearInterval(intervalRef.current); }; }, [running, speed, nodes]);
  const average = Math.round(nodes.reduce((sum, node) => sum + node.traffic, 0) / nodes.length);
  const high = nodes.filter((node) => node.status === "HIGH" || node.status === "CRITICAL").length;
  const medium = nodes.filter((node) => node.status === "MEDIUM").length;
  const low = nodes.length - high - medium;
  const runOptimization = () => { setOptimization(12); setOptimizationDone(false); const timer = window.setInterval(() => setOptimization((value) => { if (value >= 100) { window.clearInterval(timer); setOptimizationDone(true); setRoute(routeAware); setRouteLabel("Optimized route"); return 100; } return value + 22; }), 280); };
  const runClassical = () => { setRoute(routeClassical); setRouteLabel("Classical shortest path"); };
  const runAware = () => { setRoute(routeAware); setRouteLabel("Congestion-aware route"); };
  const content = <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Total nodes" value="07" detail="5 routers · 2 servers" icon={Network} /><MetricCard label="High congestion" value={String(high)} detail={`${medium} medium · ${low} low`} icon={Gauge} tone={high ? "red" : "green"} /><MetricCard label="Average traffic" value={`${average}%`} detail={running ? "Live simulation" : "Snapshot"} icon={Activity} tone="cyan" /><MetricCard label="Active servers" value={serverOptimized ? "2 / 2" : "1 / 2"} detail={serverOptimized ? "Balanced distribution" : "Primary path active"} icon={Server} tone="green" /></div><div className="mt-4 grid gap-4 xl:grid-cols-[1.45fr_.75fr]"><NetworkTopology nodes={nodes} selectedRoute={route} onSelect={() => undefined} /><div className="space-y-4"><div className="q-panel p-4"><div className="mb-4 flex items-center justify-between"><div><div className="q-eyebrow">Traffic simulation</div><div className="mt-1 text-sm font-semibold">{running ? "Simulation running" : "Simulation stopped"}</div></div><span className={`q-status-dot ${running ? "q-pulse" : "warn"}`} /></div><div className="flex gap-2"><button className="q-button q-button-primary flex-1" onClick={() => setRunning(true)} disabled={running} data-testid="button-start-simulation"><Play size={14} /> Start</button><button className="q-button q-button-ghost flex-1" onClick={() => setRunning(false)} disabled={!running} data-testid="button-stop-simulation"><Square size={13} /> Stop</button></div><div className="mt-4"><label className="q-eyebrow mb-2 block">Simulation speed</label><select className="q-input py-2 text-xs" value={speed} onChange={(event) => setSpeed(event.target.value as Speed)} data-testid="select-simulation-speed"><option value="fast">Fast · 1 second</option><option value="normal">Normal · 2 seconds</option><option value="slow">Slow · 4 seconds</option></select></div></div><div className="q-panel p-4"><div className="q-eyebrow">Network congestion analysis</div><div className="mt-4 flex items-end justify-between"><div className="q-mono text-3xl font-bold text-cyan-300">{average}%</div><StatusPill status={statusFrom(average)} /></div><div className="q-progress mt-3"><span style={{ width: `${average}%` }} /></div><div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs"><div><div className="q-mono text-lg text-red-300">{high}</div><div className="text-muted-foreground">High</div></div><div><div className="q-mono text-lg text-amber-300">{medium}</div><div className="text-muted-foreground">Medium</div></div><div><div className="q-mono text-lg text-emerald-300">{low}</div><div className="text-muted-foreground">Low</div></div></div></div></div></div><div id="traffic-analysis" className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_.8fr]"><div className="q-panel p-4"><div className="mb-4 flex items-center justify-between"><div><div className="q-eyebrow">Real-time traffic monitor</div><div className="mt-1 text-sm font-semibold">Average traffic across the fabric</div></div><span className="q-mono text-xs text-cyan-300">{running ? "LIVE" : "PAUSED"}</span></div><div className="h-56"><ResponsiveContainer width="100%" height="100%"><LineChart data={history}><CartesianGrid stroke="hsl(215 20% 23% / .55)" vertical={false} /><XAxis dataKey="time" tick={{ fill: "hsl(215 15% 62%)", fontSize: 10 }} tickLine={false} axisLine={false} /><YAxis domain={[0, 100]} tick={{ fill: "hsl(215 15% 62%)", fontSize: 10 }} tickLine={false} axisLine={false} width={26} /><Tooltip contentStyle={{ background: "hsl(220 26% 13%)", border: "1px solid hsl(215 20% 23%)", borderRadius: 8, fontSize: 11 }} /><Line type="monotone" dataKey="traffic" stroke="#67e8f9" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="congestion" stroke="#fbbf24" strokeWidth={1.5} dot={false} /></LineChart></ResponsiveContainer></div></div><div className="q-panel p-4"><div className="q-eyebrow">Server load distribution</div><div className="mt-4 space-y-4">{metrics.servers.slice(0, 2).map((server, index) => <div key={server.name}><div className="mb-2 flex justify-between text-xs"><span>{server.name}</span><span className="q-mono text-cyan-300">{serverOptimized && index === 0 ? Math.max(44, server.load - 18) : server.load}%</span></div><div className="q-progress"><span style={{ width: `${serverOptimized && index === 0 ? Math.max(44, server.load - 18) : server.load}%`, background: index === 0 ? "hsl(var(--accent))" : "hsl(var(--primary))" }} /></div></div>)}<div className="mt-5 rounded-lg border border-cyan-300/20 bg-cyan-300/5 p-3 text-xs"><div className="font-semibold text-cyan-200">Recommended server · {serverOptimized ? "S2 / edge" : metrics.servers[1].name}</div><p className="mt-1 text-muted-foreground">{serverOptimized ? "Traffic redistributed toward lower load and latency." : "Lower modeled load, congestion, and response time."}</p></div><button className="q-button q-button-ghost mt-3 w-full text-xs" onClick={() => setServerOptimized(true)} data-testid="button-optimize-server"><SlidersHorizontal size={14} /> Optimize Server Selection</button></div></div></div><div id="routing" className="q-panel mt-4 p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><div className="q-eyebrow">Routing analysis</div><h2 className="mt-1 text-lg font-semibold">Classical vs congestion-aware</h2><p className="mt-1 text-xs text-muted-foreground">Select a route to highlight it on the topology.</p></div><div className="flex flex-wrap gap-2"><button className={`q-button text-xs ${routeLabel === "Classical shortest path" ? "q-button-warn" : "q-button-ghost"}`} onClick={runClassical} data-testid="button-run-classical"><ListRestart size={14} /> Run Classical Routing</button><button className={`q-button text-xs ${routeLabel !== "Classical shortest path" ? "q-button-primary" : "q-button-ghost"}`} onClick={runAware} data-testid="button-run-aware">Run Congestion-Aware Routing</button></div></div><div className="mt-5 grid gap-3 lg:grid-cols-2"><RouteCard title="Shortest path" path={routeClassical} distance="5 hops" congestion={`${Math.min(92, average + 17)}%`} latency={`${metrics.latency + 28} ms`} selected={routeLabel === "Classical shortest path"} /><RouteCard title="Congestion-aware path" path={routeAware} distance="5 hops" congestion={`${Math.max(34, average - 11)}%`} latency={`${Math.max(48, metrics.latency - 14)} ms`} selected={routeLabel !== "Classical shortest path"} /></div></div><div id="optimization" className="q-panel q-glow mt-4 p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><div className="q-eyebrow text-cyan-300">Quantum-inspired prototype</div><h2 className="mt-1 text-lg font-semibold">Search the route space differently</h2><p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">This prototype demonstrates optimization techniques inspired by quantum computing concepts. No real quantum computer is used; all values are simulated and estimated.</p></div><button className="q-button q-button-primary" onClick={runOptimization} disabled={optimization > 0 && optimization < 100} data-testid="button-run-optimization"><Sparkles size={15} /> {optimizationDone ? "Run Again" : "Run Optimization"}</button></div>{optimization > 0 && <div className="mt-5"><div className="flex justify-between q-mono text-[10px] text-muted-foreground"><span>{optimizationDone ? "Optimization complete" : optimization < 40 ? "Analyzing network..." : optimization < 70 ? "Evaluating routes..." : "Calculating congestion..."}</span><span>{Math.min(100, optimization)}%</span></div><div className="q-progress mt-2"><span style={{ width: `${Math.min(100, optimization)}%` }} /></div></div>}<div className="mt-5 overflow-x-auto"><table className="q-table text-xs"><thead><tr><th>Metric</th><th>Classical</th><th>Optimized</th><th>Delta</th></tr></thead><tbody>{[["Distance", "5 hops", "5 hops", "—"], ["Congestion", `${Math.min(92, average + 17)}%`, `${Math.max(31, average - 14)}%`, "−24%"], ["Latency", `${metrics.latency + 28} ms`, `${Math.max(48, metrics.latency - 14)} ms`, "−42 ms"], ["Route score", "71 / 100", "89 / 100", "+18"]].map((row) => <tr key={row[0]}><td className="font-medium">{row[0]}</td><td className="text-muted-foreground">{row[1]}</td><td className="text-cyan-300">{row[2]}</td><td className="text-emerald-300">{row[3]}</td></tr>)}</tbody></table></div></div><div className="q-panel mt-4 border-cyan-300/30 bg-cyan-300/5 p-5"><div className="flex items-start gap-4"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-cyan-300/15 text-cyan-300"><Lightbulb size={19} /></div><div><div className="q-eyebrow text-cyan-300">QuantumNet recommendation</div><h2 className="mt-1 text-xl font-semibold">{routeAware.join(" → ")}</h2><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Lower modeled congestion and latency with better network utilization. Confidence <span className="q-mono text-cyan-300">{Math.min(94, 78 + (metrics.seed % 14))}%</span>.</p></div><StatusPill status="LOW" /></div></div></>;
  if (focusOnly) return <PageFrame><main className="mx-auto max-w-[1500px] px-4 py-8 lg:px-12"><div className="mb-8"><div className="q-eyebrow">04 / SIMULATION LAB</div><h1 className="mt-2 text-3xl font-semibold">Traffic simulation lab</h1><p className="mt-2 text-muted-foreground">A focused control surface for the {metrics.domain} network model.</p></div>{content}</main></PageFrame>;
  return <PageFrame><main className="mx-auto max-w-[1500px] px-4 py-8 lg:px-12"><div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><div className="q-eyebrow">03 / QUANTUMNET CONTROL ROOM</div><h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Network optimization dashboard</h1><p className="mt-2 text-muted-foreground">Analyzing <span className="q-mono text-cyan-300">{metrics.domain}</span> · simulated / estimated prototype data</p></div><div className="q-panel-soft flex items-center gap-3 px-4 py-3 text-xs"><span className={`q-status-dot ${running ? "q-pulse" : "warn"}`} />{running ? "Simulation running" : "System online · snapshot"}</div></div><div className="mb-4 grid gap-4 lg:grid-cols-2"><ChartCard title="Traffic over time" data={metrics.trafficTrend} /><ChartCard title="Congestion trend" data={metrics.trafficTrend} type="congestion" /></div>{content}</main></PageFrame>;
}

function RouteCard({ title, path, distance, congestion, latency, selected }: { title: string; path: string[]; distance: string; congestion: string; latency: string; selected: boolean }) {
  return <div className={`rounded-lg border p-4 transition ${selected ? "border-cyan-300/50 bg-cyan-300/5" : "border-border bg-secondary/20"}`}><div className="flex items-center justify-between"><span className="q-eyebrow">{title}</span>{selected && <Check size={15} className="text-cyan-300" />}</div><div className="q-mono mt-4 flex flex-wrap items-center gap-1 text-xs">{path.map((node, index) => <span key={node} className="flex items-center gap-1"><span className={selected ? "text-cyan-300" : "text-foreground"}>{node}</span>{index < path.length - 1 && <ChevronRight size={12} className="text-muted-foreground" />}</span>)}</div><div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3 text-xs"><div><div className="text-muted-foreground">Distance</div><div className="mt-1 font-medium">{distance}</div></div><div><div className="text-muted-foreground">Congestion</div><div className="mt-1 font-medium text-amber-300">{congestion}</div></div><div><div className="text-muted-foreground">Latency</div><div className="mt-1 font-medium">{latency}</div></div></div></div>;
}

function About() {
  return <PageFrame><main className="mx-auto max-w-[1200px] px-4 py-12 lg:px-12"><div className="max-w-3xl"><div className="q-eyebrow text-cyan-300">RESEARCH POSITIONING · UC-079</div><h1 className="q-display mt-4 text-5xl font-bold sm:text-7xl">A small control room<br /><span className="text-cyan-300">for a hard problem.</span></h1><p className="mt-7 text-lg leading-8 text-muted-foreground">QuantumNet AI is a serious frontend prototype for network traffic routing and congestion control. It turns an abstract systems problem into a legible, inspectable demonstration.</p></div><div className="mt-14 grid gap-4 lg:grid-cols-3"><div className="q-panel p-6 lg:col-span-2"><div className="q-eyebrow">The problem</div><h2 className="mt-3 text-2xl font-semibold">Congestion is a routing decision, not just a red alert.</h2><p className="mt-4 max-w-2xl leading-7 text-muted-foreground">When demand clusters around a network path, shortest-path routing can amplify pressure. QuantumNet models that moment, compares a classical route with a congestion-aware alternative, and makes the trade-off visible.</p></div><div className="q-panel p-6"><div className="q-eyebrow">Prototype boundary</div><div className="mt-4 flex gap-3"><ShieldCheck className="shrink-0 text-emerald-300" size={20} /><p className="text-sm leading-6 text-muted-foreground">No private logs, analytics, or live infrastructure are accessed. Every metric is deterministic simulated / estimated prototype data.</p></div></div></div><section className="mt-4 grid gap-4 md:grid-cols-2"><div className="q-panel p-6"><div className="q-eyebrow">Technology map</div><div className="mt-5 space-y-4">{[["Input", "Normalized website URL + deterministic domain seed"], ["Model", "Seven-node topology with stateful traffic pressure"], ["Observe", "Recharts traffic and congestion trend views"], ["Decide", "Classical, congestion-aware, and optimization passes"]].map(([label, text], index) => <div key={label} className="flex gap-4"><span className="q-mono text-cyan-300">0{index + 1}</span><div><div className="font-semibold">{label}</div><div className="mt-1 text-sm text-muted-foreground">{text}</div></div></div>)}</div></div><div className="q-panel p-6"><div className="q-eyebrow">What to explore</div><div className="mt-5 grid gap-3">{[{ icon: Network, title: "Topology", text: "Click nodes and compare highlighted paths." }, { icon: Activity, title: "Live simulation", text: "Change speed and watch pressure evolve." }, { icon: Sparkles, title: "Optimization", text: "Run the staged quantum-inspired search." }].map(({ icon: Icon, title, text }) => <div key={title} className="q-panel-soft flex gap-3 p-4"><Icon className="text-cyan-300" size={18} /><div><div className="font-medium">{title}</div><div className="mt-1 text-xs text-muted-foreground">{text}</div></div></div>)}</div></div></section></main></PageFrame>;
}

function SettingsPage() {
  const { theme, setTheme, speed, setSpeed, demoMode, setDemoMode, autoSimulation, setAutoSimulation, showData, setShowData, reset } = useAppState();
  const [, navigate] = useLocation();
  const [notice, setNotice] = useState("");
  const resetAll = () => { reset(); setNotice("Simulation and network preferences reset."); };
  return <PageFrame><main className="mx-auto max-w-[960px] px-4 py-10 lg:px-12"><div className="q-eyebrow">SYSTEM CONFIGURATION</div><h1 className="mt-2 text-3xl font-semibold">Settings</h1><p className="mt-2 text-muted-foreground">Tune the prototype for analysis or presentation.</p><div className="mt-8 space-y-4"><div className="q-panel p-5"><div className="flex items-center gap-3"><Sun size={18} className="text-cyan-300" /><div><div className="font-semibold">Interface theme</div><div className="text-xs text-muted-foreground">Choose a control-room surface.</div></div></div><div className="mt-4 flex gap-2"><button className={`q-button ${theme === "dark" ? "q-button-primary" : "q-button-ghost"}`} onClick={() => setTheme("dark")} data-testid="button-theme-dark"><Moon size={14} /> Dark room</button><button className={`q-button ${theme === "light" ? "q-button-primary" : "q-button-ghost"}`} onClick={() => setTheme("light")} data-testid="button-theme-light"><Sun size={14} /> Light room</button></div></div><div className="q-panel p-5"><div className="flex items-center gap-3"><SlidersHorizontal size={18} className="text-cyan-300" /><div><div className="font-semibold">Simulation speed</div><div className="text-xs text-muted-foreground">The dashboard interval updates immediately.</div></div></div><div className="mt-4 grid gap-2 sm:grid-cols-3">{(["fast", "normal", "slow"] as Speed[]).map((option) => <button key={option} className={`q-button justify-start ${speed === option ? "q-button-primary" : "q-button-ghost"}`} onClick={() => setSpeed(option)} data-testid={`button-speed-${option}`}>{option === "fast" ? "Fast · 1 second" : option === "normal" ? "Normal · 2 seconds" : "Slow · 4 seconds"}</button>)}</div></div><div className="q-panel divide-y divide-border p-5"><SettingToggle label="Demo Mode" description="Use clean simulated values and presentation-friendly charts." enabled={demoMode} onChange={setDemoMode} testId="toggle-settings-demo" /><SettingToggle label="Auto Simulation" description="Start the dashboard simulation when it opens." enabled={autoSimulation} onChange={setAutoSimulation} testId="toggle-settings-auto" /><SettingToggle label="Show simulation data" description="Keep prototype labels visible throughout the workspace." enabled={showData} onChange={setShowData} testId="toggle-settings-data" /></div><div className="q-panel flex flex-col items-start justify-between gap-4 border-red-300/20 p-5 sm:flex-row sm:items-center"><div><div className="font-semibold">Reset local prototype state</div><div className="mt-1 text-xs text-muted-foreground">Clears the selected URL, preferences, and simulation defaults.</div></div><button className="q-button q-button-ghost text-red-300" onClick={resetAll} data-testid="button-reset-network"><RotateCcw size={14} /> Reset Simulation & Network</button></div>{notice && <div className="q-fade rounded-lg border border-emerald-300/25 bg-emerald-300/10 p-3 text-sm text-emerald-200" data-testid="status-settings-reset"><Check size={15} className="mr-2 inline" />{notice} <button className="ml-3 underline" onClick={() => navigate("/")}>Return to intake</button></div>}</div></main></PageFrame>;
}

function SettingToggle({ label, description, enabled, onChange, testId }: { label: string; description: string; enabled: boolean; onChange: (v: boolean) => void; testId: string }) {
  return <div className="flex items-center justify-between gap-5 py-4 first:pt-0 last:pb-0"><div><div className="font-semibold">{label}</div><div className="mt-1 text-xs text-muted-foreground">{description}</div></div><button className={`relative h-6 w-11 shrink-0 rounded-full transition ${enabled ? "bg-cyan-300" : "bg-secondary"}`} onClick={() => onChange(!enabled)} aria-label={`Toggle ${label}`} data-testid={testId}><span className={`absolute top-1 h-4 w-4 rounded-full bg-slate-950 transition ${enabled ? "left-6" : "left-1"}`} /></button></div>;
}

function NotFound() {
  return <PageFrame><main className="mx-auto max-w-3xl px-4 py-28 text-center"><div className="q-eyebrow">SIGNAL LOST</div><h1 className="q-display mt-4 text-6xl font-bold">404</h1><p className="mt-4 text-muted-foreground">That workspace path does not exist.</p><Link href="/" className="q-button q-button-primary mt-7" data-testid="link-return-home">Return to intake <ArrowRight size={15} /></Link></main></PageFrame>;
}

function AnalysisPage() {
  const { metrics, url } = useAppState();
  const [, navigate] = useLocation();
  const [stage, setStage] = useState(0);
  useEffect(() => { setStage(0); const timers = [400, 800, 1200, 1550].map((delay, index) => window.setTimeout(() => setStage(index + 1), delay)); return () => timers.forEach(window.clearTimeout); }, [url]);
  const loading = stage < 4;
  const stages = ["Analyzing website signal", "Collecting prototype network metrics", "Analyzing traffic pressure", "Detecting congestion", "Analysis complete"];
  return <PageFrame><main className="mx-auto max-w-[1500px] px-4 py-8 lg:px-12 lg:py-12"><div className="mb-8 flex flex-wrap items-center justify-between gap-4"><div><div className="q-eyebrow">02 / WEBSITE ANALYSIS</div><h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Traffic intelligence brief</h1><p className="mt-2 text-muted-foreground">A deterministic view of <span className="q-mono text-cyan-300">{metrics.domain}</span></p></div><div className="q-panel-soft flex items-center gap-3 px-4 py-3 text-xs"><span className={`q-status-dot ${loading ? "warn q-pulse" : ""}`} /><span>{loading ? stages[stage] : "Analysis complete"}</span></div></div>{loading ? <div className="q-panel q-fade grid min-h-[440px] place-items-center p-8"><div className="w-full max-w-md text-center"><div className="mx-auto mb-6 grid h-16 w-16 place-items-center rounded-2xl border border-cyan-300/30 bg-cyan-300/10 text-cyan-300"><Activity size={29} className="q-pulse" /></div><h2 className="text-xl font-semibold">Building the prototype brief</h2><p className="mt-2 text-sm text-muted-foreground">{stages[stage]}</p><div className="q-progress mt-8"><span style={{ width: `${Math.min(100, stage * 25)}%` }} /></div><div className="mt-3 flex justify-between q-mono text-[10px] text-muted-foreground"><span>SIMULATION ENGINE</span><span>{Math.min(100, stage * 25)}%</span></div></div></div> : <div className="q-fade"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="q-panel-soft flex items-center gap-3 px-4 py-3"><Globe2 size={17} className="text-cyan-300" /><div><div className="q-eyebrow">Analyzed destination</div><div className="q-mono mt-1 text-sm">{metrics.url}</div></div></div><span className="rounded-full border border-amber-300/25 bg-amber-300/10 px-3 py-2 text-[11px] text-amber-200">Simulated / Estimated Prototype Data</span></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><MetricCard label="Traffic load" value={`${metrics.traffic}%`} detail={`${metrics.requests}K requests / sec`} icon={Activity} /><MetricCard label="Congestion index" value={metrics.congestion} detail="Network pressure classification" icon={Gauge} tone={metrics.congestion === "LOW" ? "green" : "amber"} /><MetricCard label="Network health" value={`${metrics.health}%`} detail="Estimated service resilience" icon={ShieldCheck} tone="green" /><MetricCard label="Estimated latency" value={`${metrics.latency} ms`} detail="Round-trip response model" icon={Clock3} tone="amber" /><MetricCard label="Availability" value={`${metrics.availability}%`} detail="Modeled server availability" icon={Server} tone="green" /></div><div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.4fr]"><div className="q-panel p-5"><div className="q-eyebrow">Congestion classification</div><div className="mt-5 flex items-end justify-between"><div><div className="q-mono text-3xl font-bold text-amber-300">{metrics.congestion}</div><div className="mt-2 text-sm text-muted-foreground">Estimated network pressure</div></div><div className="grid h-20 w-20 place-items-center rounded-full border-8 border-amber-300/20 text-xl font-bold text-amber-300">{metrics.traffic}%</div></div><div className="q-progress mt-7"><span style={{ width: `${metrics.traffic}%`, background: "hsl(var(--accent))" }} /></div><p className="mt-4 text-xs leading-5 text-muted-foreground">This signal is generated from the domain seed and is intended for repeatable demonstration, not production observability.</p></div><div className="q-panel p-5"><div className="mb-4 flex items-center justify-between"><div><div className="q-eyebrow">Origin summary</div><div className="mt-1 text-sm font-semibold">Six modeled origins in the pool</div></div><Server size={18} className="text-cyan-300" /></div><div className="space-y-3">{metrics.servers.slice(0, 3).map((server) => <div key={server.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0"><div className="flex items-center gap-3"><span className={`q-status-dot ${server.status === "HIGH" || server.status === "CRITICAL" ? "danger" : server.status === "MEDIUM" ? "warn" : ""}`} /><div><div className="text-sm font-medium">{server.name}</div><div className="text-xs text-muted-foreground">{server.location} · {server.latency} ms · {server.load}% load</div></div></div><StatusPill status={server.status} /></div>)}</div></div></div><OriginPool servers={metrics.servers} targetUrl={metrics.url} /><div className="q-panel q-glow mt-4 flex flex-col items-start justify-between gap-5 p-5 sm:flex-row sm:items-center"><div><div className="q-eyebrow text-cyan-300">Next stage</div><h2 className="mt-1 text-lg font-semibold">Model the network behind {metrics.domain}</h2><p className="mt-1 text-xs text-muted-foreground">Compare paths, visualize pressure, and run a quantum-inspired optimization pass.</p></div><button className="q-button q-button-primary shrink-0" onClick={() => navigate("/dashboard")} data-testid="button-open-dashboard">Open QuantumNet Analysis <ArrowRight size={16} /></button></div></div>}</main></PageFrame>;
}

function Router() {
  return <Switch><Route path="/" component={Home} /><Route path="/analysis" component={AnalysisPage} /><Route path="/dashboard" component={() => <Dashboard />} /><Route path="/simulation" component={() => <Dashboard focusOnly />} /><Route path="/about" component={About} /><Route path="/settings" component={SettingsPage} /><Route component={NotFound} /></Switch>;
}

function App() {
  return <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}><AppProvider><Router /></AppProvider></WouterRouter>;
}

export default App;
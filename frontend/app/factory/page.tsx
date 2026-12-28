"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Factory, Users, UserPlus, Clock3, LogOut, MapPin, Camera, ShieldCheck, Plus, RefreshCw } from "lucide-react";

type FactoryItem = { id: string; name: string; location?: string };
type Worker = { id: string; worker_id: string; name: string; factory_id: string };
type Manager = { id: string; name: string; username: string; factory_ids: string[] };
type Event = { worker_name: string; worker_id: string; factory_id: string; action: string; timestamp: string; time: string; date: string; recorded_by: string };
type Overview = { factories: FactoryItem[]; workers: Worker[]; managers: Manager[]; events: Event[]; role: string };

const API = "/api/factory";
const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const field = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export default function FactoryDashboard() {
  const router = useRouter();
  const [actor, setActor] = useState("");
  const [password, setPassword] = useState("");
  const [user, setUser] = useState<{ username: string; name: string; role: string; token: string } | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [factoryName, setFactoryName] = useState("");
  const [factoryLocation, setFactoryLocation] = useState("");
  const [managerName, setManagerName] = useState("");
  const [managerUser, setManagerUser] = useState("");
  const [managerPass, setManagerPass] = useState("");
  const [managerFactories, setManagerFactories] = useState<string[]>([]);
  const [workerName, setWorkerName] = useState("");
  const [workerId, setWorkerId] = useState("");
  const [workerFactory, setWorkerFactory] = useState("");
  const [enrolling, setEnrolling] = useState(false);
  const [pendingImages, setPendingImages] = useState<string[]>([]);

  const load = useCallback(async () => {
    const stored = JSON.parse(localStorage.getItem("factoryUser") || "{}") as { token?: string };
    const response = await fetch(`${API}/overview`, { headers: { Authorization: `Bearer ${stored.token || ""}` } });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not load factory records");
    setData(result);
    if (!workerFactory && result.factories[0]) setWorkerFactory(result.factories[0].id);
  }, [workerFactory]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const stored = localStorage.getItem("factoryUser");
      if (stored) {
        const parsed = JSON.parse(stored) as { username: string; name: string; role: string; token: string };
        setUser(parsed);
        setActor(parsed.username);
        load().catch((e: Error) => setError(e.message));
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [load]);

  async function submit(path: string, body: unknown) {
    if (!user) throw new Error("Please sign in again");
    const response = await fetch(`${API}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${user.token}` }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok || result.success === false) throw new Error(result.error || "Request failed");
    return result;
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/signin`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: actor, password }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Sign in failed");
      const signedIn = { ...result.user, token: result.token };
      localStorage.setItem("factoryUser", JSON.stringify(signedIn)); setUser(signedIn); setPassword(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to connect to the factory service"); }
    finally { setBusy(false); }
  }

  async function addFactory(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try { await submit("/factories", { name: factoryName, location: factoryLocation }); setFactoryName(""); setFactoryLocation(""); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not add factory"); } finally { setBusy(false); }
  }

  async function addManager(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try { await submit("/managers", { name: managerName, username: managerUser, password: managerPass, factory_ids: managerFactories }); setManagerName(""); setManagerUser(""); setManagerPass(""); setManagerFactories([]); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not add manager"); } finally { setBusy(false); }
  }

  async function addWorker(images: string[]) {
    setPendingImages(images); setBusy(true); setError("");
    try { await submit("/workers", { name: workerName, worker_id: workerId, factory_id: workerFactory, images }); setWorkerName(""); setWorkerId(""); setPendingImages([]); setEnrolling(false); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not enroll worker"); }
    finally { setBusy(false); }
  }

  function logout() { localStorage.removeItem("factoryUser"); setUser(null); setData(null); }

  if (!user) return <main className="min-h-screen bg-slate-950 px-4 py-14 text-slate-100"><div className="mx-auto max-w-md rounded-3xl border border-slate-700 bg-slate-900 p-8 shadow-2xl"><div className="mb-7 flex items-center gap-3"><div className="rounded-xl bg-indigo-500 p-3"><Factory /></div><div><h1 className="text-2xl font-bold">Factory attendance</h1><p className="text-sm text-slate-400">Owner and manager access</p></div></div><form onSubmit={signIn} className="space-y-4"><label className="block text-sm">Username<input className={`${field} mt-1`} autoComplete="username" value={actor} onChange={e => setActor(e.target.value)} required /></label><label className="block text-sm">Password<input className={`${field} mt-1`} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label><button disabled={busy} className="w-full rounded-xl bg-indigo-500 px-4 py-3 font-semibold text-white hover:bg-indigo-400 disabled:opacity-50">{busy ? "Signing in…" : "Sign in"}</button></form>{error && <p className="mt-4 rounded-lg bg-rose-950 p-3 text-sm text-rose-200">{error}</p>}<p className="mt-5 text-xs text-slate-500">Sign in with the owner or manager credentials configured for this factory.</p></div></main>;

  const todayEvents = data?.events.filter(e => e.date === new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })) ?? [];
  return <main className="min-h-screen bg-slate-100 text-slate-900"><header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><div className="flex items-center gap-3"><div className="rounded-xl bg-indigo-600 p-2.5 text-white"><Factory size={21}/></div><div><h1 className="font-bold">Factory attendance</h1><p className="text-xs text-slate-500">Signed in as {user.name} · {user.role}</p></div></div><div className="flex gap-2"><button onClick={() => router.push("/factory/camera")} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white"><Camera size={17}/> Attendance camera</button><button onClick={() => load().catch((e: Error) => setError(e.message))} className="rounded-xl border border-slate-300 p-2.5" aria-label="Refresh"><RefreshCw size={17}/></button><button onClick={logout} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"><LogOut size={16}/> Sign out</button></div></div></header>
    <div className="mx-auto max-w-7xl px-5 py-7"><div className="mb-6"><h2 className="text-2xl font-bold">Operations overview</h2><p className="mt-1 text-sm text-slate-500">Factory activity and worker attendance recorded in India Standard Time.</p></div>
    {error && <p className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    <section className="mb-6 grid gap-4 sm:grid-cols-3"><div className={card}><p className="text-sm text-slate-500">Factories</p><p className="mt-2 text-3xl font-bold">{data?.factories.length ?? "—"}</p></div><div className={card}><p className="text-sm text-slate-500">Enrolled workers</p><p className="mt-2 text-3xl font-bold">{data?.workers.length ?? "—"}</p></div><div className={card}><p className="text-sm text-slate-500">Today’s attendance events</p><p className="mt-2 text-3xl font-bold">{todayEvents.length}</p></div></section>
    <section className="mb-6 grid gap-5 lg:grid-cols-2"><div className={card}><h3 className="mb-4 flex items-center gap-2 font-bold"><Factory size={18}/>Factories</h3>{data?.factories.length ? <div className="mb-4 space-y-2">{data.factories.map(f => <div key={f.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3"><span className="font-medium">{f.name}</span><span className="flex items-center gap-1 text-sm text-slate-500"><MapPin size={14}/>{f.location || "Location not set"}</span></div>)}</div> : <p className="mb-4 text-sm text-slate-500">Add your first factory to begin.</p>}{user.role === "owner" && <form onSubmit={addFactory} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><input className={field} placeholder="Factory name" value={factoryName} onChange={e => setFactoryName(e.target.value)} required/><input className={field} placeholder="City / location" value={factoryLocation} onChange={e => setFactoryLocation(e.target.value)}/><button disabled={busy} className="rounded-xl bg-indigo-600 px-4 py-2 text-white"><Plus size={18}/></button></form>}</div>
    <div className={card}><h3 className="mb-4 flex items-center gap-2 font-bold"><Users size={18}/>Workers</h3><div className="mb-4 max-h-44 space-y-2 overflow-auto">{data?.workers.length ? data.workers.map(w => <div key={w.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3"><span className="font-medium">{w.name}</span><span className="text-sm text-slate-500">{w.worker_id} · {data.factories.find(f => f.id === w.factory_id)?.name || "Factory"}</span></div>) : <p className="text-sm text-slate-500">No workers enrolled yet.</p>}</div>{!enrolling ? <button disabled={!data?.factories.length} onClick={() => setEnrolling(true)} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"><UserPlus size={16}/>Add worker with face enrollment</button> : <div className="space-y-3"><div className="grid gap-2 sm:grid-cols-3"><input className={field} placeholder="Worker full name" value={workerName} onChange={e => setWorkerName(e.target.value)}/><input className={field} placeholder="Worker ID" value={workerId} onChange={e => setWorkerId(e.target.value)}/><select className={field} value={workerFactory} onChange={e => setWorkerFactory(e.target.value)}>{data?.factories.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div><p className="text-xs text-slate-500">Capture five enrollment photos in front, left, right, up, and down directions.</p><WorkerEnroll onCapture={addWorker} disabled={busy}/>{pendingImages.length === 5 && <button disabled={busy} onClick={() => addWorker(pendingImages)} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Retrying…" : "Retry enrollment upload"}</button>}<button onClick={() => { setEnrolling(false); setPendingImages([]); }} className="text-sm text-slate-500">Cancel enrollment</button></div>}</div></section>
    {user.role === "owner" && <section className="mb-6 grid gap-5 lg:grid-cols-2"><div className={card}><h3 className="mb-1 flex items-center gap-2 font-bold"><ShieldCheck size={18}/>Add manager</h3><p className="mb-4 text-sm text-slate-500">Managers enroll workers and use the attendance camera. They cannot alter attendance events.</p><form onSubmit={addManager} className="space-y-3"><input className={field} placeholder="Manager name" value={managerName} onChange={e => setManagerName(e.target.value)} required/><input className={field} placeholder="Manager username" value={managerUser} onChange={e => setManagerUser(e.target.value)} required/><input className={field} type="password" placeholder="Temporary password" value={managerPass} onChange={e => setManagerPass(e.target.value)} required/><div className="flex flex-wrap gap-2">{data?.factories.map(f => <label key={f.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"><input type="checkbox" checked={managerFactories.includes(f.id)} onChange={e => setManagerFactories(e.target.checked ? [...managerFactories, f.id] : managerFactories.filter(id => id !== f.id))}/>{f.name}</label>)}</div><button disabled={busy || !managerFactories.length} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40">Create manager profile</button></form></div><div className={card}><h3 className="mb-4 font-bold">Managers</h3>{data?.managers.length ? data.managers.map(m => <div key={m.id} className="mb-2 rounded-xl bg-slate-50 p-3"><p className="font-medium">{m.name} <span className="text-sm text-slate-500">@{m.username}</span></p><p className="text-xs text-slate-500">{m.factory_ids.length} assigned factories</p></div>) : <p className="text-sm text-slate-500">No manager profiles yet.</p>}</div></section>}
    <section className={card}><div className="mb-4 flex items-center justify-between"><h3 className="flex items-center gap-2 font-bold"><Clock3 size={18}/>Attendance log</h3><span className="text-xs text-slate-500">Latest 200 · IST</span></div>{data?.events.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-xs uppercase text-slate-500"><tr><th className="px-3 py-3">Worker</th><th className="px-3 py-3">Factory</th><th className="px-3 py-3">Event</th><th className="px-3 py-3">Date and time (IST)</th><th className="px-3 py-3">Recorded by</th></tr></thead><tbody>{data.events.map((event, i) => <tr key={`${event.timestamp}-${i}`} className="border-b border-slate-100"><td className="px-3 py-3 font-medium">{event.worker_name}<span className="ml-2 text-xs text-slate-500">{event.worker_id}</span></td><td className="px-3 py-3">{data.factories.find(f => f.id === event.factory_id)?.name || "Factory"}</td><td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${event.action === "check-in" ? "bg-emerald-50 text-emerald-700" : "bg-orange-50 text-orange-700"}`}>{event.action}</span></td><td className="px-3 py-3">{new Date(event.timestamp).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td><td className="px-3 py-3">{event.recorded_by}</td></tr>)}</tbody></table></div> : <p className="py-8 text-center text-sm text-slate-500">No attendance events have been recorded.</p>}</section></div></main>;
}

function WorkerEnroll({ onCapture, disabled }: { onCapture: (images: string[]) => void; disabled: boolean }) {
  const [Component, setComponent] = useState<React.ComponentType<{ onCapture: (images: string[]) => void }> | null>(null);
  useEffect(() => { import("../components/MultiCameraCapture").then(module => setComponent(() => module.default)); }, []);
  return Component ? <div className={disabled ? "pointer-events-none opacity-50" : ""}><Component onCapture={onCapture}/></div> : <p className="text-sm text-slate-500">Preparing camera…</p>;
}

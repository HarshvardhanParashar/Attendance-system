"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Camera, CheckCircle2, CircleAlert, Clock3, Factory, LogIn, LogOut, RefreshCw, ShieldCheck, Users } from "lucide-react";
import CameraCapture from "../../components/CameraCapture";

type FactoryItem = { id: string; name: string; location?: string };
type AttendanceAction = "check-in" | "check-out";
type Result = { name: string; worker_id: string; action: AttendanceAction; time: string };
type ScanResponse = {
  success?: boolean;
  code?: string;
  error?: string;
  worker?: { name: string; worker_id: string };
  event?: { action: AttendanceAction; time: string };
};

const API = "/api/factory";

export default function FactoryCamera() {
  const router = useRouter();
  const [actor, setActor] = useState("");
  const [token, setToken] = useState("");
  const [role, setRole] = useState("");
  const [factories, setFactories] = useState<FactoryItem[]>([]);
  const [factoryId, setFactoryId] = useState("");
  const [loadingFactories, setLoadingFactories] = useState(true);
  const [action, setAction] = useState<AttendanceAction | null>(null);
  const [cameraStatus, setCameraStatus] = useState<"loading" | "active" | "stopped">("stopped");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const busyRef = useRef(false);
  const lastRequestAt = useRef(0);
  const lastMarkedWorker = useRef("");
  const lastStateNoticeWorker = useRef("");
  const resultTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const stored = localStorage.getItem("factoryUser");
      if (!stored) {
        router.replace("/factory");
        return;
      }
      const user = JSON.parse(stored) as { username: string; role: string; token: string };
      setActor(user.username);
      setRole(user.role);
      setToken(user.token);
      fetch(`${API}/overview`, { headers: { Authorization: `Bearer ${user.token}` } })
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "Could not load factories");
          setFactories(data.factories);
          setFactoryId(data.factories[0]?.id || "");
        })
        .catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Could not load factories"))
        .finally(() => setLoadingFactories(false));
    });
    return () => cancelAnimationFrame(frame);
  }, [router]);

  useEffect(() => () => {
    if (resultTimer.current) clearTimeout(resultTimer.current);
  }, []);

  const recognize = useCallback(async (image: string) => {
    if (!token || !factoryId || !action || busyRef.current || Date.now() - lastRequestAt.current < 1300) return;
    busyRef.current = true;
    lastRequestAt.current = Date.now();
    setBusy(true);

    try {
      const response = await fetch(`${API}/recognize`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ factory_id: factoryId, action, image }),
      });
      const data = await response.json() as ScanResponse;

      if (data.code === "no_face") {
        lastMarkedWorker.current = "";
        lastStateNoticeWorker.current = "";
        setMessage("");
        return;
      }

      if (response.ok && data.success && data.worker && data.event) {
        lastMarkedWorker.current = data.worker.worker_id;
        lastStateNoticeWorker.current = "";
        setResult({ ...data.worker, action: data.event.action, time: data.event.time });
        setMessage("");
        if (resultTimer.current) clearTimeout(resultTimer.current);
        resultTimer.current = setTimeout(() => setResult(null), 8000);
        return;
      }

      if (data.code === "attendance_state" && data.worker) {
        if (data.worker.worker_id === lastMarkedWorker.current) return;
        if (data.worker.worker_id !== lastStateNoticeWorker.current) {
          lastStateNoticeWorker.current = data.worker.worker_id;
          setMessage(`${data.worker.name}: ${data.error || "This attendance action is already recorded."}`);
        }
        return;
      }

      if (data.error && data.error !== "No face in view") setMessage(data.error);
    } catch {
      setMessage("Attendance service is unavailable. The camera will keep scanning and retry.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [action, factoryId, token]);

  const chooseAction = (nextAction: AttendanceAction) => {
    setAction(nextAction);
    setMessage("");
    setResult(null);
    lastMarkedWorker.current = "";
    lastStateNoticeWorker.current = "";
  };

  const changeMode = () => {
    setAction(null);
    setMessage("");
    setResult(null);
    lastMarkedWorker.current = "";
    lastStateNoticeWorker.current = "";
  };

  const cameraEnabled = Boolean(token && factoryId && factories.length);
  const modeLabel = action === "check-in" ? "Check-in" : "Check-out";

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-5 text-white sm:px-6 lg:px-8">
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <button onClick={() => router.push("/factory")} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-800">
          <ArrowLeft size={16}/> Dashboard
        </button>
        <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs text-slate-300 sm:text-sm">
          <ShieldCheck size={17} className="shrink-0 text-emerald-400"/>
          <span>{role === "owner" ? "Owner" : "Manager"} · {actor}</span>
        </div>
      </header>

      <section className="mx-auto max-w-7xl pb-10 pt-7 sm:pt-10">
        <div className="mb-6 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-indigo-300"><Factory size={15}/> Factory attendance station</p>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Attendance camera</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Choose this station’s mode once. Workers can then walk up one by one; verified attendance is recorded automatically.</p>
          </div>
          <label className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-3">
            <span className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400"><Building2 size={14}/>Factory</span>
            <select className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm font-medium text-white outline-none focus:border-indigo-400" value={factoryId} onChange={(event) => setFactoryId(event.target.value)} disabled={action !== null || loadingFactories || factories.length === 0}>
              {factories.map((factory) => <option key={factory.id} value={factory.id}>{factory.name}{factory.location ? ` · ${factory.location}` : ""}</option>)}
            </select>
          </label>
        </div>

        {loadingFactories ? (
          <div className="rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-300">Loading factory camera…</div>
        ) : !factories.length ? (
          <div className="rounded-3xl border border-amber-800/50 bg-amber-950/30 p-6 text-center">
            <CircleAlert className="mx-auto mb-3 text-amber-300"/>
            <h2 className="font-semibold">No factory is available for this account</h2>
            <p className="mt-1 text-sm text-amber-100/70">Ask the owner to add a factory or assign one to this manager.</p>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
            <section className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/20">
              <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <span className={`size-2.5 rounded-full ${cameraStatus === "active" ? "animate-pulse bg-emerald-400" : cameraStatus === "loading" ? "animate-pulse bg-amber-300" : "bg-slate-500"}`}/>
                  <span className="text-sm font-semibold">{cameraStatus === "active" ? "Camera live" : cameraStatus === "loading" ? "Starting camera" : "Camera offline"}</span>
                </div>
                <span className="text-xs text-slate-500">{action ? `${modeLabel} station` : "Preview only · not recording"}</span>
              </div>
              <div className="p-3 sm:p-4">
                <CameraCapture enabled={cameraEnabled} isLiveMode={action !== null} captureIntervalMs={1800} onCapture={recognize} onStatusChange={setCameraStatus}/>
              </div>
              <div className="flex items-start gap-3 border-t border-slate-800 px-4 py-3 text-xs leading-5 text-slate-400 sm:px-5">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-400"/>
                <p>One clear face is checked at a time. Uncertain or duplicate attempts are not added to the log.</p>
              </div>
            </section>

            <aside className="space-y-5">
              <section className="rounded-3xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
                <div className="mb-4 flex items-center gap-3">
                  <div className="grid size-10 place-items-center rounded-xl bg-indigo-500/15 text-indigo-300"><Camera size={20}/></div>
                  <div><h2 className="font-bold">Station mode</h2><p className="text-xs text-slate-400">Pick once for this station</p></div>
                </div>
                {action === null ? (
                  <>
                    <p className="mb-4 text-sm leading-5 text-slate-400">The camera is on. Select what this station should record for everyone.</p>
                    <div className="grid gap-3">
                      <button onClick={() => chooseAction("check-in")} className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-left transition hover:border-emerald-400 hover:bg-emerald-500/15">
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-400 text-slate-950"><LogIn size={21}/></span>
                        <span><span className="block font-bold text-emerald-200">Check-in station</span><span className="mt-1 block text-xs text-slate-400">Record worker arrivals</span></span>
                      </button>
                      <button onClick={() => chooseAction("check-out")} className="flex items-center gap-3 rounded-2xl border border-orange-400/30 bg-orange-400/10 p-4 text-left transition hover:border-orange-300 hover:bg-orange-400/15">
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-orange-300 text-slate-950"><LogOut size={21}/></span>
                        <span><span className="block font-bold text-orange-200">Check-out station</span><span className="mt-1 block text-xs text-slate-400">Record worker departures</span></span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className={`rounded-2xl border p-4 ${action === "check-in" ? "border-emerald-500/30 bg-emerald-500/10" : "border-orange-400/30 bg-orange-400/10"}`}>
                      <div className="flex items-center gap-3">
                        <span className={`grid size-11 place-items-center rounded-xl text-slate-950 ${action === "check-in" ? "bg-emerald-400" : "bg-orange-300"}`}>{action === "check-in" ? <LogIn size={21}/> : <LogOut size={21}/>}</span>
                        <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Mode selected</p><p className={`text-xl font-bold ${action === "check-in" ? "text-emerald-200" : "text-orange-200"}`}>{modeLabel}</p></div>
                      </div>
                    </div>
                    <div className="mt-4 flex items-start gap-3 rounded-2xl bg-slate-950/70 p-4">
                      <Users size={18} className="mt-0.5 shrink-0 text-indigo-300"/>
                      <p className="text-sm leading-5 text-slate-300">Station is scanning. Workers can step in front of the camera and move on after their confirmation appears.</p>
                    </div>
                    <button onClick={changeMode} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3.5 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-slate-800"><RefreshCw size={15}/> Change station mode</button>
                  </>
                )}
              </section>

              <section className="min-h-44 rounded-3xl border border-slate-800 bg-slate-900 p-5 sm:p-6" aria-live="polite">
                <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-400"><Clock3 size={15}/> Most recent scan</div>
                {message ? (
                  <div className="flex items-start gap-3 rounded-2xl border border-amber-700/50 bg-amber-950/40 p-4 text-sm leading-5 text-amber-100"><CircleAlert className="mt-0.5 shrink-0 text-amber-300" size={18}/><p>{message}</p></div>
                ) : result ? (
                  <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                    <CheckCircle2 className="mt-0.5 shrink-0 text-emerald-300" size={22}/>
                    <div className="min-w-0"><p className="text-lg font-bold text-white">Thank you, {result.name}</p><p className="mt-1 text-sm text-emerald-200">{result.action === "check-in" ? "Arrival recorded" : "Departure recorded"}</p><p className="mt-2 text-xs text-slate-400">Worker {result.worker_id} <span className="px-1">·</span> {result.time} IST</p></div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3 rounded-2xl bg-slate-950/70 p-4 text-sm leading-5 text-slate-400"><span className={`mt-1.5 size-2 shrink-0 rounded-full ${action && cameraStatus === "active" ? "animate-pulse bg-emerald-400" : "bg-slate-600"}`}/><p>{action ? (busy ? "Verifying the face in view…" : "Ready. Waiting for the next worker.") : "Choose check-in or check-out to start automatic attendance."}</p></div>
                )}
                {busy && <p className="mt-3 text-xs text-slate-500">Face verification in progress</p>}
              </section>
            </aside>
          </div>
        )}
      </section>
    </main>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface CameraCaptureProps {
  enabled: boolean;
  onCapture: (dataUrl: string) => void;
  onStatusChange?: (status: "loading" | "active" | "stopped") => void;
  captureIntervalMs?: number | null;
  isLiveMode?: boolean;
}

export default function CameraCapture({
  enabled,
  onCapture,
  onStatusChange,
  captureIntervalMs = 1500,
  isLiveMode = false,
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onCaptureRef = useRef(onCapture);
  const enabledRef = useRef(enabled);
  const [cameraStatus, setCameraStatus] = useState<"loading" | "active" | "stopped">("stopped");
  const [cameraError, setCameraError] = useState("");

  onCaptureRef.current = onCapture;
  enabledRef.current = enabled;

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraStatus("stopped");
  }, []);

  const startCamera = useCallback(async () => {
    if (!enabledRef.current || streamRef.current) return;
    setCameraStatus("loading");
    setCameraError("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: "user" },
        audio: false,
      });
      if (!enabledRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraStatus("active");
    } catch (error) {
      console.error("Camera error:", error);
      setCameraError("Camera access is blocked. Allow camera permission in your browser, then retry.");
      setCameraStatus("stopped");
    }
  }, []);

  const capture = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    onCaptureRef.current(canvas.toDataURL("image/jpeg", 0.78));
  }, []);

  useEffect(() => {
    if (!enabled) {
      stopCamera();
      return;
    }
    const frame = requestAnimationFrame(() => void startCamera());
    return () => {
      cancelAnimationFrame(frame);
      stopCamera();
    };
  }, [enabled, startCamera, stopCamera]);

  useEffect(() => {
    onStatusChange?.(cameraStatus);
  }, [cameraStatus, onStatusChange]);

  useEffect(() => {
    if (!enabled || !isLiveMode || !captureIntervalMs || cameraStatus !== "active") return;
    const interval = window.setInterval(capture, captureIntervalMs);
    return () => window.clearInterval(interval);
  }, [cameraStatus, capture, captureIntervalMs, enabled, isLiveMode]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-950">
      <video ref={videoRef} autoPlay muted playsInline className={`h-full w-full object-cover ${cameraStatus === "active" ? "block" : "hidden"}`} />
      <canvas ref={canvasRef} className="hidden" />
      {cameraStatus !== "active" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-5 text-center">
          <div className="grid size-14 place-items-center rounded-2xl bg-white/10 text-slate-300">
            <span className="text-2xl">◉</span>
          </div>
          <p className="font-semibold text-white">{cameraStatus === "loading" ? "Starting camera…" : "Camera is not active"}</p>
          {cameraError && <p className="max-w-sm text-sm text-rose-200">{cameraError}</p>}
          {enabled && cameraStatus === "stopped" && (
            <button onClick={() => void startCamera()} className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-slate-200">Retry camera</button>
          )}
        </div>
      )}
      {cameraStatus === "active" && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><div className="h-[74%] w-[46%] rounded-[48%] border border-white/60 shadow-[0_0_0_999px_rgba(2,6,23,0.12)] sm:w-[35%]" /></div>}
    </div>
  );
}

"use client"

import React, { useEffect, useRef, useState } from "react";
import * as faceapi from 'face-api.js';

export default function CameraPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null); // overlay canvas
  const captureRef = useRef<HTMLCanvasElement | null>(null); // offscreen capture
  const [status, setStatus] = useState("Hazırlanıyor...");
  const [analysis, setAnalysis] = useState({ looking: "—", emotion: "—" });
  const [sessionRunning, setSessionRunning] = useState(false);
  const sessionAccumRef = useRef<number>(0);
  const [blinks, setBlinks] = useState(0);
  const [attentionScore, setAttentionScore] = useState(0);
  const [autoPause, setAutoPause] = useState(true);
  const [useServer, setUseServer] = useState(false);
  const eventsRef = useRef<Array<any>>([]);
  const tickIntervalRef = useRef<number | null>(null);
  const absenceCounterRef = useRef<number>(0);
  const lastSaveRef = useRef<number>(Date.now());

  useEffect(() => {
    let mounted = true;
    async function loadModels() {
      setStatus("Modeller yükleniyor...");
      try {
        const MODEL_URL = "/models";
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);
        if (!mounted) return;
        setStatus("Kamera başlatılıyor...");
        startVideo();
      } catch (e) {
        console.error(e);
        setStatus("Modeller yüklenemedi — public/models içine model dosyalarını koyun veya konsolu kontrol edin.");
      }
    }
    loadModels();
    return () => {
      mounted = false;
      stopVideo();
    };
  }, []);

  async function startVideo() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setStatus("Çalışıyor — yüz analiz ediliyor");
        startAnalysisLoop();
      }
    } catch (err) {
      console.error(err);
      setStatus("Kamera açılamadı. İzinleri kontrol edin.");
    }
  }

  function stopVideo() {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
      tracks.forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    stopAnalysisLoop();
  }

  function startAnalysisLoop() {
    stopAnalysisLoop();
    tickIntervalRef.current = window.setInterval(async () => {
      await analyzeFrame();
    }, 500);
  }

  function stopAnalysisLoop() {
    if (tickIntervalRef.current) {
      clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
  }

  async function sendFrameToServer() {
    if (!videoRef.current) return;
    try {
      // prepare capture canvas
      if (!captureRef.current) captureRef.current = document.createElement('canvas');
      const c = captureRef.current;
      const v = videoRef.current;
      c.width = v.videoWidth || 640;
      c.height = v.videoHeight || 480;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, c.width, c.height);

      return new Promise<void>((resolve) => {
        c.toBlob(async (blob) => {
          if (!blob) { resolve(); return; }
          const fd = new FormData();
          fd.append('image', blob, 'frame.jpg');
          try {
            const res = await fetch('http://localhost:3003/analyze', { method: 'POST', body: fd });
            const data = await res.json();
            drawDetections(data.faces || []);
          } catch (err) {
            console.error('Server analyze error', err);
          }
          resolve();
        }, 'image/jpeg', 0.8);
      });
    } catch (err) {
      console.error('sendFrameToServer error', err);
    }
  }

  function drawDetections(faces: any[]) {
    if (!canvasRef.current || !videoRef.current) return;
    const c = canvasRef.current;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    c.width = videoRef.current.videoWidth;
    c.height = videoRef.current.videoHeight;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.lineWidth = 2;
    ctx.font = '14px sans-serif';
    faces.forEach((f) => {
      const b = f.box;
      ctx.strokeStyle = '#14a34d';
      ctx.strokeRect(b.x, b.y, b.width, b.height);
      const label = f.id ? `id:${f.id} ${Math.round((f.score||0)*100)}%` : `${Math.round((f.score||0)*100)}%`;
      ctx.fillStyle = '#14a34d';
      ctx.fillText(label, b.x + 4, b.y + 16);
    });
  }

  async function analyzeFrame() {
    if (!videoRef.current || videoRef.current.readyState < 2) return;
    if (useServer) {
      await sendFrameToServer();
      return;
    }
    const video = videoRef.current;
    const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 });
    const result = await faceapi
      .detectSingleFace(video, options)
      .withFaceLandmarks()
      .withFaceExpressions();

    const ctx = canvasRef.current?.getContext('2d');
    if (canvasRef.current && video) {
      canvasRef.current.width = video.videoWidth;
      canvasRef.current.height = video.videoHeight;
      if (ctx) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }

    const timestamp = Date.now();

    if (result) {
      absenceCounterRef.current = 0;
      if (canvasRef.current) {
        if (result.detection) faceapi.draw.drawDetections(canvasRef.current, [result.detection]);
        faceapi.draw.drawFaceLandmarks(canvasRef.current, result.landmarks);
      }

      const landmarks = result.landmarks;
      const leftEye = landmarks.getLeftEye();
      const rightEye = landmarks.getRightEye();
      const nose = landmarks.getNose();

      const leftEyeCenter = averagePoint(leftEye);
      const rightEyeCenter = averagePoint(rightEye);
      const noseTip = nose[nose.length - 1];

      const eyeCenterX = (leftEyeCenter.x + rightEyeCenter.x) / 2;
      const dx = eyeCenterX - noseTip.x;

      const width = video.videoWidth || 1;
      const region = width * 0.07;
      let looking = "Merkez";
      let gazeCenter = 1;
      if (dx > region) { looking = "Sola bakıyor"; gazeCenter = 0; }
      else if (dx < -region) { looking = "Sağa bakıyor"; gazeCenter = 0; }

      const expressions = result.expressions;
      const sorted = Object.entries(expressions).sort((a: any, b: any) => b[1] - a[1]);
      const topExpression = sorted[0] ? sorted[0][0] : "—";

      // Eye aspect ratio (EAR) for blink / closed-eyes detection
      const leftEAR = eyeAspectRatio(leftEye);
      const rightEAR = eyeAspectRatio(rightEye);
      const ear = (leftEAR + rightEAR) / 2;
      const eyesOpen = ear > 0.18; // threshold empiric

      // Simple expression -> engagement mapping
      const exprEngagement = mapExpressionToEngagement(expressions);

      // Attention score (0-100)
      const score = Math.round(((1 * 0.4) + (gazeCenter * 0.35) + (eyesOpen ? 1 : 0) * 0.2 + exprEngagement * 0.05) * 100);
      setAttentionScore(score);

      // Blink detection: detect quick drops in EAR
      if (!lastBlinkTimeRef.current) lastBlinkTimeRef.current = 0;
      if (ear < 0.14 && Date.now() - lastBlinkTimeRef.current > 250) {
        // treat as blink
        lastBlinkTimeRef.current = Date.now();
        setBlinks((b) => b + 1);
      }

      setAnalysis({ looking, emotion: topExpression });

      // Record event for session aggregation
      eventsRef.current.push({ t: timestamp, looking, emotion: topExpression, ear, eyesOpen, score });

      if (sessionRunning) {
        if (looking === "Merkez" && eyesOpen) sessionAccumRef.current += 0.25;
      }

      // Periodic save every 30s
      if (Date.now() - lastSaveRef.current > 30_000) {
        persistSessionPartial();
        lastSaveRef.current = Date.now();
      }
    } else {
      absenceCounterRef.current += 1;
      setAnalysis({ looking: "Yüz yok", emotion: "—" });

      // Auto-pause session if face absent for several ticks
      if (autoPause && sessionRunning && absenceCounterRef.current * 0.25 > 5) {
        // more than ~5s absent
        stopSession();
        setStatus('Otomatik duraklatıldı — yüz algılanamadı');
      }
    }
  }

  const lastBlinkTimeRef = useRef<number | null>(null);

  function euclidean(a: any, b: any) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
  }

  function eyeAspectRatio(eye: Array<{ x: number; y: number }>) {
    // eye: 6 points
    // EAR = (|p2-p6| + |p3-p5|) / (2 * |p1-p4|)
    const p1 = eye[0], p2 = eye[1], p3 = eye[2], p4 = eye[3], p5 = eye[4], p6 = eye[5];
    const A = euclidean(p2, p6);
    const B = euclidean(p3, p5);
    const C = euclidean(p1, p4) || 1;
    return (A + B) / (2 * C);
  }

  function mapExpressionToEngagement(expressions: any) {
    // Map expressions to a [-1,1] engagement score
    // positive: happy, neutral; negative: sad, angry, disgust
    const weight: Record<string, number> = {
      neutral: 0.6,
      happy: 1,
      surprised: 0.5,
      sad: -0.4,
      angry: -0.6,
      fearful: -0.3,
      disgusted: -0.5
    };
    let score = 0; let total = 0;
    for (const k of Object.keys(expressions)) {
      const v = expressions[k] || 0;
      const w = weight[k] ?? 0;
      score += v * w;
      total += Math.abs(w) * v;
    }
    if (total === 0) return 0.5;
    const norm = (score / total + 1) / 2; // 0..1
    return Math.max(0, Math.min(1, norm));
  }

  function persistSessionPartial() {
    // save interim events to localStorage to avoid data loss
    if (!sessionRunning) return;
    const dayKey = new Date().toISOString().slice(0, 10);
    const prev = JSON.parse(localStorage.getItem("focusSessions") || "[]");
    // store as an entry with partial flag
    prev.push({ day: dayKey, focusedSeconds: sessionAccumRef.current, events: eventsRef.current.slice(-300), partial: true, timestamp: Date.now() });
    localStorage.setItem("focusSessions", JSON.stringify(prev));
  }

  function averagePoint(points: Array<{ x: number; y: number }>) {
    const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
    return { x: sum.x / points.length, y: sum.y / points.length };
  }

  function startSession() {
    sessionAccumRef.current = 0;
    setSessionRunning(true);
    setStatus("Oturum çalışıyor");
  }

  function stopSession() {
    setSessionRunning(false);
    const duration = sessionAccumRef.current;
    const dayKey = new Date().toISOString().slice(0, 10);
    const prev = JSON.parse(localStorage.getItem("focusSessions") || "[]");
    prev.push({ day: dayKey, focusedSeconds: duration, timestamp: Date.now() });
    localStorage.setItem("focusSessions", JSON.stringify(prev));
    setStatus(`Oturum bitti — odak: ${Math.round(duration)} s kaydedildi`);
  }

  function getTodayTotal() {
    const dayKey = new Date().toISOString().slice(0, 10);
    const prev = JSON.parse(localStorage.getItem("focusSessions") || "[]");
    return prev.filter((s: any) => s.day === dayKey).reduce((acc: number, s: any) => acc + (s.focusedSeconds || 0), 0);
  }

  return (
    <div style={{ padding: 20 }}>
      <h1>Camera POC — Odak Ölçer</h1>
      <p>{status}</p>

      <div style={{ display: "flex", gap: 20 }}>
        <div style={{ position: "relative" }}>
          <video ref={videoRef} style={{ width: 480, height: 360 }} muted playsInline />
          <canvas ref={canvasRef} style={{ position: "absolute", left: 0, top: 0 }} />
        </div>

        <div>
          <p><strong>Bakış:</strong> {analysis.looking}</p>
          <p><strong>Duygu (en yüksek):</strong> {analysis.emotion}</p>
          <p><strong>Bugünkü toplam odak (s):</strong> {Math.round(getTodayTotal())}</p>

          <div style={{ marginTop: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="checkbox" checked={useServer} onChange={(e) => setUseServer(e.target.checked)} />
                <span style={{ fontSize: 12 }}>Sunucu Analizi (backend)</span>
              </label>
              {!sessionRunning ? (
                <button onClick={startSession}>Oturumu Başlat</button>
              ) : (
                <button onClick={stopSession}>Oturumu Durdur</button>
              )}
            </div>
          </div>

          <div style={{ marginTop: 18 }}>
            <p style={{ fontSize: 12, color: "#666" }}>
              Not: Modeller `public/models` içine koyulmalıdır. Aşağıdaki modeller tavsiye edilir:
            </p>
            <ul>
              <li>tiny_face_detector_model-weights_manifest.json ve bağlı ağırlık dosyaları</li>
              <li>face_landmark_68_model-weights_manifest.json ve bağlı ağırlık dosyaları</li>
              <li>face_expression_model-weights_manifest.json ve bağlı ağırlık dosyaları</li>
            </ul>
            <p style={{ fontSize: 12, color: "#666" }}>
              Modelleri proje `frontend/rwa-frontend/public/models` içine koyduktan sonra sayfayı yeniden yükleyin.
            </p>
            <div style={{ marginTop: 8 }}>
              <input id="enrollLabel" placeholder="Kayıt etiketi" style={{ padding: 6, width: 200 }} />
              <button style={{ marginLeft: 8 }} onClick={async () => {
                const labelEl = document.getElementById('enrollLabel') as HTMLInputElement;
                const label = labelEl?.value?.trim();
                if (!label) return alert('Lütfen bir etiket girin');
                // capture current frame
                if (!videoRef.current) return;
                const c = document.createElement('canvas');
                c.width = videoRef.current.videoWidth || 640;
                c.height = videoRef.current.videoHeight || 480;
                const ctx = c.getContext('2d'); if (!ctx) return;
                ctx.drawImage(videoRef.current, 0, 0, c.width, c.height);
                c.toBlob(async (blob) => {
                  if (!blob) return alert('Görüntü alınamadı');
                  const fd = new FormData();
                  fd.append('image', blob, 'enroll.jpg');
                  fd.append('label', label);
                  try {
                    const res = await fetch('http://localhost:3003/enroll', { method: 'POST', body: fd });
                    const data = await res.json();
                    if (!res.ok) return alert('Kayıt başarısız: ' + (data.error || JSON.stringify(data)));
                    alert('Kayıt başarılı: ' + JSON.stringify(data));
                  } catch (err) { console.error(err); alert('Sunucu hatası'); }
                }, 'image/jpeg', 0.8);
              }}>Kaydet (Enroll)</button>

              <button style={{ marginLeft: 8 }} onClick={async () => {
                // identify current frame
                if (!videoRef.current) return;
                const c = document.createElement('canvas');
                c.width = videoRef.current.videoWidth || 640;
                c.height = videoRef.current.videoHeight || 480;
                const ctx = c.getContext('2d'); if (!ctx) return;
                ctx.drawImage(videoRef.current, 0, 0, c.width, c.height);
                c.toBlob(async (blob) => {
                  if (!blob) return alert('Görüntü alınamadı');
                  const fd = new FormData();
                  fd.append('image', blob, 'identify.jpg');
                  try {
                    const res = await fetch('http://localhost:3003/identify', { method: 'POST', body: fd });
                    const data = await res.json();
                    if (!res.ok) return alert('Tanımlama başarısız: ' + (data.error || JSON.stringify(data)));
                    alert('Tanımlama sonucu: ' + JSON.stringify(data));
                  } catch (err) { console.error(err); alert('Sunucu hatası'); }
                }, 'image/jpeg', 0.8);
              }}>Tanımla (Identify)</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

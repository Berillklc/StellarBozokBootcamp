"use client";

import React, { useEffect, useMemo, useState } from "react";

type Session = { day: string; focusedSeconds: number; timestamp: number };

function formatSeconds(s: number) {
  const mins = Math.floor(s / 60);
  const secs = Math.round(s % 60);
  return `${mins}m ${secs}s`;
}

export default function DashboardPage() {
  const [sessions, setSessions] = useState<Session[]>([]);

  useEffect(() => {
    const prev = JSON.parse(localStorage.getItem("focusSessions") || "[]");
    setSessions(prev);
  }, []);

  const stats = useMemo(() => {
    const byDay: Record<string, number> = {};
    sessions.forEach((s) => {
      byDay[s.day] = (byDay[s.day] || 0) + (s.focusedSeconds || 0);
    });
    const entries = Object.entries(byDay).sort((a, b) => b[1] - a[1]);
    const total = Object.values(byDay).reduce((a, b) => a + b, 0);
    const best = entries[0];
    const worst = entries[entries.length - 1];
    return { byDay, entries, total, best, worst };
  }, [sessions]);

  // last 7 days for chart
  const last7 = useMemo(() => {
    const arr: { day: string; seconds: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const day = d.toISOString().slice(0, 10);
      arr.push({ day, seconds: stats.byDay[day] || 0 });
    }
    return arr;
  }, [stats]);

  function clearData() {
    localStorage.removeItem("focusSessions");
    setSessions([]);
  }

  return (
    <div style={{ padding: 20 }}>
      <h1>Dashboard — Odak İstatistikleri</h1>
      <div style={{ display: "flex", gap: 24 }}>
        <div style={{ minWidth: 320 }}>
          <h3>Bugün</h3>
          <p style={{ fontSize: 18 }}>{formatSeconds(stats.byDay[new Date().toISOString().slice(0, 10)] || 0)}</p>

          <h3>Bu hafta (günlük)</h3>
          <div>
            {last7.map((d) => (
              <div key={d.day} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <div style={{ width: 90 }}>{d.day}</div>
                <div style={{ flex: 1, background: "#eee", height: 14, borderRadius: 6 }}>
                  <div style={{ width: `${Math.min(100, Math.round((d.seconds / (60 * 60)) * 100))}%`, height: 14, background: "#4f46e5", borderRadius: 6 }} />
                </div>
                <div style={{ width: 90, textAlign: "right" }}>{formatSeconds(d.seconds)}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ minWidth: 320 }}>
          <h3>Özet</h3>
          <p><strong>Toplam odak (tüm veri):</strong> {formatSeconds(stats.total)}</p>
          <p><strong>En iyi gün:</strong> {stats.best ? `${stats.best[0]} — ${formatSeconds(stats.best[1])}` : '—'}</p>
          <p><strong>En zayıf gün:</strong> {stats.worst ? `${stats.worst[0]} — ${formatSeconds(stats.worst[1])}` : '—'}</p>

          <h4 style={{ marginTop: 12 }}>Ham oturumlar</h4>
          <div style={{ maxHeight: 220, overflow: 'auto', background: '#fafafa', padding: 8, borderRadius: 6 }}>
            {sessions.length === 0 ? (
              <div>Veri yok</div>
            ) : (
              sessions.slice().reverse().map((s, idx) => (
                <div key={idx} style={{ padding: 6, borderBottom: '1px solid #eee' }}>
                  <div style={{ fontSize: 12, color: '#666' }}>{new Date(s.timestamp).toLocaleString()}</div>
                  <div>{formatSeconds(s.focusedSeconds)}</div>
                </div>
              ))
            )}
          </div>

          <div style={{ marginTop: 12 }}>
            <button onClick={clearData}>Verileri Temizle</button>
          </div>
        </div>
      </div>
    </div>
  );
}
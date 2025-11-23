"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Header } from '@/components/layout/Header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function formatSeconds(s: number) {
  const mins = Math.floor(s / 60);
  const secs = Math.round(s % 60);
  return `${mins}m ${secs}s`;
}

export default function HomePage() {
  const [todaySeconds, setTodaySeconds] = useState(0);

  useEffect(() => {
    const dayKey = new Date().toISOString().slice(0, 10);
    const prev = JSON.parse(localStorage.getItem("focusSessions") || "[]");
    const total = prev.filter((s: any) => s.day === dayKey).reduce((acc: number, s: any) => acc + (s.focusedSeconds || 0), 0);
    setTodaySeconds(total);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="space-y-8">
          <section className="text-center">
            <h1 className="text-4xl font-bold">Fokus — Odak Takip Asistanı</h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto mt-2">
              Bilgisayar kamerasıyla odak seviyeni takip et, günlük/haftalık raporlar al, ve Web3 ödülleri kazanma yolculuğuna başla.
            </p>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Bugünün Odak Süresi</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{formatSeconds(todaySeconds)}</div>
                <p className="text-sm text-muted-foreground mt-2">Bugün gözetim altında kaydedilen toplam odak süresi.</p>
                <div className="mt-4 flex gap-3">
                  <Button asChild>
                    <Link href="/camera">Kamera ile Başla</Link>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href="/dashboard">Dashboard</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Hızlı Başlangıç</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc pl-5 text-sm">
                  <li>Kamera sayfasından odak oturumunu başlat.</li>
                  <li>Oturumlar localStorage'da saklanır — gizlilik korunur.</li>
                  <li>Haftalık raporlar ve duygusal odak analizi Dashboard'da.</li>
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Gizlilik ve Güvenlik</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">Tüm kişisel veriler cihazında saklanır. Blockchain entegrasyonu opsiyoneldir ve kullanıcının onayıyla çalışır.</p>
              </CardContent>
            </Card>
          </section>

          <section>
            <h2 className="text-2xl font-semibold">Hedefler</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
              <Card>
                <CardContent>
                  <p className="font-medium">Günlük Odak</p>
                  <p className="text-sm text-muted-foreground">Hedef: 2 saat</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="font-medium">Haftalık Toplam</p>
                  <p className="text-sm text-muted-foreground">Hedef: 10 saat</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="font-medium">Ödüller</p>
                  <p className="text-sm text-muted-foreground">Düzenli odakla token / NFT kazanma</p>
                </CardContent>
              </Card>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

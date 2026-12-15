
"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Droplets,
  Lightbulb,
  Leaf,
  LogOut,
  SlidersHorizontal,
  Sprout,
  Power,
  RefreshCw
} from "lucide-react";

type S = {
  moisture_percent: number | null;
  soil_adc: number | null;
  mode: "AUTO" | "MANUAL";
  pump_on: boolean;
  lamp_on: boolean;
  pump_active: boolean | null;
  lamp_active: boolean | null;
  threshold_on: number;
  threshold_off: number;
  updated_at: string | null;
  online: boolean;
};

const init: S = {
  moisture_percent: null,
  soil_adc: null,
  mode: "AUTO",
  pump_on: false,
  lamp_on: false,
  pump_active: null,
  lamp_active: null,
  threshold_on: 30,
  threshold_off: 60,
  updated_at: null,
  online: false
};

export default function Dashboard() {
  const supabase = createClient();

  const [s, setS] = useState<S>(init);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");
  const [onVal, setOnVal] = useState("30");
  const [offVal, setOffVal] = useState("60");
  const thresholdLoaded = useRef(false);

  // ======================================
  // AMBIL DATA DARI SUPABASE
  // ======================================

  async function load() {
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
      location.href = "/login";
      return;
    }

    const { data, error } = await supabase
      .from("device_state")
      .select("*")
      .eq("device_id", "sirami-01")
      .maybeSingle();

    if (error) {
      setErr(error.message);
      return;
    }

    if (data) {
      // Isi kolom batas hanya sekali agar tidak menimpa ketikan pengguna.
      if (!thresholdLoaded.current) {
        thresholdLoaded.current = true;
        setOnVal(String(data.threshold_on ?? 30));
        setOffVal(String(data.threshold_off ?? 60));
      }

      setS({
        ...init,
        ...data,
        online:
          !!data.updated_at &&
          Date.now() - new Date(data.updated_at).getTime() < 90000
      });
    }
  }

  // ======================================
  // REFRESH DATA SETIAP 5 DETIK
  // ======================================

  useEffect(() => {
    load();

    const t = setInterval(load, 5000);

    return () => clearInterval(t);
  }, []);

  // ======================================
  // KIRIM PERINTAH KE API
  // ======================================

  async function cmd(body: Record<string, unknown>) {
    setBusy(true);
    setErr("");
    setNotice("");

    try {
      const {
        data: { session }
      } = await supabase.auth.getSession();

      const r = await fetch("/api/control", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session?.access_token || ""}`
        },
        body: JSON.stringify(body)
      });

      const j = await r.json();

      if (!r.ok) {
        setErr(j.error || "Perintah gagal diproses");
      } else {
        setNotice("Pengaturan berhasil diperbarui.");
        await load();
      }

    } catch {
      setErr(
        "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi."
      );
    } finally {
      setBusy(false);
    }
  }

  function saveThreshold() {
    cmd({
      threshold_on: Number(onVal),
      threshold_off: Number(offVal)
    });
  }

  // ======================================
  // LOGOUT
  // ======================================

  async function logout() {
    await supabase.auth.signOut();
    location.href = "/login";
  }

  // ======================================
  // FORMAT DATA
  // ======================================

  const moisture =
    s.moisture_percent == null
      ? null
      : Math.max(
          0,
          Math.min(100, Math.round(s.moisture_percent))
        );

  // Status relay nyata dari ESP32. Jika belum ada, pakai perintah website.
  const pumpRunning = s.pump_active ?? s.pump_on;
  const lampRunning = s.lamp_active ?? s.lamp_on;

  const updated = s.updated_at
    ? new Date(s.updated_at).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "Belum ada data";

  // ======================================
  // TAMPILAN DASHBOARD
  // ======================================

  return (
    <main className="dashboard-shell">

      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <div className="dashboard-wrap">

        {/* ==================================
            HEADER
        ================================== */}

        <header className="topbar">

          <a
            className="brand"
            href="/dashboard"
            aria-label="SIRAMI dashboard"
          >
            <span className="brand-mark">
              <Leaf size={23} />
            </span>

            <span>
              <b>
                SIRAMI<span className="brand-dot">.</span>
              </b>
              <small>SMART GARDEN SYSTEM</small>
            </span>
          </a>

          <div className="top-actions">

            <span
              className={
                s.online
                  ? "connection online"
                  : "connection offline"
              }
            >
              <span className="status-dot" />
              {s.online ? "DEVICE ONLINE" : "DEVICE OFFLINE"}
            </span>

            <button
              className="logout-btn"
              onClick={logout}
            >
              <LogOut size={16} />
              <span>Keluar</span>
            </button>

          </div>
        </header>

        {/* ==================================
            WELCOME
        ================================== */}

        <section className="welcome-row">

          <div>

            <div className="eyebrow">
              <span className="eyebrow-line" />
              YOUR GARDEN, YOUR CONTROL
            </div>

            <h1>
              Garden <em>control</em> center
              <span className="heading-spark">✳</span>
            </h1>

            <p>
              Semua kondisi kebun dalam satu tempat.
              Pantau, atur, dan biarkan SIRAMI bekerja.
            </p>

          </div>

          <div className="welcome-chip">
            <Sprout size={18} />

            <span>
              GROW SMARTER
              <br />
              <b>LIVE DASHBOARD</b>
            </span>
          </div>

        </section>

        {/* ==================================
            RINGKASAN KONDISI KEBUN
        ================================== */}

        <section className="overview-grid">

          {/* KELEMBAPAN TANAH */}

          <article className="moisture-card">

            <div className="card-topline">

              <span className="card-kicker">
                <Droplets size={15} />
                SOIL MOISTURE
              </span>

              <span className="live-tag">
                <i />
                LIVE DATA
              </span>

            </div>

            <div className="moisture-main">

              <div>

                <div className="moisture-number">
                  {moisture == null ? "--" : moisture}
                  <span>%</span>
                </div>

                <div className="moisture-caption">

                  {moisture == null
                    ? "Menunggu data sensor"
                    : moisture <= s.threshold_on
                    ? "Tanah sedang kering"
                    : moisture >= s.threshold_off
                    ? "Kelembapan terjaga"
                    : "Kondisi kelembapan stabil"}

                </div>

              </div>

              <div className="droplet-orbit">

                <div className="orbit-ring ring-a" />
                <div className="orbit-ring ring-b" />

                <div className="droplet-core">
                  <Droplets size={38} />
                </div>

              </div>

            </div>

            <div className="moisture-track">
              <span
                style={{
                  width: `${moisture ?? 0}%`
                }}
              />
            </div>

            <div className="moisture-foot">

              <span>0% · Kering</span>

              <span>
                ADC SENSOR <b>{s.soil_adc ?? "--"}</b>
              </span>

              <span>100% · Basah</span>

            </div>

          </article>

          {/* STATUS POMPA */}

          <article className="mini-stat-card">

            <div className="mini-icon pump-icon">
              <Droplets size={20} />
            </div>

            <div className="mini-label">
              WATER PUMP
            </div>

            <div
              className={`mini-status ${
                pumpRunning ? "is-on" : ""
              }`}
            >
              {pumpRunning ? "ACTIVE" : "STANDBY"}
            </div>

            <div className="mini-bottom">
              <span>Relay 01</span>
              <span className="pin-label">GPIO 26</span>
            </div>

            <div
              className={`mini-glow ${
                pumpRunning ? "glow-on" : ""
              }`}
            />

          </article>

          {/* STATUS LAMPU */}

          <article className="mini-stat-card">

            <div className="mini-icon lamp-icon">
              <Lightbulb size={20} />
            </div>

            <div className="mini-label">
              GARDEN LIGHT
            </div>

            <div
              className={`mini-status ${
                lampRunning ? "is-on" : ""
              }`}
            >
              {lampRunning ? "GLOWING" : "SWITCHED OFF"}
            </div>

            <div className="mini-bottom">
              <span>Relay 02</span>
              <span className="pin-label">GPIO 27</span>
            </div>

            <div
              className={`mini-glow lamp-glow ${
                lampRunning ? "glow-on" : ""
              }`}
            />

          </article>

        </section>

        {/* ==================================
            KONTROL SISTEM
        ================================== */}

        <section className="control-grid">

          {/* ==================================
              MODE DAN PENGATURAN KELEMBAPAN
          ================================== */}

          <article className="glass-card mode-card">

            <div className="section-heading">

              <div>
                <span className="section-index">
                  01 / OPERATION
                </span>

                <h2>
                  Choose your mode<span>.</span>
                </h2>
              </div>

              <span className="heading-icon">
                <SlidersHorizontal size={19} />
              </span>

            </div>

            {/* PILIHAN MODE */}

            <div className="mode-switch">

              <button
                className={
                  s.mode === "AUTO"
                    ? "mode-option selected"
                    : "mode-option"
                }
                disabled={busy}
                onClick={() => cmd({ mode: "AUTO" })}
              >

                <span className="mode-symbol">✳</span>

                <span>
                  <b>SENSOR</b>
                  <small>Pompa otomatis</small>
                </span>

                <span className="mode-check">
                  {s.mode === "AUTO" ? "✓" : ""}
                </span>

              </button>

              <button
                className={
                  s.mode === "MANUAL"
                    ? "mode-option selected"
                    : "mode-option"
                }
                disabled={busy}
                onClick={() => cmd({ mode: "MANUAL" })}
              >

                <span className="mode-symbol">⌁</span>

                <span>
                  <b>MANUAL</b>
                  <small>Kontrol penuh</small>
                </span>

                <span className="mode-check">
                  {s.mode === "MANUAL" ? "✓" : ""}
                </span>

              </button>

            </div>

            <div className="mode-description">

              <span className="description-pulse" />

              {s.mode === "AUTO"
                ? "Pompa menyala saat tanah kering dan mati saat tanah basah (dari sensor). Lampu tetap dapat dikendalikan dari website."
                : "Pompa dan lampu dapat dikendalikan langsung dari tombol website."}

            </div>

            {/* BATAS KELEMBAPAN (dipakai mode SENSOR) */}

            <div className="threshold-head">
              <span className="section-index">
                02 / THRESHOLD
              </span>
              <span className="threshold-hint">
                MODE SENSOR
              </span>
            </div>

            <div className="threshold-fields">

              <label>
                <span>POMPA NYALA JIKA ≤</span>
                <div className="input-wrap">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={onVal}
                    onChange={e => setOnVal(e.target.value)}
                  />
                  <b>%</b>
                </div>
              </label>

              <label>
                <span>POMPA MATI JIKA ≥</span>
                <div className="input-wrap">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={offVal}
                    onChange={e => setOffVal(e.target.value)}
                  />
                  <b>%</b>
                </div>
              </label>

            </div>

            <button
              className="logout-btn"
              style={{ marginTop: 12 }}
              disabled={busy}
              onClick={saveThreshold}
            >
              <span style={{ display: "inline" }}>Simpan batas</span>
            </button>

          </article>

          {/* ==================================
              KONTROL PERANGKAT
          ================================== */}

          <article className="glass-card devices-card">

            <div className="section-heading">

              <div>
                <span className="section-index">
                  03 / HARDWARE
                </span>

                <h2>
                  Device control<span>.</span>
                </h2>
              </div>

              <span className="heading-icon">
                <Power size={19} />
              </span>

            </div>

            {/* KONTROL POMPA */}

            <div className="device-control-row">

              <div className="device-visual pump-visual">
                <Droplets size={23} />
              </div>

              <div className="device-info">

                <b>Water pump</b>

                <small>
                  Relay 01 <span>•</span> GPIO 26
                </small>

                <em
                  className={
                    pumpRunning ? "device-active" : ""
                  }
                >
                  {pumpRunning ? "RUNNING" : "IDLE"}
                </em>

              </div>

              <button
                className={`toggle-control ${
                  s.pump_on ? "toggle-on" : ""
                }`}
                disabled={busy || s.mode !== "MANUAL"}
                onClick={() =>
                  cmd({ pump_on: !s.pump_on })
                }
              >

                <span />

                <b>
                  {s.pump_on ? "ON" : "OFF"}
                </b>

              </button>

            </div>

            {/* KONTROL LAMPU */}

            <div className="device-control-row">

              <div className="device-visual lamp-visual">
                <Lightbulb size={23} />
              </div>

              <div className="device-info">

                <b>Garden light</b>

                <small>
                  Relay 02 <span>•</span> GPIO 27
                </small>

                <em
                  className={
                    lampRunning ? "device-active" : ""
                  }
                >
                  {lampRunning ? "LIGHT ON" : "LIGHT OFF"}
                </em>

              </div>

              <button
                className={`toggle-control ${
                  s.lamp_on ? "toggle-on" : ""
                }`}
                disabled={busy}
                onClick={() =>
                  cmd({ lamp_on: !s.lamp_on })
                }
              >

                <span />

                <b>
                  {s.lamp_on ? "ON" : "OFF"}
                </b>

              </button>

            </div>

            {s.mode === "AUTO" && (
              <div className="locked-note">
                <span>✳</span>
                Pompa dikendalikan sensor. Lampu tetap dapat dikontrol dari website.
              </div>
            )}

            {/* NOTIFIKASI */}

            {err && (
              <div className="feedback error-feedback">
                {err}
              </div>
            )}

            {notice && (
              <div className="feedback success-feedback">
                {notice}
              </div>
            )}

          </article>

        </section>

        {/* ==================================
            FOOTER
        ================================== */}

        <footer className="dashboard-footer">

          <div className="footer-brand">
            <Leaf size={15} />
            SIRAMI <span>·</span> GROW WITH INTENTION
          </div>

          <div className="footer-update">
            <RefreshCw size={12} />
            LAST SYNC: {updated}
          </div>

        </footer>

      </div>

    </main>
  );
}


"use client";

import { useEffect, useState } from "react";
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
  updated_at: string | null;
  online: boolean;
  threshold_on: number;
  threshold_off: number;
};

const init: S = {
  moisture_percent: null,
  soil_adc: null,
  mode: "AUTO",
  pump_on: false,
  lamp_on: false,
  updated_at: null,
  online: false,
  threshold_on: 30,
  threshold_off: 60
};

export default function Dashboard() {
  const supabase = createClient();

  const [s, setS] = useState<S>(init);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");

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

  const updated = s.updated_at
    ? new Date(s.updated_at).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "Belum ada data";

  const thresholdValid =
    Number.isFinite(s.threshold_on) &&
    Number.isFinite(s.threshold_off) &&
    s.threshold_on >= 0 &&
    s.threshold_on <= 100 &&
    s.threshold_off >= 0 &&
    s.threshold_off <= 100 &&
    s.threshold_on < s.threshold_off;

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
                    : moisture < s.threshold_on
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
                s.pump_on ? "is-on" : ""
              }`}
            >
              {s.pump_on ? "ACTIVE" : "STANDBY"}
            </div>

            <div className="mini-bottom">
              <span>Relay 01</span>
              <span className="pin-label">GPIO 26</span>
            </div>

            <div
              className={`mini-glow ${
                s.pump_on ? "glow-on" : ""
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
                s.lamp_on ? "is-on" : ""
              }`}
            >
              {s.lamp_on ? "GLOWING" : "SWITCHED OFF"}
            </div>

            <div className="mini-bottom">
              <span>Relay 02</span>
              <span className="pin-label">GPIO 27</span>
            </div>

            <div
              className={`mini-glow lamp-glow ${
                s.lamp_on ? "glow-on" : ""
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
                  <b>AUTO</b>
                  <small>Automatic irrigation</small>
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
                  <small>Full control</small>
                </span>

                <span className="mode-check">
                  {s.mode === "MANUAL" ? "✓" : ""}
                </span>

              </button>

            </div>

            <div className="mode-description">

              <span className="description-pulse" />

              {s.mode === "AUTO"
                ? "ESP32 mengatur pompa secara otomatis berdasarkan kelembapan tanah."
                : "Kamu memegang kendali. Aktifkan atau matikan perangkat secara manual."}

            </div>

            {/* PENGATURAN KELEMBAPAN */}

            <div className="threshold-head">

              <span className="section-index">
                02 / PENGATURAN KELEMBAPAN
              </span>

              <span className="threshold-hint">
                AUTO IRRIGATION
              </span>

            </div>

            <div className="threshold-fields">

              {/* BATAS POMPA MENYALA */}

              <label>

                <span>
                  POMPA MENYALA JIKA KELEMBAPAN ≤
                </span>

                <div className="input-wrap">

                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={s.threshold_on}
                    onChange={e =>
                      setS({
                        ...s,
                        threshold_on:
                          e.target.value === ""
                            ? 0
                            : Number(e.target.value)
                      })
                    }
                  />

                  <b>%</b>

                </div>

              </label>

              {/* BATAS POMPA MATI */}

              <label>

                <span>
                  POMPA MATI JIKA KELEMBAPAN ≥
                </span>

                <div className="input-wrap">

                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={s.threshold_off}
                    onChange={e =>
                      setS({
                        ...s,
                        threshold_off:
                          e.target.value === ""
                            ? 0
                            : Number(e.target.value)
                      })
                    }
                  />

                  <b>%</b>

                </div>

              </label>

            </div>

            <button
              className="save-btn"
              disabled={busy || !thresholdValid}
              onClick={() =>
                cmd({
                  threshold_on: s.threshold_on,
                  threshold_off: s.threshold_off
                })
              }
            >

              {busy
                ? "MENYIMPAN..."
                : "SIMPAN PENGATURAN"}

              <span>↗</span>

            </button>

            {!thresholdValid && (
              <div className="feedback error-feedback">
                Periksa kembali nilai batas kelembapan.
                Batas ON harus lebih kecil daripada batas OFF,
                dan keduanya harus berada di antara 0–100%.
              </div>
            )}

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
                    s.pump_on ? "device-active" : ""
                  }
                >
                  {s.pump_on ? "RUNNING" : "IDLE"}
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
                    s.lamp_on ? "device-active" : ""
                  }
                >
                  {s.lamp_on ? "LIGHT ON" : "LIGHT OFF"}
                </em>

              </div>

              <button
                className={`toggle-control ${
                  s.lamp_on ? "toggle-on" : ""
                }`}
                disabled={busy || s.mode !== "MANUAL"}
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

            {s.mode !== "MANUAL" && (
              <div className="locked-note">
                <span>✳</span>
                Switch to MANUAL mode to control devices.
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

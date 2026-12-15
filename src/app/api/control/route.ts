
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as adminClient } from "@supabase/supabase-js";

export async function POST(req: Request) {
  try {
    // 1. AUTENTIKASI
    const supabase = createClient();

    const {
      data: { user },
      error: authError
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Tidak terautentikasi" },
        { status: 401 }
      );
    }

    // 2. BACA DAN VALIDASI PERINTAH
    const b = await req.json();

    if (!b || typeof b !== "object" || Array.isArray(b)) {
      return NextResponse.json(
        { error: "Format perintah tidak valid" },
        { status: 400 }
      );
    }

    const allowed = ["mode", "pump_on", "lamp_on", "threshold_on", "threshold_off"];

    if (
      Object.keys(b).length === 0 ||
      !Object.keys(b).every(k => allowed.includes(k))
    ) {
      return NextResponse.json(
        { error: "Perintah tidak valid" },
        { status: 400 }
      );
    }

    if (
      b.mode !== undefined &&
      !["AUTO", "MANUAL"].includes(b.mode)
    ) {
      return NextResponse.json(
        { error: "Mode tidak valid" },
        { status: 400 }
      );
    }

    for (const k of ["pump_on", "lamp_on"]) {
      if (b[k] !== undefined && typeof b[k] !== "boolean") {
        return NextResponse.json(
          { error: `${k} harus bernilai boolean` },
          { status: 400 }
        );
      }
    }

    for (const k of ["threshold_on", "threshold_off"]) {
      if (
        b[k] !== undefined &&
        (!Number.isInteger(b[k]) || b[k] < 0 || b[k] > 100)
      ) {
        return NextResponse.json(
          { error: `${k} harus bilangan bulat 0-100` },
          { status: 400 }
        );
      }
    }

    // 3. KONEKSI DATABASE ADMIN
    const db = adminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // 4. BACA MODE SAAT INI
    const { data: current, error: readError } = await db
      .from("device_state")
      .select("mode, threshold_on, threshold_off")
      .eq("device_id", "sirami-01")
      .maybeSingle();

    if (readError) {
      return NextResponse.json(
        { error: readError.message },
        { status: 500 }
      );
    }

    // 5. SIAPKAN PERUBAHAN SAJA
    // updated_at sengaja TIDAK diubah di sini. Kolom itu hanya diisi ESP32,
    // supaya status DEVICE ONLINE benar-benar berarti perangkat mengirim data.
    const patch: {
      mode?: string;
      pump_on?: boolean;
      lamp_on?: boolean;
      threshold_on?: number;
      threshold_off?: number;
    } = {};

    if (b.threshold_on !== undefined || b.threshold_off !== undefined) {
      const on = b.threshold_on ?? current?.threshold_on ?? 30;
      const off = b.threshold_off ?? current?.threshold_off ?? 60;

      if (on >= off) {
        return NextResponse.json(
          { error: "Batas pompa ON harus lebih kecil dari batas pompa OFF" },
          { status: 400 }
        );
      }

      patch.threshold_on = on;
      patch.threshold_off = off;
    }

    if (b.mode !== undefined) {
      patch.mode = b.mode;
    }

    if (b.lamp_on !== undefined) {
      patch.lamp_on = b.lamp_on;
    }

    // 6. ATURAN POMPA
    if (b.mode === "AUTO") {
      // Saat masuk AUTO, pompa diserahkan ke sensor.
      patch.pump_on = false;
    } else if (b.pump_on !== undefined) {
      const activeMode = b.mode ?? current?.mode ?? "MANUAL";

      if (activeMode !== "MANUAL") {
        return NextResponse.json(
          { error: "Pompa manual hanya dapat dikendalikan dalam mode MANUAL" },
          { status: 400 }
        );
      }

      patch.pump_on = b.pump_on;
    }

    // 7. PERBARUI KOLOM YANG DIPERINTAHKAN SAJA
    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ ok: true, message: "Tidak ada perubahan" });
    }

    const { data, error } = await db
      .from("device_state")
      .update(patch)
      .eq("device_id", "sirami-01")
      .select("device_id, mode, pump_on, lamp_on, threshold_on, threshold_off")
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Data perangkat sirami-01 belum tersedia di database" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Pengaturan berhasil disimpan",
      state: data
    });

  } catch (error) {
    console.error("API CONTROL ERROR:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server" },
      { status: 500 }
    );
  }
}

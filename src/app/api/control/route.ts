
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as adminClient } from "@supabase/supabase-js";

export async function POST(req: Request) {
  try {
    // ======================================
    // 1. AUTENTIKASI PENGGUNA
    // ======================================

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

    // ======================================
    // 2. BACA PERINTAH
    // ======================================

    const b = await req.json();

    if (
      !b ||
      typeof b !== "object" ||
      Array.isArray(b)
    ) {
      return NextResponse.json(
        { error: "Format perintah tidak valid" },
        { status: 400 }
      );
    }

    const allowed = [
      "mode",
      "pump_on",
      "lamp_on",
      "threshold_on",
      "threshold_off"
    ];

    if (!Object.keys(b).every(k => allowed.includes(k))) {
      return NextResponse.json(
        { error: "Parameter tidak dikenal" },
        { status: 400 }
      );
    }

    if (Object.keys(b).length === 0) {
      return NextResponse.json(
        { error: "Tidak ada pengaturan yang dikirim" },
        { status: 400 }
      );
    }

    // ======================================
    // 3. VALIDASI MODE
    // ======================================

    if (
      b.mode !== undefined &&
      !["AUTO", "MANUAL"].includes(b.mode)
    ) {
      return NextResponse.json(
        { error: "Mode tidak valid" },
        { status: 400 }
      );
    }

    // ======================================
    // 4. VALIDASI STATUS RELAY
    // ======================================

    for (const k of ["pump_on", "lamp_on"]) {
      if (
        b[k] !== undefined &&
        typeof b[k] !== "boolean"
      ) {
        return NextResponse.json(
          { error: `Parameter ${k} harus boolean` },
          { status: 400 }
        );
      }
    }

    // ======================================
    // 5. VALIDASI BATAS KELEMBAPAN
    // ======================================

    for (const k of ["threshold_on", "threshold_off"]) {
      if (
        b[k] !== undefined &&
        (
          !Number.isInteger(b[k]) ||
          b[k] < 0 ||
          b[k] > 100
        )
      ) {
        return NextResponse.json(
          { error: "Ambang harus bilangan bulat 0-100" },
          { status: 400 }
        );
      }
    }

    // ======================================
    // 6. SIMPAN KE SUPABASE
    // ======================================

    const db = adminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { data: old, error: readError } = await db
      .from("device_state")
      .select("*")
      .eq("device_id", "sirami-01")
      .maybeSingle();

    if (readError) {
      return NextResponse.json(
        { error: readError.message },
        { status: 500 }
      );
    }

    // Gabungkan pengaturan lama dengan pengaturan baru.
    const patch: any = {
      ...(old || {}),
      ...b,
      device_id: "sirami-01",
      updated_at: new Date().toISOString()
    };

    // Pastikan batas ON lebih kecil daripada OFF.
    const finalOn =
      b.threshold_on !== undefined
        ? b.threshold_on
        : old?.threshold_on ?? 30;

    const finalOff =
      b.threshold_off !== undefined
        ? b.threshold_off
        : old?.threshold_off ?? 60;

    if (finalOn >= finalOff) {
      return NextResponse.json(
        { error: "Ambang ON harus lebih kecil dari OFF" },
        { status: 400 }
      );
    }

    // ======================================
    // 7. PERPINDAHAN MODE
    // ======================================

    if (b.mode === "AUTO") {
      patch.pump_on = false;
    }

    // ======================================
    // 8. SIMPAN DATA
    // ======================================

    const { error } = await db
      .from("device_state")
      .upsert(patch, {
        onConflict: "device_id"
      });

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Pengaturan berhasil disimpan"
    });

  } catch (error) {
    console.error("API CONTROL ERROR:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server" },
      { status: 500 }
    );
  }
}


import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function db() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

function auth(r: Request) {
  return (
    !!process.env.DEVICE_API_KEY &&
    r.headers.get("x-device-key") === process.env.DEVICE_API_KEY
  );
}

// =====================================
// GET: ESP32 MENGAMBIL PERINTAH WEBSITE
// =====================================

export async function GET(r: Request) {
  if (!auth(r)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const { data, error } = await db()
    .from("device_state")
    .select("*")
    .eq("device_id", "sirami-01")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json(
    data || {
      device_id: "sirami-01",
      mode: "AUTO",
      pump_on: false,
      lamp_on: false,
      threshold_on: 30,
      threshold_off: 60
    }
  );
}

// =====================================
// POST: ESP32 MENGIRIM DATA SENSOR
// HANYA MEMPERBARUI TELEMETRI
// =====================================

export async function POST(r: Request) {
  if (!auth(r)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const b = await r.json();

    const soilAdc = Number(b.soil_adc);
    const moisture = Number(b.moisture_percent);

    if (
      !Number.isFinite(soilAdc) ||
      !Number.isFinite(moisture) ||
      moisture < 0 ||
      moisture > 100
    ) {
      return NextResponse.json(
        { error: "Data sensor tidak valid" },
        { status: 400 }
      );
    }

    // Status relay nyata (opsional). Hanya untuk ditampilkan di dashboard.
    const telemetry: Record<string, unknown> = {
      soil_adc: soilAdc,
      moisture_percent: moisture,
      updated_at: new Date().toISOString()
    };

    if (typeof b.pump_active === "boolean") telemetry.pump_active = b.pump_active;
    if (typeof b.lamp_active === "boolean") telemetry.lamp_active = b.lamp_active;

    // PENTING: gunakan UPDATE, bukan UPSERT.
    // Telemetri tidak boleh menimpa mode atau perintah relay.
    const { data: updated, error } = await db()
      .from("device_state")
      .update(telemetry)
      .eq("device_id", "sirami-01")
      .select("device_id")
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    // Jika baris perangkat belum ada, buat sekali dengan nilai awal.
    // Setelah itu pengiriman sensor hanya menggunakan UPDATE.
    if (!updated) {
      const { error: insertError } = await db()
        .from("device_state")
        .insert({
          device_id: "sirami-01",
          mode: "AUTO",
          pump_on: false,
          lamp_on: false,
          threshold_on: 30,
          threshold_off: 60,
          soil_adc: soilAdc,
          moisture_percent: moisture,
          updated_at: new Date().toISOString()
        });

      if (insertError) {
        return NextResponse.json(
          { error: insertError.message },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      ok: true,
      message: "Data sensor berhasil diterima"
    });

  } catch (error) {
    return NextResponse.json(
      { error: "Request tidak valid" },
      { status: 400 }
    );
  }
}

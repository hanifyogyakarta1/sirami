
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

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

    // Jangan mengubah mode, pump_on, atau lamp_on di sini.
    const { error } = await db()
      .from("device_state")
      .upsert(
        {
          device_id: "sirami-01",
          soil_adc: soilAdc,
          moisture_percent: moisture,
          updated_at: new Date().toISOString()
        },
        {
          onConflict: "device_id"
        }
      );

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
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

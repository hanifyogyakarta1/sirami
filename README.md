# SIRAMI – Smart Garden IoT

Paket awal website Next.js + Supabase dan firmware ESP32 untuk sensor kelembapan tanah, pompa, dan lampu.

## Isi
- Login/registrasi email-password Supabase Auth.
- Dashboard kelembapan, ADC, status pompa/lampu, status perangkat.
- Mode AUTO/MANUAL dan pengaturan ambang.
- API perangkat memakai header `x-device-key`.
- Firmware ESP32 menjalankan AUTO lokal saat internet terputus.

## Setup Supabase
1. Buat project di https://supabase.com.
2. Jalankan `supabase/schema.sql` di SQL Editor.
3. Ambil Project URL, anon key, dan service_role key dari Project Settings → API.
4. Aktifkan Email provider di Authentication.

## Jalankan website
Butuh Node.js 20+. Ekstrak ZIP, buka folder di VS Code, salin `.env.example` menjadi `.env.local`, isi semua variabel. Jalankan `npm install` lalu `npm run dev`. Buka http://localhost:3000, daftar, lalu masuk.

## Deploy Vercel
Push ke GitHub, impor repository di Vercel, lalu masukkan semua variabel dari `.env.local` di Project Settings → Environment Variables. `SUPABASE_SERVICE_ROLE_KEY` hanya boleh ada di server Vercel. Deploy dan catat domain.

## Firmware
Buka `firmware/SIRAMI_ESP32.ino` di Arduino IDE. Install library ArduinoJson melalui Library Manager. Isi SSID/password, domain Vercel di `API_BASE`, dan `DEVICE_API_KEY` sama dengan Vercel. Kalibrasikan `ADC_DRY` dan `ADC_WET` berdasarkan pembacaan sensor aktual. Board: ESP32 Dev Module; Serial Monitor 115200.

## Pin rencana
| Perangkat | Pin |
|---|---|
| Sensor AO | GPIO34 |
| Relay pompa IN1 | GPIO26 |
| Relay lampu IN2 | GPIO27 |

AUTO menyalakan pompa saat kelembapan <= 30% dan mematikannya saat >= 60% (nilai contoh, wajib dituning). Histeresis mempertahankan status di antara kedua ambang. AUTO berjalan lokal; perintah MANUAL dari web diterima saat internet tersedia.

## Keselamatan dan batasan
- Jangan hubungkan pompa/lampu saat uji awal.
- Pastikan modul relay kompatibel dengan sinyal 3,3 V ESP32; verifikasi jenis modul dan wiring aktual.
- Tegangan AO sensor tidak boleh melebihi 3,3 V pada ADC.
- Pompa 12 V memakai catu daya eksternal yang sesuai; jangan mengambil daya pompa dari ESP32.
- Instalasi lampu 220 VAC harus dilakukan teknisi listrik kompeten, dengan enclosure dan proteksi sesuai, serta jauh dari area basah.
- Jangan hubungkan 12 V ke pin ESP32.
- Firmware ini kerangka awal: tambahkan deteksi sensor gagal, watchdog, dan pengujian sistem sebelum penggunaan tanpa pengawasan.

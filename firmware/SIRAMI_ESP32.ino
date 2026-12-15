
/*
  ==========================================
       SIRAMI SMART GARDEN SYSTEM
       ESP32 DEVKIT V1
  ==========================================

  SOIL MOISTURE SENSOR:
  AO  -> GPIO 34
  DO  -> Tidak digunakan
  VCC -> 3.3V
  GND -> GND

  RELAY:
  Pompa -> GPIO 26
  Lampu -> GPIO 27
  Relay -> ACTIVE LOW

  LCD 16x2 I2C:
  SDA -> GPIO 21
  SCL -> GPIO 22

  FITUR:
  1. Mode AUTO dan MANUAL dari website
  2. Sensor dibaca pada kedua mode
  3. Data sensor dikirim ke website
  4. AUTO mengendalikan pompa berdasarkan sensor
  5. Lampu OFF dalam mode AUTO
  6. Pompa dan lampu dikendalikan website dalam MANUAL
  7. LCD mati saat pompa AUTO menyala
  8. LCD hidup kembali 1 detik setelah pompa mati
  9. LCD tetap hidup pada mode MANUAL
 10. AUTO tetap berjalan tanpa internet
 11. Pengaman durasi pompa 30 detik
 12. Relay diinisialisasi dalam kondisi OFF
*/

// ==========================================
// 1. LIBRARY
// ==========================================

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

// ==========================================
// 2. WIFI DAN SERVER
// ==========================================

// Isi dengan kredensial WiFi Anda.
// Jangan membagikan password atau API key.
const char* WIFI_SSID = "ISI_NAMA_WIFI";
const char* WIFI_PASSWORD = "ISI_PASSWORD_WIFI";

const char* API_BASE = "https://sirami.vercel.app";

// Samakan dengan DEVICE_API_KEY di Vercel.
// Gunakan API key acak yang panjang dan kuat.
const char* DEVICE_API_KEY = "ISI_API_KEY_YANG_SAMA_DENGAN_VERCEL";

// ==========================================
// 3. LCD I2C
// ==========================================

#define LCD_ADDRESS 0x27

LiquidCrystal_I2C lcd(LCD_ADDRESS, 16, 2);

bool lcdActive = false;

const unsigned long LCD_DELAY_AFTER_PUMP = 1000;

// ==========================================
// 4. PIN HARDWARE
// ==========================================

#define SOIL_PIN 34

#define RELAY_PUMP 26
#define RELAY_LAMP 27

// Relay ACTIVE LOW
#define RELAY_ON LOW
#define RELAY_OFF HIGH

// ==========================================
// 5. KALIBRASI SENSOR
// ==========================================

// Sesuaikan dengan hasil kalibrasi sensor.
// ADC_DRY = nilai ADC ketika tanah kering.
// ADC_WET = nilai ADC ketika tanah basah.

int ADC_DRY = 3000;
int ADC_WET = 1400;

// Batas kategori tanah
int BATAS_KERING = 30;
int BATAS_BASAH = 60;

// ==========================================
// 6. VARIABEL SISTEM
// ==========================================

String mode = "AUTO";

bool pumpOn = false;
bool lampOn = false;

int soilAdc = 0;
int moisture = 0;

String kondisiTanah = "MEMBACA";

int thresholdOn = 30;
int thresholdOff = 60;

// Pengaman pompa
bool pumpTimeoutLockout = false;

unsigned long lastRead = 0;
unsigned long lastSync = 0;
unsigned long lastDisplay = 0;

unsigned long pumpStarted = 0;
unsigned long pumpStopped = 0;

const unsigned long INTERVAL_SENSOR = 1000;
const unsigned long INTERVAL_SYNC = 5000;
const unsigned long INTERVAL_LCD = 1000;

const unsigned long MAX_PUMP_RUNTIME = 30000;

// ==========================================
// 7. FILTER SENSOR
// ==========================================

int bacaSensorStabil() {

  const int JUMLAH_SAMPLE = 10;
  long total = 0;

  for (int i = 0; i < JUMLAH_SAMPLE; i++) {
    total += analogRead(SOIL_PIN);
    delay(5);
  }

  return total / JUMLAH_SAMPLE;
}

// ==========================================
// 8. HITUNG KELEMBAPAN
// ==========================================

int hitungKelembapan(int adc) {

  if (ADC_DRY == ADC_WET) {
    return 0;
  }

  int nilai = map(
    adc,
    ADC_DRY,
    ADC_WET,
    0,
    100
  );

  return constrain(nilai, 0, 100);
}

// ==========================================
// 9. KATEGORI TANAH
// ==========================================

String bacaKondisiTanah(int nilai) {

  if (nilai < BATAS_KERING) {
    return "KERING";
  }
  else if (nilai < BATAS_BASAH) {
    return "LEMBAB";
  }
  else {
    return "BASAH";
  }
}

// ==========================================
// 10. KONTROL RELAY POMPA
// ==========================================

void setPump(bool on) {

  if (on == pumpOn) {
    return;
  }

  // Ubah output relay
  digitalWrite(
    RELAY_PUMP,
    on ? RELAY_ON : RELAY_OFF
  );

  pumpOn = on;

  if (on) {
    pumpStarted = millis();
  }
  else {
    pumpStopped = millis();
  }

  Serial.print("POMPA: ");
  Serial.println(on ? "ON" : "OFF");
}

// ==========================================
// 11. KONTROL RELAY LAMPU
// ==========================================

void setLamp(bool on) {

  if (on == lampOn) {
    return;
  }

  digitalWrite(
    RELAY_LAMP,
    on ? RELAY_ON : RELAY_OFF
  );

  lampOn = on;

  Serial.print("LAMPU: ");
  Serial.println(on ? "ON" : "OFF");
}

// ==========================================
// 12. KONTROL LCD
// ==========================================

void lcdOff() {

  if (!lcdActive) {
    return;
  }

  lcd.noBacklight();
  lcd.noDisplay();

  lcdActive = false;

  Serial.println("LCD DIMATIKAN");
}

void lcdOn() {

  if (lcdActive) {
    return;
  }

  lcd.init();
  lcd.backlight();
  lcd.display();
  lcd.clear();

  lcdActive = true;

  Serial.println("LCD DINYALAKAN");
}

// ==========================================
// 13. TAMPILAN LCD
// ==========================================

void updateLCD() {

  if (!lcdActive) {
    return;
  }

  lcd.setCursor(0, 0);
  lcd.print("                ");

  lcd.setCursor(0, 0);
  lcd.print("Tanah: ");
  lcd.print(kondisiTanah);

  lcd.setCursor(0, 1);
  lcd.print("                ");

  lcd.setCursor(0, 1);
  lcd.print(mode);
  lcd.print(" P:");
  lcd.print(pumpOn ? "ON" : "OFF");
  lcd.print(" L:");
  lcd.print(lampOn ? "ON" : "OFF");
}

// ==========================================
// 14. KELOLA LCD BERDASARKAN MODE
// ==========================================

void kelolaLCD() {

  // MANUAL: LCD selalu hidup

  if (mode == "MANUAL") {

    if (!lcdActive) {
      lcdOn();
      updateLCD();
      lastDisplay = millis();
    }

    return;
  }

  // AUTO: LCD mati selama pompa menyala

  if (mode == "AUTO" && pumpOn) {
    lcdOff();
    return;
  }

  // AUTO: LCD hidup kembali 1 detik
  // setelah pompa berhenti.

  if (mode == "AUTO" && !pumpOn && !lcdActive) {

    if (
      millis() - pumpStopped >= LCD_DELAY_AFTER_PUMP
    ) {

      lcdOn();
      updateLCD();

      lastDisplay = millis();
    }
  }
}

// ==========================================
// 15. KOMUNIKASI API
// ==========================================

bool api(
  String path,
  String& out,
  String payload = ""
) {

  if (WiFi.status() != WL_CONNECTED) {
    return false;
  }

  WiFiClientSecure client;

  // Untuk pengujian awal.
  // Untuk penggunaan permanen, sebaiknya
  // gunakan verifikasi sertifikat CA server.
  client.setInsecure();

  HTTPClient http;

  http.setTimeout(5000);

  String url = String(API_BASE) + path;

  if (!http.begin(client, url)) {
    Serial.println("Gagal membuka koneksi API");
    return false;
  }

  http.addHeader(
    "x-device-key",
    DEVICE_API_KEY
  );

  if (payload.length() > 0) {

    http.addHeader(
      "Content-Type",
      "application/json"
    );
  }

  int code;

  if (payload.length() > 0) {
    code = http.POST(payload);
  }
  else {
    code = http.GET();
  }

  out = code > 0 ? http.getString() : "";

  http.end();

  Serial.print("API HTTP: ");
  Serial.println(code);

  if (code < 200 || code >= 300) {
    Serial.print("Detail respons API: ");
    Serial.println(out);
  }

  return code >= 200 && code < 300;
}

// ==========================================
// 16. AMBIL PENGATURAN WEBSITE
// ==========================================

void syncCloud() {

  String out;

  if (!api("/api/device", out)) {

    Serial.println(
      "Gagal mengambil pengaturan website"
    );

    return;
  }

  StaticJsonDocument<768> doc;

  DeserializationError error = deserializeJson(
    doc,
    out
  );

  if (error) {

    Serial.println("JSON tidak valid");
    Serial.print("Respons API: ");
    Serial.println(out);

    return;
  }

  Serial.println("===== PERINTAH DARI API =====");
  Serial.print("Respons GET: ");
  Serial.println(out);

  const char* modeValue = doc["mode"] | "AUTO";

  String modeBaru = String(modeValue);

  if (
    modeBaru != "AUTO" &&
    modeBaru != "MANUAL"
  ) {

    Serial.println("Mode website tidak valid");

    return;
  }

  // ======================================
  // VALIDASI AMBANG KELEMBAPAN
  // ======================================

  int batasOnBaru = doc["threshold_on"] | 30;
  int batasOffBaru = doc["threshold_off"] | 60;

  if (
    batasOnBaru >= 0 &&
    batasOffBaru <= 100 &&
    batasOnBaru < batasOffBaru
  ) {

    thresholdOn = batasOnBaru;
    thresholdOff = batasOffBaru;

  }
  else {

    thresholdOn = 30;
    thresholdOff = 60;

    Serial.println(
      "Peringatan: batas kelembapan tidak valid"
    );
  }

  // ======================================
  // PERPINDAHAN MODE
  // ======================================

  bool modeBerubah = (modeBaru != mode);

  if (modeBerubah) {

    Serial.print("PERUBAHAN MODE: ");
    Serial.print(mode);
    Serial.print(" -> ");
    Serial.println(modeBaru);

    mode = modeBaru;

    if (mode == "AUTO") {

      // Saat masuk AUTO, pompa dan lampu
      // dimatikan terlebih dahulu.
      // Setelah itu pompa dikendalikan sensor.

      setPump(false);
      setLamp(false);

      pumpTimeoutLockout = false;
    }
  }

  Serial.print("Mode diterima: ");
  Serial.println(mode);
  Serial.print("pump_on dari API: ");
  Serial.println(doc["pump_on"] | false);
  Serial.print("lamp_on dari API: ");
  Serial.println(doc["lamp_on"] | false);

  // ======================================
  // MODE MANUAL
  // ======================================

  if (mode == "MANUAL") {

    bool perintahPompa = doc["pump_on"] | false;
    bool perintahLampu = doc["lamp_on"] | false;

    setPump(perintahPompa);
    setLamp(perintahLampu);
  }

  // ======================================
  // MODE AUTO
  // ======================================

  else if (mode == "AUTO") {

    // Lampu selalu OFF dalam mode AUTO.
    setLamp(false);

    // Pompa dikendalikan oleh sensor
    // di bagian loop utama.
  }

  Serial.print("MODE WEBSITE: ");
  Serial.println(mode);

  Serial.print("AMBANG POMPA ON: ");
  Serial.println(thresholdOn);

  Serial.print("AMBANG POMPA OFF: ");
  Serial.println(thresholdOff);
}

// ==========================================
// 17. KIRIM DATA SENSOR KE WEBSITE
// ==========================================

void sendData() {

  StaticJsonDocument<192> doc;

  // Hanya mengirim data sensor.
  // Tidak mengirim status relay.

  doc["soil_adc"] = soilAdc;
  doc["moisture_percent"] = moisture;

  String payload;

  serializeJson(doc, payload);

  String out;

  bool berhasil = api(
    "/api/device",
    out,
    payload
  );

  if (berhasil) {

    Serial.println("Data sensor terkirim");
  }
  else {

    Serial.println("Pengiriman data gagal");
  }
}

// ==========================================
// 18. KONTROL POMPA OTOMATIS
// ==========================================

void kontrolPompaOtomatis() {

  if (mode != "AUTO") {
    return;
  }

  // ======================================
  // PENGAMAN DURASI POMPA
  // ======================================

  if (
    pumpOn &&
    millis() - pumpStarted >= MAX_PUMP_RUNTIME
  ) {

    setPump(false);

    pumpTimeoutLockout = true;

    Serial.println(
      "PENGAMAN: POMPA BERHENTI SETELAH 30 DETIK"
    );

    Serial.println(
      "Pompa menunggu tanah mencapai ambang OFF"
    );
  }

  // ======================================
  // BUKA PENGAMAN
  // ======================================

  // Setelah pompa timeout, sistem menunggu
  // kelembapan mencapai batas OFF.

  if (
    pumpTimeoutLockout &&
    moisture >= thresholdOff
  ) {

    pumpTimeoutLockout = false;

    Serial.println(
      "PENGAMAN POMPA DIBUKA KEMBALI"
    );
  }

  // ======================================
  // KENDALI BERDASARKAN KELEMBAPAN
  // ======================================

  if (pumpTimeoutLockout) {
    return;
  }

  // Tanah kering: pompa ON

  if (moisture <= thresholdOn) {

    setPump(true);
  }

  // Tanah cukup basah: pompa OFF

  else if (moisture >= thresholdOff) {

    setPump(false);
  }

  // Jika kelembapan berada di antara
  // batas ON dan OFF, status pompa dipertahankan.
}

// ==========================================
// 19. SETUP
// ==========================================

void setup() {

  Serial.begin(115200);

  // ======================================
  // INISIALISASI RELAY
  // ======================================

  // Atur level OFF sebelum mengubah pin
  // menjadi OUTPUT untuk mengurangi risiko
  // relay aktif sesaat.

  pinMode(RELAY_PUMP, OUTPUT);
  pinMode(RELAY_LAMP, OUTPUT);

  digitalWrite(RELAY_PUMP, RELAY_OFF);
  digitalWrite(RELAY_LAMP, RELAY_OFF);

  pumpOn = false;
  lampOn = false;

  pumpStopped = millis();

  Serial.println("==============================");
  Serial.println("SIRAMI SMART GARDEN SYSTEM");
  Serial.println("RELAY POMPA: OFF");
  Serial.println("RELAY LAMPU: OFF");
  Serial.println("==============================");

  // ======================================
  // SENSOR
  // ======================================

  pinMode(SOIL_PIN, INPUT);

  analogReadResolution(12);

  analogSetPinAttenuation(
    SOIL_PIN,
    ADC_11db
  );

  // ======================================
  // LCD
  // ======================================

  Wire.begin(21, 22);

  lcd.init();
  lcd.backlight();

  lcdActive = true;

  lcd.clear();

  lcd.setCursor(3, 0);
  lcd.print("SIRAMI");

  lcd.setCursor(1, 1);
  lcd.print("Smart Garden");

  delay(2000);

  lcd.clear();

  lcd.setCursor(0, 0);
  lcd.print("Menghubungkan");

  lcd.setCursor(0, 1);
  lcd.print("WiFi...");

  // ======================================
  // WIFI
  // ======================================

  WiFi.mode(WIFI_STA);

  WiFi.begin(
    WIFI_SSID,
    WIFI_PASSWORD
  );

  Serial.println("Menghubungkan ke WiFi...");
}

// ==========================================
// 20. LOOP UTAMA
// ==========================================

void loop() {

  // ======================================
  // A. BACA SENSOR SETIAP 1 DETIK
  // ======================================

  if (
    millis() - lastRead >= INTERVAL_SENSOR
  ) {

    lastRead = millis();

    soilAdc = bacaSensorStabil();

    moisture = hitungKelembapan(soilAdc);

    kondisiTanah = bacaKondisiTanah(moisture);

    // ==================================
    // B. KONTROL POMPA OTOMATIS
    // ==================================

    kontrolPompaOtomatis();

    // ==================================
    // C. SERIAL MONITOR
    // ==================================

    Serial.println("------------------------------");

    Serial.print("ADC: ");
    Serial.println(soilAdc);

    Serial.print("Kelembapan: ");
    Serial.print(moisture);
    Serial.println("%");

    Serial.print("Kondisi: ");
    Serial.println(kondisiTanah);

    Serial.print("Pompa: ");
    Serial.println(pumpOn ? "ON" : "OFF");

    Serial.print("Lampu: ");
    Serial.println(lampOn ? "ON" : "OFF");

    Serial.print("Mode: ");
    Serial.println(mode);

    Serial.print("Pengaman pompa: ");
    Serial.println(
      pumpTimeoutLockout ? "AKTIF" : "NONAKTIF"
    );
  }

  // ======================================
  // D. KELOLA LCD
  // ======================================

  kelolaLCD();

  if (
    lcdActive &&
    millis() - lastDisplay >= INTERVAL_LCD
  ) {

    lastDisplay = millis();

    updateLCD();
  }

  // ======================================
  // E. WIFI RECONNECT
  // ======================================

  if (WiFi.status() != WL_CONNECTED) {

    static unsigned long retry = 0;

    if (millis() - retry >= 10000) {

      retry = millis();

      WiFi.reconnect();

      Serial.println(
        "Mencoba menyambungkan WiFi..."
      );
    }
  }

  // ======================================
  // F. SINKRONISASI WEBSITE
  // ======================================

  else if (
    millis() - lastSync >= INTERVAL_SYNC
  ) {

    lastSync = millis();

    syncCloud();

    sendData();
  }
}

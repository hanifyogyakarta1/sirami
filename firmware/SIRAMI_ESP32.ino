/* SIRAMI ESP32 DevKit V1. Sensor AO GPIO34, relay pompa GPIO26, lampu GPIO27. Relay active LOW. AUTO berjalan lokal. Kalibrasikan ADC_DRY dan ADC_WET. */
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
const char* WIFI_SSID="NAMA_WIFI"; const char* WIFI_PASSWORD="PASSWORD_WIFI";
const char* API_BASE="https://DOMAIN-VERCEL-ANDA.vercel.app"; const char* DEVICE_API_KEY="ganti_dengan_kunci_panjang_acak";
#define SOIL_PIN 34
#define RELAY_PUMP 26
#define RELAY_LAMP 27
#define RELAY_ON LOW
#define RELAY_OFF HIGH
int ADC_DRY=3000,ADC_WET=1400; // Ganti berdasarkan hasil kalibrasi
String mode="AUTO";bool pumpOn=false,lampOn=false;int thresholdOn=30,thresholdOff=60,soilAdc=0,moisture=0;unsigned long lastRead=0,lastSync=0,pumpStarted=0;const unsigned long MAX_PUMP_RUNTIME=30000;
void setPump(bool on){if(on&&!pumpOn)pumpStarted=millis();pumpOn=on;digitalWrite(RELAY_PUMP,on?RELAY_ON:RELAY_OFF);}void setLamp(bool on){lampOn=on;digitalWrite(RELAY_LAMP,on?RELAY_ON:RELAY_OFF);}
bool api(String path,String&out,String payload=""){if(WiFi.status()!=WL_CONNECTED)return false;HTTPClient h;h.begin(String(API_BASE)+path);h.addHeader("x-device-key",DEVICE_API_KEY);if(payload.length())h.addHeader("Content-Type","application/json");int c=payload.length()?h.POST(payload):h.GET();out=c>0?h.getString():"";h.end();return c>=200&&c<300;}
void syncCloud(){String out;if(!api("/api/device",out))return;StaticJsonDocument<768>d;if(deserializeJson(d,out))return;mode=String((const char*)(d["mode"]|"AUTO"));thresholdOn=d["threshold_on"]|30;thresholdOff=d["threshold_off"]|60;if(mode=="MANUAL"){setPump(d["pump_on"]|false);setLamp(d["lamp_on"]|false);}}
void sendData(){StaticJsonDocument<256>d;d["soil_adc"]=soilAdc;d["moisture_percent"]=moisture;d["pump_on"]=pumpOn;d["lamp_on"]=lampOn;String p;serializeJson(d,p);String out;api("/api/device",out,p);}
void setup(){Serial.begin(115200);digitalWrite(RELAY_PUMP,RELAY_OFF);digitalWrite(RELAY_LAMP,RELAY_OFF);pinMode(RELAY_PUMP,OUTPUT);pinMode(RELAY_LAMP,OUTPUT);pinMode(SOIL_PIN,INPUT);analogReadResolution(12);analogSetPinAttenuation(SOIL_PIN,ADC_11db);WiFi.begin(WIFI_SSID,WIFI_PASSWORD);}
void loop(){if(millis()-lastRead>=1000){lastRead=millis();soilAdc=analogRead(SOIL_PIN);moisture=constrain(map(soilAdc,ADC_DRY,ADC_WET,0,100),0,100);if(mode=="AUTO"){if(moisture<=thresholdOn)setPump(true);else if(moisture>=thresholdOff)setPump(false);if(pumpOn&&millis()-pumpStarted>=MAX_PUMP_RUNTIME)setPump(false);}Serial.printf("ADC=%d moisture=%d%% pump=%d lamp=%d mode=%s\\n",soilAdc,moisture,pumpOn,lampOn,mode.c_str());}if(WiFi.status()!=WL_CONNECTED){static unsigned long retry=0;if(millis()-retry>10000){retry=millis();WiFi.reconnect();}}else if(millis()-lastSync>=5000){lastSync=millis();syncCloud();sendData();}}

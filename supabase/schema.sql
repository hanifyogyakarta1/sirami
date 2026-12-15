-- SIRAMI: jalankan seluruh file ini di Supabase > SQL Editor (aman dijalankan berulang).

create table if not exists public.device_state(
  device_id text primary key default 'sirami-01',
  mode text not null default 'AUTO' check(mode in ('AUTO','MANUAL')),
  soil_adc integer,
  moisture_percent numeric,
  pump_on boolean not null default false,
  lamp_on boolean not null default false,
  threshold_on integer not null default 30 check(threshold_on between 0 and 100),
  threshold_off integer not null default 60 check(threshold_off between 0 and 100),
  updated_at timestamptz default now()
);

-- Status relay yang BENAR-BENAR menyala (dilaporkan ESP32).
-- pump_on / lamp_on = perintah dari website, pump_active / lamp_active = kondisi nyata.
alter table public.device_state add column if not exists pump_active boolean;
alter table public.device_state add column if not exists lamp_active boolean;

alter table public.device_state enable row level security;
drop policy if exists "Authenticated users can read device state" on public.device_state;
create policy "Authenticated users can read device state"
  on public.device_state for select to authenticated using(true);

insert into public.device_state(device_id) values('sirami-01') on conflict(device_id) do nothing;

-- Penulisan dilakukan API server memakai service_role. Jangan bagikan service_role key.
grant usage on schema public to authenticated, service_role;
grant select on table public.device_state to authenticated;
grant all privileges on table public.device_state to service_role;

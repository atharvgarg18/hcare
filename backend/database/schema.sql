-- Real-Time Healthcare Resource Coordination Platform schema
-- Run in Supabase SQL editor.

create extension if not exists "pgcrypto";

create type user_role as enum ('ADMIN', 'HOSPITAL');
create type request_type as enum ('ICU_BED', 'NORMAL_BED', 'VENTILATOR', 'AMBULANCE', 'EMERGENCY_DOCTOR');
create type request_priority as enum ('HIGH', 'MEDIUM', 'LOW');
create type request_status as enum (
  'NEW',
  'PENDING_HOSPITAL_DECISION',
  'APPROVED',
  'UNFULFILLED',
  'CANCELLED'
);
create type allocation_status as enum ('PENDING', 'APPROVED', 'AUTO_APPROVED', 'REJECTED');
create type ambulance_status as enum ('AVAILABLE', 'DISPATCHED', 'OFFLINE');

create table if not exists hospitals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null,
  address text not null,
  latitude double precision not null,
  longitude double precision not null,
  is_active boolean not null default false,
  reliability_score double precision not null default 0.50,
  current_load double precision not null default 0.50,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists app_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  role user_role not null,
  hospital_id uuid references hospitals(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists hospital_resources (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  resource_type request_type not null,
  total_count int not null default 0,
  available_count int not null default 0,
  reserved_count int not null default 0,
  is_blocked boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (hospital_id, resource_type)
);

create table if not exists doctors (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  full_name text not null,
  specialization text not null,
  shift_start timestamptz,
  shift_end timestamptz,
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists ambulance_providers (
  id uuid primary key default gen_random_uuid(),
  provider_name text not null,
  contact_phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists ambulances (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid references hospitals(id) on delete set null,
  provider_id uuid references ambulance_providers(id) on delete set null,
  vehicle_number text not null,
  driver_name text,
  driver_phone text,
  current_latitude double precision,
  current_longitude double precision,
  status ambulance_status not null default 'AVAILABLE',
  eta_minutes int,
  updated_at timestamptz not null default now(),
  check (hospital_id is not null or provider_id is not null)
);

create table if not exists otp_verifications (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  otp_code text not null,
  session_token text not null,
  expires_at timestamptz not null,
  is_verified boolean not null default false,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists emergency_requests (
  id uuid primary key default gen_random_uuid(),
  patient_name text not null,
  patient_phone text not null,
  request_type request_type not null,
  priority_level request_priority not null default 'MEDIUM',
  symptoms text,
  patient_latitude double precision not null,
  patient_longitude double precision not null,
  status request_status not null default 'NEW',
  assigned_hospital_id uuid references hospitals(id) on delete set null,
  active_allocation_id uuid,
  rejection_deadline_at timestamptz,
  approved_at timestamptz,
  allocation_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists request_allocations (
  id uuid primary key default gen_random_uuid(),
  emergency_request_id uuid not null references emergency_requests(id) on delete cascade,
  hospital_id uuid not null references hospitals(id) on delete cascade,
  rank int not null,
  score double precision not null,
  distance_meters int not null,
  status allocation_status not null default 'PENDING',
  rejection_reason text,
  created_at timestamptz not null default now()
);

alter table emergency_requests
  add constraint emergency_requests_active_allocation_fk
  foreign key (active_allocation_id) references request_allocations(id) on delete set null;

create table if not exists request_events (
  id uuid primary key default gen_random_uuid(),
  emergency_request_id uuid not null references emergency_requests(id) on delete cascade,
  event_type text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_emergency_requests_status_created_at on emergency_requests(status, created_at desc);
create index if not exists idx_hospital_resources_hospital_id on hospital_resources(hospital_id);
create index if not exists idx_request_allocations_request_id on request_allocations(emergency_request_id);
create index if not exists idx_otp_phone_token on otp_verifications(phone, session_token);

create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_hospitals_updated_at on hospitals;
create trigger trg_hospitals_updated_at
before update on hospitals
for each row execute function set_updated_at();

drop trigger if exists trg_hospital_resources_updated_at on hospital_resources;
create trigger trg_hospital_resources_updated_at
before update on hospital_resources
for each row execute function set_updated_at();

drop trigger if exists trg_emergency_requests_updated_at on emergency_requests;
create trigger trg_emergency_requests_updated_at
before update on emergency_requests
for each row execute function set_updated_at();

-- Minimal seed users for development.
-- Replace plaintext password hashes with bcrypt hashes before production use.
insert into app_users (email, password_hash, role)
values ('admin@cityhealth.local', 'Admin@12345', 'ADMIN')
on conflict (email) do nothing;

-- Hospital dashboard extension migration
-- Run after schema.sql in Supabase SQL editor.

do $$ begin
  create type admission_status as enum ('ADMITTED', 'DISCHARGED');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type gender_type as enum ('MALE', 'FEMALE', 'OTHER');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type staff_type as enum ('DOCTOR', 'NURSE', 'OTHER');
exception
  when duplicate_object then null;
end $$;

create table if not exists hospital_patients (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  full_name text not null,
  age int not null,
  gender gender_type not null,
  condition_summary text not null,
  bed_type request_type,
  bed_number text,
  doctor_assigned text,
  admission_status admission_status not null default 'ADMITTED',
  admitted_at timestamptz not null default now(),
  discharged_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists hospital_nurses (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  full_name text not null,
  ward text not null,
  shift_start timestamptz,
  shift_end timestamptz,
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists staff_schedules (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  staff_type staff_type not null,
  staff_name text not null,
  shift_start timestamptz not null,
  shift_end timestamptz not null,
  is_on_duty boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists medical_equipment (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  equipment_name text not null,
  total_count int not null default 0,
  available_count int not null default 0,
  maintenance_count int not null default 0,
  updated_at timestamptz not null default now(),
  unique (hospital_id, equipment_name)
);

create index if not exists idx_hospital_patients_hospital on hospital_patients(hospital_id);
create index if not exists idx_hospital_nurses_hospital on hospital_nurses(hospital_id);
create index if not exists idx_staff_schedules_hospital on staff_schedules(hospital_id);
create index if not exists idx_medical_equipment_hospital on medical_equipment(hospital_id);

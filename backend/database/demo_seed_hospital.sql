-- Demo seed for hospital dashboard end-to-end testing
-- Run after schema.sql and hospital_dashboard_migration.sql

with upsert_hospital as (
  insert into hospitals (name, city, address, latitude, longitude, is_active, reliability_score, current_load)
  values (
    'Metro Lifeline Hospital',
    'Ahmedabad',
    'Ring Road, Ahmedabad',
    23.0300,
    72.5800,
    true,
    0.88,
    0.52
  )
  on conflict do nothing
  returning id
), selected_hospital as (
  select id from upsert_hospital
  union all
  select id from hospitals where name = 'Metro Lifeline Hospital' limit 1
)
insert into app_users (email, password_hash, role, hospital_id)
select 'hospital.demo@cityhealth.local', 'Hospital@12345', 'HOSPITAL', id
from selected_hospital
on conflict (email) do update set hospital_id = excluded.hospital_id;

with selected_hospital as (
  select id from hospitals where name = 'Metro Lifeline Hospital' limit 1
)
insert into hospital_resources (hospital_id, resource_type, total_count, available_count, reserved_count, is_blocked)
select id, 'ICU_BED', 30, 8, 2, false from selected_hospital
union all
select id, 'NORMAL_BED', 120, 34, 5, false from selected_hospital
union all
select id, 'VENTILATOR', 25, 9, 1, false from selected_hospital
union all
select id, 'AMBULANCE', 12, 6, 0, false from selected_hospital
union all
select id, 'EMERGENCY_DOCTOR', 18, 7, 0, false from selected_hospital
on conflict (hospital_id, resource_type) do update set
  total_count = excluded.total_count,
  available_count = excluded.available_count,
  reserved_count = excluded.reserved_count,
  is_blocked = excluded.is_blocked;

with selected_hospital as (
  select id from hospitals where name = 'Metro Lifeline Hospital' limit 1
)
insert into doctors (hospital_id, full_name, specialization, is_available)
select id, 'Dr. Arya Mehta', 'Emergency Medicine', true from selected_hospital
union all
select id, 'Dr. Kunal Sharma', 'Cardiology', true from selected_hospital
union all
select id, 'Dr. Nisha Rao', 'Critical Care', false from selected_hospital;

with selected_hospital as (
  select id from hospitals where name = 'Metro Lifeline Hospital' limit 1
)
insert into hospital_nurses (hospital_id, full_name, ward, is_available)
select id, 'Priya Nair', 'ICU', true from selected_hospital
union all
select id, 'Arun Das', 'General Ward', true from selected_hospital
union all
select id, 'Maya Joshi', 'Emergency', false from selected_hospital;

with selected_hospital as (
  select id from hospitals where name = 'Metro Lifeline Hospital' limit 1
)
insert into hospital_patients (hospital_id, full_name, age, gender, condition_summary, bed_type, bed_number, doctor_assigned, admission_status)
select id, 'Rohan Patel', 42, 'MALE', 'Severe respiratory distress', 'ICU_BED', 'ICU-12', 'Dr. Nisha Rao', 'ADMITTED' from selected_hospital
union all
select id, 'Asha Desai', 29, 'FEMALE', 'Post-op monitoring', 'NORMAL_BED', 'G-33', 'Dr. Kunal Sharma', 'ADMITTED' from selected_hospital;

with selected_hospital as (
  select id from hospitals where name = 'Metro Lifeline Hospital' limit 1
)
insert into medical_equipment (hospital_id, equipment_name, total_count, available_count, maintenance_count)
select id, 'Portable X-Ray', 6, 2, 1 from selected_hospital
union all
select id, 'ECG Machine', 10, 5, 0 from selected_hospital
union all
select id, 'Dialysis Unit', 4, 1, 1 from selected_hospital
on conflict (hospital_id, equipment_name) do update set
  total_count = excluded.total_count,
  available_count = excluded.available_count,
  maintenance_count = excluded.maintenance_count;

with selected_hospital as (
  select id from hospitals where name = 'Metro Lifeline Hospital' limit 1
)
insert into ambulances (hospital_id, vehicle_number, driver_name, driver_phone, status, eta_minutes, current_latitude, current_longitude)
select id, 'GJ01-HM-1001', 'Vikram Solanki', '9998887771', 'AVAILABLE', 0, 23.0330, 72.5791 from selected_hospital
union all
select id, 'GJ01-HM-1002', 'Ritesh Iyer', '9998887772', 'DISPATCHED', 6, 23.0202, 72.5610 from selected_hospital
union all
select id, 'GJ01-HM-1003', 'Devansh Rao', '9998887773', 'AVAILABLE', 2, 23.0450, 72.5920 from selected_hospital;

import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const failIf = (condition, message) => {
  if (condition) throw new Error(message);
};

const upsertHospital = async () => {
  const name = "Metro Lifeline Hospital";
  const { data: existing, error: existingError } = await supabase
    .from("hospitals")
    .select("id")
    .eq("name", name)
    .maybeSingle();

  if (existingError) throw existingError;
  if (existing?.id) return existing.id;

  const { data, error } = await supabase
    .from("hospitals")
    .insert({
      name,
      city: "Ahmedabad",
      address: "Ring Road, Ahmedabad",
      latitude: 23.03,
      longitude: 72.58,
      is_active: true,
      reliability_score: 0.88,
      current_load: 0.52
    })
    .select("id")
    .single();

  if (error) throw error;
  return data.id;
};

const upsertHospitalUser = async (hospitalId) => {
  const email = "hospital.demo@cityhealth.local";
  const { data: existing, error: existingError } = await supabase
    .from("app_users")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  if (existingError) throw existingError;

  if (existing?.id) {
    const { error: updateError } = await supabase
      .from("app_users")
      .update({ hospital_id: hospitalId, role: "HOSPITAL", password_hash: "Hospital@12345" })
      .eq("id", existing.id);
    if (updateError) throw updateError;
    return;
  }

  const { error } = await supabase.from("app_users").insert({
    email,
    password_hash: "Hospital@12345",
    role: "HOSPITAL",
    hospital_id: hospitalId
  });

  if (error) throw error;
};

const upsertResource = async (hospitalId, resourceType, total, available, reserved = 0, blocked = false) => {
  const { error } = await supabase.from("hospital_resources").upsert(
    {
      hospital_id: hospitalId,
      resource_type: resourceType,
      total_count: total,
      available_count: available,
      reserved_count: reserved,
      is_blocked: blocked
    },
    { onConflict: "hospital_id,resource_type" }
  );

  if (error) throw error;
};

const seedDoctors = async (hospitalId) => {
  const doctorRows = [
    { full_name: "Dr. Arya Mehta", specialization: "Emergency Medicine", is_available: true },
    { full_name: "Dr. Kunal Sharma", specialization: "Cardiology", is_available: true },
    { full_name: "Dr. Nisha Rao", specialization: "Critical Care", is_available: false }
  ];

  for (const row of doctorRows) {
    const { data: existing, error: checkError } = await supabase
      .from("doctors")
      .select("id")
      .eq("hospital_id", hospitalId)
      .eq("full_name", row.full_name)
      .maybeSingle();
    if (checkError) throw checkError;

    if (existing?.id) continue;

    const { error } = await supabase.from("doctors").insert({ hospital_id: hospitalId, ...row });
    if (error) throw error;
  }
};

const seedNurses = async (hospitalId) => {
  const nurseRows = [
    { full_name: "Priya Nair", ward: "ICU", is_available: true },
    { full_name: "Arun Das", ward: "General Ward", is_available: true },
    { full_name: "Maya Joshi", ward: "Emergency", is_available: false }
  ];

  for (const row of nurseRows) {
    const { data: existing, error: checkError } = await supabase
      .from("hospital_nurses")
      .select("id")
      .eq("hospital_id", hospitalId)
      .eq("full_name", row.full_name)
      .maybeSingle();
    if (checkError) throw checkError;

    if (existing?.id) continue;

    const { error } = await supabase.from("hospital_nurses").insert({ hospital_id: hospitalId, ...row });
    if (error) throw error;
  }
};

const seedPatients = async (hospitalId) => {
  const patientRows = [
    {
      full_name: "Rohan Patel",
      age: 42,
      gender: "MALE",
      condition_summary: "Severe respiratory distress",
      bed_type: "ICU_BED",
      bed_number: "ICU-12",
      doctor_assigned: "Dr. Nisha Rao",
      admission_status: "ADMITTED"
    },
    {
      full_name: "Asha Desai",
      age: 29,
      gender: "FEMALE",
      condition_summary: "Post-op monitoring",
      bed_type: "NORMAL_BED",
      bed_number: "G-33",
      doctor_assigned: "Dr. Kunal Sharma",
      admission_status: "ADMITTED"
    }
  ];

  for (const row of patientRows) {
    const { data: existing, error: checkError } = await supabase
      .from("hospital_patients")
      .select("id")
      .eq("hospital_id", hospitalId)
      .eq("full_name", row.full_name)
      .maybeSingle();
    if (checkError) throw checkError;

    if (existing?.id) continue;

    const { error } = await supabase.from("hospital_patients").insert({ hospital_id: hospitalId, ...row });
    if (error) throw error;
  }
};

const upsertEquipment = async (hospitalId, name, total, available, maintenance) => {
  const { error } = await supabase.from("medical_equipment").upsert(
    {
      hospital_id: hospitalId,
      equipment_name: name,
      total_count: total,
      available_count: available,
      maintenance_count: maintenance
    },
    { onConflict: "hospital_id,equipment_name" }
  );
  if (error) throw error;
};

const seedAmbulances = async (hospitalId) => {
  const rows = [
    {
      vehicle_number: "GJ01-HM-1001",
      driver_name: "Vikram Solanki",
      driver_phone: "9998887771",
      status: "AVAILABLE",
      eta_minutes: 0,
      current_latitude: 23.033,
      current_longitude: 72.5791
    },
    {
      vehicle_number: "GJ01-HM-1002",
      driver_name: "Ritesh Iyer",
      driver_phone: "9998887772",
      status: "DISPATCHED",
      eta_minutes: 6,
      current_latitude: 23.0202,
      current_longitude: 72.561
    },
    {
      vehicle_number: "GJ01-HM-1003",
      driver_name: "Devansh Rao",
      driver_phone: "9998887773",
      status: "AVAILABLE",
      eta_minutes: 2,
      current_latitude: 23.045,
      current_longitude: 72.592
    }
  ];

  for (const row of rows) {
    const { data: existing, error: checkError } = await supabase
      .from("ambulances")
      .select("id")
      .eq("hospital_id", hospitalId)
      .eq("vehicle_number", row.vehicle_number)
      .maybeSingle();

    if (checkError) throw checkError;

    if (existing?.id) {
      const { error: updateError } = await supabase.from("ambulances").update(row).eq("id", existing.id);
      if (updateError) throw updateError;
      continue;
    }

    const { error } = await supabase.from("ambulances").insert({ hospital_id: hospitalId, ...row });
    if (error) throw error;
  }
};

const seed = async () => {
  failIf(!process.env.SUPABASE_URL, "SUPABASE_URL is missing");
  failIf(!process.env.SUPABASE_SERVICE_ROLE_KEY, "SUPABASE_SERVICE_ROLE_KEY is missing");

  const hospitalId = await upsertHospital();
  await upsertHospitalUser(hospitalId);

  await upsertResource(hospitalId, "ICU_BED", 30, 8, 2, false);
  await upsertResource(hospitalId, "NORMAL_BED", 120, 34, 5, false);
  await upsertResource(hospitalId, "VENTILATOR", 25, 9, 1, false);
  await upsertResource(hospitalId, "AMBULANCE", 12, 6, 0, false);
  await upsertResource(hospitalId, "EMERGENCY_DOCTOR", 18, 7, 0, false);

  await seedDoctors(hospitalId);
  await seedNurses(hospitalId);
  await seedPatients(hospitalId);

  await upsertEquipment(hospitalId, "Portable X-Ray", 6, 2, 1);
  await upsertEquipment(hospitalId, "ECG Machine", 10, 5, 0);
  await upsertEquipment(hospitalId, "Dialysis Unit", 4, 1, 1);

  await seedAmbulances(hospitalId);

  console.log("Demo hospital seed complete.");
};

seed().catch((error) => {
  console.error("Seed failed:", error.message || error);
  process.exit(1);
});

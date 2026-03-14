import { useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import { io } from "socket.io-client";
import {
  assignPatientBed,
  createAmbulance,
  createDoctor,
  createNurse,
  createPatient,
  createSchedule,
  decideRequest,
  deleteDoctor,
  dischargePatient,
  fetchAmbulances,
  fetchEquipment,
  fetchHospitalQueue,
  fetchOverview,
  fetchPatients,
  fetchResources,
  fetchStaff,
  loginHospital,
  setNurseAvailability,
  setDoctorAvailability,
  updateAmbulance,
  updateDoctor,
  upsertEquipment,
  upsertResource
} from "./api";

const socketUrl = import.meta.env.VITE_SOCKET_URL || "http://localhost:4000";
const defaultToken = import.meta.env.VITE_HOSPITAL_TOKEN || "";
const defaultHospitalId = import.meta.env.VITE_HOSPITAL_ID || "";
const LOCAL_AUTH_KEY = "hospital_dashboard_auth";

const tabList = [
  { key: "overview", label: "Command" },
  { key: "resources", label: "Resources" },
  { key: "patients", label: "Patients" },
  { key: "staff", label: "Doctors and Staff" },
  { key: "emergency", label: "Emergency Desk" },
  { key: "ambulances", label: "Ambulance Ops" },
  { key: "equipment", label: "Equipment" },
  { key: "events", label: "Live Events" }
];

const resourceTypes = ["ICU_BED", "NORMAL_BED", "VENTILATOR", "AMBULANCE", "EMERGENCY_DOCTOR"];

const toTimerLabel = (deadline) => {
  if (!deadline) return "--";
  const sec = Math.max(0, Math.floor((new Date(deadline).getTime() - Date.now()) / 1000));
  return `${sec}s`;
};

const toInputDate = (isoText) => {
  if (!isoText) return "";
  const date = new Date(isoText);
  if (Number.isNaN(date.getTime())) return "";
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
};

export default function App() {
  const [tab, setTab] = useState("overview");
  const [token, setToken] = useState(() => {
    const saved = localStorage.getItem(LOCAL_AUTH_KEY);
    if (saved) return JSON.parse(saved).token;
    return defaultToken;
  });
  const [hospitalId, setHospitalId] = useState(() => {
    const saved = localStorage.getItem(LOCAL_AUTH_KEY);
    if (saved) return JSON.parse(saved).hospitalId;
    return defaultHospitalId;
  });
  const [userEmail, setUserEmail] = useState(() => {
    const saved = localStorage.getItem(LOCAL_AUTH_KEY);
    if (saved) return JSON.parse(saved).email || "";
    return "";
  });
  const [loginForm, setLoginForm] = useState({ email: "hospital.demo@cityhealth.local", password: "Hospital@12345" });
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [overview, setOverview] = useState(null);
  const [resources, setResources] = useState([]);
  const [patients, setPatients] = useState([]);
  const [staff, setStaff] = useState({ doctors: [], nurses: [], schedules: [] });
  const [doctorQuery, setDoctorQuery] = useState("");
  const [editingDoctor, setEditingDoctor] = useState(null);
  const [queue, setQueue] = useState([]);
  const [ambulances, setAmbulances] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState("");

  const [resourceForm, setResourceForm] = useState({ resourceType: "ICU_BED", totalCount: 0, availableCount: 0, isBlocked: false });
  const [patientForm, setPatientForm] = useState({ fullName: "", age: 0, gender: "MALE", conditionSummary: "", bedType: "NORMAL_BED", bedNumber: "", doctorAssigned: "" });
  const [doctorForm, setDoctorForm] = useState({ fullName: "", specialization: "", shiftStart: "", shiftEnd: "", isAvailable: true });
  const [nurseForm, setNurseForm] = useState({ fullName: "", ward: "", shiftStart: "", shiftEnd: "", isAvailable: true });
  const [scheduleForm, setScheduleForm] = useState({ staffType: "DOCTOR", staffName: "", shiftStart: "", shiftEnd: "", isOnDuty: false });
  const [ambulanceForm, setAmbulanceForm] = useState({ vehicleNumber: "", driverName: "", driverPhone: "", status: "AVAILABLE", etaMinutes: 0, currentLatitude: "", currentLongitude: "" });
  const [equipmentForm, setEquipmentForm] = useState({ equipmentName: "", totalCount: 0, availableCount: 0, maintenanceCount: 0 });

  const socket = useMemo(() => io(socketUrl, { autoConnect: false }), []);

  useEffect(() => {
    if (!token || !hospitalId) return;
    localStorage.setItem(
      LOCAL_AUTH_KEY,
      JSON.stringify({
        token,
        hospitalId,
        email: userEmail
      })
    );
  }, [token, hospitalId, userEmail]);

  const loadAll = async () => {
    if (!token) return;
    setError("");
    try {
      const [ov, rs, pt, st, eq, am, q] = await Promise.all([
        fetchOverview(token),
        fetchResources(token),
        fetchPatients(token),
        fetchStaff(token),
        fetchEquipment(token),
        fetchAmbulances(token),
        fetchHospitalQueue(token)
      ]);

      setOverview(ov);
      setResources(rs);
      setPatients(pt);
      setStaff(st);
      setEquipment(eq);
      setAmbulances(am);
      setQueue(q);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    loadAll().catch(console.error);
  }, [token]);

  useEffect(() => {
    if (!hospitalId) return;

    socket.connect();
    socket.emit("join:hospital", hospitalId);

    const onRealtime = (type) => (payload) => {
      setEvents((prev) => [{ ts: new Date().toISOString(), type, payload }, ...prev].slice(0, 40));
      loadAll().catch(console.error);
    };

    const onIncoming = onRealtime("REQUEST_INCOMING");
    const onApproved = onRealtime("REQUEST_APPROVED");
    const onResource = onRealtime("RESOURCE_UPDATED");
    const onAmbulance = onRealtime("AMBULANCE_UPDATED");

    socket.on("request:incoming", onIncoming);
    socket.on("request:approved", onApproved);
    socket.on("request:auto_approved", onApproved);
    socket.on("resource:updated", onResource);
    socket.on("ambulance:updated", onAmbulance);

    return () => {
      socket.off("request:incoming", onIncoming);
      socket.off("request:approved", onApproved);
      socket.off("request:auto_approved", onApproved);
      socket.off("resource:updated", onResource);
      socket.off("ambulance:updated", onAmbulance);
      socket.disconnect();
    };
  }, [socket, hospitalId, token]);

  const submitResource = async (e) => {
    e.preventDefault();
    await upsertResource(token, resourceForm);
    await loadAll();
  };

  const submitPatient = async (e) => {
    e.preventDefault();
    await createPatient(token, {
      ...patientForm,
      age: Number(patientForm.age),
      doctorAssigned: patientForm.doctorAssigned || null
    });
    setPatientForm({ fullName: "", age: 0, gender: "MALE", conditionSummary: "", bedType: "NORMAL_BED", bedNumber: "", doctorAssigned: "" });
    await loadAll();
  };

  const submitDoctor = async (e) => {
    e.preventDefault();
    await createDoctor(token, {
      ...doctorForm,
      shiftStart: doctorForm.shiftStart ? new Date(doctorForm.shiftStart).toISOString() : undefined,
      shiftEnd: doctorForm.shiftEnd ? new Date(doctorForm.shiftEnd).toISOString() : undefined
    });
    setDoctorForm({ fullName: "", specialization: "", shiftStart: "", shiftEnd: "", isAvailable: true });
    await loadAll();
  };

  const submitNurse = async (e) => {
    e.preventDefault();
    await createNurse(token, {
      ...nurseForm,
      shiftStart: nurseForm.shiftStart ? new Date(nurseForm.shiftStart).toISOString() : undefined,
      shiftEnd: nurseForm.shiftEnd ? new Date(nurseForm.shiftEnd).toISOString() : undefined
    });
    setNurseForm({ fullName: "", ward: "", shiftStart: "", shiftEnd: "", isAvailable: true });
    await loadAll();
  };

  const submitSchedule = async (e) => {
    e.preventDefault();
    await createSchedule(token, {
      ...scheduleForm,
      shiftStart: new Date(scheduleForm.shiftStart).toISOString(),
      shiftEnd: new Date(scheduleForm.shiftEnd).toISOString()
    });
    setScheduleForm({ staffType: "DOCTOR", staffName: "", shiftStart: "", shiftEnd: "", isOnDuty: false });
    await loadAll();
  };

  const submitEquipment = async (e) => {
    e.preventDefault();
    await upsertEquipment(token, {
      ...equipmentForm,
      totalCount: Number(equipmentForm.totalCount),
      availableCount: Number(equipmentForm.availableCount),
      maintenanceCount: Number(equipmentForm.maintenanceCount)
    });
    setEquipmentForm({ equipmentName: "", totalCount: 0, availableCount: 0, maintenanceCount: 0 });
    await loadAll();
  };

  const submitAmbulance = async (e) => {
    e.preventDefault();
    await createAmbulance(token, {
      ...ambulanceForm,
      etaMinutes: Number(ambulanceForm.etaMinutes || 0),
      currentLatitude: ambulanceForm.currentLatitude ? Number(ambulanceForm.currentLatitude) : null,
      currentLongitude: ambulanceForm.currentLongitude ? Number(ambulanceForm.currentLongitude) : null
    });
    setAmbulanceForm({ vehicleNumber: "", driverName: "", driverPhone: "", status: "AVAILABLE", etaMinutes: 0, currentLatitude: "", currentLongitude: "" });
    await loadAll();
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setIsLoggingIn(true);
    try {
      const payload = await loginHospital(loginForm.email, loginForm.password);
      if (payload.user?.role !== "HOSPITAL") {
        throw new Error("This dashboard only accepts hospital accounts.");
      }

      setToken(payload.token);
      setHospitalId(payload.user.hospitalId);
      setUserEmail(payload.user.email || loginForm.email);
    } catch (e2) {
      setError(e2.message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(LOCAL_AUTH_KEY);
    setToken("");
    setHospitalId("");
    setUserEmail("");
    setEvents([]);
  };

  const onEmergencyDecision = async (requestId, action) => {
    await decideRequest(token, requestId, action, action === "REJECT" ? "Rejected by hospital dashboard" : undefined);
    await loadAll();
  };

  const doctorsFiltered = staff.doctors.filter((d) => {
    const q = doctorQuery.toLowerCase();
    return d.full_name.toLowerCase().includes(q) || d.specialization.toLowerCase().includes(q);
  });

  const openDoctorEditor = (doctor) => {
    setEditingDoctor({
      id: doctor.id,
      fullName: doctor.full_name,
      specialization: doctor.specialization,
      shiftStart: toInputDate(doctor.shift_start),
      shiftEnd: toInputDate(doctor.shift_end)
    });
  };

  const saveDoctorEditor = async () => {
    if (!editingDoctor) return;

    await updateDoctor(token, editingDoctor.id, {
      fullName: editingDoctor.fullName,
      specialization: editingDoctor.specialization,
      shiftStart: editingDoctor.shiftStart ? new Date(editingDoctor.shiftStart).toISOString() : null,
      shiftEnd: editingDoctor.shiftEnd ? new Date(editingDoctor.shiftEnd).toISOString() : null
    });
    setEditingDoctor(null);
    await loadAll();
  };

  const onDeleteDoctor = async (doctorId) => {
    const ok = window.confirm("Delete this doctor record?");
    if (!ok) return;
    await deleteDoctor(token, doctorId);
    await loadAll();
  };

  const renderOverview = () => (
    <section className="sectionGrid sectionGrid--metrics">
      <article className="card metricCard"><h4>Total Requests</h4><p>{overview?.totalEmergencyRequests ?? 0}</p></article>
      <article className="card metricCard"><h4>Active Admissions</h4><p>{overview?.activeAdmissions ?? 0}</p></article>
      <article className="card metricCard"><h4>Average Response</h4><p>{overview?.averageResponseSeconds ?? 0}s</p></article>
      <article className="card metricCard"><h4>Ambulance Utilization</h4><p>{overview?.ambulanceUtilization ?? 0}%</p></article>
      <article className="card metricCard"><h4>Performance Index</h4><p>{overview?.performanceScore ?? 0}%</p></article>
      <article className="card">
        <h4>Bed Occupancy Trend</h4>
        <ul className="cleanList">
          {(overview?.bedOccupancy || []).map((item) => (
            <li key={item.resourceType}>{item.resourceType} <strong>{item.occupancyRate}%</strong></li>
          ))}
        </ul>
      </article>
    </section>
  );

  const renderResources = () => (
    <section className="sectionGrid sectionGrid--two">
      <article className="card">
        <h4>Resource Control</h4>
        <form onSubmit={submitResource} className="formGrid">
          <select value={resourceForm.resourceType} onChange={(e) => setResourceForm((p) => ({ ...p, resourceType: e.target.value }))}>
            {resourceTypes.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
          <input type="number" placeholder="Total" value={resourceForm.totalCount} onChange={(e) => setResourceForm((p) => ({ ...p, totalCount: Number(e.target.value) }))} />
          <input type="number" placeholder="Available" value={resourceForm.availableCount} onChange={(e) => setResourceForm((p) => ({ ...p, availableCount: Number(e.target.value) }))} />
          <label className="switchLine"><input type="checkbox" checked={resourceForm.isBlocked} onChange={(e) => setResourceForm((p) => ({ ...p, isBlocked: e.target.checked }))} />Block from platform allocation</label>
          <button type="submit">Save Resource</button>
        </form>
      </article>

      <article className="card">
        <h4>Inventory Snapshot</h4>
        <div className="tableWrap">
          <table>
            <thead><tr><th>Type</th><th>Total</th><th>Available</th><th>Reserved</th><th>Blocked</th></tr></thead>
            <tbody>
              {resources.map((r) => (
                <tr key={r.id || r.resource_type}><td>{r.resource_type}</td><td>{r.total_count}</td><td>{r.available_count}</td><td>{r.reserved_count}</td><td>{r.is_blocked ? "Yes" : "No"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );

  const renderPatients = () => (
    <section className="sectionGrid sectionGrid--two">
      <article className="card">
        <h4>New Admission</h4>
        <form onSubmit={submitPatient} className="formGrid">
          <input placeholder="Full name" value={patientForm.fullName} onChange={(e) => setPatientForm((p) => ({ ...p, fullName: e.target.value }))} required />
          <input type="number" placeholder="Age" value={patientForm.age} onChange={(e) => setPatientForm((p) => ({ ...p, age: Number(e.target.value) }))} required />
          <select value={patientForm.gender} onChange={(e) => setPatientForm((p) => ({ ...p, gender: e.target.value }))}>
            <option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option>
          </select>
          <input placeholder="Condition summary" value={patientForm.conditionSummary} onChange={(e) => setPatientForm((p) => ({ ...p, conditionSummary: e.target.value }))} required />
          <select value={patientForm.bedType} onChange={(e) => setPatientForm((p) => ({ ...p, bedType: e.target.value }))}>
            <option value="NORMAL_BED">Normal Bed</option><option value="ICU_BED">ICU Bed</option>
          </select>
          <input placeholder="Bed number" value={patientForm.bedNumber} onChange={(e) => setPatientForm((p) => ({ ...p, bedNumber: e.target.value }))} />
          <input placeholder="Doctor assigned" value={patientForm.doctorAssigned} onChange={(e) => setPatientForm((p) => ({ ...p, doctorAssigned: e.target.value }))} />
          <button type="submit">Admit Patient</button>
        </form>
      </article>

      <article className="card">
        <h4>Patient Registry</h4>
        <div className="tableWrap">
          <table>
            <thead><tr><th>Name</th><th>Status</th><th>Bed</th><th>Doctor</th><th>Actions</th></tr></thead>
            <tbody>
              {patients.map((p) => (
                <tr key={p.id}>
                  <td>{p.full_name}</td>
                  <td>{p.admission_status}</td>
                  <td>{p.bed_type || "-"} {p.bed_number || ""}</td>
                  <td>{p.doctor_assigned || "-"}</td>
                  <td>
                    {p.admission_status === "ADMITTED" ? (
                      <div className="inlineActions">
                        <button onClick={() => assignPatientBed(token, p.id, { bedType: "ICU_BED", bedNumber: p.bed_number || "TBD", doctorAssigned: p.doctor_assigned || null }).then(loadAll)}>Assign ICU</button>
                        <button className="ghostBtn" onClick={() => dischargePatient(token, p.id).then(loadAll)}>Discharge</button>
                      </div>
                    ) : "Closed"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );

  const renderStaff = () => (
    <section className="sectionGrid sectionGrid--three">
      <article className="card">
        <h4>Add Doctor</h4>
        <form onSubmit={submitDoctor} className="formGrid">
          <input placeholder="Doctor name" value={doctorForm.fullName} onChange={(e) => setDoctorForm((p) => ({ ...p, fullName: e.target.value }))} required />
          <input placeholder="Specialization" value={doctorForm.specialization} onChange={(e) => setDoctorForm((p) => ({ ...p, specialization: e.target.value }))} required />
          <input type="datetime-local" value={doctorForm.shiftStart} onChange={(e) => setDoctorForm((p) => ({ ...p, shiftStart: e.target.value }))} />
          <input type="datetime-local" value={doctorForm.shiftEnd} onChange={(e) => setDoctorForm((p) => ({ ...p, shiftEnd: e.target.value }))} />
          <button type="submit">Create Doctor</button>
        </form>

        <h4 className="subTitle">Add Nurse</h4>
        <form onSubmit={submitNurse} className="formGrid">
          <input placeholder="Nurse name" value={nurseForm.fullName} onChange={(e) => setNurseForm((p) => ({ ...p, fullName: e.target.value }))} required />
          <input placeholder="Ward" value={nurseForm.ward} onChange={(e) => setNurseForm((p) => ({ ...p, ward: e.target.value }))} required />
          <input type="datetime-local" value={nurseForm.shiftStart} onChange={(e) => setNurseForm((p) => ({ ...p, shiftStart: e.target.value }))} />
          <input type="datetime-local" value={nurseForm.shiftEnd} onChange={(e) => setNurseForm((p) => ({ ...p, shiftEnd: e.target.value }))} />
          <button type="submit">Create Nurse</button>
        </form>
      </article>

      <article className="card doctorManager">
        <div className="stackRow">
          <h4>Doctor Management</h4>
          <input value={doctorQuery} onChange={(e) => setDoctorQuery(e.target.value)} placeholder="Search doctor or specialization" />
        </div>
        <div className="doctorGrid">
          {doctorsFiltered.map((d) => (
            <article className="doctorCard" key={d.id}>
              <h5>{d.full_name}</h5>
              <p>{d.specialization}</p>
              <span className={d.is_available ? "statusPill available" : "statusPill unavailable"}>
                {d.is_available ? "Available" : "Unavailable"}
              </span>
              <div className="inlineActions">
                <button onClick={() => setDoctorAvailability(token, d.id, !d.is_available).then(loadAll)}>
                  Toggle
                </button>
                <button className="ghostBtn" onClick={() => openDoctorEditor(d)}>Edit</button>
                <button className="dangerBtn" onClick={() => onDeleteDoctor(d.id)}>Delete</button>
              </div>
            </article>
          ))}
        </div>

        {editingDoctor ? (
          <div className="editorBox">
            <h5>Edit Doctor</h5>
            <div className="formGrid">
              <input value={editingDoctor.fullName} onChange={(e) => setEditingDoctor((p) => ({ ...p, fullName: e.target.value }))} />
              <input value={editingDoctor.specialization} onChange={(e) => setEditingDoctor((p) => ({ ...p, specialization: e.target.value }))} />
              <input type="datetime-local" value={editingDoctor.shiftStart} onChange={(e) => setEditingDoctor((p) => ({ ...p, shiftStart: e.target.value }))} />
              <input type="datetime-local" value={editingDoctor.shiftEnd} onChange={(e) => setEditingDoctor((p) => ({ ...p, shiftEnd: e.target.value }))} />
            </div>
            <div className="inlineActions">
              <button onClick={saveDoctorEditor}>Save</button>
              <button className="ghostBtn" onClick={() => setEditingDoctor(null)}>Cancel</button>
            </div>
          </div>
        ) : null}
      </article>

      <article className="card">
        <h4>Staff Schedules</h4>
        <form onSubmit={submitSchedule} className="formGrid">
          <select value={scheduleForm.staffType} onChange={(e) => setScheduleForm((p) => ({ ...p, staffType: e.target.value }))}><option>DOCTOR</option><option>NURSE</option><option>OTHER</option></select>
          <input placeholder="Staff name" value={scheduleForm.staffName} onChange={(e) => setScheduleForm((p) => ({ ...p, staffName: e.target.value }))} required />
          <input type="datetime-local" value={scheduleForm.shiftStart} onChange={(e) => setScheduleForm((p) => ({ ...p, shiftStart: e.target.value }))} required />
          <input type="datetime-local" value={scheduleForm.shiftEnd} onChange={(e) => setScheduleForm((p) => ({ ...p, shiftEnd: e.target.value }))} required />
          <button type="submit">Add Shift</button>
        </form>

        <h4 className="subTitle">Nurse Availability</h4>
        <ul className="cleanList">
          {staff.nurses.map((n) => (
            <li key={n.id}>
              {n.full_name} - {n.ward}
              <button className="ghostBtn" onClick={() => setNurseAvailability(token, n.id, !n.is_available).then(loadAll)}>
                {n.is_available ? "Set Off" : "Set On"}
              </button>
            </li>
          ))}
        </ul>
      </article>
    </section>
  );

  const renderEmergency = () => (
    <section className="card">
      <h4>Emergency Request Desk</h4>
      <div className="tableWrap">
        <table>
          <thead><tr><th>Type</th><th>Priority</th><th>Status</th><th>Reject Window</th><th>Actions</th></tr></thead>
          <tbody>
            {queue.map((q) => (
              <tr key={q.id}>
                <td>{q.request_type}</td>
                <td>{q.priority_level}</td>
                <td>{q.status}</td>
                <td>{q.status === "PENDING_HOSPITAL_DECISION" ? toTimerLabel(q.rejection_deadline_at) : "--"}</td>
                <td>
                  {q.status === "PENDING_HOSPITAL_DECISION" ? (
                    <div className="inlineActions">
                      <button onClick={() => onEmergencyDecision(q.id, "APPROVE")}>Accept</button>
                      <button className="ghostBtn" onClick={() => onEmergencyDecision(q.id, "REJECT")}>Reject</button>
                    </div>
                  ) : "Finalized"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );

  const renderAmbulances = () => (
    <section className="sectionGrid sectionGrid--two">
      <article className="card">
        <h4>Register Ambulance</h4>
        <form onSubmit={submitAmbulance} className="formGrid">
          <input placeholder="Vehicle number" value={ambulanceForm.vehicleNumber} onChange={(e) => setAmbulanceForm((p) => ({ ...p, vehicleNumber: e.target.value }))} required />
          <input placeholder="Driver name" value={ambulanceForm.driverName} onChange={(e) => setAmbulanceForm((p) => ({ ...p, driverName: e.target.value }))} />
          <input placeholder="Driver phone" value={ambulanceForm.driverPhone} onChange={(e) => setAmbulanceForm((p) => ({ ...p, driverPhone: e.target.value }))} />
          <select value={ambulanceForm.status} onChange={(e) => setAmbulanceForm((p) => ({ ...p, status: e.target.value }))}><option>AVAILABLE</option><option>DISPATCHED</option><option>OFFLINE</option></select>
          <input type="number" placeholder="ETA minutes" value={ambulanceForm.etaMinutes} onChange={(e) => setAmbulanceForm((p) => ({ ...p, etaMinutes: Number(e.target.value) }))} />
          <input placeholder="Latitude" value={ambulanceForm.currentLatitude} onChange={(e) => setAmbulanceForm((p) => ({ ...p, currentLatitude: e.target.value }))} />
          <input placeholder="Longitude" value={ambulanceForm.currentLongitude} onChange={(e) => setAmbulanceForm((p) => ({ ...p, currentLongitude: e.target.value }))} />
          <button type="submit">Add Ambulance</button>
        </form>

        <h4 className="subTitle">Fleet Control</h4>
        <div className="tableWrap">
          <table>
            <thead><tr><th>Vehicle</th><th>Status</th><th>ETA</th><th>Driver</th><th>Action</th></tr></thead>
            <tbody>
              {ambulances.map((a) => (
                <tr key={a.id}>
                  <td>{a.vehicle_number}</td>
                  <td>{a.status}</td>
                  <td>{a.eta_minutes ?? "--"}</td>
                  <td>{a.driver_name || "--"}</td>
                  <td><button onClick={() => updateAmbulance(token, a.id, { status: a.status === "AVAILABLE" ? "DISPATCHED" : "AVAILABLE" }).then(loadAll)}>Toggle</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>

      <article className="card">
        <h4>Live Ambulance Map</h4>
        <div className="mapWrap">
          <MapContainer center={[23.0225, 72.5714]} zoom={12} className="ambulanceMap">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {ambulances
              .filter((a) => a.current_latitude && a.current_longitude)
              .map((a) => (
                <CircleMarker
                  key={a.id}
                  center={[a.current_latitude, a.current_longitude]}
                  radius={9}
                  pathOptions={{ color: a.status === "DISPATCHED" ? "#cd3d35" : "#0ea672" }}
                >
                  <Popup>
                    <strong>{a.vehicle_number}</strong>
                    <br />
                    Status: {a.status}
                    <br />
                    Driver: {a.driver_name || "N/A"}
                    <br />
                    ETA: {a.eta_minutes ?? "--"} min
                  </Popup>
                </CircleMarker>
              ))}
          </MapContainer>
        </div>
      </article>
    </section>
  );

  const renderEquipment = () => (
    <section className="sectionGrid sectionGrid--two">
      <article className="card">
        <h4>Medical Equipment Inventory</h4>
        <form onSubmit={submitEquipment} className="formGrid">
          <input placeholder="Equipment name" value={equipmentForm.equipmentName} onChange={(e) => setEquipmentForm((p) => ({ ...p, equipmentName: e.target.value }))} required />
          <input type="number" placeholder="Total" value={equipmentForm.totalCount} onChange={(e) => setEquipmentForm((p) => ({ ...p, totalCount: Number(e.target.value) }))} required />
          <input type="number" placeholder="Available" value={equipmentForm.availableCount} onChange={(e) => setEquipmentForm((p) => ({ ...p, availableCount: Number(e.target.value) }))} required />
          <input type="number" placeholder="In maintenance" value={equipmentForm.maintenanceCount} onChange={(e) => setEquipmentForm((p) => ({ ...p, maintenanceCount: Number(e.target.value) }))} required />
          <button type="submit">Save Equipment</button>
        </form>
      </article>

      <article className="card">
        <h4>Equipment Records</h4>
        <div className="tableWrap">
          <table>
            <thead><tr><th>Name</th><th>Total</th><th>Available</th><th>Maintenance</th></tr></thead>
            <tbody>
              {equipment.map((e) => (
                <tr key={e.id}><td>{e.equipment_name}</td><td>{e.total_count}</td><td>{e.available_count}</td><td>{e.maintenance_count}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );

  const renderEvents = () => (
    <section className="card">
      <h4>Realtime Event Stream</h4>
      <ul className="cleanList feedList">
        {events.map((event, idx) => (
          <li key={`${event.ts}-${idx}`}>{event.ts} [{event.type}] {JSON.stringify(event.payload)}</li>
        ))}
      </ul>
    </section>
  );

  if (!token) {
    return (
      <div className="loginShell">
        <section className="loginCard modernCard">
          <h1>Hospital Operations Suite</h1>
          <p>Secure access for clinical and operations staff.</p>
          <form onSubmit={handleLogin} className="formGrid">
            <input
              type="email"
              value={loginForm.email}
              onChange={(e) => setLoginForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="hospital email"
              required
            />
            <input
              type="password"
              value={loginForm.password}
              onChange={(e) => setLoginForm((p) => ({ ...p, password: e.target.value }))}
              placeholder="password"
              required
            />
            <button type="submit" disabled={isLoggingIn}>{isLoggingIn ? "Signing in..." : "Sign In"}</button>
          </form>
          <small>Demo account is `hospital.demo@cityhealth.local` with password `Hospital@12345`.</small>
          {error ? <section className="errorBox">{error}</section> : null}
        </section>
      </div>
    );
  }

  return (
    <div className="appShell">
      <aside className="sidebar modernCard">
        <div className="brandBlock">
          <h2>MedAxis HMS</h2>
          <p>Operational command</p>
        </div>
        <nav className="sideNav">
          {tabList.map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={tab === item.key ? "navBtn active" : "navBtn"}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </aside>

      <main className="contentArea">
        <header className="topBar modernCard">
          <div>
            <h1>{tabList.find((x) => x.key === tab)?.label}</h1>
            <p>{userEmail ? `Signed in as ${userEmail}` : "Hospital operations center"}</p>
          </div>
          <div className="topActions">
            <input value={hospitalId} onChange={(e) => setHospitalId(e.target.value)} placeholder="Hospital ID" />
            <button onClick={() => loadAll()}>Refresh</button>
            <button className="ghostBtn" onClick={handleLogout}>Logout</button>
          </div>
        </header>

        {error ? <section className="errorBox modernCard">{error}</section> : null}

        {tab === "overview" ? renderOverview() : null}
        {tab === "resources" ? renderResources() : null}
        {tab === "patients" ? renderPatients() : null}
        {tab === "staff" ? renderStaff() : null}
        {tab === "emergency" ? renderEmergency() : null}
        {tab === "ambulances" ? renderAmbulances() : null}
        {tab === "equipment" ? renderEquipment() : null}
        {tab === "events" ? renderEvents() : null}
      </main>
    </div>
  );
}

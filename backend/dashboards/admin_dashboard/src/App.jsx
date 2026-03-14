import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import { fetchAdminMetrics, fetchHospitals, fetchQueue } from "./api";

const socketUrl = import.meta.env.VITE_SOCKET_URL || "http://localhost:4000";

const defaultToken = import.meta.env.VITE_ADMIN_TOKEN || "";

export default function App() {
  const [token, setToken] = useState(defaultToken);
  const [metrics, setMetrics] = useState(null);
  const [queue, setQueue] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [events, setEvents] = useState([]);

  const socket = useMemo(() => io(socketUrl, { autoConnect: false }), []);

  const load = async () => {
    if (!token) return;
    const [m, q, h] = await Promise.all([fetchAdminMetrics(token), fetchQueue(token), fetchHospitals(token)]);
    setMetrics(m);
    setQueue(q);
    setHospitals(h);
  };

  useEffect(() => {
    load().catch(console.error);
  }, [token]);

  useEffect(() => {
    socket.connect();
    socket.emit("join:admin");

    const onEvent = (payload) => {
      setEvents((prev) => [{ ts: new Date().toISOString(), payload }, ...prev].slice(0, 20));
      load().catch(console.error);
    };

    socket.on("request:routed", onEvent);
    socket.on("request:rerouted", onEvent);
    socket.on("request:approved", onEvent);
    socket.on("request:unfulfilled", onEvent);
    socket.on("resource:updated", onEvent);

    return () => {
      socket.off("request:routed", onEvent);
      socket.off("request:rerouted", onEvent);
      socket.off("request:approved", onEvent);
      socket.off("request:unfulfilled", onEvent);
      socket.off("resource:updated", onEvent);
      socket.disconnect();
    };
  }, [socket]);

  return (
    <div className="page">
      <header>
        <h1>City Healthcare Command Center</h1>
        <input
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Paste admin JWT"
          className="tokenInput"
        />
      </header>

      <section className="grid metrics">
        <article>
          <h3>Total Requests</h3>
          <p>{metrics?.requestCount ?? "-"}</p>
        </article>
        <article>
          <h3>Total Hospitals</h3>
          <p>{metrics?.hospitalCount ?? "-"}</p>
        </article>
        <article>
          <h3>Active Hospitals</h3>
          <p>{metrics?.activeHospitalCount ?? "-"}</p>
        </article>
        <article>
          <h3>Ambulances</h3>
          <p>{metrics?.ambulanceCount ?? "-"}</p>
        </article>
      </section>

      <section className="grid twoCols">
        <article>
          <h2>Emergency Queue</h2>
          <ul>
            {queue.map((item) => (
              <li key={item.id}>
                <strong>{item.request_type}</strong> {item.priority_level} {item.status}
              </li>
            ))}
          </ul>
        </article>

        <article>
          <h2>Hospitals</h2>
          <ul>
            {hospitals.map((item) => (
              <li key={item.id}>
                {item.name} ({item.city}) {item.is_active ? "ACTIVE" : "PENDING"}
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section>
        <h2>Live Event Stream</h2>
        <ul>
          {events.map((event, idx) => (
            <li key={`${event.ts}-${idx}`}>{event.ts}: {JSON.stringify(event.payload)}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

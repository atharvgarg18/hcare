import { getSocket } from "../config/socket.js";

export const emitEvent = (channel, event, payload) => {
  const io = getSocket();
  if (!io) return;

  io.to(channel).emit(event, payload);
};

export const emitAdminEvent = (event, payload) => emitEvent("admin", event, payload);

export const emitHospitalEvent = (hospitalId, event, payload) => {
  emitEvent(`hospital:${hospitalId}`, event, payload);
};

import { Server } from "socket.io";

let ioInstance = null;

export const configureSocket = (server) => {
  ioInstance = new Server(server, {
    cors: {
      origin: "*"
    }
  });

  ioInstance.on("connection", (socket) => {
    socket.on("join:hospital", (hospitalId) => {
      socket.join(`hospital:${hospitalId}`);
    });

    socket.on("join:admin", () => {
      socket.join("admin");
    });
  });

  return ioInstance;
};

export const getSocket = () => ioInstance;

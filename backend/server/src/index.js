import http from "http";
import app from "./app.js";
import { env } from "./config/env.js";
import { configureSocket } from "./config/socket.js";

const server = http.createServer(app);
configureSocket(server);

server.listen(env.PORT, () => {
  console.log(`API listening on port ${env.PORT}`);
});

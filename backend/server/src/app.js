import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import routes from "./routes/index.js";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN === "*" ? true : env.CORS_ORIGIN.split(",")
  })
);
app.use(morgan("dev"));
app.use(express.json({ limit: "1mb" }));

app.use("/api", routes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;

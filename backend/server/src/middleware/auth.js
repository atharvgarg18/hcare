import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const requireAuth = (roles = []) => (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid authorization header" });
  }

  try {
    const token = authHeader.slice(7);
    const payload = jwt.verify(token, env.JWT_SECRET);

    if (roles.length > 0 && !roles.includes(payload.role)) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }

    req.user = payload;
    return next();
  } catch (error) {
    return res.status(401).json({ error: "Invalid token" });
  }
};

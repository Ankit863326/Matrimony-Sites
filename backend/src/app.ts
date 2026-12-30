import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import hpp from "hpp";
import { pinoHttp } from "pino-http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { allowedOrigins } from "./config/env.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { csrfProtection, sanitiseInput } from "./middleware/security.js";
import { logger } from "./utils/logger.js";
import { api } from "./routes/index.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const frontendDist = path.resolve(root, "../frontend/dist");
export const app = express();
app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        imgSrc: ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
app.use(pinoHttp({ logger }));
app.use(cors({ origin(origin, callback) { if (!origin || allowedOrigins.includes(origin)) return callback(null, true); callback(new Error("Origin is not allowed by CORS")); }, credentials: true, methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"], allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"] }));
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(hpp());
app.use(sanitiseInput);
app.use("/uploads", express.static(path.join(root, "uploads"), { maxAge: "1d", fallthrough: false }));
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: "draft-7", legacyHeaders: false }));
app.use("/api/v1/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false, message: { error: "Too many attempts. Please wait before trying again.", code: "RATE_LIMITED" } }));
app.use("/api/v1", csrfProtection, api);
app.use(express.static(frontendDist));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api") || req.path.startsWith("/uploads")) return next();
  res.sendFile(path.resolve(frontendDist, "index.html"), (error) => {
    if (error) next(error);
  });
});
app.use(notFound); app.use(errorHandler);

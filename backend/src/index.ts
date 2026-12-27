import http from "node:http";
import { Server } from "socket.io";
import { app } from "./app.js";
import { connectDatabase } from "./config/database.js";
import { allowedOrigins, assertProductionEnv, env } from "./config/env.js";
import { verifyAccessToken } from "./utils/security.js";

assertProductionEnv();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: allowedOrigins, credentials: true } });
io.use((socket, next) => { try { const token = socket.handshake.auth?.token; if (!token) return next(new Error("Unauthorized")); const payload = verifyAccessToken(token); socket.data.actor = payload; next(); } catch { next(new Error("Unauthorized")); } });
io.on("connection", (socket) => { socket.join(`${socket.data.actor.actor}:${socket.data.actor.sub}`); });

if (/<atlas-(username|password)>|<cluster-host>/i.test(env.MONGODB_URI)) {
  console.warn("MONGODB_URI still has Atlas placeholders; database-backed endpoints will be unavailable until it is configured.");
}

void connectDatabase().catch(() => {
  console.warn("MongoDB connection failed; the API will remain available with database status disconnected.");
});
server.listen(env.PORT, () => console.log(`Lovely Friendship Club API listening on :${env.PORT}`));

require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const roomRoutes = require("./routes/rooms");
const internalRoutes = require("./routes/internal");
const roomEventPublisher = require("./services/roomEventPublisher");

const app = express();
const PORT = Number(process.env.PORT) || 3003;
const isProduction = process.env.NODE_ENV === "production";

if (!process.env.SESSION_SECRET) throw new Error("SESSION_SECRET is missing");
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing");
if (!process.env.INTERNAL_SERVICE_TOKEN) throw new Error("INTERNAL_SERVICE_TOKEN is missing");
if (isProduction) app.set("trust proxy", 1);

app.use(express.json({ limit: "1mb" }));
app.use(session({
  name: "music_queue.sid",
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGODB_URI,
    collectionName: process.env.SESSION_COLLECTION || "sessions",
  }),
  cookie: {
    httpOnly: true,
    secure: "auto",
    sameSite: "lax",
    maxAge: 24 * 60 * 60 * 1000,
  },
}));

app.use("/internal/v1", internalRoutes);
app.get("/health", (_req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  const rabbitmqReady = roomEventPublisher.isConnected();
  const ready = databaseReady && rabbitmqReady;
  return res.status(ready ? 200 : 503).json({
    status: ready ? "ok" : "starting",
    service: "session-management",
    database: databaseReady ? "connected" : "disconnected",
    rabbitmq: rabbitmqReady ? "connected" : "disconnected",
  });
});
app.use("/api/rooms", roomRoutes);
app.use((_req, res) => res.status(404).json({ error: "Not found", code: "NOT_FOUND" }));
app.use((error, _req, res, _next) => {
  console.error("Session management request failed:", error.message);
  if (res.headersSent) return;
  return res.status(error.statusCode || 500).json({
    error: error.statusCode && error.statusCode < 500 ? error.message : "Session management request failed",
    code: error.code || "INTERNAL_ERROR",
  });
});

let httpServer;
async function startServer() {
  await mongoose.connect(process.env.MONGODB_URI);
  await roomEventPublisher.connect();
  await new Promise((resolve, reject) => {
    httpServer = app.listen(PORT, "0.0.0.0", resolve);
    httpServer.once("error", reject);
  });
  console.log("Session management service listening on port " + PORT);
  return httpServer;
}

async function stopServer(signal) {
  console.log("Received " + signal + "; shutting down session management");
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await roomEventPublisher.close();
  await mongoose.disconnect();
  process.exit(0);
}

if (require.main === module) {
  startServer().catch(async (error) => {
    console.error("Failed to start session management:", error.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
  process.once("SIGINT", () => void stopServer("SIGINT"));
  process.once("SIGTERM", () => void stopServer("SIGTERM"));
}
module.exports = { app, startServer };

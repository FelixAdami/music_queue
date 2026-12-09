const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");

const spotifyRoutes = require("./routes/spotify");
const searchRoutes = require("./routes/spotifySearch");
const songRoutes = require("./routes/songs");
const internalRoutes = require("./routes/internal");
const tunnelRoutes = require("./routes/tunnel");

const { Room, getAllRooms } = require("./services/sessionClient");
const HttpSessionStore = require("./services/httpSessionStore");
const { checkRoomPlayback } = require("./services/playbackMonitor");
const roomEventSubscriber = require("./services/roomEventSubscriber");
const LocalRoom = require("./models/Rooms");
const app = express();
const PORT = Number(process.env.PORT) || 3002;
const PLAYBACK_MONGODB_URI = process.env.PLAYBACK_MONGODB_URI;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!SESSION_SECRET) throw new Error("SESSION_SECRET is missing");
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);

app.use(express.json({ limit: "1mb" }));
app.use(
  session({
    name: "music_queue.sid",
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: new HttpSessionStore(),
    cookie: {
      httpOnly: true,
      secure: "auto",
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000,
    },
  }),
);
app.get("/health", (_req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  const rabbitmqReady = roomEventSubscriber.isConnected();
  const ready = databaseReady && rabbitmqReady;
  return res.status(ready ? 200 : 503).json({
    status: ready ? "ok" : "starting",
    service: "playback-service",
    database: databaseReady ? "connected" : "disconnected",
    rabbitmq: rabbitmqReady ? "connected" : "disconnected",
  });
});
app.use("/internal/v1", internalRoutes);
app.use("/api/tunnel", tunnelRoutes);
app.use("/api/rooms", songRoutes);
app.use("/auth", spotifyRoutes);
app.use("/api/spotify", spotifyRoutes);
app.use("/api/spotify", searchRoutes);
app.use((_req, res) =>
  res.status(404).json({ error: "Not found", code: "NOT_FOUND" }),
);
app.use((error, _req, res, _next) => {
  console.error("Playback service request failed:", error.message);
  if (res.headersSent) return;
  return res.status(error.statusCode || 500).json({
    error:
      error.statusCode && error.statusCode < 500
        ? error.message
        : "Playback service request failed",
    code: error.code || "INTERNAL_ERROR",
  });
});
let httpServer;
let monitorTimer;
let monitorRunning = false;

async function synchronizeRoomCache() {
  const sourceRooms = await getAllRooms();
  const rooms = sourceRooms.map((room) => {
    if (
      !room ||
      typeof room !== "object" ||
      room._id == null ||
      typeof room.name !== "string" ||
      !room.name.trim()
    ) {
      throw new Error("Session management returned an invalid room");
    }

    return {
      _id: String(room._id),
      name: room.name,
    };
  });

  await LocalRoom.deleteMany({});
  if (rooms.length > 0) await LocalRoom.insertMany(rooms, { ordered: true });
  console.log("Synchronized " + rooms.length + " rooms from session management");
}

async function monitorPlayback() {
  if (monitorRunning) return;
  monitorRunning = true;
  try {
    for (const room of await Room.find()) await checkRoomPlayback(room);
  } catch (error) {
    console.error("Playback monitor cycle failed:", error.message);
  } finally {
    monitorRunning = false;
  }
}
async function startServer() {
  if (!PLAYBACK_MONGODB_URI)
    throw new Error("PLAYBACK_MONGODB_URI is missing");
  if (!process.env.INTERNAL_SERVICE_TOKEN)
    throw new Error("INTERNAL_SERVICE_TOKEN is missing");
  await mongoose.connect(PLAYBACK_MONGODB_URI);
  await roomEventSubscriber.connect();
  await synchronizeRoomCache();
  await roomEventSubscriber.startConsuming();
  await new Promise((resolve, reject) => {
    httpServer = app.listen(PORT, "0.0.0.0", resolve);
    httpServer.once("error", reject);
  });
  monitorTimer = setInterval(() => void monitorPlayback(), 5000);
  console.log("Playback service listening on port " + PORT);
  return httpServer;
}
async function stopServer(signal) {
  console.log("Received " + signal + "; shutting down playback service");
  if (monitorTimer) clearInterval(monitorTimer);
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await roomEventSubscriber.close();
  await mongoose.disconnect();
  process.exit(0);
}
if (require.main === module) {
  startServer().catch(async (error) => {
    console.error("Failed to start playback service:", error.message);
    await roomEventSubscriber.close().catch((closeError) => {
      console.error("Failed to close RabbitMQ room consumer:", closeError.message);
    });
    await mongoose.disconnect().catch((disconnectError) => {
      console.error("Failed to disconnect playback database:", disconnectError.message);
    });
    process.exit(1);
  });
  process.once("SIGINT", () => void stopServer("SIGINT"));
  process.once("SIGTERM", () => void stopServer("SIGTERM"));
}
module.exports = { app, startServer, monitorPlayback };

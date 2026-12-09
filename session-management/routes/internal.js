const express = require("express");
const mongoose = require("mongoose");
const Room = require("../models/Room");
const router = express.Router();
function requireInternalService(req, res, next) {
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token)
    return res
      .status(503)
      .json({
        error: "Internal auth is not configured",
        code: "INTERNAL_AUTH_NOT_CONFIGURED",
      });
  if (req.get("X-Internal-Service-Token") !== token)
    return res
      .status(401)
      .json({
        error: "Invalid internal service credential",
        code: "UNAUTHORIZED_SERVICE",
      });
  return next();
}
router.use(requireInternalService);
function callSessionStore(req, method, ...args) {
  return new Promise((resolve, reject) => {
    req.sessionStore[method](...args, (error, value) => {
      if (error) return reject(error);
      return resolve(value);
    });
  });
}
function isValidSessionId(sessionId) {
  return (
    typeof sessionId === "string" &&
    sessionId.length > 0 &&
    sessionId.length <= 256
  );
}
function isSessionObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
router.get("/sessions/:sessionId", async (req, res) => {
  const { sessionId } = req.params;
  if (!isValidSessionId(sessionId))
    return res
      .status(400)
      .json({ error: "Invalid session ID", code: "INVALID_SESSION_ID" });
  try {
    const storedSession = await callSessionStore(req, "get", sessionId);
    if (!storedSession)
      return res
        .status(404)
        .json({ error: "Session not found", code: "SESSION_NOT_FOUND" });
    return res.json({ session: storedSession });
  } catch (error) {
    console.error("Internal session lookup failed:", error.message);
    return res
      .status(500)
      .json({ error: "Could not load session", code: "SESSION_LOOKUP_FAILED" });
  }
});
router.put("/sessions/:sessionId", async (req, res) => {
  const { sessionId } = req.params;
  const storedSession = req.body?.session;
  if (!isValidSessionId(sessionId))
    return res
      .status(400)
      .json({ error: "Invalid session ID", code: "INVALID_SESSION_ID" });
  if (!isSessionObject(storedSession))
    return res
      .status(400)
      .json({ error: "Invalid session data", code: "INVALID_SESSION_DATA" });
  try {
    await callSessionStore(req, "set", sessionId, storedSession);
    return res.status(204).end();
  } catch (error) {
    console.error("Internal session write failed:", error.message);
    return res
      .status(500)
      .json({ error: "Could not save session", code: "SESSION_WRITE_FAILED" });
  }
});
router.patch("/sessions/:sessionId", async (req, res) => {
  const { sessionId } = req.params;
  const storedSession = req.body?.session;
  if (!isValidSessionId(sessionId))
    return res
      .status(400)
      .json({ error: "Invalid session ID", code: "INVALID_SESSION_ID" });
  if (!isSessionObject(storedSession))
    return res
      .status(400)
      .json({ error: "Invalid session data", code: "INVALID_SESSION_DATA" });
  try {
    await callSessionStore(req, "touch", sessionId, storedSession);
    return res.status(204).end();
  } catch (error) {
    console.error("Internal session touch failed:", error.message);
    return res
      .status(500)
      .json({ error: "Could not refresh session", code: "SESSION_TOUCH_FAILED" });
  }
});
router.delete("/sessions/:sessionId", async (req, res) => {
  const { sessionId } = req.params;
  if (!isValidSessionId(sessionId))
    return res
      .status(400)
      .json({ error: "Invalid session ID", code: "INVALID_SESSION_ID" });
  try {
    await callSessionStore(req, "destroy", sessionId);
    return res.status(204).end();
  } catch (error) {
    console.error("Internal session deletion failed:", error.message);
    return res.status(500).json({
      error: "Could not delete session",
      code: "SESSION_DELETE_FAILED",
    });
  }
});
router.get("/rooms", async (_req, res) => {
  try {
    const rooms = await Room.find({}, { _id: 1, name: 1 }).lean();
    return res.json(rooms);
  } catch (error) {
    console.error("Internal room list failed:", error.message);
    return res
      .status(500)
      .json({ error: "Could not load rooms", code: "ROOM_LOOKUP_FAILED" });
  }
});
router.get("/rooms/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id))
    return res
      .status(400)
      .json({ error: "Invalid room ID", code: "INVALID_ROOM_ID" });
  try {
    const room = await Room.findById(req.params.id).lean();
    if (!room)
      return res
        .status(404)
        .json({ error: "Room not found", code: "ROOM_NOT_FOUND" });
    return res.json(room);
  } catch (error) {
    console.error("Internal room lookup failed:", error.message);
    return res
      .status(500)
      .json({ error: "Could not load room", code: "ROOM_LOOKUP_FAILED" });
  }
});
router.get("/playback/rooms/active", async (_req, res) => {
  try {
    return res.json(
      await Room.find({
        currentSongId: { $ne: null },
        lastSpotifyTrackId: { $ne: null },
      }).lean(),
    );
  } catch (error) {
    console.error("Active room lookup failed:", error.message);
    return res
      .status(500)
      .json({
        error: "Could not load active rooms",
        code: "ROOM_LOOKUP_FAILED",
      });
  }
});
router.patch("/rooms/:id/playback-state", async (req, res) => {
  const { id } = req.params;
  const { expected = {}, updates = {} } = req.body || {};
  if (!mongoose.isValidObjectId(id))
    return res
      .status(400)
      .json({ error: "Invalid room ID", code: "INVALID_ROOM_ID" });
  const allowed = new Set([
    "currentSongId",
    "isPaused",
    "lastSpotifyTrackId",
    "playbackPositionMs",
    "playbackPositionUpdatedAt",
  ]);
  const cleanUpdates = Object.fromEntries(
    Object.entries(updates).filter(([key]) => allowed.has(key)),
  );
  const cleanExpected = Object.fromEntries(
    Object.entries(expected).filter(([key]) =>
      ["currentSongId", "lastSpotifyTrackId", "isPaused"].includes(key),
    ),
  );
  if (!Object.keys(cleanUpdates).length)
    return res
      .status(400)
      .json({
        error: "No valid playback fields supplied",
        code: "INVALID_PLAYBACK_STATE",
      });
  try {
    const result = await Room.updateOne(
      { _id: id, ...cleanExpected },
      { $set: cleanUpdates },
      { runValidators: true },
    );
    if (!result.matchedCount) {
      const exists = await Room.exists({ _id: id });
      return res
        .status(exists ? 409 : 404)
        .json({
          error: exists
            ? "Playback state changed; reload the room"
            : "Room not found",
          code: exists ? "PLAYBACK_STATE_CONFLICT" : "ROOM_NOT_FOUND",
        });
    }
    return res.json(await Room.findById(id).lean());
  } catch (error) {
    console.error("Playback state update failed:", error.message);
    return res
      .status(500)
      .json({
        error: "Could not update playback state",
        code: "PLAYBACK_STATE_UPDATE_FAILED",
      });
  }
});
module.exports = router;

const express = require("express");
const mongoose = require("mongoose");
const { Room } = require("../services/sessionClient");
const { getSpotifyPlaybackStatus } = require("../services/spotifyPlayback");
const { deleteSongsForRoom } = require("../services/songDeletion");
const router = express.Router();
const spotifyTestMode = process.env.SPOTIFY_TEST_MODE === "true";
function requireInternalService(req, res, next) {
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token)
    return res.status(503).json({
      error: "Internal auth is not configured",
      code: "INTERNAL_AUTH_NOT_CONFIGURED",
    });
  if (req.get("X-Internal-Service-Token") !== token)
    return res.status(401).json({
      error: "Invalid internal service credential",
      code: "UNAUTHORIZED_SERVICE",
    });
  return next();
}
router.use(requireInternalService);
router.post("/playback/status", async (req, res) => {
  const { spotifyUserId, roomId } = req.body || {};
  if (typeof spotifyUserId !== "string" || !spotifyUserId.trim())
    return res.status(400).json({
      error: "Spotify user ID is required",
      code: "INVALID_SPOTIFY_USER",
    });
  try {
    if (spotifyTestMode) {
      if (typeof roomId !== "string" || !mongoose.isValidObjectId(roomId))
        return res.status(400).json({
          error: "Valid room ID is required in test mode",
          code: "INVALID_ROOM_ID",
        });

      const room = await Room.findById(roomId);
      if (!room)
        return res.status(404).json({
          error: "Room not found",
          code: "ROOM_NOT_FOUND",
        });

      return res.json({
        isPlaying: Boolean(room.currentSongId && !room.isPaused),
        spotifyId: room.lastSpotifyTrackId ?? null,
        progressMs: room.playbackPositionMs ?? 0,
        durationMs: null,
      });
    }

    return res.json(await getSpotifyPlaybackStatus(spotifyUserId));
  } catch (error) {
    console.error("Internal Spotify status request failed:", error.message);
    return res.status(502).json({
      error: "Could not retrieve Spotify playback status",
      code: "SPOTIFY_STATUS_FAILED",
    });
  }
});
router.delete("/rooms/:roomId/songs", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.roomId))
    return res
      .status(400)
      .json({ error: "Invalid room ID", code: "INVALID_ROOM_ID" });
  try {
    return res.json({
      deletedCount: await deleteSongsForRoom(req.params.roomId),
    });
  } catch (error) {
    console.error("Internal room song cleanup failed:", error.message);
    return res.status(error.statusCode || 500).json({
      error: error.statusCode ? error.message : "Could not delete room songs",
      code: error.statusCode ? "INVALID_ROOM_ID" : "SONG_CLEANUP_FAILED",
    });
  }
});
module.exports = router;

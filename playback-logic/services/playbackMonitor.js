
const { getSpotifyPlaybackStatus } = require("./spotifyPlayback");
const { playNextSong } = require("./queuePlayback");
const { Room } = require("./sessionClient");

const playbackStates = new Map();
const switchingRooms = new Set();
const spotifyTestMode = process.env.SPOTIFY_TEST_MODE === "true";
const simulatedSongDurationMs = 60 * 1000;

function getSimulatedProgressMs(room, now) {
  const updatedAt = room.playbackPositionUpdatedAt
    ? new Date(room.playbackPositionUpdatedAt).getTime()
    : Number.NaN;

  if (!Number.isFinite(updatedAt)) return null;

  const savedPositionMs = Number.isFinite(room.playbackPositionMs)
    ? Math.max(0, Math.floor(room.playbackPositionMs))
    : 0;

  return savedPositionMs + Math.max(0, now - updatedAt);
}

async function checkSimulatedPlayback(room, roomId) {
  if (!room.currentSongId || !room.lastSpotifyTrackId || room.isPaused) {
    playbackStates.delete(roomId);
    return;
  }

  const now = Date.now();
  if (getSimulatedProgressMs(room, now) === null) {
    room.playbackPositionMs = Number.isFinite(room.playbackPositionMs)
      ? Math.max(0, Math.floor(room.playbackPositionMs))
      : 0;
    room.playbackPositionUpdatedAt = new Date(now);
    await room.save();
    return;
  }

  if (getSimulatedProgressMs(room, now) < simulatedSongDurationMs) return;

  const latestRoom = await Room.findById(room._id);
  if (
    !latestRoom ||
    latestRoom.isPaused ||
    latestRoom.currentSongId?.toString() !== room.currentSongId.toString() ||
    latestRoom.lastSpotifyTrackId !== room.lastSpotifyTrackId ||
    getSimulatedProgressMs(latestRoom, Date.now()) < simulatedSongDurationMs
  ) {
    return;
  }

  console.log(`Room ${roomId}: Simulated song ended`);
  const nextSong = await playNextSong(latestRoom);

  if (nextSong) {
    console.log(`Room ${roomId}: Automatically started ${nextSong.title}`);
  } else {
    latestRoom.currentSongId = null;
    latestRoom.lastSpotifyTrackId = null;
    latestRoom.playbackPositionMs = 0;
    latestRoom.playbackPositionUpdatedAt = null;
    await latestRoom.save();
    console.log(`Room ${roomId}: Queue is empty`);
  }

  playbackStates.delete(roomId);
}

async function checkRoomPlayback(room) {
  const roomId = room.id;

  // Prevent overlapping monitor checks
  if (switchingRooms.has(roomId)) return;

  switchingRooms.add(roomId);

  try {
    if (spotifyTestMode) {
      await checkSimulatedPlayback(room, roomId);
      return;
    }

    if (!room.currentSongId || !room.lastSpotifyTrackId || room.isPaused) {
      playbackStates.delete(roomId);
      return;
    }

    const playback = await getSpotifyPlaybackStatus(room.hostSpotifyId);

    if (!playback) {
      playbackStates.delete(roomId);
      return;
    }

    const previous = playbackStates.get(roomId);
    const now = Date.now();

    // Detect whether the expected song has ended
    let songEnded = false;

    if (
      previous &&
      previous.isPlaying &&
      previous.spotifyId === room.lastSpotifyTrackId &&
      Number.isFinite(previous.durationMs) &&
      Number.isFinite(previous.progressMs)
    ) {
      const remainingMs = previous.durationMs - previous.progressMs;
      const elapsedMs = now - previous.checkedAt;

      const nearEnd = remainingMs >= 0 && remainingMs <= 10000;

      const expectedEndTime =
        elapsedMs >= remainingMs - 2000 &&
        elapsedMs <= remainingMs + 10000;

      const trackChanged =
        playback.isPlaying &&
        playback.spotifyId !== previous.spotifyId;

      const spotifyStopped = !playback.isPlaying;

      songEnded =
        nearEnd &&
        expectedEndTime &&
        (trackChanged || spotifyStopped) &&
        !room.isPaused;

      if (nearEnd && expectedEndTime && spotifyStopped) {
        console.log(`Room ${roomId}: Spotify stopped near song end`);
      }
    }

    // Store the position only for the current queue song
    if (
      playback.isPlaying &&
      playback.spotifyId === room.lastSpotifyTrackId &&
      Number.isFinite(playback.progressMs)
    ) {
      await Room.updateOne(
        {
          _id: room._id,
          currentSongId: room.currentSongId,
          lastSpotifyTrackId: room.lastSpotifyTrackId,
          isPaused: false,
        },
        {
          $set: {
            playbackPositionMs: Math.max(
              0,
              Math.floor(playback.progressMs)
            ),
            playbackPositionUpdatedAt: new Date(now),
          },
        }
      );
    }

    // Save latest playback state
    if (playback.isPlaying) {
      playbackStates.set(roomId, {
        spotifyId: playback.spotifyId,
        progressMs: playback.progressMs,
        durationMs: playback.durationMs,
        isPlaying: true,
        checkedAt: now,
      });
    } else {
      playbackStates.delete(roomId);
    }

    if (!songEnded) return;

    // Verify the room hasn't changed
    const latestRoom = await Room.findById(room._id);

    if (
      !latestRoom ||
      latestRoom.isPaused ||
      latestRoom.currentSongId?.toString() !==
        room.currentSongId?.toString() ||
      latestRoom.lastSpotifyTrackId !== room.lastSpotifyTrackId
    ) {
      return;
    }

    console.log(`Room ${roomId}: Song ended`);

    // Start next queued song
    const nextSong = await playNextSong(latestRoom);

    if (nextSong) {
      console.log(
        `Room ${roomId}: Automatically started ${nextSong.title}`
      );
    } else {
      console.log(`Room ${roomId}: Queue is empty`);
    }

    playbackStates.delete(roomId);
  } catch (error) {
    console.error(
      `Playback monitoring failed for room ${roomId}:`,
      error
    );
  } finally {
    switchingRooms.delete(roomId);
  }
}

module.exports = { checkRoomPlayback };

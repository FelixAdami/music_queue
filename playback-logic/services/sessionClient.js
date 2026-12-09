const baseUrl = (
  process.env.SESSION_MANAGEMENT_URL || "http://session-management:3003"
).replace(/\/+$/, "");
const timeoutMs = Number(process.env.SERVICE_REQUEST_TIMEOUT_MS) || 5000;
async function request(path, { method = "GET", body } = {}) {
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token)
    throw Object.assign(new Error("INTERNAL_SERVICE_TOKEN is missing"), {
      statusCode: 503,
    });
  let response;
  try {
    response = await fetch(baseUrl + path, {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Internal-Service-Token": token,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (cause) {
    throw Object.assign(
      new Error("Session management service is unavailable", { cause }),
      { statusCode: 503, code: "SESSION_SERVICE_UNAVAILABLE" },
    );
  }
  const payload =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok)
    throw Object.assign(
      new Error(payload?.error || "Session management request failed"),
      { statusCode: response.status, code: payload?.code },
    );
  return payload;
}
function wrapRoom(data) {
  if (!data) return null;
  const room = { ...data, id: String(data._id) };
  room.save = async () => {
    const saved = await request(
      "/internal/v1/rooms/" + encodeURIComponent(room._id) + "/playback-state",
      {
        method: "PATCH",
        body: {
          updates: {
            currentSongId: room.currentSongId ?? null,
            isPaused: Boolean(room.isPaused),
            lastSpotifyTrackId: room.lastSpotifyTrackId ?? null,
            playbackPositionMs: room.playbackPositionMs ?? 0,
            playbackPositionUpdatedAt: room.playbackPositionUpdatedAt ?? null,
          },
        },
      },
    );
    Object.assign(room, saved, { id: String(saved._id) });
    return room;
  };
  return room;
}
async function getAllRooms() {
  const rooms = await request("/internal/v1/rooms");
  if (!Array.isArray(rooms)) {
    throw new Error("Session management returned an invalid room list");
  }
  return rooms;
}
const Room = {
  async findById(id) {
    return wrapRoom(
      await request("/internal/v1/rooms/" + encodeURIComponent(id)),
    );
  },
  async find() {
    const rooms = await request("/internal/v1/playback/rooms/active");
    return Array.isArray(rooms) ? rooms.map(wrapRoom) : [];
  },
  async updateOne(filter, update) {
    const expected = {};
    for (const field of ["currentSongId", "lastSpotifyTrackId", "isPaused"]) {
      if (Object.hasOwn(filter, field)) expected[field] = filter[field];
    }
    return request(
      "/internal/v1/rooms/" +
        encodeURIComponent(filter._id) +
        "/playback-state",
      {
        method: "PATCH",
        body: { expected, updates: update?.$set || {} },
      },
    );
  },
};
module.exports = { Room, getAllRooms, request };

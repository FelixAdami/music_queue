const baseUrl = (
  process.env.PLAYBACK_SERVICE_URL || "http://playback-service:3002"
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
      new Error("Playback service is unavailable", { cause }),
      { statusCode: 503, code: "PLAYBACK_SERVICE_UNAVAILABLE" },
    );
  }
  const payload =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok)
    throw Object.assign(
      new Error(payload?.error || "Playback service request failed"),
      { statusCode: response.status, code: payload?.code },
    );
  return payload;
}

const getPlaybackStatus = (spotifyUserId, roomId) =>
  request("/internal/v1/playback/status", {
    method: "POST",
    body: { spotifyUserId, roomId },
  });
const deleteRoomSongs = (roomId) =>
  request("/internal/v1/rooms/" + encodeURIComponent(roomId) + "/songs", {
    method: "DELETE",
  });

module.exports = { getPlaybackStatus, deleteRoomSongs };

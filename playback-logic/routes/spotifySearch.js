const express = require("express");

const router = express.Router();

// Cache the app access token in memory
let cachedAccessToken = null;
let tokenExpiresAt = 0;

const spotifyTestMode = process.env.SPOTIFY_TEST_MODE === "true";
const fakeSpotifyBaseUrl =
  process.env.SPOTIFY_FAKE_BASE_URL || "http://127.0.0.1:5001";

async function getAppAccessToken() {
  // Reuse the token if it is still valid
  if (cachedAccessToken && Date.now() < tokenExpiresAt) {
    return cachedAccessToken;
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  const accountsBaseUrl = (
    spotifyTestMode
      ? fakeSpotifyBaseUrl
      : process.env.SPOTIFY_ACCOUNTS_BASE_URL || "https://accounts.spotify.com"
  ).replace(/\/+$/, "");

  if (
    (!clientId || !clientSecret) &&
    !spotifyTestMode &&
    !process.env.SPOTIFY_ACCOUNTS_BASE_URL
  ) {
    throw new Error("Spotify configuration missing");
  }
  if (Boolean(clientId) !== Boolean(clientSecret)) {
    throw new Error("Spotify client ID and secret must both be configured");
  }

  const tokenHeaders = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  if (clientId && clientSecret) {
    tokenHeaders.Authorization =
      "Basic " + Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  }

  const tokenResponse = await fetch(`${accountsBaseUrl}/api/token`, {
    method: "POST",
    headers: tokenHeaders,
    body: new URLSearchParams({
      grant_type: "client_credentials",
    }),
  });

  if (!tokenResponse.ok) {
    throw new Error(`Spotify authentication failed: ${tokenResponse.status}`);
  }

  const tokenData = await tokenResponse.json();

  if (
    typeof tokenData.access_token !== "string" ||
    !tokenData.access_token ||
    !Number.isFinite(tokenData.expires_in) ||
    tokenData.expires_in <= 0
  ) {
    throw new Error("Invalid Spotify token response");
  }

  cachedAccessToken = tokenData.access_token;

  // Refresh at least 60 seconds before expiration
  const lifetimeSeconds = Math.max(0, tokenData.expires_in - 60);

  tokenExpiresAt = Date.now() + lifetimeSeconds * 1000;

  return cachedAccessToken;
}

// Search Spotify tracks
router.get("/search", async (req, res) => {
  if (req.get("X-Public-Request") === "1" && !req.session?.joinedRoomId) {
    return res.status(403).json({
      error: "Please join a room first",
    });
  }

  try {
    const q = req.query.q;

    if (typeof q !== "string" || !q.trim()) {
      return res.status(400).json({
        error: "Search query is required",
      });
    }

    const query = q.trim();

    if (query.length > 200) {
      return res.status(400).json({
        error: "Search query is too long",
      });
    }

    const accessToken = await getAppAccessToken();

    const searchParams = new URLSearchParams({
      q: query,
      type: "track",
      limit: "10",
    });
    const spotifyApiBaseUrl = (
      spotifyTestMode
        ? fakeSpotifyBaseUrl
        : process.env.SPOTIFY_API_BASE_URL || "https://api.spotify.com"
    ).replace(/\/+$/, "");
    const searchUrl = `${spotifyApiBaseUrl}/v1/search?${searchParams}`;

    console.info(
      spotifyTestMode
        ? "Searching fake Spotify for:"
        : "Searching Spotify for:",
      {
        method: "GET",
        url: searchUrl,
      },
    );

    const searchResponse = await fetch(searchUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!searchResponse.ok) {
      console.error("Spotify search failed:", searchResponse.status);

      return res.status(502).json({
        error: "Spotify search failed",
      });
    }

    const data = await searchResponse.json();

    if (!Array.isArray(data?.tracks?.items)) {
      return res.status(502).json({
        error: "Invalid Spotify search response",
      });
    }

    const songs = data.tracks.items
      .filter(
        (track) =>
          typeof track?.id === "string" &&
          typeof track?.name === "string" &&
          Array.isArray(track?.artists) &&
          Number.isFinite(track?.duration_ms),
      )
      .map((track) => ({
        spotifyId: track.id,
        title: track.name,
        artist: track.artists
          .map((artist) => artist.name)
          .filter(Boolean)
          .join(", "),
        durationMs: track.duration_ms,
        imageUrl: track.album?.images?.[0]?.url || null,
        spotifyUrl: track.external_urls?.spotify || null,
      }));

    return res.status(200).json(songs);
  } catch (error) {
    console.error("Spotify search error:", error);

    return res.status(502).json({
      error: "Failed to search Spotify",
    });
  }
});

module.exports = router;

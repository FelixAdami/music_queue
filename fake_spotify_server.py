import os

from flask import Flask, jsonify, request


RECORDED_SONGS = [
    {
        "spotifyId": "6dGnYIeXmHdcikdzNNDMm2",
        "title": "Here Comes The Sun - Remastered 2009",
        "artist": "The Beatles",
        "durationMs": 185733,
        "imageUrl": "https://i.scdn.co/image/ab67616d0000b273dc30583ba717007b00cceb25",
        "spotifyUrl": "https://open.spotify.com/track/6dGnYIeXmHdcikdzNNDMm2",
    },
    {
        "spotifyId": "7iN1s7xHE4ifF5povM6A48",
        "title": "Let It Be - Remastered 2009",
        "artist": "The Beatles",
        "durationMs": 243026,
        "imageUrl": "https://i.scdn.co/image/ab67616d0000b27384243a01af3c77b56fe01ab1",
        "spotifyUrl": "https://open.spotify.com/track/7iN1s7xHE4ifF5povM6A48",
    },
    {
        "spotifyId": "1eT2CjXwFXNx6oY5ydvzKU",
        "title": "Hey Jude",
        "artist": "The Beatles",
        "durationMs": 238854,
        "imageUrl": "https://i.scdn.co/image/ab67616d0000b27330503dbc30e621c96913379b",
        "spotifyUrl": "https://open.spotify.com/track/1eT2CjXwFXNx6oY5ydvzKU",
    },
    {
        "spotifyId": "2EqlS6tkEnglzr7tkKAAYD",
        "title": "Come Together - Remastered 2009",
        "artist": "The Beatles",
        "durationMs": 259946,
        "imageUrl": "https://i.scdn.co/image/ab67616d0000b273dc30583ba717007b00cceb25",
        "spotifyUrl": "https://open.spotify.com/track/2EqlS6tkEnglzr7tkKAAYD",
    },
    {
        "spotifyId": "1tdltVUBkiBCW1C3yB4zyD",
        "title": "Yellow Submarine",
        "artist": "The Beatles",
        "durationMs": 159160,
        "imageUrl": "https://i.scdn.co/image/ab67616d0000b273d807dd713cdfbeed142881e2",
        "spotifyUrl": "https://open.spotify.com/track/1tdltVUBkiBCW1C3yB4zyD",
    },
    {
        "spotifyId": "65vdMBskhx3akkG9vQlSH1",
        "title": "And I Love Her - Remastered 2009",
        "artist": "The Beatles",
        "durationMs": 149693,
        "imageUrl": "https://i.scdn.co/image/ab67616d0000b273e230f303815e82a86713eedd",
        "spotifyUrl": "https://open.spotify.com/track/65vdMBskhx3akkG9vQlSH1",
    },
    {
        "spotifyId": "3Am0IbOxmvlSXro7N5iSfZ",
        "title": "Strawberry Fields Forever - Remastered 2009",
        "artist": "The Beatles",
        "durationMs": 247320,
        "imageUrl": "https://i.scdn.co/image/ab67616d0000b273692d9189b2bd75525893f0c1",
        "spotifyUrl": "https://open.spotify.com/track/3Am0IbOxmvlSXro7N5iSfZ",
    },
    {
        "spotifyId": "389QX9Q1eUOEZ19vtzzI9O",
        "title": "While My Guitar Gently Weeps - Remastered 2009",
        "artist": "The Beatles",
        "durationMs": 285000,
        "imageUrl": "https://i.scdn.co/image/ab67616d0000b2734ce8b4e42588bf18182a1ad2",
        "spotifyUrl": "https://open.spotify.com/track/389QX9Q1eUOEZ19vtzzI9O",
    },
    {
        "spotifyId": "3m7V717IKZqZLW5qUIOxdD",
        "title": "Hey Jude - Remastered 2009",
        "artist": "The Beatles",
        "durationMs": 431333,
        "imageUrl": "https://i.scdn.co/image/ab67616d0000b2736e3d3c964df32136fb1cd594",
        "spotifyUrl": "https://open.spotify.com/track/3m7V717IKZqZLW5qUIOxdD",
    },
    {
        "spotifyId": "5GjPQ0eI7AgmOnADn1EO6Q",
        "title": "Eleanor Rigby - Remastered 2009",
        "artist": "The Beatles",
        "durationMs": 126533,
        "imageUrl": "https://i.scdn.co/image/ab67616d0000b27328b8b9b46428896e6491e97a",
        "spotifyUrl": "https://open.spotify.com/track/5GjPQ0eI7AgmOnADn1EO6Q",
    },
]
app = Flask(__name__)


@app.post("/api/token")
def create_token():
    return jsonify(
        access_token="fake-spotify-access-token",
        token_type="Bearer",
        expires_in=3600,
    )


@app.get("/v1/search")
def search_tracks():
    query = request.args.get("q", "").strip()
    if not query:
        return (
            jsonify(error={"status": 400, "message": "Missing required parameter: q"}),
            400,
        )

    if request.args.get("type", "track") != "track":
        return (
            jsonify(error={"status": 400, "message": "Only track searches are supported"}),
            400,
        )

    try:
        limit = int(request.args.get("limit", "10"))
        offset = int(request.args.get("offset", "0"))
    except ValueError:
        return (
            jsonify(error={"status": 400, "message": "limit and offset must be integers"}),
            400,
        )

    if not 1 <= limit <= 50 or offset < 0:
        return (
            jsonify(error={"status": 400, "message": "Invalid limit or offset"}),
            400,
        )

    tracks = [
        {
            "id": song["spotifyId"],
            "name": song["title"],
            "artists": [{"name": song["artist"]}],
            "duration_ms": song["durationMs"],
            "album": {
                "images": [{"url": song["imageUrl"]}] if song.get("imageUrl") else []
            },
            "external_urls": (
                {"spotify": song["spotifyUrl"]} if song.get("spotifyUrl") else {}
            ),
        }
        for song in RECORDED_SONGS[offset : offset + limit]
    ]

    return jsonify(
        tracks={
            "items": tracks,
            "limit": limit,
            "offset": offset,
            "total": len(RECORDED_SONGS),
            "next": None,
            "previous": None,
            "href": request.base_url,
        }
    )


@app.get("/v1/tracks/<spotify_id>")
def get_track(spotify_id):
    song = next(
        (song for song in RECORDED_SONGS if song["spotifyId"] == spotify_id),
        None,
    )
    if song is None:
        return jsonify(error={"status": 404, "message": "Track not found"}), 404

    return jsonify(
        id=song["spotifyId"],
        name=song["title"],
        artists=[{"name": song["artist"]}],
        duration_ms=song["durationMs"],
        album={
            "images": [{"url": song["imageUrl"]}] if song.get("imageUrl") else []
        },
        external_urls=(
            {"spotify": song["spotifyUrl"]} if song.get("spotifyUrl") else {}
        ),
    )


if __name__ == "__main__":
    app.run(
        host=os.environ.get("FAKE_SPOTIFY_HOST", "127.0.0.1"),
        port=int(os.environ.get("FAKE_SPOTIFY_PORT", "5001")),
        debug=False,
    )


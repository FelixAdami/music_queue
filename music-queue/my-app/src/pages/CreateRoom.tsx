import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ApiError,
  createRoom,
  getCurrentSpotifyUser,
  startSpotifyLogin,
  type SpotifyUser,
} from "../api/client";
import "../style/CreateRoom.css";

const AVAILABLE_GENRES = [
  "Pop",
  "Rock",
  "Metal",
  "Hip-Hop & Rap",
  "R&B",
  "Soul & Funk",
  "Electronic & Dance",
  "Jazz",
  "Blues",
  "Classical",
  "Country",
  "Folk & Acoustic",
  "Latin",
  "Reggae & Caribbean",
  "Punk",
  "Alternative",
  "Indie",
  "Ambient",
];

function CreateRoom() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [spotifyUser, setSpotifyUser] = useState<SpotifyUser | null>(null);
  const [checkingSpotify, setCheckingSpotify] = useState(true);
  const [roomName, setRoomName] = useState("");
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [error, setError] = useState(() =>
    searchParams.get("spotify") === "denied"
      ? "Spotify connection was cancelled. Connect Spotify to host a room."
      : "",
  );
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [smartQueueEnabled, setSmartQueueEnabled] = useState(false);

  function toggleGenre(genre: string) {
    setSelectedGenres((currentGenres) =>
      currentGenres.includes(genre)
        ? currentGenres.filter((g) => g !== genre)
        : [...currentGenres, genre],
    );
  }

  useEffect(() => {
    let isCurrentRequest = true;

    getCurrentSpotifyUser()
      .then((user) => {
        if (isCurrentRequest) {
          setSpotifyUser(user);
        }
      })
      .catch((requestError: unknown) => {
        if (!isCurrentRequest) return;

        setSpotifyUser(null);

        if (
          !(requestError instanceof ApiError && requestError.status === 401)
        ) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Could not check your Spotify connection.",
          );
        }
      })
      .finally(() => {
        if (isCurrentRequest) {
          setCheckingSpotify(false);
        }
      });

    return () => {
      isCurrentRequest = false;
    };
  }, [searchParams]);

  async function handleCreateRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const trimmedName = roomName.trim();

    if (!trimmedName) {
      setError("Enter a party name before creating the room.");
      return;
    }

    setCreatingRoom(true);

    try {
      const room = await createRoom(
        trimmedName,
        selectedGenres,
        smartQueueEnabled,
      );

      navigate(`/room/${encodeURIComponent(room._id)}`);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not create the room. Please try again.",
      );
    } finally {
      setCreatingRoom(false);
    }
  }

  if (checkingSpotify) {
    return (
      <main className="app-page create-room-page">
        <div className="create-room-content">
          <section
            className="app-surface create-room-card"
            aria-labelledby="create-room-title"
          >
            <p className="app-eyebrow create-room-eyebrow">
              Spotify setup
            </p>

            <h1 id="create-room-title" className="app-display-title">
              Create a music room
            </h1>

            <p className="create-room-status" role="status">
              Checking your Spotify connection...
            </p>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="app-page create-room-page">
      <div className="create-room-content">
        <section
          className="app-surface create-room-card"
          aria-labelledby="create-room-title"
        >
          <p className="app-eyebrow create-room-eyebrow">
            Spotify setup
          </p>

          <h1 id="create-room-title" className="app-display-title">
            Create a music room
          </h1>

          {error && (
            <p className="create-room-error" role="alert">
              {error}
            </p>
          )}

          {!spotifyUser ? (
            <div className="create-room-body">
              <p>Connect Spotify to create and host a room.</p>

              <button
                className="create-room-button"
                type="button"
                onClick={startSpotifyLogin}
              >
                Connect Spotify
              </button>
            </div>
          ) : (
            <>
              <p className="create-room-status">
                {spotifyUser.testMode
                  ? "Test mode is enabled. No Spotify login is required."
                  : `Connected to Spotify as ${spotifyUser.displayName || spotifyUser.id}.`}
              </p>

              <form
                className="create-room-form"
                onSubmit={handleCreateRoom}
              >
                <label htmlFor="party-name">Party name</label>

                <input
                  id="party-name"
                  name="partyName"
                  value={roomName}
                  onChange={(event) => setRoomName(event.target.value)}
                  maxLength={100}
                  required
                />

                <fieldset className="genre-selection mb-4">
                  <legend className="genre-legend mb-2">
                    Choose optional music genres
                  </legend>

                  <p className="genre-description mb-3">
                    Select the genres allowed in your music room.
                  </p>

                  <div className="genre-options d-flex flex-wrap gap-2">
                    {AVAILABLE_GENRES.map((genre) => (
                      <label
                        key={genre}
                        className={`genre-option ${
                          selectedGenres.includes(genre) ? "selected" : ""
                        }`}
                      >
                        <input
                          className="form-check-input"
                          type="checkbox"
                          value={genre}
                          checked={selectedGenres.includes(genre)}
                          onChange={() => toggleGenre(genre)}
                        />

                        <span>{genre}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                {/* Smart Queue setting */}
                <div
                  className={`smart-queue-option ${
                    smartQueueEnabled ? "enabled" : ""
                  }`}
                >
                  <div className="smart-queue-info">
                    <span id="smart-queue-label" className="smart-queue-title">
                      Smart Queue
                    </span>

                    <p id="smart-queue-description">
                      Songs requested by multiple guests move
                      forward in the queue.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={smartQueueEnabled}
                    aria-labelledby="smart-queue-label"
                    aria-describedby="smart-queue-description"
                    className={`smart-queue-switch ${
                      smartQueueEnabled ? "active" : ""
                    }`}
                    onClick={() =>
                      setSmartQueueEnabled((current) => !current)
                    }
                  >
                    <span className="smart-queue-switch-thumb" />
                  </button>
                </div>

                <button
                  className="create-room-button"
                  type="submit"
                  disabled={creatingRoom}
                >
                  {creatingRoom ? "Creating room..." : "Create music room"}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export default CreateRoom;
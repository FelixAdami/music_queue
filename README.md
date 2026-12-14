
# 🎵 Music Queue

A collaborative music queue application that allows users to create shared music sessions, join rooms and add songs to a common queue through Spotify integration.

The project combines a microservice-based backend, AI-powered music analysis and containerized infrastructure to provide an interactive music experience.

## ✨ Features

- Collaborative music rooms
- Host and guest functionality
- Spotify authentication and API integration
- Song search and queue management
- Shared music playback
- AI-powered genre analysis
- Session management
- Remote access through Cloudflare Tunnel

## 🛠️ Tech Stack


### Frontend

![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)


### Backend

![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=flat-square&logo=mongodb&logoColor=white)
![RabbitMQ](https://img.shields.io/badge/RabbitMQ-FF6600?style=flat-square&logo=rabbitmq&logoColor=white)

### Infrastructure & DevOps

![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)
![NGINX](https://img.shields.io/badge/NGINX-009639?style=flat-square&logo=nginx&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare-F38020?style=flat-square&logo=cloudflare&logoColor=white)

### Integrations & Testing

![Spotify](https://img.shields.io/badge/Spotify_API-1DB954?style=flat-square&logo=spotify&logoColor=white)
![LM Studio](https://img.shields.io/badge/LM_Studio-6C47FF?style=flat-square)
![Locust](https://img.shields.io/badge/Locust-00A67E?style=flat-square)


## 📸 Screenshots

### Host Dashboard

Manage music sessions, control playback and share rooms via QR codes.

![Host Dashboard](docs/screenshots/host-dashboard-blurry.png)

### Guest View

Join a shared session and add songs to the queue.

![Guest View](docs/screenshots/guest-view.png)

### Spotify Song Search

Search for tracks and add them to the shared music queue.

![Song Search](docs/screenshots/song-search.png)

### AI-Powered Genre & Theme Analysis

Analyze song lyrics using a locally hosted large language model to identify musical genres and lyrical themes.

![Genre Analysis](docs/screenshots/genre-analysis.png)


## 🏗️ System Architecture

The application follows a microservice-based architecture, separating session management, playback logic and AI-powered genre analysis into independent services.

```mermaid
flowchart TD
    U[Users] --> CF[Cloudflare Tunnel]
    CF --> GW[NGINX API Gateway]
    L[Local Host] --> GW

    GW --> FE[Frontend]
    GW --> SM[Session Management]
    GW --> PS[Playback Service]
    GW --> GS[Genre Service]

    SM <--> MQ[RabbitMQ]
    PS <--> MQ

    SM --> DB[(MongoDB)]
    PS --> DB
    PS --> SP[Spotify API]
    PS --> GS
    GS --> AI[LM Studio]
```

### Services

| Service | Responsibility |
|---|---|
| Frontend | User interface and interaction |
| API Gateway | Request routing and access control |
| Session Management | Room and session lifecycle |
| Playback Service | Spotify integration, queue and playback management |
| Genre Service | AI-powered music genre analysis |
| RabbitMQ | Asynchronous inter-service communication |
| MongoDB | Persistent data storage |

## 📁 Project Structure

```text
music_queue/
├── music-queue/
├── session-management/
│   └── .env.example
├── playback-logic/
│   └── .env.example
├── llm-service/
├── api-gateway/
├── docs/
│   └── screenshots/
├── .gitignore
├── docker-compose.yml
└── README.md
```

## 🔐 Security

The application incorporates several security mechanisms:

- Spotify OAuth authentication
- Session-based authentication
- Restricted public API access
- Isolation of internal services
- Environment-based configuration
- API gateway access control

## 📈 Performance & Load Testing

Locust is used to simulate concurrent users and evaluate application performance under realistic workloads.

Test scenarios include:

- Joining music rooms
- Searching for songs
- Adding songs to the queue
- Retrieving room status

Current optimization efforts focus on:

- Reducing unnecessary Spotify API requests
- Improving response times
- Handling concurrent users
- Managing external API rate limits
- Improving service reliability

## 🚀 Getting Started

### Prerequisites

- Git
- Docker Engine or Docker Desktop with Docker Compose v2
- Spotify Developer account and registered application
- Spotify Premium account and an available Spotify playback device
- MongoDB or MongoDB Atlas with appropriate database permissions
- LM Studio with a compatible local model (default: `google/gemma-4-e2b`)

### 1. Clone the repository

```bash
git clone https://github.com/FelixAdami/music_queue.git
cd music_queue
```

### 2. Configure environment variables

For a fresh installation, copy the templates using Git Bash or a Unix shell. Do not overwrite existing configuration files.

```bash
cp -n session-management/.env.example session-management/.env
cp -n playback-logic/.env.example playback-logic/.env
```

Fill in the private files locally:

| Variable | Service | Description |
|---|---|---|
| `MONGODB_URI` | Session management | MongoDB connection URI |
| `PLAYBACK_MONGODB_URI` | Playback | MongoDB connection URI |
| `SESSION_SECRET` | Both | Private session signing secret |
| `INTERNAL_SERVICE_TOKEN` | Both | Private internal authentication token |
| `SESSION_COLLECTION` | Session management | Optional session collection (default: sessions) |
| `SPOTIFY_CLIENT_ID` | Playback | Spotify application client ID |
| `SPOTIFY_CLIENT_SECRET` | Playback | Spotify application client secret |
| `SPOTIFY_REDIRECT_URI` | Playback | Registered OAuth callback URL |
| `TOKEN_ENCRYPTION_KEY` | Playback | Private 32-byte encryption key encoded as 64 hexadecimal characters |

Use identical values across both services for SESSION_SECRET and INTERNAL_SERVICE_TOKEN, but generate a distinct random secret for each purpose. Use separate least-privilege database credentials where possible. Generate the encryption key locally using a secure random generator (for example, `openssl rand -hex 32` if OpenSSL is installed). Keep existing encryption keys when reusing stored tokens.

Never commit real .env files, credentials or generated secrets. Docker Compose supplies the internal service URLs and ports.

### 3. Configure Spotify

- Create an application in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
- Copy its client ID and secret into the playback environment file.
- Register `http://127.0.0.1:3000/auth/callback` as the local redirect URI and use exactly the same value in SPOTIFY_REDIRECT_URI.
- Use an authorized Spotify account and open Spotify on a playback device.

### 4. Configure LM Studio

- Install LM Studio and load the configured Gemma model.
- Start its local API server on port 1234.
- Ensure Docker can reach the API at `http://host.docker.internal:1234`. On Linux, additional host/network configuration may be needed.
- If necessary, override LM_STUDIO_URL and LM_STUDIO_MODEL in a private root .env file. Keep the model server off the public internet.

### 5. Start locally

```bash
docker compose up --build -d
docker compose ps
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

### 6. Optional: enable remote guest access

```bash
docker compose --profile tunnel up -d cloudflared
docker compose logs -f cloudflared
```

The tunnel logs show the temporary public URL. Create a room and share its guest invitation link or QR code with intended participants only. Keep host operations local. Temporary URLs may change after restarting the tunnel.

This setup is intended for development and demonstrations, not a hardened production deployment. Review broker credentials, access controls and rate limits before exposing the application.

### 7. Troubleshooting and shutdown

```bash
docker compose ps
docker compose logs --tail=100 session-management
docker compose logs --tail=100 playback-service
```

Check environment variables, database connectivity and service health if startup fails. Redact secrets before sharing logs.

Stop the tunnel when it is no longer needed:

```bash
docker compose --profile tunnel stop cloudflared
```

Stop the application without deleting persistent volumes:

```bash
docker compose --profile tunnel down
```

## 👥 Development

This project is developed collaboratively, with a focus on backend engineering, distributed systems, AI integration and scalable application architecture.

## 📌 Project Status

🚧 Currently under active development.

Ongoing work focuses on performance optimization, security, reliability and improving the overall user experience.

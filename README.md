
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
├── playback-logic/
├── llm-service/
├── api-gateway/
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

- Docker and Docker Compose
- Spotify Developer account
- MongoDB database
- LM Studio for AI-powered genre analysis

### Installation

Clone the repository:

```bash
git clone https://github.com/FelixAdami/music_queue.git
cd music_queue
```

Configure the required environment variables for the session management and playback services.

Start the application:

```bash
docker compose up --build
```

Access the application at:

http://localhost:3000

## 👥 Development

This project is developed collaboratively, with a focus on backend engineering, distributed systems, AI integration and scalable application architecture.

## 📌 Project Status

🚧 Currently under active development.

Ongoing work focuses on performance optimization, security, reliability and improving the overall user experience.

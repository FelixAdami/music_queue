import os
import random
from locust import HttpUser, task, between
from locust.exception import StopUser

ROOM_ID = os.environ["ROOM_ID"]

SEARCH_TERMS = [
    "Eminem",
    "Coldplay",
    "Rihanna",
    "Avicii",
    "Queen",
    "Drake",
    "The Weeknd",
    "David Guetta",
    "Linkin Park",
    "AC DC"
]


class GuestUser(HttpUser):

    wait_time = between(2, 5)

    def on_start(self):
        self.songs = []

        self.client.get(
            f"/join/{ROOM_ID}",
            name="/join/:id"
        )

        response = self.client.post(
            f"/api/rooms/{ROOM_ID}/join",
            name="/api/rooms/:id/join"
        )

        if not response.ok:
            raise StopUser()

    @task(6)
    def check_room_status(self):
        self.client.get(
            f"/api/rooms/{ROOM_ID}/status",
            name="/api/rooms/:id/status"
        )

    @task(3)
    def search_songs(self):
        query = random.choice(SEARCH_TERMS)

        response = self.client.get(
            "/api/spotify/search",
            params={"q": query},
            name="/api/spotify/search"
        )

        if response.ok:
            self.songs = response.json()

    @task(1)
    def add_song(self):
        if not self.songs:
            return

        song = random.choice(self.songs)

        with self.client.post(
            f"/api/rooms/{ROOM_ID}/songs/from-spotify",
            json={"spotifyId": song["spotifyId"]},
            name="/api/rooms/:id/songs/from-spotify",
            catch_response=True
        ) as response:

            if response.status_code == 409:
                if response.json().get("code") == "DUPLICATE_SONG":
                    response.success()
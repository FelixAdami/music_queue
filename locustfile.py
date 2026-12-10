import os
import random
import time

from locust import HttpUser, task, between
from locust.exception import StopUser

ROOM_ID = os.environ["ROOM_ID"]

SEARCH_TERMS = [
    "Eminem", "Coldplay", "Rihanna", "Avicii",
    "Queen", "Drake", "The Weeknd", "David Guetta",
    "Linkin Park", "AC DC", "Adele", "Ed Sheeran",
    "Taylor Swift", "Bruno Mars", "Beyonce", "Metallica",
    "Nirvana", "Oasis", "Radiohead", "Imagine Dragons",
    "Kanye West", "Travis Scott", "Post Malone", "Sia",
    "Dua Lipa", "Lady Gaga", "Justin Bieber", "Shakira",
    "Michael Jackson", "Elton John", "The Beatles",
    "Pink Floyd", "Rolling Stones", "U2", "ABBA",
    "Daft Punk", "Calvin Harris", "Kygo", "Martin Garrix",
    "Alan Walker", "Pitbull", "Flo Rida", "Usher",
    "Chris Brown", "Jay Z", "50 Cent", "Snoop Dogg",
    "Kendrick Lamar", "J Cole", "Ariana Grande",
    "Billie Eilish", "Olivia Rodrigo", "Harry Styles",
    "Maroon 5", "OneRepublic", "Green Day", "Bon Jovi",
    "Red Hot Chili Peppers", "Guns N Roses", "The Killers"
]


class GuestUser(HttpUser):

    wait_time = between(0.5, 1)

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

        now = time.monotonic()

        self.next_status = now + random.uniform(0, 5)
        self.next_search = now + random.uniform(0, 40)
        self.next_add = now + random.uniform(0, 120)

    @task
    def guest_activity(self):
        now = time.monotonic()

        if now >= self.next_status:
            self.check_room_status()
            self.next_status = time.monotonic() + random.uniform(3, 5)

        if now >= self.next_search:
            self.search_songs()
            self.next_search = time.monotonic() + random.uniform(20, 40)

        if now >= self.next_add:
            self.add_song()
            self.next_add = time.monotonic() + random.uniform(60, 120)

    def check_room_status(self):
        self.client.get(
            f"/api/rooms/{ROOM_ID}/status",
            name="/api/rooms/:id/status"
        )

    def search_songs(self):
        query = random.choice(SEARCH_TERMS)

        response = self.client.get(
            "/api/spotify/search",
            params={"q": query},
            name="/api/spotify/search"
        )

        if response.ok:
            self.songs = response.json()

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
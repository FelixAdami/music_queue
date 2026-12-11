import random

from locust import HttpUser, task, between
from locustfile import HostUser, GuestUser


SONGS = [
    {"title": "Lose Yourself", "artist": "Eminem"},
    {"title": "Yellow", "artist": "Coldplay"},
    {"title": "Hello", "artist": "Adele"},
    {"title": "Numb", "artist": "Linkin Park"},
    {"title": "Wonderwall", "artist": "Oasis"},
    {"title": "Billie Jean", "artist": "Michael Jackson"},
    {"title": "Hey Jude", "artist": "The Beatles"},
    {"title": "Believer", "artist": "Imagine Dragons"},
    {"title": "Shape of You", "artist": "Ed Sheeran"},
    {"title": "Someone Like You", "artist": "Adele"},
    {"title": "Creep", "artist": "Radiohead"},
    {"title": "Halo", "artist": "Beyonce"},
    {"title": "Yesterday", "artist": "The Beatles"},
    {"title": "Fix You", "artist": "Coldplay"},
    {"title": "In the End", "artist": "Linkin Park"}
]


class AIUser(HttpUser):

    weight = 1
    wait_time = between(10, 20)

    @task
    def analyze_song(self):

        song = random.choice(SONGS)

        with self.client.post(
            "/api/v1/genre/analyze",
            json=song,
            name="/api/v1/genre/analyze",
            timeout=185,
            catch_response=True
        ) as response:

            if response.status_code != 200:
                response.failure(
                    f"AI analysis failed: {response.status_code}"
                )
                return

            try:
                result = response.json()
            except ValueError:
                response.failure("Invalid JSON response")
                return

            if (
                not isinstance(result, dict)
                or not isinstance(result.get("genres"), list)
                or not isinstance(result.get("themes"), list)
            ):
                response.failure("Invalid AI analysis result")
                return

            response.success()
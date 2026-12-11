import random

from locust import HttpUser, constant, events, task
from locust.exception import StopUser
from requests.exceptions import RequestException

room = []
room_clients = {}


def get_room_id():
    return random.choice(room)


@events.test_stop.add_listener
def tear_down_environment(environment, **kwargs):
    try:
        for room_id, client in list(room_clients.items()):
            try:
                with client.delete(
                    f"/api/rooms/{room_id}",
                    name="/api/rooms/:id",
                    catch_response=True,
                ) as response:
                    if response.status_code == 200:
                        response.success()
                    else:
                        response.failure(
                            f"Failed to delete room {room_id} during teardown"
                        )
                        print(
                            f"Failed to delete room {room_id} during teardown: "
                            f"HTTP {response.status_code}"
                        )
            except RequestException as error:
                print(
                    f"Failed to delete room {room_id} during teardown: {error}"
                )
    finally:
        room.clear()
        room_clients.clear()


class HostUser(HttpUser):
    weight = 1
    wait_time = constant(3)

    def on_start(self):
        self.room_ids = []
        response = self.client.get("/api/spotify/me")
        if response.status_code != 200:
            raise StopUser("Could not establish the test host session")
        if response.json().get("testMode") is not True:
            raise StopUser("Could not establish the test host session")

    @task
    def create_room(self):
        response = self.client.post(
            "/api/rooms",
            json={"name": "Locust Test Room"},
        )
        if response.status_code != 201:
            raise StopUser("Failed to create room")

        room_id = response.json()["_id"]
        room.append(room_id)
        self.room_ids.append(room_id)
        room_clients[room_id] = self.client

    #def on_stop(self):
    #    for room_id in self.room_ids:
    #        response = self.client.delete(f"/api/rooms/{room_id}")
    #        if response.status_code != 200:
    #            print(f"Failed to delete room {room_id} during teardown")


class GuestUser(HttpUser):
    weight = 10
    wait_time = constant(3)

    def on_start(self):
        self.room_id = None
        self.search_results = []

    @task
    def join_room(self):
        if not room:
            return

        room_id = get_room_id()
        response = self.client.post(
            f"/api/rooms/{room_id}/join",
            name="/api/rooms/:id/join",
        )
        if response.status_code != 200:
            raise StopUser(f"Failed to join room {room_id}")

        self.room_id = room_id
        self.search_results = []

    @task
    def search_tracks(self):
        if not self.room_id:
            return

        response = self.client.get(
            "/api/spotify/search",
            params={"q": "beatles"},
        )
        if response.status_code != 200:
            raise StopUser("Failed to search tracks")

        results = response.json()
        if not isinstance(results, list):
            raise StopUser("Spotify search returned an invalid result list")

        self.search_results = results

    @task(2)
    def add_song(self):
        if not self.room_id or not self.search_results:
            return

        song = random.choice(self.search_results)
        with self.client.post(
            f"/api/rooms/{self.room_id}/songs/from-spotify",
            json={"spotifyId": song["spotifyId"]},
            name="/api/rooms/:id/songs/from-spotify",
            catch_response=True,
        ) as response:
            if response.status_code in (200, 201):
                return
            if (
                response.status_code == 409
                and response.json().get("code") == "DUPLICATE_SONG"
            ):
                response.success()
                return

            response.failure(f"Failed to add song to room {self.room_id}")
            raise StopUser(f"Failed to add song to room {self.room_id}")

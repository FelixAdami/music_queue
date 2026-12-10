import os
from locust import HttpUser, task, between

ROOM_ID = os.environ["ROOM_ID"]


class GuestUser(HttpUser):

    wait_time = between(2, 5)

    def on_start(self):
        self.client.get(
            f"/join/{ROOM_ID}",
            name="/join/:id"
        )

        self.client.post(
            f"/api/rooms/{ROOM_ID}/join",
            name="/api/rooms/:id/join"
        )

    @task
    def check_room_status(self):
        self.client.get(
            f"/api/rooms/{ROOM_ID}/status",
            name="/api/rooms/:id/status"
        )
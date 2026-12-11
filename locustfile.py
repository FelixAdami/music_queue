import os
import random
import time

from locust import HttpUser, task, between
from locust.exception import StopUser

room = []

def get_room_id():
    return random.choice(room)

@events.test_stop.add_listener
def tear_down_environment(environment, **kwargs):
    for room_id in room:
        response = environment.runner.client.delete(f"/api/room/{room_id}")
        if response.status_code != 200:
            print(f"Failed to delete room {room_id} during teardown")
    # Clear the room list when the test stops
    room.clear()

class HostUser(HttpUser):
    weight = 1

    @task
    def create_room(self):
        response = self.client.post("/api/room")
        if response.status_code == 201:
            room_id = response.json()["roomId"]
            room.append(room_id)
            self.room_id = room_id
        else:
            raise StopUser("Failed to create room")

class GuestUser(HttpUser):
    weight = 10

    @task
    def join_room(self):
        if not room:
            raise StopUser("No rooms available to join")
        room_id = get_room_id()
        response = self.client.post(f"/api/room/{room_id}/join")
        if response.status_code != 200:
            raise StopUser(f"Failed to join room {room_id}")

    
    


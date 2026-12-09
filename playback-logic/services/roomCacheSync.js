const { getAllRooms } = require("./sessionClient");
const LocalRoom = require("../models/Rooms");

async function synchronizeRoomCache() {
  const sourceRooms = await getAllRooms();

  const rooms = sourceRooms.map((room) => {
    if (
      !room ||
      typeof room !== "object" ||
      room._id == null ||
      typeof room.name !== "string" ||
      !room.name.trim()
    ) {
      throw new Error("Session management returned an invalid room");
    }

    return {
      _id: String(room._id),
      name: room.name,
    };
  });

  await LocalRoom.deleteMany({});

  if (rooms.length > 0) {
    await LocalRoom.insertMany(rooms, { ordered: true });
  }

  console.log(
    "Synchronized " + rooms.length + " rooms from session management"
  );
}

module.exports = { synchronizeRoomCache };
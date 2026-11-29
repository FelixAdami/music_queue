const mongoose = require("mongoose");
const Song = require("../models/Song");

async function deleteSongsForRoom(roomId) {
  if (!mongoose.isValidObjectId(roomId)) {
    const error = new Error("Invalid room ID");
    error.statusCode = 400;
    throw error;
  }

  const result = await Song.deleteMany({ roomId });
  return result.deletedCount;
}

module.exports = { deleteSongsForRoom };
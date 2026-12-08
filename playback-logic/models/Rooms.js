const mongoose = require("mongoose");

const roomSchema = new mongoose.Schema({
  // Add a unique identifier for the room
  // (the one already in the other microservice)
  _id: {
    type: String,
    required: true,
  },

  name: {
    type: String,
    required: true,
    trim: true,
  },

  // do we also need to store host?
  //  hostSpotifyId: {
  //    type: String,
  //    required: true,
  //  },
});

module.exports = mongoose.model("Room", roomSchema);

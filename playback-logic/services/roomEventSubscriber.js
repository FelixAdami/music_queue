const amqp = require("amqplib");
const Room = require("../models/Rooms");
const { synchronizeRoomCache } = require("./roomCacheSync");
const { Room: RemoteRoom } = require("./sessionClient");

const EXCHANGE_NAME = "room.events";
const EXCHANGE_TYPE = "topic";
const QUEUE_NAME = "playback.room-cache";
const MAX_RECONNECT_DELAY_MS = 30000;
const ROOM_EVENT_TYPES = new Set(["room.created", "room.deleted"]);
const PERMANENT_ERROR_NAMES = new Set([
  "CastError",
  "StrictModeError",
  "ValidationError",
]);

let connection = null;
let channel = null;
let connecting = null;
let reconnectTimer = null;
let reconnectDelayMs = 1000;
let brokerReady = false;
let consumerReady = false;
let consumeAfterBootstrap = false;
let closing = false;

class InvalidRoomEventError extends Error {}

function isConnected() {
  return consumerReady;
}

function scheduleReconnect() {
  if (closing || reconnectTimer) return;

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect().catch((error) => {
      console.error("RabbitMQ room consumer reconnect failed:", error.message);
      scheduleReconnect();
    });
  }, reconnectDelayMs);
  reconnectDelayMs = Math.min(reconnectDelayMs * 2, MAX_RECONNECT_DELAY_MS);

  if (typeof reconnectTimer.unref === "function") reconnectTimer.unref();
}

function decodeRoomEvent(message) {
  let event;
  try {
    event = JSON.parse(message.content.toString());
  } catch {
    throw new InvalidRoomEventError("Message body is not valid JSON");
  }

  if (
    !event ||
    typeof event !== "object" ||
    !ROOM_EVENT_TYPES.has(event.eventType) ||
    event.eventType !== message.fields.routingKey ||
    typeof event.roomId !== "string" ||
    !event.roomId.trim()
  ) {
    throw new InvalidRoomEventError("Message is not a valid room event");
  }

  if (
    event.eventType === "room.created" &&
    (!event.room ||
      typeof event.room !== "object" ||
      Array.isArray(event.room) ||
      String(event.room._id) !== event.roomId ||
      typeof event.room.name !== "string" ||
      !event.room.name.trim())
  ) {
    throw new InvalidRoomEventError(
      "Room-created event must include a matching room ID and name",
    );
  }

  return event;
}

async function applyRoomEvent(event) {
  let room;

  try {
    room = await RemoteRoom.findById(event.roomId);
  } catch (error) {
    if (error.statusCode !== 404) {
      throw error;
    }

    room = null;
  }

  if (!room) {
    await Room.deleteOne({ _id: event.roomId });
    return;
  }

  await Room.replaceOne(
    { _id: event.roomId },
    {
      _id: event.roomId,
      name: room.name,
    },
    { upsert: true, runValidators: true },
  );
}

async function processMessage(activeChannel, message) {
  try {
    const event = decodeRoomEvent(message);
    await applyRoomEvent(event);
    activeChannel.ack(message);
  } catch (error) {
    const permanent =
      error instanceof InvalidRoomEventError ||
      PERMANENT_ERROR_NAMES.has(error.name);
    console.error(
      permanent
        ? "Rejecting invalid RabbitMQ room event:"
        : "Room event processing failed; requeueing:",
      error.message,
    );
    try {
      activeChannel.nack(message, false, !permanent);
    } catch (nackError) {
      console.error("Could not nack RabbitMQ room event:", nackError.message);
    }
  }
}

async function startConsumer(activeChannel) {
  if (consumerReady && channel === activeChannel) return;

  await activeChannel.consume(
    QUEUE_NAME,
    (message) => {
      if (message) {
        void processMessage(activeChannel, message);
        return;
      }

      if (channel === activeChannel) {
        console.error("RabbitMQ cancelled the playback room consumer");
        activeChannel.close().catch((error) => {
          console.error("RabbitMQ channel close failed:", error.message);
        });
      }
    },
    { noAck: false },
  );

  if (channel !== activeChannel) {
    throw new Error("RabbitMQ channel closed before consumer setup completed");
  }
  consumerReady = true;
}

async function connect() {
  if (connecting) return connecting;
  if (brokerReady) {
    if (consumeAfterBootstrap && !consumerReady) {
      await startConsumer(channel);
    }
    return channel;
  }
  if (closing) throw new Error("RabbitMQ room consumer is shutting down");

  const url = process.env.RABBITMQ_URL;
  if (!url) throw new Error("RABBITMQ_URL is missing");

  const attempt = (async () => {
    let nextConnection;
    let nextChannel;

    try {
      nextConnection = await amqp.connect(url);
      nextChannel = await nextConnection.createChannel();
      connection = nextConnection;
      channel = nextChannel;
      brokerReady = false;
      consumerReady = false;

      nextConnection.on("error", (error) => {
        console.error("RabbitMQ connection error:", error.message);
      });
      nextConnection.on("close", () => {
        if (connection !== nextConnection) return;
        connection = null;
        channel = null;
        brokerReady = false;
        consumerReady = false;
        scheduleReconnect();
      });
      nextChannel.on("error", (error) => {
        console.error("RabbitMQ room consumer channel error:", error.message);
      });
      nextChannel.on("close", () => {
        if (channel !== nextChannel) return;
        channel = null;
        connection = null;
        brokerReady = false;
        consumerReady = false;
        nextConnection.close().catch((error) => {
          console.error("RabbitMQ connection close failed:", error.message);
        });
        scheduleReconnect();
      });

      await nextChannel.assertExchange(EXCHANGE_NAME, EXCHANGE_TYPE, {
        durable: true,
      });
      await nextChannel.assertQueue(QUEUE_NAME, { durable: true });
      await nextChannel.bindQueue(QUEUE_NAME, EXCHANGE_NAME, "room.created");
      await nextChannel.bindQueue(QUEUE_NAME, EXCHANGE_NAME, "room.deleted");
      await nextChannel.prefetch(1);
      if (channel !== nextChannel) {
        throw new Error("RabbitMQ channel closed before consumer setup completed");
      }
      brokerReady = true;

if (consumeAfterBootstrap) {
  console.log("RabbitMQ reconnected. Synchronizing room cache...");

  await synchronizeRoomCache();

  await startConsumer(nextChannel);
}

reconnectDelayMs = 1000;
return nextChannel;
    } catch (error) {
      if (connection === nextConnection) {
        connection = null;
        channel = null;
        brokerReady = false;
        consumerReady = false;
      }
      if (nextConnection) {
        await nextConnection.close().catch((closeError) => {
          console.error("RabbitMQ connection close failed:", closeError.message);
        });
      }
      throw error;
    }
  })();

  connecting = attempt;
  try {
    return await attempt;
  } catch (error) {
    scheduleReconnect();
    throw error;
  } finally {
    if (connecting === attempt) connecting = null;
  }
}

async function startConsuming() {
  consumeAfterBootstrap = true;
  const activeChannel = await connect();
  if (!consumerReady) await startConsumer(activeChannel);
}

async function close() {
  closing = true;
  consumeAfterBootstrap = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  const activeConnection = connection;
  connection = null;
  channel = null;
  brokerReady = false;
  consumerReady = false;
  if (activeConnection) await activeConnection.close();
}

module.exports = {
  close,
  connect,
  isConnected,
  startConsuming,
};

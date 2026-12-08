const amqp = require("amqplib");
const { randomUUID } = require("crypto");

const EXCHANGE_NAME = "room.events";
const EXCHANGE_TYPE = "topic";
const MAX_RECONNECT_DELAY_MS = 30000;
const ROOM_EVENT_TYPES = new Set(["room.created", "room.deleted"]);

let connection = null;
let channel = null;
let connecting = null;
let reconnectTimer = null;
let reconnectDelayMs = 1000;
let exchangeReady = false;
let closing = false;

function isConnected() {
  return exchangeReady;
}

function scheduleReconnect() {
  if (closing || reconnectTimer) return;

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect().catch((error) => {
      console.error("RabbitMQ reconnect failed:", error.message);
      scheduleReconnect();
    });
  }, reconnectDelayMs);
  reconnectDelayMs = Math.min(reconnectDelayMs * 2, MAX_RECONNECT_DELAY_MS);

  if (typeof reconnectTimer.unref === "function") reconnectTimer.unref();
}

async function connect() {
  if (connecting) return connecting;
  if (channel) return channel;
  if (closing) throw new Error("RabbitMQ publisher is shutting down");

  const url = process.env.RABBITMQ_URL;
  if (!url) throw new Error("RABBITMQ_URL is missing");

  const attempt = (async () => {
    let nextConnection;

    try {
      nextConnection = await amqp.connect(url);
      const nextChannel = await nextConnection.createConfirmChannel();

      connection = nextConnection;
      channel = nextChannel;
      exchangeReady = false;

      nextConnection.on("error", (error) => {
        console.error("RabbitMQ connection error:", error.message);
      });
      nextConnection.on("close", () => {
        if (connection !== nextConnection) return;
        connection = null;
        channel = null;
        exchangeReady = false;
        scheduleReconnect();
      });
      nextChannel.on("error", (error) => {
        console.error("RabbitMQ channel error:", error.message);
      });
      nextChannel.on("close", () => {
        if (channel !== nextChannel) return;
        channel = null;
        connection = null;
        exchangeReady = false;
        nextConnection.close().catch((error) => {
          console.error("RabbitMQ connection close failed:", error.message);
        });
        scheduleReconnect();
      });

      await nextChannel.assertExchange(EXCHANGE_NAME, EXCHANGE_TYPE, {
        durable: true,
      });
      if (channel !== nextChannel) {
        throw new Error("RabbitMQ channel closed before exchange setup completed");
      }
      exchangeReady = true;
      reconnectDelayMs = 1000;
      return nextChannel;
    } catch (error) {
      if (connection === nextConnection) {
        connection = null;
        channel = null;
        exchangeReady = false;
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

async function publishRoomEvent(eventType, room) {
  if (!ROOM_EVENT_TYPES.has(eventType)) {
    throw new Error("Unsupported room event type");
  }

  const roomData = typeof room.toObject === "function" ? room.toObject() : room;
  if (!roomData || roomData._id == null) {
    throw new Error("Room event requires a room with an _id");
  }
  if (eventType === "room.created" && typeof roomData.name !== "string") {
    throw new Error("Room-created event requires a room name");
  }

  const event = {
    eventId: randomUUID(),
    eventType,
    occurredAt: new Date().toISOString(),
    roomId: roomData._id.toString(),
  };
  if (eventType === "room.created") {
    event.room = {
      _id: event.roomId,
      name: roomData.name,
    };
  }
  const activeChannel = await connect();
  const message = Buffer.from(JSON.stringify(event));

  await new Promise((resolve, reject) => {
    activeChannel.publish(
      EXCHANGE_NAME,
      eventType,
      message,
      {
        contentType: "application/json",
        messageId: event.eventId,
        persistent: true,
        timestamp: Math.floor(Date.now() / 1000),
        type: eventType,
      },
      (error) => (error ? reject(error) : resolve()),
    );
  });
}

async function close() {
  closing = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  const activeConnection = connection;
  connection = null;
  channel = null;
  exchangeReady = false;
  if (activeConnection) await activeConnection.close();
}

module.exports = {
  close,
  connect,
  isConnected,
  publishRoomEvent,
};

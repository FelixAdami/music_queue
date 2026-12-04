const session = require("express-session");
const { request } = require("./sessionClient");

const sessionPath = (sessionId) =>
  "/internal/v1/sessions/" + encodeURIComponent(sessionId);

class HttpSessionStore extends session.Store {
  get(sessionId, callback) {
    request(sessionPath(sessionId))
      .then((payload) => callback(null, payload.session))
      .catch((error) => {
        if (error.statusCode === 404) return callback(null, null);
        return callback(error);
      });
  }

  set(sessionId, sessionData, callback) {
    request(sessionPath(sessionId), {
      method: "PUT",
      body: { session: sessionData },
    }).then(
      () => callback(null),
      (error) => callback(error),
    );
  }

  touch(sessionId, sessionData, callback) {
    request(sessionPath(sessionId), {
      method: "PATCH",
      body: { session: sessionData },
    }).then(
      () => callback(null),
      (error) => callback(error),
    );
  }

  destroy(sessionId, callback) {
    request(sessionPath(sessionId), { method: "DELETE" }).then(
      () => callback(null),
      (error) => callback(error),
    );
  }
}

module.exports = HttpSessionStore;

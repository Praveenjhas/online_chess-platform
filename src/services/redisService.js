const { createClient } = require("redis");
const { createAdapter } = require("@socket.io/redis-adapter");

class RedisService {
  constructor(redisUrl) {
    this.redisUrl = redisUrl;
    this.pubClient = null;
    this.subClient = null;
    this.busPublisher = null;
    this.busSubscriber = null;
    this.adapter = null;
  }

  async connect() {
    this.pubClient = createClient({ url: this.redisUrl });
    this.subClient = this.pubClient.duplicate();
    this.busPublisher = this.pubClient.duplicate();
    this.busSubscriber = this.pubClient.duplicate();

    await Promise.all([
      this.pubClient.connect(),
      this.subClient.connect(),
      this.busPublisher.connect(),
      this.busSubscriber.connect(),
    ]);

    this.adapter = createAdapter(this.pubClient, this.subClient);
  }

  async publish(channel, payload) {
    if (!this.busPublisher) return;
    await this.busPublisher.publish(channel, JSON.stringify(payload));
  }

  async subscribe(channel, handler) {
    if (!this.busSubscriber) return;

    await this.busSubscriber.subscribe(channel, (message) => {
      try {
        handler(JSON.parse(message));
      } catch (error) {
        console.error("Failed to parse redis message", error);
      }
    });
  }

  async disconnect() {
    const clients = [this.pubClient, this.subClient, this.busPublisher, this.busSubscriber].filter(Boolean);

    await Promise.all(
      clients.map(async (client) => {
        try {
          await client.quit();
        } catch (_error) {
          await client.disconnect();
        }
      })
    );
  }
}

module.exports = { RedisService };

const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const { config } = require("./config/env");
const { authRouter } = require("./http/routes/authRoutes");
const { GameService } = require("./services/gameService");
const { MatchmakingService } = require("./services/matchmakingService");
const { RedisService } = require("./services/redisService");
const { registerSocketHandlers } = require("./socket/registerSocketHandlers");

async function bootstrap() {
  const app = express();
  const server = http.createServer(app);

  app.use(cors({ origin: config.corsOrigin === "*" ? true : config.corsOrigin }));
  app.use(express.json());
  app.use(express.static("public"));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", uptime: process.uptime() });
  });

  app.use("/api/auth", authRouter);

  const io = new Server(server, {
    cors: {
      origin: config.corsOrigin === "*" ? true : config.corsOrigin,
      methods: ["GET", "POST"],
    },
  });

  const gameService = new GameService();
  const matchmakingService = new MatchmakingService({ gameService });

  let redisService = null;
  if (config.useRedis) {
    redisService = new RedisService(config.redisUrl);
    await redisService.connect();
    io.adapter(redisService.adapter);
    console.log("Redis adapter and Pub/Sub connected");
  }

  registerSocketHandlers({
    io,
    gameService,
    matchmakingService,
    redisService,
  });

  server.listen(config.port, () => {
    console.log(`Chess backend listening on port ${config.port}`);
  });

  const shutdown = async () => {
    console.log("Shutting down...");
    io.close();
    server.close();

    if (redisService) {
      await redisService.disconnect();
    }

    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((error) => {
  console.error("Failed to bootstrap server", error);
  process.exit(1);
});


const { extractBearerToken, verifyAuthToken } = require("../http/auth");

function registerSocketHandlers({ io, gameService, matchmakingService, redisService }) {
  io.use((socket, next) => {
    const tokenFromAuth = socket.handshake.auth ? socket.handshake.auth.token : null;
    const token = tokenFromAuth || extractBearerToken(socket.handshake.headers.authorization || "");

    if (!token) {
      return next(new Error("Unauthorized: missing token"));
    }

    try {
      socket.user = verifyAuthToken(token);
      return next();
    } catch (_error) {
      return next(new Error("Unauthorized: invalid token"));
    }
  });

  io.on("connection", (socket) => {
    socket.emit("connected", {
      userId: socket.user.userId,
      username: socket.user.username,
    });

    socket.on("queue:join", async () => {
      const player = {
        userId: socket.user.userId,
        username: socket.user.username,
        socketId: socket.id,
      };

      const match = matchmakingService.enqueuePlayer(player);

      if (!match) {
        socket.emit("queue:waiting", {
          queueSize: matchmakingService.getQueueSize(),
        });
        return;
      }

      await notifyMatch(io, gameService, match, redisService);
    });

    socket.on("queue:leave", () => {
      matchmakingService.dequeuePlayer(socket.user.userId);
      socket.emit("queue:left");
    });

    socket.on("game:state", () => {
      const game = gameService.getGameByUserId(socket.user.userId);
      if (!game) {
        socket.emit("game:not_found");
        return;
      }

      socket.join(game.id);
      socket.emit("game:state", gameService.serializeGame(game));
    });

    socket.on("move:make", async (payload = {}) => {
      const game = gameService.getGameByUserId(socket.user.userId);

      if (!game) {
        socket.emit("move:rejected", { reason: "game_not_found" });
        return;
      }

      const result = gameService.makeMove({
        gameId: game.id,
        userId: socket.user.userId,
        from: payload.from,
        to: payload.to,
        promotion: payload.promotion,
      });

      if (!result.ok) {
        socket.emit("move:rejected", { reason: result.reason });
        return;
      }

      const serialized = gameService.serializeGame(result.game);
      io.to(game.id).emit("move:accepted", {
        move: result.move,
        game: serialized,
      });

      if (redisService) {
        await redisService.publish("chess:game_updates", {
          type: "move",
          gameId: game.id,
          game: serialized,
        });
      }
    });

    socket.on("game:resign", async () => {
      const game = gameService.getGameByUserId(socket.user.userId);
      if (!game) {
        socket.emit("game:not_found");
        return;
      }

      const result = gameService.resign({ gameId: game.id, userId: socket.user.userId });

      if (!result.ok) {
        socket.emit("game:error", { reason: result.reason });
        return;
      }

      const serialized = gameService.serializeGame(result.game);
      io.to(result.game.id).emit("game:ended", { game: serialized });

      if (redisService) {
        await redisService.publish("chess:game_updates", {
          type: "resign",
          gameId: game.id,
          game: serialized,
        });
      }
    });

    socket.on("disconnect", () => {
      matchmakingService.dequeuePlayer(socket.user.userId);
    });
  });

  if (redisService) {
    redisService.subscribe("chess:game_updates", (message) => {
      if (!message || !message.gameId || !message.game) return;
      io.to(message.gameId).emit("game:update", message.game);
    });
  }
}

async function notifyMatch(io, gameService, game, redisService) {
  await io.in(game.whitePlayer.socketId).socketsJoin(game.id);
  await io.in(game.blackPlayer.socketId).socketsJoin(game.id);

  const payload = {
    game: gameService.serializeGame(game),
    whitePlayer: game.whitePlayer,
    blackPlayer: game.blackPlayer,
  };

  io.to(game.id).emit("match:found", payload);

  if (redisService) {
    await redisService.publish("chess:game_updates", {
      type: "match_found",
      gameId: game.id,
      game: payload.game,
    });
  }
}

module.exports = { registerSocketHandlers };



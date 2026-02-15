const { Chess } = require("chess.js");
const { v4: uuidv4 } = require("uuid");

class GameService {
  constructor() {
    this.games = new Map();
    this.playerToGame = new Map();
  }

  createGame(whitePlayer, blackPlayer) {
    const id = uuidv4();
    const chess = new Chess();

    const game = {
      id,
      createdAt: new Date().toISOString(),
      status: "active",
      result: null,
      whitePlayer,
      blackPlayer,
      chess,
      moves: [],
      lastMoveAt: null,
    };

    this.games.set(id, game);
    this.playerToGame.set(whitePlayer.userId, id);
    this.playerToGame.set(blackPlayer.userId, id);
    return game;
  }

  getGameById(gameId) {
    return this.games.get(gameId) || null;
  }

  getGameByUserId(userId) {
    const gameId = this.playerToGame.get(userId);
    if (!gameId) return null;
    return this.getGameById(gameId);
  }

  makeMove({ gameId, userId, from, to, promotion }) {
    const game = this.getGameById(gameId);
    if (!game) {
      return { ok: false, reason: "game_not_found" };
    }

    if (game.status !== "active") {
      return { ok: false, reason: "game_not_active" };
    }

    const playerColor = this.getPlayerColor(game, userId);
    if (!playerColor) {
      return { ok: false, reason: "not_a_player" };
    }

    const turnColor = game.chess.turn() === "w" ? "white" : "black";
    if (turnColor !== playerColor) {
      return { ok: false, reason: "not_your_turn" };
    }

    let move;
    try {
      move = game.chess.move({ from, to, promotion });
    } catch (_error) {
      return { ok: false, reason: "invalid_move" };
    }
    if (!move) {
      return { ok: false, reason: "invalid_move" };
    }

    game.moves.push(move);
    game.lastMoveAt = new Date().toISOString();

    this.syncGameStatus(game);

    return {
      ok: true,
      game,
      move,
    };
  }

  resign({ gameId, userId }) {
    const game = this.getGameById(gameId);
    if (!game) return { ok: false, reason: "game_not_found" };
    if (game.status !== "active") return { ok: false, reason: "game_not_active" };

    const playerColor = this.getPlayerColor(game, userId);
    if (!playerColor) return { ok: false, reason: "not_a_player" };

    game.status = "finished";
    game.result = playerColor === "white" ? "0-1 (resign)" : "1-0 (resign)";

    return { ok: true, game };
  }

  removeGame(gameId) {
    const game = this.getGameById(gameId);
    if (!game) return;

    this.playerToGame.delete(game.whitePlayer.userId);
    this.playerToGame.delete(game.blackPlayer.userId);
    this.games.delete(gameId);
  }

  getPlayerColor(game, userId) {
    if (game.whitePlayer.userId === userId) return "white";
    if (game.blackPlayer.userId === userId) return "black";
    return null;
  }

  serializeGame(game) {
    return {
      id: game.id,
      createdAt: game.createdAt,
      status: game.status,
      result: game.result,
      whitePlayer: game.whitePlayer,
      blackPlayer: game.blackPlayer,
      fen: game.chess.fen(),
      pgn: game.chess.pgn(),
      turn: game.chess.turn() === "w" ? "white" : "black",
      isCheck: game.chess.inCheck(),
      isCheckmate: game.chess.isCheckmate(),
      isDraw: game.chess.isDraw(),
      moves: game.moves,
      lastMoveAt: game.lastMoveAt,
    };
  }

  syncGameStatus(game) {
    if (game.chess.isCheckmate()) {
      game.status = "finished";
      const winner = game.chess.turn() === "w" ? "black" : "white";
      game.result = winner === "white" ? "1-0" : "0-1";
      return;
    }

    if (game.chess.isDraw()) {
      game.status = "finished";
      game.result = "1/2-1/2";
    }
  }
}

module.exports = { GameService };

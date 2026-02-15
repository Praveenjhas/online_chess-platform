class MatchmakingService {
  constructor({ gameService }) {
    this.gameService = gameService;
    this.waitingQueue = [];
  }

  enqueuePlayer(player) {
    const exists = this.waitingQueue.some((entry) => entry.userId === player.userId);
    if (exists) return null;

    this.waitingQueue.push(player);
    return this.tryCreateMatch();
  }

  dequeuePlayer(userId) {
    this.waitingQueue = this.waitingQueue.filter((entry) => entry.userId !== userId);
  }

  tryCreateMatch() {
    if (this.waitingQueue.length < 2) return null;

    const first = this.waitingQueue.shift();
    const second = this.waitingQueue.shift();

    const [whitePlayer, blackPlayer] = Math.random() < 0.5 ? [first, second] : [second, first];
    return this.gameService.createGame(whitePlayer, blackPlayer);
  }

  getQueueSize() {
    return this.waitingQueue.length;
  }
}

module.exports = { MatchmakingService };

const apiBase = "";
let token = null;
let currentUserId = null;
let socket = null;
let currentGame = null;
let currentPlayerColor = null;
let selectedSquare = null;
let selectedPieceChar = null;
let highlightSquares = [];
let pendingPromotion = null;

const authStatus = document.getElementById("authStatus");
const socketStatus = document.getElementById("socketStatus");
const queueStatus = document.getElementById("queueStatus");
const eventLog = document.getElementById("eventLog");

const gameId = document.getElementById("gameId");
const gameTurn = document.getElementById("gameTurn");
const gameStatus = document.getElementById("gameStatus");
const gameResult = document.getElementById("gameResult");
const gameFen = document.getElementById("gameFen");
const playerColorEl = document.getElementById("playerColor");
const moveListEl = document.getElementById("moveList");

const boardEl = document.getElementById("board");
const promoModal = document.getElementById("promotionModal");
const promoCancel = document.getElementById("promoCancel");

const unicodePieces = {
  p: "♟",
  r: "♜",
  n: "♞",
  b: "♝",
  q: "♛",
  k: "♚",
  P: "♙",
  R: "♖",
  N: "♘",
  B: "♗",
  Q: "♕",
  K: "♔",
};

function logEvent(message, payload) {
  const entry = document.createElement("div");
  entry.className = "log-entry";
  entry.textContent = payload ? `${message} ${JSON.stringify(payload)}` : message;
  eventLog.prepend(entry);
}

function updateGame(game) {
  if (!game) return;
  currentGame = game;
  currentPlayerColor = resolvePlayerColor(game);
  gameId.textContent = game.id;
  gameTurn.textContent = game.turn;
  gameStatus.textContent = game.status;
  gameResult.textContent = game.result || "-";
  playerColorEl.textContent = currentPlayerColor || "-";
  gameFen.textContent = game.fen || "-";
  renderMoveList(game.moves || []);
  renderBoard(game.fen);
}

function resolvePlayerColor(game) {
  if (!currentUserId || !game) return null;
  if (game.whitePlayer && game.whitePlayer.userId === currentUserId) return "white";
  if (game.blackPlayer && game.blackPlayer.userId === currentUserId) return "black";
  return null;
}

function canMove() {
  if (!currentGame) return { ok: false, reason: "no_game" };
  if (!currentPlayerColor) return { ok: false, reason: "not_a_player" };
  if (currentGame.turn !== currentPlayerColor) return { ok: false, reason: "not_your_turn" };
  return { ok: true };
}

function renderMoveList(moves) {
  moveListEl.innerHTML = "";
  if (!moves.length) {
    moveListEl.innerHTML = '<div class="move-item">No moves yet</div>';
    return;
  }

  moves.forEach((move, index) => {
    const moveNumber = Math.floor(index / 2) + 1;
    const item = document.createElement("div");
    item.className = "move-item";
    item.innerHTML = `<strong>${move.san || move.from + move.to}</strong><span>${moveNumber}${index % 2 === 0 ? "W" : "B"}</span>`;
    moveListEl.appendChild(item);
  });
}

function renderBoard(fen) {
  if (!fen) return;
  boardEl.innerHTML = "";
  const rows = fen.split(" ")[0].split("/");
  const whiteFiles = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const files = currentPlayerColor === "black" ? [...whiteFiles].reverse() : whiteFiles;
  const ranks = currentPlayerColor === "black" ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];

  ranks.forEach((rank) => {
    const row = rows[8 - rank];
    let fileIndex = 0;
    for (const char of row) {
      if (Number.isFinite(Number(char))) {
        const emptyCount = Number(char);
        for (let i = 0; i < emptyCount; i += 1) {
          const file = files[fileIndex];
          createSquare(file, rank, null);
          fileIndex += 1;
        }
      } else {
        const file = files[fileIndex];
        createSquare(file, rank, char);
        fileIndex += 1;
      }
    }
  });

  highlightSquares.forEach((square) => {
    const el = boardEl.querySelector(`[data-square="${square}"]`);
    if (el) el.classList.add("highlight");
  });

  if (selectedSquare) {
    const el = boardEl.querySelector(`[data-square="${selectedSquare}"]`);
    if (el) el.classList.add("selected");
  }
}

function getPieceAtSquare(fen, square) {
  if (!fen || !square) return null;
  const board = fen.split(" ")[0].split("/");
  const fileIndex = square.charCodeAt(0) - 97;
  const rankIndex = 8 - Number(square[1]);
  if (rankIndex < 0 || rankIndex > 7 || fileIndex < 0 || fileIndex > 7) return null;

  const row = board[rankIndex];
  let cursor = 0;
  for (const char of row) {
    if (Number.isFinite(Number(char))) {
      cursor += Number(char);
    } else {
      if (cursor === fileIndex) return char;
      cursor += 1;
    }
  }
  return null;
}

function createSquare(file, rank, pieceChar) {
  const square = document.createElement("div");
  const isLight = (file.charCodeAt(0) + rank) % 2 === 0;
  const coord = `${file}${rank}`;

  square.className = `square ${isLight ? "light" : "dark"}`;
  square.dataset.square = coord;
  square.textContent = pieceChar ? unicodePieces[pieceChar] : "";

  square.addEventListener("click", () => handleSquareClick(coord, pieceChar));
  boardEl.appendChild(square);
}

function isOwnPiece(pieceChar) {
  if (!pieceChar || !currentPlayerColor) return false;
  const isWhitePiece = pieceChar === pieceChar.toUpperCase();
  return currentPlayerColor === "white" ? isWhitePiece : !isWhitePiece;
}

function handleSquareClick(coord, pieceChar) {
  if (!currentGame) {
    logEvent("Join a match to play");
    return;
  }

  if (!selectedSquare) {
    if (!pieceChar) return;
    if (!isOwnPiece(pieceChar)) {
      logEvent("Select your own piece", { piece: pieceChar });
      return;
    }
    const moveCheck = canMove();
    if (!moveCheck.ok) {
      logEvent("Cannot move", { reason: moveCheck.reason });
      return;
    }
    selectedSquare = coord;
    selectedPieceChar = pieceChar;
    highlightSquares = [];
    renderBoard(currentGame.fen);
    return;
  }

  if (selectedSquare === coord) {
    selectedSquare = null;
    selectedPieceChar = null;
    highlightSquares = [];
    renderBoard(currentGame.fen);
    return;
  }

  const moveCheck = canMove();
  if (!moveCheck.ok) {
    logEvent("Cannot move", { reason: moveCheck.reason });
    selectedSquare = null;
    selectedPieceChar = null;
    highlightSquares = [];
    renderBoard(currentGame.fen);
    return;
  }

  const from = selectedSquare;
  const to = coord;
  const fromPiece = selectedPieceChar || getPieceAtSquare(currentGame.fen, from);
  selectedSquare = null;
  selectedPieceChar = null;
  highlightSquares = [];
  renderBoard(currentGame.fen);

  maybePromoteAndSend(from, to, fromPiece);
}

function maybePromoteAndSend(from, to, pieceChar) {
  const promotionInput = document.getElementById("movePromotion").value.trim().toLowerCase();
  const promotion = promotionInput || null;

  if (requiresPromotion(pieceChar, from, to) && !promotion) {
    pendingPromotion = { from, to };
    openPromotionModal();
    return;
  }

  sendMove(from, to, promotion);
}

function requiresPromotion(pieceChar, from, to) {
  if (!pieceChar) return false;
  const isPawn = pieceChar.toLowerCase() === "p";
  if (!isPawn) return false;
  const targetRank = Number(to[1]);
  return targetRank === 1 || targetRank === 8;
}

function openPromotionModal() {
  promoModal.classList.remove("hidden");
}

function closePromotionModal() {
  promoModal.classList.add("hidden");
}

function handlePromotionChoice(choice) {
  if (!pendingPromotion) return;
  const { from, to } = pendingPromotion;
  pendingPromotion = null;
  closePromotionModal();
  sendMove(from, to, choice);
}

async function register() {
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value.trim();

  const response = await fetch(`${apiBase}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

  const data = await response.json();
  if (!response.ok) {
    logEvent("Register failed", data);
    return;
  }

  token = data.token;
  currentUserId = data.user.id;
  authStatus.textContent = `Authenticated as ${data.user.username}`;
  logEvent("Register success", data.user);
}

async function login() {
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value.trim();

  const response = await fetch(`${apiBase}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

  const data = await response.json();
  if (!response.ok) {
    logEvent("Login failed", data);
    return;
  }

  token = data.token;
  currentUserId = data.user.id;
  authStatus.textContent = `Authenticated as ${data.user.username}`;
  logEvent("Login success", data.user);
}

function logout() {
  token = null;
  currentUserId = null;
  currentPlayerColor = null;
  playerColorEl.textContent = "-";
  authStatus.textContent = "Not authenticated";
  logEvent("Logged out");
}

function connectSocket() {
  if (!token) {
    logEvent("Login first to connect socket");
    return;
  }

  socket = io({ auth: { token } });

  socket.on("connect", () => {
    socketStatus.textContent = `Connected (${socket.id})`;
    logEvent("Socket connected");
  });

  socket.on("disconnect", () => {
    socketStatus.textContent = "Disconnected";
    queueStatus.textContent = "Not in queue";
    logEvent("Socket disconnected");
  });

  socket.on("connected", (payload) => logEvent("Connected payload", payload));
  socket.on("queue:waiting", (payload) => {
    queueStatus.textContent = `Waiting (queue size: ${payload.queueSize})`;
    logEvent("Queue waiting", payload);
  });
  socket.on("queue:left", () => {
    queueStatus.textContent = "Not in queue";
    logEvent("Queue left");
  });
  socket.on("match:found", (payload) => {
    queueStatus.textContent = "Match found";
    logEvent("Match found", payload);
    updateGame(payload.game);
  });
  socket.on("game:state", (payload) => {
    logEvent("Game state", payload);
    updateGame(payload);
  });
  socket.on("move:accepted", (payload) => {
    logEvent("Move accepted", payload.move);
    updateGame(payload.game);
  });
  socket.on("move:rejected", (payload) => logEvent("Move rejected", payload));
  socket.on("game:ended", (payload) => {
    logEvent("Game ended", payload);
    updateGame(payload.game);
  });
  socket.on("game:update", (payload) => {
    logEvent("Game update", payload);
    updateGame(payload);
  });
}

function disconnectSocket() {
  if (!socket) return;
  socket.disconnect();
  socket = null;
  currentGame = null;
  currentPlayerColor = null;
  selectedSquare = null;
  selectedPieceChar = null;
  highlightSquares = [];
  playerColorEl.textContent = "-";
}

function joinQueue() {
  if (!socket) {
    logEvent("Connect socket first");
    return;
  }
  socket.emit("queue:join");
}

function leaveQueue() {
  if (!socket) {
    logEvent("Connect socket first");
    return;
  }
  socket.emit("queue:leave");
}

function requestGameState() {
  if (!socket) return;
  socket.emit("game:state");
}

function sendMove(fromOverride, toOverride, promotionOverride) {
  if (!socket) {
    logEvent("Connect socket first");
    return;
  }

  const moveCheck = canMove();
  if (!moveCheck.ok) {
    logEvent("Cannot move", { reason: moveCheck.reason });
    return;
  }

  const from = fromOverride || document.getElementById("moveFrom").value.trim();
  const to = toOverride || document.getElementById("moveTo").value.trim();
  const promotionInput = promotionOverride || document.getElementById("movePromotion").value.trim();

  if (!promotionInput && currentGame) {
    const pieceChar = getPieceAtSquare(currentGame.fen, from);
    if (requiresPromotion(pieceChar, from, to)) {
      pendingPromotion = { from, to };
      openPromotionModal();
      return;
    }
  }

  socket.emit("move:make", { from, to, promotion: promotionInput || undefined });
}

function resign() {
  if (!socket) return;
  socket.emit("game:resign");
}

function wireUi() {
  document.getElementById("registerBtn").addEventListener("click", register);
  document.getElementById("loginBtn").addEventListener("click", login);
  document.getElementById("logoutBtn").addEventListener("click", logout);
  document.getElementById("connectBtn").addEventListener("click", connectSocket);
  document.getElementById("disconnectBtn").addEventListener("click", disconnectSocket);
  document.getElementById("joinQueueBtn").addEventListener("click", joinQueue);
  document.getElementById("leaveQueueBtn").addEventListener("click", leaveQueue);
  document.getElementById("sendMoveBtn").addEventListener("click", () => sendMove());
  document.getElementById("resignBtn").addEventListener("click", resign);

  promoModal.addEventListener("click", (event) => {
    if (event.target === promoModal) closePromotionModal();
  });

  promoModal.querySelectorAll("button[data-promo]").forEach((button) => {
    button.addEventListener("click", () => handlePromotionChoice(button.dataset.promo));
  });

  promoCancel.addEventListener("click", () => {
    pendingPromotion = null;
    closePromotionModal();
  });

  setInterval(requestGameState, 8000);
}

wireUi();

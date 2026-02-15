const express = require("express");
const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");
const { signAuthToken, authMiddleware } = require("../auth");
const { usersStore } = require("../../services/usersStore");

const authRouter = express.Router();

authRouter.post("/register", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: "username and password are required" });
  }

  if (usersStore.getByUsername(username)) {
    return res.status(409).json({ message: "username already exists" });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = {
    id: uuidv4(),
    username,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  usersStore.create(user);

  const token = signAuthToken({ userId: user.id, username: user.username });
  return res.status(201).json({
    token,
    user: { id: user.id, username: user.username },
  });
});

authRouter.post("/login", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: "username and password are required" });
  }

  const user = usersStore.getByUsername(username);
  if (!user) {
    return res.status(401).json({ message: "invalid credentials" });
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    return res.status(401).json({ message: "invalid credentials" });
  }

  const token = signAuthToken({ userId: user.id, username: user.username });
  return res.json({
    token,
    user: { id: user.id, username: user.username },
  });
});

authRouter.get("/me", authMiddleware, (req, res) => {
  return res.json({
    user: {
      id: req.user.userId,
      username: req.user.username,
    },
  });
});

module.exports = { authRouter };

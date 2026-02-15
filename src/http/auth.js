const jwt = require("jsonwebtoken");
const { config } = require("../config/env");

function signAuthToken(payload) {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

function verifyAuthToken(token) {
  return jwt.verify(token, config.jwtSecret);
}

function extractBearerToken(headerValue) {
  if (!headerValue) return null;

  const [scheme, token] = headerValue.split(" ");
  if (scheme !== "Bearer" || !token) return null;
  return token;
}

function authMiddleware(req, res, next) {
  const token = extractBearerToken(req.headers.authorization);

  if (!token) {
    return res.status(401).json({ message: "Missing auth token" });
  }

  try {
    req.user = verifyAuthToken(token);
    return next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

module.exports = {
  authMiddleware,
  signAuthToken,
  verifyAuthToken,
  extractBearerToken,
};

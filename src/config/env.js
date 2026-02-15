const dotenv = require("dotenv");

dotenv.config();

const config = {
  port: Number(process.env.PORT || 4000),
  jwtSecret: process.env.JWT_SECRET || "dev-secret",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  corsOrigin: process.env.CORS_ORIGIN || "*",
  useRedis: String(process.env.USE_REDIS || "false").toLowerCase() === "true",
  redisUrl: process.env.REDIS_URL || "redis://localhost:6379",
};

module.exports = { config };

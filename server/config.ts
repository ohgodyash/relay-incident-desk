import { existsSync } from "node:fs";
import { MongoClient } from "mongodb";

if (existsSync(".env")) process.loadEnvFile(".env");
export const port = Number(process.env.PORT || "4000");
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("PORT must be between 1 and 65535.");
export const client = new MongoClient(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/relay",
  {
    serverSelectionTimeoutMS: 4000,
    timeoutMS: 10000,
  },
);

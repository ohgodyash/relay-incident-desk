import { createServer } from "node:http";
import { existsSync } from "node:fs";
import express from "express";
import { client, port } from "./config.ts";
import { createApp } from "./app.ts";
import { mongoStore } from "./store.ts";

const dev = process.argv.includes("--dev");
async function start() {
  if (!dev && !existsSync("dist/index.html")) throw new Error("BuildMissing");
  await client.connect();
  const app = createApp(await mongoStore(client.db()), dev);
  const server = createServer(app);
  const vite = dev
    ? await (
        await import("vite")
      ).createServer({
        server: { middlewareMode: true, hmr: { server } },
      })
    : undefined;
  app.use(vite ? vite.middlewares : express.static("dist"));

  const stop = async () => {
    server.close();
    await vite?.close();
    await client.close();
  };
  server.on("error", async () => {
    console.error(
      "Cannot listen on port " +
        port +
        ". Check the port and local permissions.",
    );
    await stop();
    process.exitCode = 1;
  });
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  server.listen(port, "127.0.0.1", () =>
    console.log("Relay is running at http://127.0.0.1:" + port),
  );
}

start().catch(async (error) => {
  console.error(
    error.message === "BuildMissing"
      ? "Run npm run build first."
      : "Startup failed (" +
          error.name +
          "). Check MongoDB, MONGODB_URI and the application dependencies.",
  );
  await client.close();
  process.exitCode = 1;
});

import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { MongoServerError } from "mongodb";
import { ZodError, z } from "zod";
import {
  IncidentError,
  changeSchema,
  checkVersion,
  incidentId,
  openIncident,
  reportSchema,
  reviseIncident,
  versionSchema,
} from "../shared/incidents.ts";
import type { IncidentStore } from "./store.ts";

const conflict = () =>
  new IncidentError(
    409,
    "This incident changed during your request. Refresh the list and try again.",
  );

export function createApp(store: IncidentStore, dev = false) {
  const app = express();
  app.use(
    helmet({
      contentSecurityPolicy: dev
        ? false
        : { directives: { "upgrade-insecure-requests": null } },
      strictTransportSecurity: false,
    }),
  );
  const api = express.Router();
  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      ["POST", "PATCH", "DELETE"].includes(req.method) &&
      !req.is("application/json")
    ) {
      res
        .status(415)
        .json({
          error: "Send a JSON body with Content-Type: application/json.",
        });
      return;
    }
    next();
  });
  api.use(express.json({ limit: "16kb" }));

  async function load(rawId: string) {
    const id = incidentId.parse(rawId);
    const item = await store.find(id);
    if (!item) throw new IncidentError(404, "Incident not found.");
    return item;
  }

  api.get("/incidents", async (_req, res) => {
    res.json(await store.list());
  });
  api.get("/incidents/:id", async (req, res) => {
    res.json(await load(req.params.id));
  });
  api.post("/incidents", async (req, res) => {
    const item = openIncident(reportSchema.parse(req.body));
    await store.insert(item);
    res
      .status(201)
      .location("/api/incidents/" + item.id)
      .json(item);
  });
  api.patch("/incidents/:id", async (req, res) => {
    const input = changeSchema.parse(req.body);
    const old = await load(req.params.id);
    const updated = reviseIncident(old, input);
    if (!(await store.replace(updated, old.version))) throw conflict();
    res.json(updated);
  });
  api.delete("/incidents/:id", async (req, res) => {
    const { version } = z
      .strictObject({ version: versionSchema })
      .parse(req.body);
    const item = await load(req.params.id);
    checkVersion(item, version);
    if (!(await store.remove(item.id, version))) throw conflict();
    res.status(204).end();
  });
  api.use((_req, res) => {
    res.status(404).json({ error: "Unknown endpoint." });
  });
  app.use("/api", api, handleError);
  return app;
}

const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    const field = issue.path[0];
    res.status(400).json({
      error: field ? String(field) + " — " + issue.message : issue.message,
    });
  } else if (err instanceof IncidentError) {
    res.status(err.status).json({ error: err.message });
  } else if (err instanceof MongoServerError && err.code === 11000) {
    res.status(409).json({
      error:
        "That incident ID already exists. Submit again to generate a new ID.",
    });
  } else if (err.status === 413) {
    res.status(413).json({ error: "Request exceeds the 16 KB limit." });
  } else if (err.status === 400 || err.status === 415) {
    res.status(err.status).json({ error: "Send a valid JSON request." });
  } else {
    console.error("Incident storage error", err.name);
    res
      .status(503)
      .json({ error: "Storage unavailable. Check MongoDB and retry." });
  }
};

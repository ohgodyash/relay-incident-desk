# Relay

**An incident desk for small engineering teams.** Relay puts the affected service, current severity, owner and update history in one place. An engineer picking up an incident can see what changed before deciding what to do next.

[Open the interactive walkthrough](docs/demo.html) · [Code0 development notes](docs/code0.md) · [Implementation notes](docs/engineering.md)

Download and open the walkthrough in a browser. It uses fictional data in memory and resets on reload. The application itself uses MongoDB.

## What you can do

- Report an incident, choose a service and severity, and leave the owner blank until someone takes it.
- Find an incident by ID, title, service, description or owner. Combine search with status, severity and service filters.
- Sort by last update, severity or report time. The four status totals cover the entire queue. Selecting one narrows the list.
- Edit a report, reassign it, add a note, move it through investigation, identification and monitoring, and resolve or reopen it.
- Review the timestamped history or delete a report after confirmation. A conflicting update returns HTTP 409 and preserves the newer record.

## Run locally

Use Node.js 22.18+ on the 22.x line or Node.js 24+, npm and a running MongoDB instance. MongoDB 7 is a suitable local target. For an existing checkout, start with `npm ci` in the repository root. If you have the portable export without a lockfile, use `npm install` instead.

```sh
git clone https://github.com/ohgodyash/relay-incident-desk.git
cd relay-incident-desk
npm ci
npm run seed
npm run dev
```

Open [127.0.0.1:4000](http://127.0.0.1:4000). The seed command is optional. It adds 12 fictional reports only when the collection is empty. Skip it to start with an empty queue.

For another database, copy `.env.example` to `.env` and set `MONGODB_URI` to a connection string with a database name. The default is `mongodb://127.0.0.1:27017/relay`. Change `PORT` if 4000 is in use. Keep credentials out of Git.

For a production-style local build, stop the development server and run the following commands.

```sh
npm run build
npm start
```

## One-minute demo

1. Select **New incident**. Enter **Checkout returns 502**, choose **Billing** and **Critical**, assign an owner and create the incident.
2. Search for **502**, open the report and choose **Identified**. Enter **Upstream timeout confirmed** in the update field. Save and reload the page.
3. Reopen the report, verify the note, change its status to **Resolved** and save. Select **Resolved** to find it again.
4. Open the same report in two tabs. Save a change in one, then save an older edit in the other. The second edit should fail. Close the editor and refresh to load the saved version.

## Architecture

| Layer                      | Responsibility                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------- |
| React, TypeScript and Vite | The queue, native dialog, form validation, filters and API client in `client/`        |
| Node.js and Express        | Same-origin JSON endpoints, size limits, error mapping and static assets in `server/` |
| Zod and shared TypeScript  | Strict input schemas and the rules that produce timestamped history in `shared/`      |
| MongoDB Node.js driver     | One document per incident, a unique incident ID and a descending update-time index    |

Express serves Vite middleware during development and `dist/` after a build. Each update reads the current incident, derives the next version and replaces the document only if the stored version still matches. The history and current status change in a single write.

## HTTP API

All write requests use `Content-Type: application/json`. An unsupported content type returns 415. Errors have an `error` message.

| Method and path           | Input                                        | Success                                     |
| ------------------------- | -------------------------------------------- | ------------------------------------------- |
| GET /api/incidents        | None                                         | 200 with the latest updates first           |
| GET /api/incidents/:id    | Incident ID                                  | 200 with a report and its history           |
| POST /api/incidents       | title, service, severity, owner, description | 201 with the new report and Location header |
| PATCH /api/incidents/:id  | version and changed fields, status or note   | 200 with the next version                   |
| DELETE /api/incidents/:id | version                                      | 204 with no body                            |

Use empty strings for an unassigned owner or an empty description. The server assigns the ID, timestamps, initial status and version. It rejects unknown fields, invalid input, oversized payloads, stale writes and updates that change nothing.

```sh
curl -i http://127.0.0.1:4000/api/incidents \
  -H 'Content-Type: application/json' \
  -d '{"title":"Checkout returns 502","service":"Billing","severity":"Critical","owner":"Maya","description":"Payments fail after authorization."}'
```

## Tests

| Command                  | Coverage                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| `npm run check`          | Strict TypeScript checks                                                                     |
| `npm test`               | Queue behavior and real Express handlers with an in-memory test store                        |
| `npm run test:mongo`     | Unique index, persistence across store instances, simultaneous edits and deletion on MongoDB |
| `node tests/browser.mjs` | Create, reload, resolve, conflict between tabs, history, delete and mobile layout            |

Run `npm run test:ui` after building to exercise the compiled React app with jsdom, Express and an in-memory test store. This covers forms, paging, filtering, status changes, history and deletion without a listening port. The Chromium test covers actual browser layout.

The MongoDB test uses a new randomly named database and drops only that database. It defaults to localhost and reads `TEST_MONGODB_URI` from the shell. Use a disposable MongoDB server with permission to create and drop test databases.

For browser checks, start Relay against a disposable database, then run the following in another terminal. Set `RELAY_TEST_URL` if the port differs. The test creates and removes a uniquely named report. A failed run can leave a test record.

```sh
npx playwright-core install chromium
node tests/browser.mjs --screenshots
```

The optional flag captures the running app at widths of 1440, 390 and 320 pixels. Use fictional data for captures intended for publication.

The [GitHub Actions workflow](https://github.com/ohgodyash/relay-incident-desk/actions/workflows/check.yml) runs the build, API and queue tests, compiled React tests, MongoDB integration check and Chromium workflow on each push or pull request. A successful run uploads the screenshots as a workflow artifact.

## AI development and Code0

OpenAI Codex assisted with implementation, testing and documentation. During debugging and test development, the signed-in Code0 extension indexed Relay in VS Code. The review used its code maps and Git Tree without a connected chat provider.

| Code0 activity                                            | Independent check and result                                                                                                   |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Trace updates from Express to MongoDB with the server map | Checked both version guards and extended the database test to compare the stored record with the winning write.                |
| Follow the editor and queue through the client map        | Reproduced a lost place after editing on page two. Relay now follows the saved record or explains why a filter hides it.       |
| Inspect the shared validation rules in Graph              | Reproduced a generic 400 for JSON sent as plain text. All three write routes now return a specific 415 error.                  |
| Check the test view against Git Tree                      | Direct imports showed dependencies missing from the map. Added a two-tab browser check for stale edits and draft preservation. |

[Read all four activities, independent checks and outcomes](docs/code0.md).

## Scope and limitations

This is a local, single-workspace tool. It binds to the loopback interface and has no authentication, account isolation or notification delivery. Everyone with access to the running app can edit and delete incidents. Owners are names and the service catalog is fixed. The list fetches full histories and filters on the client, which suits a small queue. Use Refresh for edits made elsewhere. History is stored inside each report and is removed with it. This design is unsuitable for long-term audit retention or an unrestricted public deployment.

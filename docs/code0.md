# How Code0 helped test Relay

The [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) (CodeZero 2.3.5) indexed 29 files in Relay. The review used its Git Tree, Functions and Graph views during test development. No chat provider was connected. The findings below separate what the index showed from what source inspection and tests established.

## 1. Trace competing updates through the server

**Code0.** Git Tree located the incident lifecycle and MongoDB changes in `9d181ad`. The server view in Functions separated the application entry point from the seed script and showed the route, shared incident rules and store together. That narrowed the review to two places where an old edit could be rejected.

**Independent check.** In [the API](../server/app.ts), an update loads the incident before calling `reviseIncident`. [The version check](../shared/incidents.ts) catches an already stale edit. Two requests could still read the same version. [The MongoDB store](../server/store.ts) therefore matches both ID and version on replacement and deletion.

**Outcome.** Both checks stayed in place. The [MongoDB regression test](../tests/mongo.integration.ts) submits two edits against version 1, requires one 200 and one 409, and compares the stored document to the winning response. It checks that the winning note appears exactly once in the two-event history and that neither a stale delete nor an invalid patch changes the record.

## 2. Find an incident after saving on the second page

**Code0.** The client view in Functions linked the editor, queue logic and React application. It helped isolate how the editor returns a saved record, [the queue](../client/queue.ts) sorts it and [App](../client/App.tsx) chooses which eight records to show.

**Independent check.** In the compiled React app, adding a note to “Session refresh loop” on page two moved it to the top of page one. The screen stayed on page two and showed “Slow account search” first. A new assertion reproduced this before the fix.

**Outcome.** After a save, Relay finds the edited record in the current sort and opens its page. If it leaves the filtered list, Relay keeps the filter and explains why the incident disappeared. Both cases pass in `npm run test:ui`.

## 3. Check what the JSON API accepts

**Code0.** The file graph showed 14 nodes and 22 edges, with eight incoming connections to `shared/incidents.ts`. This made the shared schemas a useful starting point for checking client and server validation.

**Independent check.** Some connections, such as the client API's type import, disappear at runtime. The editor validates fields, while Express parses the request before applying the schemas. A test sent valid JSON labelled `text/plain`. The server returned a generic 400 because the parser skipped the body.

**Outcome.** The API now returns 415 and names `application/json` for an unsupported media type. [HTTP tests](../tests/api.test.ts) cover POST, PATCH and DELETE, verify that records stay unchanged and distinguish malformed JSON (400) from an oversized body (413).

## 4. Verify the test map against executable coverage

**Code0.** Functions listed four test files but drew no dependency connections for that group. This raised a concrete question about whether the tests exercised the application code.

**Independent check.** Running `git grep -n 'from "\.\./' -- tests` showed that the API, browser and MongoDB checks import the Express application. The queue tests import the real selector. Git Tree also distinguished the initial checks in `fdefa93` from the later compiled UI test in `d94b01e`.

**Outcome.** The empty map missed real imports. The [browser test](../tests/browser.mjs) now opens two copies of the same report, checks the second save returns 409 and preserves the draft, then reloads to verify the winning update. It also checks a 100-character title at 320 pixels. The compiled UI test runs separately so a layout or database failure can be isolated.

[Review the code changes](https://github.com/ohgodyash/relay-incident-desk/commit/8cf95b1) · [See test runs and screenshots](https://github.com/ohgodyash/relay-incident-desk/actions/workflows/check.yml)

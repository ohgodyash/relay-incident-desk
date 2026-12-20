# Implementation notes

## How a report travels through Relay

The React form reads the browser fields and validates them with the shared Zod schema. The client sends JSON to Express. Express repeats validation because a client can submit a request directly. It creates the first history event and inserts one MongoDB document. The response updates the local queue only after storage succeeds.

## Why version checks appear twice

Suppose two tabs read version 4. If tab A has already saved version 5 when tab B submits version 4, the application rejects B immediately. Both requests could also read version 4 before either writes. The MongoDB replacement includes the expected version in its filter, so only the first writer can match the document. The same check prevents a stale delete.

## Why keep history in the same document

A report and its timeline are loaded together. A single replacement keeps the visible status consistent with the event describing it. A long-running service would need a strategy for archiving events before documents grow too large.

## Failure behavior

Invalid fields and malformed JSON return 400. Unknown reports return 404. Conflicts return 409. Oversized bodies return 413. Unsupported content types on writes return 415. A no-op edit returns 422. Storage failures return 503. On a failed write the editor stays open, preserving typed input. A network timeout can happen after the server has saved the change, so refresh before retrying a creation.

## Why separate tests

The injected HTTP tests exercise routing and validation without a listening port. The MongoDB test checks the unique index, concurrent writes and persistence independently. The browser check covers the interaction between the running client and server. A passing test at one layer does not establish that the others passed.

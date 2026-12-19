# Code0 review plan

The VS Code Marketplace extension [frigga.code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0) was installed for Relay in a temporary profile. These are pending development reviews. Installation alone does not count as a review.

## 1. Trace a stale update

Ask Code0 to trace a status change from `client/Editor.tsx` to `server/store.ts`. Identify where a second writer can intervene and whether deletion has the same protection.

Independently verify with `npm run test:mongo` and the two-tab exercise in the README. Inspect both response codes and the saved history. A correct result has one successful save, one conflict and one new entry.

## 2. Review the queue and mobile layout

Ask Code0 to inspect `client/queue.ts`, `client/App.tsx` and `client/styles.css` for stale pagination, misleading counts and overflow. Have it identify one reproducible boundary case.

Independently verify with `npm test` and `node tests/browser.mjs --screenshots`. Filter from the last page and clear the filter. Check the 320-pixel view with a 100-character title.

## 3. Review validation and error handling

Ask Code0 to compare the report and change schemas with each Express route. Request a regression case for an invalid payload that might otherwise reach MongoDB.

Independently run `npm test`, then confirm malformed requests leave the database unchanged. Review the client error text and verify it excludes connection details.

## Evidence to record after each review

Describe what Code0 actually identified, which recommendation was accepted or rejected and why, the independent check and observed result, and the file or commit containing any change. Update the README with the completed activities. Exclude credentials and other repositories.

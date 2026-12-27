# Gatehouse Assist demo

**This demo is only for Yusuf.** It shows how a gatehouse could book vehicles in and out with the right instructions on screen.

Every company, vehicle, door, rule and script in it is invented. It is not for live use and must not be given real records.

## What it does

- Books vehicles in step by step, suggests the booking details and says why.
- Leaves a value empty when the rule for it is not settled, and asks who gave the answer.
- Makes two entries when a vehicle delivers and collects, with unloading first.
- Books vehicles out only once each entry is dealt with. A missing stamp needs a recorded decision.
- Includes a traffic register, printable gate pass, searchable rulebook, audit trail and feedback page.

## Limits

- There is no server. Records stay in the browser they were made in, and other people do not see them.
- The login is for show. This is a static page, so anyone can read its source and the login protects nothing.
- "Supervisor" and "Officer" show what each role would see. They are not real access control.
- Radio call timers, a fire log, shift checklists and plan import are not built yet.

## Run it

Needs Node.js 22.22.3 or later.

```
npm install
npm start          # http://localhost:4200
npm test           # booking rules and records
npm run build
npm run test:e2e   # browser tests against the build
```

## How it is laid out

- `src/core` holds the rules engine and all booking logic. It knows nothing about the screen or where records are kept, so a server can reuse it.
- `src/content/sample-site.ts` holds everything specific to one site. Keep a real site's version out of public repositories.
- `src/app` holds the Angular screens.

The published site is the contents of `dist/gatehouse-assist/browser`, pushed to the `gh-pages` branch.

# Gatehouse Assist demo

**A demo product. No data in it is real.** It shows how a gatehouse could sign vehicles in and out with the route, who to phone or radio, and the paperwork check on screen.

The example site is called Flower Company. Every haulier, customer, vehicle, person, reference and record in it is invented, and so is the building. It is not for live use and must not be given real records.

## What it does

- Shows a plan of the yard with every vehicle drawn where it was sent, and the route to its bay.
- Books vehicles in over four short steps, suggests the booking details and says why.
- Opens on a view of the gate, with the vehicles waiting at it, and one button for each thing to do next.
- Offers suggestions before anything is typed: the vehicles on site when signing out, and the loads due or vehicles seen before when signing in.
- Lets any vehicle that is still here be edited, with the reason kept in the audit. Once it is signed out the record is locked.
- Never guesses a bay. Where a person has to name it, the app says who to reach and gives the words: Dispatch and Goods In by phone, the Yardman by radio. It records who answered.
- Times radio calls to the Yardman. A fallback route is offered only after three calls go unanswered.
- Handles a lorry that delivers and collects as one visit with two entries, in order: the delivery bay first, then marked empty, then sent to the collection bay. It cannot be sent to collect before it is empty, or to a bay that is still in use.
- Books a vehicle out once, whatever it came to do, and only when each entry is dealt with. It says how many gate passes to take back and which. A missing stamp or a missing pass needs a recorded decision.
- Finds a vehicle at sign out even if its plate was typed wrongly at sign in, and records a different trailer going out.
- Has an emergency mode that stops entry, lets vehicles leave and keeps a factual log. Entry reopens only when a named person gives the all clear.
- Takes each haulier's daily collection plan from an Excel or CSV file, or pasted rows, in two layouts: a load sheet with a Load ID column and a depot day sheet with a Reference column.
- Checks a job reference against the plan, on its own screen and inside Sign in. It shows the whole load when one reference covers several drops, and says when a lorry is early, on another day's plan or not on the plan.
- Has a bay guide that says where each kind of load reports. It is made from the same rules Sign in uses, so the two cannot disagree.
- Shows live bays on a plan of the yard: free, allocated or in use, by which vehicle and since when. An officer allocates, moves or frees a bay, the vehicle is drawn driving to it, and a second vehicle for a taken bay is stopped until someone gives a reason. It shows where vehicles were sent and does not track them.
- Passes instructions to the next officer. They appear at login and stay on Home until marked done.
- Offers quick tips beside the work and from the menu on every screen.
- Keeps an Excel file in step with the register (Chrome or Edge on a computer), and exports a day or the whole register to Excel or PDF. The file is written from the app and never read back.
- Installs as an app and opens without a connection.
- Shows the gatehouse notices to whoever logs in, keeps them on Home and repeats them in Sign in at the step they apply to. A supervisor posts them and takes them down.
- Holds a vehicle at the gate when a notice says it needs authorisation, until the officer records who gave it.
- Records shift handovers against a short checklist.
- Includes a searchable register that downloads or shares as an Excel file, a printable gate pass, a rulebook and an audit trail.

It only advises. It never opens a gate, makes a call, sends a radio message, issues a pass or authorises a vehicle. Where a vehicle needs authorisation, it records the person who gave it.

## Limits

- There is no server. Records stay in the browser they were made in, and other people do not see them.
- The login is for show. This is a static page, so anyone can read its source and the login protects nothing.
- "Supervisor" and "Officer" show what each role would see. They are not real access control.
- The yard plan shows where each vehicle was sent. It does not track vehicles.
- The plan check advises. A reference that is not on the plan does not stop a booking.
- Plans are read from .xlsx and .csv files. A PDF or a photo of a plan cannot be read.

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
- `src/content/sample-site.ts` holds everything specific to one site, including the yard plan. Keep a real site's version out of public repositories.
- `src/core/guide.ts` builds the bay guide from the rules.
- `src/core/plan.ts` reads the two plan layouts. A row it cannot read is reported and left out.
- `src/app` holds the Angular screens.

The published site is the contents of `dist/gatehouse-assist/browser`, pushed to the `gh-pages` branch.

## Credits

- Icons are from [Lucide](https://lucide.dev), under the ISC licence.
- Excel files are read with [read-excel-file](https://gitlab.com/catamphetamine/read-excel-file), under the MIT licence.
- Fonts are Bricolage Grotesque, Hanken Grotesk and Barlow Semi Condensed, under the SIL Open Font Licence, packaged by [Fontsource](https://fontsource.org).

## Security

This is a demo and must not hold real records.

- The login is only a front door. The site has no server, so the name and password can be read in this code.
- Records stay in the browser that made them, unencrypted. Nothing is sent anywhere. Anyone who uses that browser can read them.
- The app makes no requests to other sites. Fonts and code are served from the same place as the page.
- It does not operate gates, radios, alarms or cameras.
- Live use needs proper accounts with roles checked on a server, a protected database, backups that have been tested, an agreed time to keep records, and approval from the site's IT and management.

## A real site

Everything about the site is data in `src/content`: the yard drawing, bays, rules, notices and tips. Keep a real site's content in a private copy.

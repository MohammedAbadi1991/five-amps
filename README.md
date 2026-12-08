# Five Amps

A shared board for a home whose electricity has a hard limit.

In Lebanon, many homes buy generator power by the ampere. A 5-ampere subscription is about
1,150 watts for the whole home. A washing machine and an air conditioner together are more than
that, and when someone switches on one appliance too many, the breaker trips and the home goes dark.

Five Amps puts one gauge on every phone in the home: what is on, how many amps are left, and whether
the next appliance fits. It answers before anyone flips the switch.

**Live app: https://five-amps.amplify.app** ("Try a sample home" needs no account.)

**Demo video (2 minutes): https://youtu.be/UV87ZvNrIBg**

**Write-up: https://builder.aws.com/project/3NBAKxyoUfZuDy8hJxonYr5Nv53/five-amps-a-shared-board-for-a-home-that-buys-its-electricity-by-the-ampere**

<p>
  <img src="docs/img/board.png" width="230" alt="The board: a gauge at 3.1 of 5.0 amps, with the appliances under it">
  <img src="docs/img/does-not-fit.png" width="230" alt="The air conditioner does not fit now, and the board offers to switch the washing machine off">
  <img src="docs/img/label.png" width="230" alt="An appliance's watts and volts read from a photo of its rating plate">
  <img src="docs/img/arabic.png" width="230" alt="The board in Arabic, right to left">
</p>

Built for the AWS Builder Center competition "Amplify Your Ideas", category `#daily-life-enhancement`.

## What it does

- **One limit, one gauge.** The home has a limit in amps (5 A, 10 A, a 3 kW contract, any number).
  The gauge shows the load against it.
- **"Does it fit?" before the switch.** Every appliance tile says `fits` or `would go 2.5 A over`.
  A tap on one that does not fit says so, and offers what to switch off to make room.
- **Shared by the family.** One person shares the board and passes on a code or a link. Each person
  has their own name on it: `ON · Aya · 60 min left`.
- **More than one power source.** Generator at 5 A, state power at 15 A: one tap says which one
  feeds the home now, and every tile is worked out again.
- **Timers.** "On for 60 minutes" frees those amps on the board when the time is up. (The board
  cannot switch the appliance itself off.)
- **Works offline.** The app opens with no connection and shows its last copy. A tap made offline
  waits on the phone and is sent when the connection returns.
- **Reads a rating plate from a photo**, checked on the server before a number reaches the form
  (see [The label reader](#the-label-reader)).
- **English and Arabic**, with a right-to-left layout.
- **History** of the last 7 days: what happened, the hours on each power source, and how often
  the board said "wait".

## What it is not

Five Amps is a board, not a meter. It knows what the people in the home tell it. It does not
measure the current and it cannot switch anything on or off. The watts are the ones on each
appliance's label (or a typical value from [docs/appliance-watts.md](docs/appliance-watts.md) until
you correct it), and a motor draws more for a moment when it starts. Read "fits" as "should fit".

The limits the setup screen offers, and where each one comes from, are in
[docs/limits.md](docs/limits.md).

## How it is built

```
Phone browser (React 19, Vite, installable PWA)
   │  static files, service worker
   │
   ├── AWS Amplify hosting ──────────── the site, and one server route: POST /api/scan
   │                                        │
   │                                        └── Amazon Bedrock, Nova 2 Lite (reads the photo)
   │
   └── AWS Amplify backend
         ├── sign-in (email and password)
         ├── Data API (/rest)  ← the browser calls it directly, as the signed-in person
         └── Postgres: row-level security on every table, changes through checked functions
```

This is the new AWS Amplify (`amplify.jsonc`, `aws amplifygen3`), on its free Basic plan.

- **No server of its own for data.** The browser talks to the Amplify Data API with the person's
  own token. What a person may read or change is decided in the database: row-level security on
  every table, and functions that check membership themselves for every change that has a rule
  behind it (creating a home, joining with a code, switching an appliance on or off, changing the
  power source, counting a label photo). See [migrations/](migrations/).
- **Limits in the database**, not in the browser: 5 homes per person, 12 people per home,
  60 appliances and 6 power sources per home, 10 label photos per person and 300 for the whole app
  in any 24 hours.
- **One server route**, `server/index.mjs`, packaged by `@aws-amplifygen3/adapter-nodejs`. It
  checks the person's token and the photo limits through the backend, sends the photo to Bedrock
  and checks the answer. It holds no keys: the Bedrock model is an Amplify integration, so the
  route gets its permission and its `BEDROCK_MODEL_ID` from Amplify.
- **Keeping the board fresh without keeping the database awake.** There is no push channel. A
  phone asks for changes every 4 seconds while the board is in use, every 20 seconds after
  90 quiet seconds, and stops after 10 quiet minutes until the next tap (`src/lib/store.ts`).
  The Amplify documentation says that a backend goes idle after 5 quiet minutes and is not
  metered while it is idle. Measured on a copy of the app: a shared board that nobody touched was
  metered 0.20 BCU-hours and then nothing more, and a client that kept asking every 4 seconds was
  metered 0.125 BCU-hours in each full quarter of an hour
  (see [What an open board takes from the allowance](#what-an-open-board-takes-from-the-allowance)).
- **Offline.** A service worker caches the app. Taps made offline go into an outbox in the
  browser and are replayed in order.
- **A backend that was asleep.** The first request after a sleep takes seconds, and once the
  gateway in front of the backend answered it with HTTP 504 instead
  (see [The first request after a sleep](#the-first-request-after-a-sleep)). The app treats 502,
  503 and 504 as "not reached yet", the same as no connection: it sends a sign-in or a sign-up
  again by itself, a tap goes to the outbox, and the board shows its last copy and asks again.
  A sign-up that got a 504 may still have made the account, so the app tries to sign in before it
  asks for the account a second time.
- **A guest board** lives only in the browser's storage until its owner shares it.
- A Content-Security-Policy on the page; no third-party scripts, fonts or analytics.

## Measured

Everything here was run against the deployed app on 7 December 2026. The scripts are in this
repository, each one prints the test accounts it made so they can be deleted, and the raw output
is in [docs/measurements/](docs/measurements/).

| What | Result | How |
|---|---|---|
| Unit tests | 66 pass | `npm test` |
| Backend checks: who can read and change what, the limits | 51 of 51 | `npm run check:backend` against the deployed backend |
| End to end, two phone-sized browsers | 42 of 42 on the live app | `node tests/e2e.mjs https://five-amps.amplify.app <photo>` |
| Three phone-sized browsers while the backend "does not answer in time": a sign-up, a sign-in, a tap, a refresh and a reload each get an HTTP 504 | 18 of 18 on the live app. The 504 is given by the test in the browser, not by the backend. The same script on the version before the fix: 2 passed, 14 failed (some of the 14 follow from the first ones: a person who could not sign up cannot do the later steps) | `node tests/asleep.e2e.mjs https://five-amps.amplify.app` |
| The first answer of a backend that was left alone for 7 to 15 minutes | 1.9 to 5.2 s in ten tries, against 0.2 to 1.5 s for the two answers right after it; 4.8 s in one try after 2 hours 18 minutes. One more first request, not timed, got an HTTP 504 and no answer | `scripts/measure-wake.mjs`, see [The first request after a sleep](#the-first-request-after-a-sleep) |
| A tap on one phone, seen on the other | 3.6 to 4.7 s in seventeen runs of the end-to-end script; 1.3 to 5.4 s for the twelve changes in three recordings of the demo (1.3 to 4.3 s in the one the video uses) | the other phone asks every 4 s |
| A tap made offline, sent after the connection returns | 0.3 to 0.8 s in the same seventeen runs | the end-to-end script |
| A rating plate read from a photo | median 2.1 s over 16 photos and 2.8 s over 10 more, slowest 5.6 s; one read right after a deployment took 8.6 s | `scripts/measure-scan.mjs` |
| What an open board takes from the plan's 100 BCU-hours, on a copy of the app that nothing else used | A shared board that nobody touches: 43 requests in its first 10 minutes, then none, 0.20 BCU-hours in all. A client that asks every 4 seconds for 30 minutes: 420 requests, 0.38 BCU-hours | `scripts/measure-bcu.mjs`, see [What an open board takes from the allowance](#what-an-open-board-takes-from-the-allowance) |

The seventeen end-to-end runs include the ones made while building. Three of them had one failing
check: two early runs, since fixed, and one run made on purpose, to see a new check fail before
its fix went in (a shared home was listed once per member on the Home tab). The last run, on the
live app, passed all 42.

## The label reader

A wrong number here is worse than no number: if the board believes a 3 kW heater draws 370 W, it
will say "fits" when it does not. So the route is built to say "enter it by hand" instead of
guessing.

1. The model (Amazon Nova 2 Lite) must first **copy the part of the plate** that states the
   voltage, power and current, character for character, and only then give the numbers.
2. The server keeps the watts or the amps **only if that number is in the copied text** (a value in
   kW is accepted only if the text says kW).
3. If watts, volts and amps are all there and the watts are more than volts × amps (with 15% room),
   both are dropped: they cannot both be true.
4. The form warns when the result is more than 32 A, which no household socket supplies.
5. The person sees what was read and the copied text, and saves it themselves. The photo is not kept.

### How well it reads

`scripts/measure-scan.mjs` sends each photo to the deployed route exactly as the app would (same
resizing, same JPEG quality) and compares the answer with the values printed on the plate. The
expected values were written down before each run. The photos are openly licensed pictures from
Wikimedia Commons; they are not in this repository, and their sources are listed in
[docs/label-photos.md](docs/label-photos.md).

| Photos | Plates read correctly | Asked to type it | Wrong number | Photos that are not plates |
|---|---|---|---|---|
| Set 1: 16 photos I looked at while writing the instructions | 13 of 14 | 1 | 0 | 2 of 2 gave nothing |
| Set 2: 10 photos the reader had never been run on, run once | 3 of 8 | 4 | 1 | 2 of 2 gave nothing |

Set 2 is the honest number. On plates it has not seen, the reader gets the watts for fewer than
half, says "enter it by hand" for half, and was wrong once: a microwave with a grill prints two
input powers, 1250 W and 1000 W, and it returned the smaller one. After the run I sent the four
photos it had declined straight to the model, to see why. For two of them the model's answer was
wrong (a cooling capacity taken for the input power, and "1,8W" copied from a plate that says
1.8 kW), and the server's checks are what turned it into "enter it by hand". For one the model
saw no rating plate, and one it read correctly that second time. Nothing was tuned after set 2.
The details, photo by photo, are in [docs/label-photos.md](docs/label-photos.md).

So the label reader saves typing when it works and must be checked every time. That is why the
form shows the copied text next to the numbers, and why every number can be typed by hand.

What the numbers do not show:

- The checks cannot catch a number that is on the plate but is the wrong one (the grill and not
  the microwave), or a "copy" that the model shortened.
- The appliance name the model suggests is sometimes wrong (a rice cooker was called a microwave).
  The name is only a suggestion in the form.
- On plates in Chinese, the copied text can come back garbled even when the numbers are right.
- The model's answers are not identical from run to run, even at temperature 0. One photo of
  set 2 came back empty through the app and correct in a second call.
- 26 photos is a small set.

## What it costs to run

- **AWS Amplify, Basic plan: $0.** Hosting, the Postgres database, sign-in and the Data API are all
  inside it. The plan gives each backend 100 BCU-hours of database compute a month and does not
  bill for more: a backend that used them up would be paused until the next month. For the day the
  app was built, tested and recorded (7 December 2026), the meter showed 1.34 BCU-hours for the
  live backend and 1.96 for the preview backend.
- **Amazon Bedrock: about $0.0004 per label photo**, billed to the account outside the Amplify
  plan. One photo is 707 input tokens and about 61 output tokens at the us-east-1 list price for
  Nova 2 Lite ($0.00033 and $0.00275 per 1,000 tokens). The database caps the app at 300 photos in
  any 24 hours, so the most it can cost is about 12 cents a day. Everything else in the app works
  without it.

### What an open board takes from the allowance

`scripts/measure-bcu.mjs` ran for three and a half hours on 7 December 2026 against a second copy
of the app that nothing else was using (the copy is deleted now). Every 5 minutes it read the
backend's usage as `aws amplifygen3 branch get` reports it.

| Phase | Requests | BCU-hours metered |
|---|---|---|
| Before the run: deploying the copy, creating its tables and a one-minute dry run of the script | not counted | 0.15 |
| 30 minutes: the real app open on a shared board that nobody touches | 43, all in the first 10 minutes | 0.20 |
| 30 minutes: nothing | 0 | 0 |
| 30 minutes: a client that asks for the board every 4 seconds and never slows down | 420 | 0.38 |

The figure moves in quarter-hour steps, so each step is counted for the phase whose use it
covers: a step at the edge of a phase belongs to the phase that was sending requests. The one
step that fell wholly inside the 30 quiet minutes was 0.

The untouched board slowed down, stopped asking after 10 minutes and showed "paused · tap to
update". The client that never slows down was metered 0.125 BCU-hours in each of its two full
quarters of an hour. At that rate the month's 100 BCU-hours last 200 hours: one phone left open
on such a board would use them up in a little over 8 days.

What the run showed about the meter itself:

- **The figure runs late.** Use showed up in it 75 to 90 minutes after it happened, in steps a
  quarter of an hour apart. It does not move while you watch.
- **A backend stays up longer than its last request.** The documentation says it goes idle after
  5 quiet minutes. In this run the backend's connection count reached zero 10 to 15 minutes after
  the last request, both times, and 30 minutes of asking was metered as 0.38 BCU-hours, where
  30 minutes at the rate of the full quarters would be 0.25.
- **Setting up is metered too**: deploying the copy and the dry run came to 0.15 BCU-hours
  before the run began.

This is one run on one day, with one phone. The samples are in
[docs/measurements/usage-meter.csv](docs/measurements/usage-meter.csv).

## Run your own

You need Node 22.12 or later, and an AWS CLI that has the `amplifygen3` commands (I used 2.43.3).

```bash
npm ci
aws amplifygen3 deploy --env preview        # creates the app, its backend and the database tables
```

The label reader needs a Bedrock model connected to the app, once:

```bash
aws amplifygen3 integration connect bedrock --name label_reader --app five-amps \
  --arn arn:aws:bedrock:us-east-1:<account>:inference-profile/us.amazon.nova-2-lite-v1:0 \
  --env preview --env production
aws amplifygen3 deploy --env preview
```

Without it the app works, and "Read the label from a photo" answers "The label could not be read.
Enter the numbers by hand."

Local development against the preview backend:

```bash
# Copy .env.example to .env.local and fill in the preview branch's two values:
#   aws amplifygen3 branch get --name source-upload --env preview       # the backend URL
#   aws amplifygen3 backend publishable-key list --env preview          # the key's id
#   aws amplifygen3 backend publishable-key get --id <id> --env preview # its value
npm run dev          # the app, on http://localhost:5173
npm run dev:api      # the /api/scan route, if you want the label reader locally
```

Checks:

```bash
npm test                       # unit tests
npm run lint && npx tsc -b     # lint and types
npm run check:backend          # 51 checks against the backend in .env.local
node tests/e2e.mjs <app url> [rating-plate photo] [folder for screenshots]
node tests/asleep.e2e.mjs <app url>   # what the app does when the backend answers 504 (the test fakes the 504)
```

The backend check and the two end-to-end scripts sign up test accounts with `@example.com` addresses and
print them at the end. Delete them with
`aws amplifygen3 backend user delete --env <env> --email <email> --yes`.

Two notes from building it on Windows:

- `aws amplifygen3 db lint` reports one warning, on purpose: the `scan_log` table has row-level
  security on and no policy, because only the `consume_scan()` function may touch it.
- The `db` commands for a deployed backend run `psql` in a container. With no Docker on the
  machine, I unpacked the PostgreSQL 17 Windows binaries, passed `psql` with `--psql <path>`, and
  had to point `SSL_CERT_FILE` at a CA bundle before it would connect.

## Keeping it awake

On the Basic plan, a backend that nobody has used for 7 days is paused: it keeps its data and
serves nothing until someone runs `aws amplifygen3 backend resume`.

`scripts/probe-last-used.mjs` sends one request at a time to a quiet backend and reads the
backend's "last used" time before and after:

| Request | "Last used" |
|---|---|
| The site's own `/api/health` route (no database) | did not move |
| The backend's `/health` route, no key | moved |
| A Data API read that is refused (signed out, HTTP 401) | moved, but the connections opened by the request before it were still open, so this row proves nothing by itself |

The log is [docs/measurements/last-used-probe.txt](docs/measurements/last-used-probe.txt).

So [.github/workflows/keep-awake.yml](.github/workflows/keep-awake.yml) calls the backend's
`/health` route once a day. It uses no secrets. Two honest limits: I measured that this request
moves "last used", not that it prevents a pause seven days later; and GitHub turns scheduled
workflows off after 60 days without activity in a repository. If the app ever answers "The server
could not be reached", the fix is `aws amplifygen3 backend resume --env production`.

### The first request after a sleep

A backend that goes idle after 5 quiet minutes is what makes an unused board free. The first
person who comes back pays for it with a wait. `scripts/measure-wake.mjs` leaves a backend alone,
then sends the same request three times and times each answer. Eleven tries on 7 December 2026:
ten on the preview and the live backend, and one on the copy of the app that the usage run had
used, after that run was over:

| First request after the quiet time | Quiet minutes before | First answer | The two answers after it |
|---|---|---|---|
| "Is anybody signed in here?", 3 tries | 7.0, 7.0, 11.6 | 1.9 s, 2.3 s, 4.7 s | 0.2 to 0.6 s |
| A sign-in that is refused, 2 tries | 10.0, 10.4 | 4.1 s, 1.9 s | 0.6 to 0.7 s |
| A sign-up with a new address, 5 tries | 12.0 to 15.1 | 2.8 s, 3.0 s, 5.1 s, 5.2 s, 5.2 s | 0.9 to 1.5 s |
| "Is anybody signed in here?" on the copy, 1 try | 138 (2 hours 18 minutes) | 4.8 s | 0.6 s, 0.2 s |

"Quiet" means that none of my scripts had sent that backend a request for that long. I did not
read the backend's state before each try, so I cannot say that it was asleep every time, only
that the first answer was always the slow one, and that the one try after more than two hours
fell inside the range of the tries after twelve to fifteen minutes. A part of every first answer
is the new connection, which the next two requests reuse: the first request of a new process to
a backend that was awake took 0.4 to 0.75 s in six tries. Every try is in
[docs/measurements/wake-timing.tsv](docs/measurements/wake-timing.tsv) and
[awake-new-connection.txt](docs/measurements/awake-new-connection.txt).

One first request was not answered at all. Before these timings, the first sign-up of
`npm run check:backend`, sent to the preview backend about 10 minutes after its last request,
came back as HTTP 504 with this error: "The backend did not answer in time (HTTP 504). The request
may have been applied: check before resending a write." A minute later the same script passed all
51 checks. I saw it once and could not make it happen again in the eleven timed tries, so I cannot
say how often it happens.

That one 504 showed two faults in the app as it was then. The sign-up form printed that error
text as it came. And when I played the same answer back to the app in a test, a signed-in person
who reopened the app at such a moment was shown as signed out, without their home: the app had
taken "not reached" for "signed out". The app now treats 502, 503 and 504 like a lost connection
(the bullet "A backend that was asleep" in [How it is built](#how-it-is-built) says what it
does), and `tests/asleep.e2e.mjs` plays those moments by answering 504 from inside the browser.
Its output before and after the change is in
[docs/measurements/sleeping-backend-checks.txt](docs/measurements/sleeping-backend-checks.txt).

## Built with the Agent Toolkit for AWS

The app was built by a coding agent working from the `aws-amplify` skill of the Agent Toolkit for
AWS. The skill reached the agent in two steps, both on 7 December 2026:

1. At the start of the build its files were fetched with the toolkit's own command,
   `aws agent-toolkit get-skill-file`, into the project's skills folder, and the agent read them
   from there for every Amplify step.
2. Later the same day the toolkit's install command was run. As run (the home folder is shortened
   to `~` and the JSON is put on one line):

```
$ aws agent-toolkit add-skill --skill-name aws-amplify --agent claude-code
  Installed aws-amplify (v3) to Claude Code — ~/.claude/skills.

$ aws agent-toolkit list-installed-skills
{ "skills": [ { "agent": "Claude Code", "name": "aws-amplify", "path": "~/.claude/skills/aws-amplify/SKILL.md" } ] }
```

The full output and the times are in [docs/agent-toolkit-proof.md](docs/agent-toolkit-proof.md).
Two things from the skill's notes shaped the design: the 7-day pause above, and the `/rest` Data
API that let the browser talk to Postgres directly under row-level security, with no server code
for data at all.

## Known gaps

- The label reader read 3 of 8 rating plates it had not seen before, and got one wrong
  (see [The label reader](#the-label-reader)). It is a helper, and its numbers have to be checked.
- Accounts are not confirmed by email, and there is no "forgot my password" screen yet.
- Changes reach the other phones by asking every 4 seconds, so they take from about 1 second to a
  little over 5. The slowest I timed was 5.4 s.
- The first sign-in, sign-up or refresh after the backend has been idle takes 2 to 5 seconds
  (see [The first request after a sleep](#the-first-request-after-a-sleep)). The button is greyed
  out meanwhile, and the app does not say why it is slow.
- The board believes its people. If someone switches a heater on at the wall and not on the board,
  the gauge is wrong.
- Arabic is the only right-to-left language. The Arabic text was written by the coding agent and
  then reviewed once, key by key, by a second agent that had not seen it before (its corrections,
  mostly gender agreement next to names, are in). No professional translator has checked it, and
  everyday Lebanese words may differ from the standard Arabic used here.
- One home code per home, and it does not expire. Anyone who has it can join until the home has
  12 people.
- "Delete this home" is shown to every member. Only the person who created the home can delete
  it; anyone else who taps it is told so.

## Licence

MIT, see [LICENSE](LICENSE). Fonts: IBM Plex Sans, IBM Plex Sans Arabic, IBM Plex Mono and Barlow
Condensed (SIL Open Font License), bundled through Fontsource. Icons: Lucide (ISC).

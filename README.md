# Will I Make It?
A study planner that estimates your chance of finishing your tasks before the deadlines.

**Live demo:** https://will-i-make-it.saduakasadil188.workers.dev

## How to use
1. Enter how many free hours you have per day.
2. Add a task: name, deadline and your guess of the hours needed.
3. Check your chance and the plan for today.
4. Press **Start** when you work (or log time with **+0.5 h**).
5. Press **Finished** and enter how long the task really took. The app learns from it.
6. Create a **study group** or join one with a code, and share tasks with it.

Your tasks are saved in your browser. The group server gets only what you share: the name and deadline of a shared task, and your guess and real hours when you finish it. There are no names or accounts. Each browser has a random id that other students never see.

## How it works
- **Earliest Deadline First:** tasks are planned in deadline order.
- **Monte Carlo simulation:** the schedule is played 5,000 times with random task lengths. The chance is the share of runs that finish on time.
- **Learning your pace:** at first the app assumes tasks take 1.3x your guess. This assumption counts as 3 finished tasks. Every task you finish is averaged in, so your own data soon matters more. If you press "Not sure", the task is not used.
- **Unfinished work:** a simulated task is always longer than the hours already spent on it.

- **Learning from classmates:** after 3 reports, the group's median real hours are mixed into the estimate. Your own estimate counts as 3 classmates. With fewer reports the hours stay hidden, so nobody's result can be guessed.

## Known limits
Anyone with the group code can join and send reports. The median reduces the effect of a few wrong numbers, but does not stop deliberate cheating.

## Run it
`npm test` runs the calculation tests. `npx wrangler dev` starts the site with groups on your computer.

## Files
- `index.html`, `style.css` – page and design
- `planner.js` – calculations
- `storage.js` – saving in the browser
- `group.js` – requests to the group server
- `worker.js` – group server (Cloudflare Workers and D1 database)
- `wrangler.jsonc`, `.assetsignore` – Cloudflare settings
- `app.js` – screen and buttons
- `planner.test.js` – tests (`npm test`)

Built for Cosmo Hacks 2026. AI (Claude) helped write the code.

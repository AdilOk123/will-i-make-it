# Will I Make It?
A study planner that estimates your chance of finishing your tasks before the deadlines.

## How to use
1. Enter how many free hours you have per day.
2. Add a task: name, deadline and your guess of the hours needed.
3. Check your chance and the plan for today.
4. Press **Start** when you work (or log time with **+0.5 h**).
5. Press **Finished** and enter how long the task really took. The app learns from it.

Tasks are saved in your browser only.

## How it works
- **Earliest Deadline First:** tasks are planned in deadline order.
- **Monte Carlo simulation:** the schedule is played 5,000 times with random task lengths. The chance is the share of runs that finish on time.
- **Learning your pace:** at first the app assumes tasks take 1.3x your guess. This assumption counts as 3 finished tasks. Every task you finish is averaged in, so your own data soon matters more. If you press "Not sure", the task is not used.
- **Unfinished work:** a simulated task is always longer than the hours already spent on it.

## Files
- `index.html`, `style.css` – page and design
- `planner.js` – calculations
- `storage.js` – saving in the browser
- `app.js` – screen and buttons
- `planner.test.js` – tests (`npm test`)

Built for Cosmo Hacks 2026. AI (Claude) helped write the code.

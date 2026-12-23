# Will I Make It?
A study planner that estimates your chance of finishing your tasks before the deadlines.

## How to use
1. Enter how many free hours you have per day.
2. Add a task: name, deadline and your guess of the hours needed.
3. Check your chance and the plan for today.
4. Log your work with **+0.5 h**, and press **Finished** when you are done.

Tasks are saved in your browser only.

## How it works
- **Earliest Deadline First:** tasks are planned in deadline order.
- **Monte Carlo simulation:** the schedule is played 5,000 times with random task lengths. The chance is the share of runs that finish on time.
- **Current assumption:** tasks usually take 30% longer than the guess, with some variation. This is a starting value, not yet learned from your data.

## Files
- `index.html`, `style.css` – page and design
- `planner.js` – calculations
- `storage.js` – saving in the browser
- `app.js` – screen and buttons
- `planner.test.js` – tests (`npm test`)

Built for Cosmo Hacks 2026. AI (Claude) helped write the code.

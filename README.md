# Weight journey

A personal web app for tracking weight and the sweets other people bring.

- Weigh-ins with a 7-day average, progress from the starting weight, and BMI
- Daily log: work or day off, whether someone brought sweets, whether you ate any
- Comparison of how often you eat sweets in each situation, and a weekly limit
- "I'm tempted" 10-minute timer

Data stays in the browser on the device. Use Settings > Save backup to keep a copy.

## Run

    npm start    # http://localhost:8000 (needs Python 3)
    npm test     # needs Node 20 or later

There is no build step and there are no dependencies. Any static host over HTTPS works.

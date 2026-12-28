# Reset

A personal weight and habit tracker that runs in the browser and installs on a phone's home screen.

- **Today:** weight, steps, sweets and a note. Every field is optional and saves by itself.
- **Treats:** a photo journal of what people bring in, with a rough calorie figure you can correct.
- **Progress:** weight with a 7-day average, weekly and monthly averages, steps, and habits on work days.
- **History:** a four-week calendar and every logged day, to edit or delete.
- **Backup:** one file with everything, photos included. It also imports the journal and treats backups of the
  first Reset app.

## Privacy

Entries are kept in localStorage and photos in IndexedDB, on the device only. The page's content
security policy blocks requests to any other site. Photos are shrunk before saving, which also
removes hidden data such as location. Backup files are not encrypted.

## Not connected yet

- **Huawei Health Kit:** steps are typed in for now. The connection needs an approved developer
  account and a small server to hold its secret.
- **Food recognition from photos:** the name is typed in and a built-in list suggests calories.
  A button can share the photo and a question with an AI app you choose.
  An AI service also needs a small server, so that its key never reaches this code.

## Run

    npm start    # http://localhost:8000 (needs Python 3)
    npm test     # needs Node 20 or later

There is no build step and there are no dependencies. Any static host over HTTPS works.

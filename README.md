<img src="public/icon.svg" alt="" width="72">

# Klockrent

**English** · [Svenska](README.sv.md)

**Clock in, clock out.** A small self-hosted time clock for keeping track of your own working hours on your phone. It runs in Docker on your own server, for one person per installation.

> **The interface is in Swedish only.** This page is in English, but every button, label and export column in the app is Swedish. Public holidays follow the Swedish calendar.

## Features

**Time clock**
- Clock in and out with one tap. Stamp your break during the day, or fill it in when you clock out.
- Time before your shift starts or after it ends counts as extra time only if you say so.
- Night shifts that end the next day are supported.
- Offline, your entries are saved on the phone and sent when the server is reachable again.

**Schedule**
- Enter today's and tomorrow's hours, or plan week by week: copy the previous week, fill Monday to Friday in one go and mark days off.
- Save your usual shifts as quick picks.
- Add leave for a day or a period: paid leave, vacation, sick leave or care of a sick child (*Sjuk/VAB*), or unpaid leave.
- Swedish public holidays are marked automatically and never give a time deficit. You decide whether Christmas Eve, New Year's Eve and Midsummer Eve are normal days, half days or days off.

**Overview and reports**
- Scheduled hours, approved working hours, leave, balance and remaining overtime per week and month, next to the schedule that applied each day.
- On wide screens, a dashboard with charts per week, month and year that updates as soon as you clock in on your phone.
- Export a month as a CSV file that opens in Excel, or copy it and paste it into a spreadsheet.

**Appearance and accessibility**
- Light and dark mode follow your device.
- A black-and-white view with large text and buttons (*Enkel vy*), where you can speak today's hours in Swedish.

**Users and roles**
- There are no user accounts or roles. One password protects one person's time sheet. Run one installation per person, each with its own data volume.

## Install

You need Docker with Compose. Images are built for `linux/amd64` and `linux/arm64`.

Paste [docker-compose.yml](docker-compose.yml) as a stack, for example in Portainer, and set the environment variable `KLOCKRENT_PASSWORD`. Or in a terminal, in the same folder as the file:

```sh
echo "KLOCKRENT_PASSWORD='your-own-password'" > .env
docker compose up -d
```

Then open `http://your-server:8080` on your phone and log in. Choose "Add to Home Screen" in the browser and Klockrent opens like an app.

To build the image from source instead, clone the repository, create the `.env` file and run:

```sh
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

To update an installation that uses the published image:

```sh
docker compose pull
docker compose up -d
```

## Environment variables

| Variable | Meaning | Default |
| --- | --- | --- |
| `KLOCKRENT_PASSWORD` | Password for the app, at least 8 characters. Changing it logs out every device. | required |
| `KLOCKRENT_RAST` | Break in minutes suggested for a new day. | `60` |
| `PORT` | Port the server listens on. | `8080` |
| `DATA_DIR` | Folder for the SQLite database. | `./data` (`/data` in Docker) |

[docker-compose.yml](docker-compose.yml) passes on the first two. In Docker, change the published port in the `ports` line and leave `PORT` alone.

## Use it away from home

Put it behind an HTTPS reverse proxy, such as Caddy, Traefik or Nginx Proxy Manager, or use a VPN. Over plain HTTP the password is sent unencrypted, and voice input, copying the report and starting the app offline do not work.

The proxy must send `X-Forwarded-Proto`, and Klockrent needs its own host name, such as `klockrent.example.com`, not a subfolder. Example for nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

After 10 failed logins from the same address, login is blocked for 15 minutes. Behind a reverse proxy, all visitors share the proxy's address, and therefore that limit.

## Back up

Everything is in the `klockrent-data` volume. Stop the container before you copy it:

```sh
docker compose stop
docker compose cp klockrent:/data ./klockrent-backup
docker compose start
```

## Simple view (*Enkel vy*)

Press "Enkel vy / Högkontrast" on the *Idag* (Today) screen, the overview or the login page, or add `#enkel` to the address. The app then opens in that view until you choose "Tillbaka till vanliga vyn" (back to the normal view). You can switch between a black and a white background.

Press "Tala in tid" (speak your hours) and say, in Swedish, for example "börjar halv åtta, slutar fyra, rast 30 minuter" (start 7:30, finish 16:00, 30 minute break). Check the times and press *Spara* (save). This sets today's scheduled hours; your clock-ins are not changed.

Voice input needs HTTPS and a browser that supports it, such as Chrome or Safari. Klockrent interprets the text in the browser, but the browser may send the audio to its own speech service to turn it into text. Without voice support you type the times into large fields.

## How time is counted

| Situation | What happens |
| --- | --- |
| You clock in before your shift | You choose extra time or "not counted". Until you choose, time counts from the shift start |
| You arrive late or leave early | The difference is a time deficit, offset against extra time in the balance. No rounding |
| You clock out after your shift | You choose extra time or "not counted" |
| The day has leave | Leave fills whatever is missing from the schedule, for all or part of the day. It never gives a deficit |
| The day is a public holiday | The schedule counts as fulfilled, so there is no deficit and clocked time within the schedule is extra time. You can change a single day to a normal working day or a half day |
| The day is a half holiday | Half the schedule counts as time off. Work beyond the other half is extra time |
| Balance | Extra time minus deficit. Anything above zero is remaining overtime |
| Scheduled day with no clock-in | Shown as not clocked yet and does not affect the balance |
| The break is not filled in | The day's planned break is deducted and the day is flagged |
| The end time is earlier than the start time | The shift ends the next day |

Times are taken from the clock of the device you use.

## Tech stack

- Node.js server using only built-in modules, with no npm dependencies
- SQLite through `node:sqlite`
- Plain HTML, CSS and JavaScript, with no framework and no build step
- Installable web app with a service worker; live updates through server-sent events
- Docker image based on `node:26-alpine`, running as a non-root user, with a health check on `/healthz`

## Development

Requires Node 24.2 or later and no packages.

```sh
KLOCKRENT_PASSWORD=development npm start
npm test
```

Time calculation and holidays are in [public/calc.js](public/calc.js), and the parsing of spoken times in [public/tal.js](public/tal.js).

GitHub Actions runs the tests on pull requests and on pushes to `main`. The Docker image is published when you push a version tag, such as `v1.2.0`, or start the workflow manually from `main`.

## License

[MIT](LICENSE). The Inter and Space Grotesk fonts have [their own licenses](public/fonts).

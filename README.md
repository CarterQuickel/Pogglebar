# Pogglebar

Open crates, collect pogs, unlock achievements and trade with your class.

## Run it

```
npm install
cp .env.template .env   # then fill it in
npm start
```

`npm test` runs the tests. Node 22 or newer is required.

## Data

Saves live in `data/pogglebar.sqlite`. The first time the server starts with an empty database it
imports v1 saves from `data/usersettings.sqlite`, which is left unchanged. A player takes over their
imported save the first time they log in, matched by display name.

## Layout

| Path | Contents |
| --- | --- |
| `app.js` | server setup and pages |
| `src/game.js` | game rules |
| `src/achievements.js` | achievement list |
| `src/pogs.js` | crates, rarities and merge pogs |
| `data/pogs.csv` | every pog that can drop from a crate |
| `src/formbar.js` | Formbar login and digipog payments |
| `views/`, `static/` | pages, styles, scripts and images |

To add a pog, add a row to `data/pogs.csv` and put a square image at `static/img/pogs/<code2>.webp`
(192px is plenty).

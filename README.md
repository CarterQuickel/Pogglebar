# Pogglebar

Open crates, collect pogs, unlock achievements, trade with your class and battle them.

Crates cost digipogs, or far more in-game money. A player's first Trash Crate is free.

## Orbit and skills

Your pogs orbit a big centre button on the Play page, and clicking it pays a little money. Clicks are rate limited on the server.
Points from levels, crates opened and achievements are spent in the skill tree (`src/skills.js`), which boosts clicks, income, selling, slots and more.

## Battle pass

The Battle Pass replaces the shop. It has 80 tiers, each with one reward, and XP comes from opening crates, clicking, merging,
achievements and battles. Only a few tiers (`FREE_TIERS` in `src/cosmetics.js`) can be claimed for free. The premium pass costs
500 digipogs, paid through Formbar like crates, and lets you claim every tier you have reached.

Rewards are themes, button skins, battle borders for team pogs, banners, titles, name fonts and colours and avatar frames, plus a
little money, boosts and skill points. Banners, titles, fonts, colours, frames and borders are shown to other players on the
leaderboard, in trades and in battles. To add a cosmetic, add it to `CATALOG` in `src/cosmetics.js` and give its id a CSS rule.

## Battles

Pick up to four pogs on the Battle page, then find an online match or practise against a bot.

- A pog's class sets its health, attack, defense and speed, and its two special moves. Stats are in
  `src/fighters.js`, moves in `src/battle.js`.
- Rarity sets how many perk notches it has. Each achievement earns one random perk.
- A turn lasts 30 seconds, then a basic attack is played for you. Missing three in a row loses.
- Winning is worth 30 SR and losing costs 15. Practice battles don't count.

Battles in progress are held in memory, so restarting the server ends them. Teams, perks and ranks are saved.

## Run it

```
npm install
cp .env.template .env   # then fill it in
npm start
```

`npm test` runs the tests. Node 22 or newer is required.

## Data

Saves live in `data/pogglebar.sqlite`. The first time the server starts with an empty database it
imports v1 saves (including teams and perks) from `data/usersettings.sqlite`, which is left unchanged. A player takes over their
imported save the first time they log in, matched by display name.

## Layout

| Path | Contents |
| --- | --- |
| `app.js` | server setup and pages |
| `src/game.js` | game rules |
| `src/skills.js` | skill tree |
| `src/cosmetics.js`, `src/plate.js` | battle pass rewards, name plates |
| `src/achievements.js` | achievement list |
| `src/battle.js`, `src/fighters.js`, `src/perks.js` | battle engine, class stats and elements, perk cards |
| `src/team.js`, `src/routes/battle.js` | loadouts and rank, matchmaking and turn timer |
| `src/pogs.js` | crates, rarities and merge pogs |
| `data/pogs.csv` | every pog that can drop from a crate |
| `src/formbar.js` | Formbar login and digipog payments |
| `views/`, `static/` | pages, styles, scripts and images |

To add a pog, add a row to `data/pogs.csv` and put a square image at `static/img/pogs/<code2>.webp`
(192px is plenty).

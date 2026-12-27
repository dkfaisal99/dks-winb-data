# DKS WinB data

Small data files for a personal football app. A scheduled job collects match facts from public feeds, shortens them and puts them on the `data` branch.

| File | What | How often |
|---|---|---|
| `now.json` | Matches from 3 days ago to 14 days ahead, all tables | about every 15 minutes |
| `season.json` | This season's matches of the app's leagues | every few hours |
| `squads.json` | Squads | weekly, every 3 days while transfers are open |
| `lineups.json` | The last five line-ups of every team | every few hours |
| `faces.json` | Links to player photos, no pictures | grows on every full run |

On the branch `teams`:

| File | What | How often |
|---|---|---|
| `t/<team>.json` | The team's last 50 matches: numbers of its players and where on the pitch they acted | a few times a day; a finished match is read once |
| `i.json` | Which teams are ready | with every run |

Sources: ESPN's public feed, TheSportsDB, Wikidata. `people.bin` is made from the public-domain (CC0) [reep](https://github.com/withqwerty/reep) register. No photos or club crests are copied here. Not connected with any of these sources.

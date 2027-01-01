# EVE Remap Planner

[![Tests](https://github.com/EasyK0/EveRemapPlanner/actions/workflows/test.yml/badge.svg)](https://github.com/EasyK0/EveRemapPlanner/actions/workflows/test.yml)
[![Release](https://img.shields.io/github/v/release/EasyK0/EveRemapPlanner)](https://github.com/EasyK0/EveRemapPlanner/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

In the online space game EVE Online, skills train in real time, and a long list of them can take months. Five character attributes decide the speed, and a player can redistribute their points only now and then (a "remap"). This tool takes the list of skills a player wants and searches for the distribution that finishes it soonest. That is an optimization problem with prerequisites: many skills can only start after others, so they cannot be split freely between two remaps.

Paste a skill plan or a ship setup (a "fit") and you get the remaps, the training order and the prerequisites that are missing. The calculation runs in your browser, without an account or tracking. The page uses the internet for one thing: when you point at a skill, its description is loaded from the public API of the game.

**[Live demo](https://easyk0.github.io/EveRemapPlanner/)**: it opens with a sample plan, and you can paste your own from the game.

![Plan and remap tab: the plan on the left, two remaps and the saved time on the right](docs/planner.png)

*The sample plan with two remaps and +3 implants: 67 days instead of 81.*

## Features

- **One remap, exact.** Tries every valid attribute distribution (2,885 of them) and takes the fastest.
- **Two remaps, heuristic.** Decides which skills go before and after the second remap, without ever training a skill before its prerequisites. The result is not guaranteed to be the fastest possible, see [How it works](#how-it-works).
- **Implants.** Counts with a full set of +0 to +5 implants, items that each raise one of the five attributes.
- **Queue order.** Shortest skills first, prerequisites always earlier, and Cybernetics (the skill that implants need) first, right after its own prerequisites.
- **Missing skills.** Lists prerequisites the plan forgot and suggests support skills (navigation, drones and so on), each one click away from the plan.
- **Fit → skills.** Paste a fit in the EFT text format (from the game or the fitting tool Pyfa) and get the skills it needs at three levels: *Minimum*, *Good* or *Elite*. Suggested support skills for the fit are one click away too.
- **CPU and powergrid.** Shows whether the ship has enough of the two resources that its modules use up, and adds the skills that are missing for it.
- **Ship profiles.** Keeps several fits and can put the skills for all of them into one plan.
- **Back to the game.** One click copies the result in the in-game skill plan format.
- English and Polish UI. Inputs are kept in `localStorage`.

![Fit tab: a ship fit on the left, its CPU and powergrid and the skills it needs on the right](docs/fit.png)

## Technologies

Plain JavaScript, HTML and CSS, with no packages and no build step. The optional Windows app is written in Go with the standard library. The tests use the test runners of Node.js and Go and run in GitHub Actions.

## How it works

Training speed in EVE is `primary + secondary / 2` skill points (SP) per minute, so a plan's total time is a sum over skills of `SP / rate(attributes)`.

1. **One remap.** Skills that share an attribute pair and implant bonus are merged, so the cost of each candidate distribution is one pass over a handful of groups. That makes it cheap to try all 2,885 candidates, and the result is exact. (`bestRemap` in [`engine.js`](engine.js))
2. **Two remaps.** This is an alternating optimization. Given two remaps `A` and `B`, each skill gets a weight `time(B) − time(A)`. The best set of skills to train under `A` has to be *closed under prerequisites*: you can't train a skill under remap 1 if its prerequisite waits for remap 2. That is a **maximum-weight closure** problem, solved exactly with a min-cut (Dinic's algorithm). The remaps are then re-fitted to their new skill sets, and the steps repeat until the total stops improving. Each step is exact for itself, but the whole is a heuristic: it can stop at a local optimum. Several starting pairs are tried to make that less likely. (`closure` and `bestTwo`)
3. **Ordering.** Within each remap block, a greedy topological sort picks the shortest skill that is ready to train. (`orderBlock`)
4. **Fits.** The CPU and powergrid of a fit are added up with the bonuses of the ship, skills, rigs and implants. If the ship has too little, the skills that help are raised step by step, each time the one with the most effect for its skill points. (`fitResources` and `fitFitting`)

### Game data

The game data is part of the page: 512 skills with rank, attributes and prerequisites, 7,029 item types with the skills they need (implants and boosters included), and the CPU and powergrid values of ships, modules and fitting skills. It comes from the static data export of CCP, the maker of the game, via [`@eveshipfit/sde`](https://www.npmjs.com/package/@eveshipfit/sde). The data is a fixed extract, so newer skills and items can be missing. The script that made it and the version of the export are not in the repository.

## Project layout

| Path | Contents |
|---|---|
| `remap-planner.html` | The whole app in one self-contained file: UI, data and engine |
| `engine.js` | The engine on its own, without the DOM: plan parsing, remap search, min-cut, ordering, fit analysis |
| `tests/engine.test.js` | Engine tests using Node's built-in test runner |
| `exe-src/` | Optional Windows wrapper in Go: embeds the page, serves it on `127.0.0.1` and opens it as an Edge/Chrome app window |

## Running

- **Browser:** open `remap-planner.html`, or use the [live demo](https://easyk0.github.io/EveRemapPlanner/).
- **Windows app:** download `EveRemapPlanner.exe` from [Releases](https://github.com/EasyK0/EveRemapPlanner/releases), or build it. That needs Go 1.24 or newer, a POSIX shell such as Git Bash, and the `bin` folder of `go env GOPATH` in your `PATH`:

  ```sh
  cd exe-src
  cp ../remap-planner.html .
  go install github.com/tc-hib/go-winres@v0.3.3
  go-winres make --arch amd64
  GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-H windowsgui -s -w" -o EveRemapPlanner.exe .
  ```

  The app answers only requests addressed to `127.0.0.1:47321` or `localhost:47321`, which stops DNS rebinding, and refuses requests that other websites send ([`exe-src/guard.go`](exe-src/guard.go)). It exits when the window closes.

## Usage

1. Paste a skill plan into the box on the left, one skill with its level per line, for example `Gunnery 5`.
2. Choose how many remaps you want to use and which implants you have, and enter your current attributes.
3. Copy the queue back into a skill plan in the game. With two remaps, each part has its own copy button.

For a ship, open the tab "Fit → skills", paste the fit and choose a level. "Optimise remap" sends its skills to the first tab.

## Tests

Requires Node.js 20 or newer. No packages are needed.

```sh
node --test tests/engine.test.js
```

The page carries its own copy of the engine, so after changing `engine.js`, copy it into `remap-planner.html` too. A test fails if the two differ.

GitHub Actions also runs `go test .` in `exe-src`, which covers the request filter of the Windows app, and builds the app.

## License

[MIT](LICENSE). The fonts built into the page (Chakra Petch, IBM Plex Sans and IBM Plex Mono) are under the SIL Open Font License 1.1, see [docs/font-licenses.txt](docs/font-licenses.txt). EVE Online and all related data are the property of CCP hf. This project is not affiliated with or endorsed by CCP.

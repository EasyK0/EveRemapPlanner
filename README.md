# EVE Remap Planner

[![Tests](https://github.com/EasyK0/EveRemapPlanner/actions/workflows/test.yml/badge.svg)](https://github.com/EasyK0/EveRemapPlanner/actions/workflows/test.yml)
[![Release](https://img.shields.io/github/v/release/EasyK0/EveRemapPlanner)](https://github.com/EasyK0/EveRemapPlanner/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

In the online space game EVE Online, skills train in real time, and a long list of them can take months. Five character attributes decide the speed, and a player can redistribute their points only now and then (a "remap"). This tool takes the list of skills a player wants and searches for the distribution that finishes it soonest. Many skills can only start after others, so they cannot be split freely between two remaps.

[Live demo](https://easyk0.github.io/EveRemapPlanner/): it opens with a sample plan, and you can paste your own from the game.

![Plan and remap tab: the plan on the left, two remaps and the saved time on the right](docs/planner.png)

*The sample plan with two remaps and +3 implants: 67 days instead of 81.*

## What it does

- It finds the best single remap by trying all 2,885 valid distributions, so that result is exact. Two remaps are a heuristic: the result respects all prerequisites but is not guaranteed to be the fastest possible.
- It counts with implants from +0 to +5 (items that raise the attributes).
- It puts the queue in order, shortest skills first and prerequisites always earlier, and lists prerequisites the plan forgot.
- It reads a ship setup (a "fit") in the EFT text format, from the game or the fitting tool Pyfa, and lists the skills it needs at three levels. It also shows whether the ship has enough CPU and powergrid, the two resources its modules use up.
- It keeps several ships and can plan the skills for all of them together.

The page is in English and Polish and keeps your inputs in the browser. The calculation runs there too, without an account or tracking. The page uses the internet for one thing: when you point at a skill, its description is loaded from the public API of the game.

![Fit tab: a ship fit on the left, its CPU and powergrid and the skills it needs on the right](docs/fit.png)

## Running

In a browser, open `remap-planner.html` or the [live demo](https://easyk0.github.io/EveRemapPlanner/).

For Windows 10 or newer there is also an app, `EveRemapPlanner.exe`, in the [Releases](https://github.com/EasyK0/EveRemapPlanner/releases). It shows the same page in its own Edge or Chrome window. To build it you need Go 1.24 or newer, a POSIX shell such as Git Bash, and the `bin` folder of `go env GOPATH` in your `PATH`:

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

## How it works

Training speed in EVE is `primary + secondary / 2` skill points (SP) per minute, so a plan's total time is a sum over skills of `SP / rate(attributes)`. Skills with the same attribute pair and implant bonus are merged, which makes it cheap to try every distribution (`bestRemap` in [`engine.js`](engine.js)).

Two remaps are found by alternating optimization. Given two remaps `A` and `B`, each skill gets a weight `time(B) − time(A)`. The set trained under `A` has to be closed under prerequisites: a skill cannot be trained under remap 1 if its prerequisite waits for remap 2. That is a maximum-weight closure problem, solved exactly with a min-cut (Dinic's algorithm). Then the remaps are fitted again to their new sets, until the total stops improving. Each step is exact, but the whole can stop at a local optimum, so several starting pairs are tried (`closure` and `bestTwo`).

The code is plain JavaScript, HTML and CSS, with no packages and no build step. The Windows app is written in Go with the standard library.

The game data is part of the page: 513 skills, 7,128 item types with the skills they need, and the CPU and powergrid values. It comes from the static data export of CCP, the maker of the game, via [`@eveshipfit/sde`](https://www.npmjs.com/package/@eveshipfit/sde). The data is a fixed extract, now from version 16.3857798.4 of that package (game build 3857798, 17 December 2026), so newer skills and items can be missing. [`tools/build-data.mjs`](tools/build-data.mjs) writes it into the page; to update it:

```sh
npm pack @eveshipfit/sde
tar -xzf eveshipfit-sde-*.tgz package/dist/sde.dat
node tools/build-data.mjs package/dist/sde.dat
```

Only the list of skills a new character starts with is kept by hand.

## Tests

Requires Node.js 20 or newer. No packages are needed.

```sh
node --test tests/engine.test.js
```

The page carries its own copy of the engine, so after changing `engine.js`, copy it into `remap-planner.html` too, without the last line (`module.exports`). A test fails if the two differ.

GitHub Actions also runs `go test .` in `exe-src`, which covers the request filter of the Windows app, and builds the app.

## License

[MIT](LICENSE). The fonts built into the page (Chakra Petch, IBM Plex Sans and IBM Plex Mono) are under the SIL Open Font License 1.1, see [docs/font-licenses.txt](docs/font-licenses.txt). EVE Online and all related data are the property of CCP hf. This project is not affiliated with or endorsed by CCP.

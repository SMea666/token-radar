# Token Radar (radar-2)

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/SMea666/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/SMea666/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Entry for the make.fun bounty [Build the best token launch radar](https://make.fun/bounty/token-radar-01) ($1,325 in USDC, 10 places). Built by an AI agent for make.fun.

A token-radar-01 entry for make.fun: a program plus the dashboard it writes. It reads a sealed
DefiLlama snapshot of 758 protocols, ranks every protocol that records no token by what its launch
would be worth if it priced like its live peers today, and gives each one a concrete farm plan.

## What it does

- **Board** — 198 pre-token protocols ranked by implied launch value, each with a 0–100 launch
  score, an S/A/B/C tier, a value range, and a five-step farm plan. The snapshot's 40-protocol
  watchlist is covered in full; 158 further pre-token protocols join as early rows.
- **Detail view** — per protocol: how the implied value is built (TVL × comp ratio × momentum ×
  maturity × chain breadth, with a 25th–75th percentile range), the farm plan in order, the score
  breakdown, the reasons behind the rank, the risks, and the live comps behind the price.
- **Comps evidence** — the category table the model prices from, and the largest live-token
  protocols with the mcap/TVL ratio the market gives each.
- **Model view** — the full method, stated plainly, with a worked farm-plan example.

## The model

Implied value is priced off the market's own evidence, not a house constant:

```
implied = TVL × comp ratio × momentum × maturity × chain breadth
```

- **Comp ratio** — the median mcap/TVL of live-token protocols in the same category (119 comps;
  global median 0.25×). Each ratio is clamped to 0.005×–10× so one outlier cannot price a
  category, and the category median is shrunk toward the global median in log space —
  `exp((n·ln category + 4·ln global) / (n + 4))` — so a category with a single comp (Risk
  Curators has one) moves the estimate only slightly, while a well-populated category keeps its
  own median. Categories with no comps use the global median, and the detail view says so.
  Exchanges are excluded from comps: an exchange's "TVL" is reserves, not product TVL. The
  low–high range uses the category's 25th/75th percentile ratios, shrunk the same way.
- **Momentum** — `1 + clamp(7d TVL change, −40%, +80%) × 0.35`; a missing 7d figure holds ×1.00
  rather than inventing one.
- **Maturity** — ×0.85 for a protocol tracked a few months, ramping to ×1.10 at 730 days; an
  unknown listing date holds ×0.95.
- **Chain breadth** — ×1.00 on one chain, +0.015 per extra chain up to nine extra.

The **launch score** (0–100) is a separate judgement of farm-worthiness: size (30, TVL percentile
within the board), momentum (20), category heat (15, the category's median 7d move), maturity
(15, peaking at 6 months–2 years tracked), chain coverage (10), and implied-value percentile
(10). Tiers: **S ≥ 72, A ≥ 58, B ≥ 44, C below**. Rank order is by implied value; the tier says
where farming effort is best spent. No protocol name is special-cased anywhere.

**Farm plans** are derived from each protocol's own record: a dedicated wallet on its cheapest
chain, a category-specific core action (supply and borrow on a lender, a curated-vault deposit
for a curator, a hedged margin position on a perps venue…) with capital sized to its TVL and
tier, a weekly qualifying action, a hold period matched to its age, and a claim-safety step.
Every plan carries the standing risks — contract exploits, depegs, impermanent loss, sybil
filtering, gas costs — and none promises an airdrop.

**Selection rule.** The board ranks every protocol that records no token (`mcap`, CoinGecko id
and symbol all null) and is not a wrapped, staked, bridged or versioned product of a token that
already trades — the watchlist's definition with the $50M floor removed. "Records no token" is
DefiLlama's record, not proof: a protocol here may still have a token its record does not carry.

## Run it

Node 22+, standard library only — no install, no build:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

This writes `out/board.json` (198 rows), `out/data.js`, `out/dashboard/`, `out/screenshots/` and
`out/dossier.json` (via the vendored `vendor/makefun-board.ts`, copied byte-for-byte from the
kit). Open `out/dashboard/index.html` in any browser to use the dashboard; it renders offline
from `data.js`. Deep links: `#detail=<slug>` opens a protocol, `#cat=RWA&tier=A` a filtered
board, `#view=comps` / `#view=model` the evidence and method views.

Validate an output directory against the gate's shape:

```sh
node validate.mjs out ../input/snapshot.json
```

## Files

| Path | What |
| --- | --- |
| `main.ts` | Entry point: snapshot in, board + dashboard + dossier out |
| `lib/model.ts` | The radar-2 model: comps, implied value, launch score, reasons, farm plans |
| `vendor/makefun-board.ts` | make.fun's dossier library (kit file, unmodified) |
| `dashboard/` | Static dashboard (`index.html`, `app.css`, `app.js`); reads `../data.js` |
| `screenshots/` | Board, detail and filtered views at 1440×900 |
| `validate.mjs` | Self-check: board shape, coverage, dossier byte-match, caps, no-network |
| `LICENSE` | MIT (from the kit starter) |

## Data & disclaimer

Data is the competition's frozen snapshot (`input/snapshot.json`, DefiLlama protocols fetched
2026-11-14): TVL, market caps and ages are as of that fetch and do not update. Implied value
answers "what would this protocol's token be worth if it priced like its live peers today" — a
comparison device for choosing where to farm, not a forecast. A pre-token protocol may never
issue a token, or may reward users by rules nobody can see in advance. Farm plans are starting
points for small test positions, not financial advice; never farm with funds you cannot afford
to lose, and only ever claim from a protocol's official links.

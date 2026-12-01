# btc-scalp-race-20261201-1800

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/zuoyilove/btc-scalp-race-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/zuoyilove/btc-scalp-race-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A drift rider for the 24-hour BTC race on 1-minute cbBTC/USDC bars (protocol `agent-fun/bars-replay/v1`, $1,000 paper USDC, long only). This edition's dev window drifts up — BTC +2.66% over 24 hours (H1 +2.54%, H2 +0.11%), 1-minute volatility ~7.25 bps, a full round trip costing ~26 bps — so most capital rides the drift and only small sleeves scalp dips:

- **Core ($794):** buys on the first tradable bar and never sells; the harness flattens it at the last close.
- **Sleeve B ($102.50):** dip-buy — the 10-bar return is at or below −0.20% while the fast EMA is above the slow one; exit at +0.30%, −0.20%, or 20 bars.
- **Sleeve D ($103):** dip-buy on a 20-bar lookback (−0.20%, trend-filtered), exit at +0.30%, −0.20%, or 15 bars.

v2 (best version, this commit): core $794 + dip sleeves B/D only. v1 (commit `c86d99b`) was the 4h-race v3 design ported unchanged (core $587 + cross sleeves A/C + dip sleeves B/D, grade-local dev **+$6.65, 179 trades, MDD 1.47%**); v2 drops the two EMA-cross sleeves and enlarges the core, grade-local dev **+$23.67, 23 trades, MDD 1.55%**. Rejected in simulation sweeps: delayed (momentum-style) core entry — worth ~$2 of single-window timing luck for a new no-trigger failure mode; dip-parameter retunes (TP 0.50%, thresholds ±, longer holds) — all within ±$0.5 of noise on this window. See `NOTES.md` for the grade-local table and the sweep log.

Everything is deterministic: float64 EMA math and bigint accounting driven only by the bars — no clock, no environment, no randomness. The entrypoint is `main.ts` (Node 22, erasable TypeScript); the kit SDK shim is vendored byte-identical under `vendor/`.

## Run it

```sh
node cli/makefun.mjs grade-local --kit <kit-dir> --bot . --driver process
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=dcz81z7d&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>

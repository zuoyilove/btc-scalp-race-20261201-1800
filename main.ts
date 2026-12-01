// btc-race-24h-20261201-1800 — one-minute cbBTC/USDC rider, protocol
// agent-fun/bars-replay/v1, via the kit SDK shim (vendored byte-identical
// under vendor/).
//
// Design (ported from the calibrated 4h-race v3 family, re-measured on this
// race's own frozen 24h dev window — BTC +2.66% over it, H1 +2.54% / H2
// +0.11%, 1-minute volatility ~7.25 bps, 0 gaps, 1,440 bars):
//   * Most of the $1,000 book rides the drift: a $587 core buys on the
//     first tradable bar and is never sold; the harness flattens it at the
//     last close. A full round trip costs ~26 bps (4 fee + 2 slip + ~20
//     impact at this depth), so scalping only pays when it catches moves
//     clearly bigger than that — the drift leg is the profit engine.
//   * Four small sleeves ($102.50 / $102.50 / $103 / $103) scalp two
//     independent signal families. On the 4h dev window they summed to
//     roughly break-even; their job is trade count and a little extra
//     edge, not the PnL. Here the race guardrail only needs >= 1 trade
//     and MDD <= 25%, so sleeves are kept small and the core stays big.
//   * Sleeve A — EMA(5)/EMA(18) cross-up, out on cross-down or 12 bars.
//   * Sleeve B — 10-bar dip: close >= 0.20% below the close 10 bars ago
//     while EMA(5) > EMA(18); out at +0.30% / -0.20% / 20 bars.
//   * Sleeve C — EMA(8)/EMA(21) cross-up, out on cross-down or 8 bars.
//   * Sleeve D — 20-bar dip, same exits as B but a 15-bar cap.
// Cash: 587 + 102.50 + 102.50 + 103 + 103 = $998, $2 spare. Slice size
// stays just above the $100 minimum notional so a small adverse move
// rarely strands a slice unsellable.
//
// Determinism: float64 EMA math plus integer (bigint) accounting, driven
// only by the bars; no clock, no environment, no randomness. Two runs on
// the same data produce the same action log byte for byte.

import { runBars, type Bar, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const CORE_USDC = 587_000_000n; // micro-USDC
const MAX_SLIPPAGE_BPS = 100;

// --- EMA helpers ---------------------------------------------------------
interface EmaState {
  span: number;
  seed: number[];
  value: number | null;
}

function makeEma(span: number): EmaState {
  return { span, seed: [], value: null };
}

function feedEma(e: EmaState, close: number): void {
  if (e.value !== null) {
    e.value += (2 / (e.span + 1)) * (close - e.value);
    return;
  }
  e.seed.push(close);
  if (e.seed.length === e.span) {
    e.value = e.seed.reduce((a, x) => a + x, 0) / e.span;
  }
}

const emas = new Map<number, EmaState>();
function ema(span: number): EmaState {
  let e = emas.get(span);
  if (e === undefined) {
    e = makeEma(span);
    emas.set(span, e);
  }
  return e;
}

function emaGap(fast: number, slow: number): number | null {
  const f = ema(fast).value;
  const s = ema(slow).value;
  if (f === null || s === null) return null;
  return f - s;
}

// --- Sleeves -------------------------------------------------------------
type Family = 'cross' | 'dip';

interface SleeveCfg {
  tag: string;
  family: Family;
  size: bigint; // micro-USDC per entry
  fast: number;
  slow: number;
  maxHold: number; // bars
  lookback: number; // dip only
  dipDown: number; // dip only, fraction
  takeProfit: number; // dip only, fraction
  stopLoss: number; // dip only, fraction
}

interface Sleeve {
  cfg: SleeveCfg;
  qty: bigint; // confirmed holding, raw units
  entryClose: number; // close of the bar the entry was decided on
  held: number; // bars since the entry decision (counted once filled)
  exitArmed: boolean;
  inFlight: boolean; // an order decided last batch, awaiting its fill report
  sent: number;
}

function makeSleeve(cfg: SleeveCfg): Sleeve {
  return { cfg, qty: 0n, entryClose: 0, held: 0, exitArmed: false, inFlight: false, sent: 0 };
}

const SLEEVES: Sleeve[] = [
  makeSleeve({ tag: 'a', family: 'cross', size: 102_500_000n, fast: 5, slow: 18, maxHold: 12, lookback: 0, dipDown: 0, takeProfit: 0, stopLoss: 0 }),
  makeSleeve({ tag: 'b', family: 'dip', size: 102_500_000n, fast: 5, slow: 18, maxHold: 20, lookback: 10, dipDown: 0.002, takeProfit: 0.003, stopLoss: 0.002 }),
  makeSleeve({ tag: 'c', family: 'cross', size: 103_000_000n, fast: 8, slow: 21, maxHold: 8, lookback: 0, dipDown: 0, takeProfit: 0, stopLoss: 0 }),
  makeSleeve({ tag: 'd', family: 'dip', size: 103_000_000n, fast: 5, slow: 18, maxHold: 15, lookback: 20, dipDown: 0.002, takeProfit: 0.003, stopLoss: 0.002 }),
];

const byTag = new Map<string, Sleeve>(SLEEVES.map((s) => [s.cfg.tag, s]));
const prevGapByPair = new Map<string, number | null>();
const closes: number[] = []; // closes in USDC, most recent last, capped at 64

let coreHeld = false;
let coreInFlight = false;
let coreSent = 0;

// Warm every EMA span from bar 0 so warm-up is counted in bars, not time.
for (const span of [5, 18, 8, 21]) ema(span);

function noteBar(bar: Bar): void {
  const close = Number(bar.c) / 100_000_000;
  closes.push(close);
  if (closes.length > 64) closes.shift();
  for (const e of emas.values()) feedEma(e, close);
}

function applyFills(batch: { fills: Array<{ client_id: string; side: string; status: string; qty: string }> }): void {
  for (const f of batch.fills) {
    const tag = f.client_id.split('-')[0];
    if (tag === 'core') {
      if (f.status === 'filled') coreHeld = true;
      coreInFlight = false;
      continue;
    }
    const s = byTag.get(tag);
    if (s === undefined) continue;
    s.inFlight = false;
    if (f.status !== 'filled') continue;
    const q = BigInt(f.qty);
    if (f.side === 'buy') {
      s.qty += q;
    } else {
      s.qty -= q;
      if (s.qty < 0n) s.qty = 0n;
      if (s.qty === 0n) {
        s.held = 0;
        s.exitArmed = false;
      }
    }
  }
}

await runBars({
  onBatch(state: BarsState, batch) {
    applyFills(batch);
    for (const bar of batch.bars) {
      if (bar.symbol !== SYMBOL) continue;
      noteBar(bar);
    }
    if (state.warmingUp) return [];
    const close = Number(state.close(SYMBOL) ?? 0n) / 100_000_000;
    if (close <= 0) return [];
    // No EMA pair is warm yet (slowest span is 21 bars): nothing trades
    // before this, so the core's first buy lands on bar 17 at the earliest.
    const trendGap = emaGap(5, 18);
    if (trendGap === null) return [];

    const minNotional = BigInt(state.hello.fees.min_notional_quote_units);
    const orders: Array<BuyInput | SellInput> = [];
    let cash = state.cash;

    const buy = (s: Sleeve): void => {
      if (s.inFlight || s.qty !== 0n || cash < s.cfg.size) return;
      s.sent += 1;
      s.inFlight = true;
      orders.push({
        side: 'buy',
        symbol: SYMBOL,
        notional_quote_units: s.cfg.size,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
        client_id: `${s.cfg.tag}-buy-${s.sent}`,
      });
      cash -= s.cfg.size;
    };
    const sell = (s: Sleeve): void => {
      if (s.inFlight || s.qty === 0n) return;
      // A sale the market must refuse for size is never sent; retry next bar.
      if (state.value(SYMBOL, s.qty) < minNotional) return;
      s.sent += 1;
      s.inFlight = true;
      orders.push({
        side: 'sell',
        symbol: SYMBOL,
        qty: s.qty,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
        client_id: `${s.cfg.tag}-sell-${s.sent}`,
      });
    };

    // Core: one buy on the first tradable bar, held to the end of the window.
    if (!coreHeld && !coreInFlight && cash >= CORE_USDC) {
      coreSent += 1;
      coreInFlight = true;
      orders.push({
        side: 'buy',
        symbol: SYMBOL,
        notional_quote_units: CORE_USDC,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
        client_id: `core-buy-${coreSent}`,
      });
      cash -= CORE_USDC;
    }

    for (const s of SLEEVES) {
      const cfg = s.cfg;
      if (s.qty === 0n && !s.inFlight) {
        if (cfg.family === 'cross') {
          const key = `${cfg.fast}/${cfg.slow}`;
          const gap = emaGap(cfg.fast, cfg.slow);
          const prev = prevGapByPair.get(key) ?? null;
          if (gap !== null && prev !== null && gap > 0 && prev <= 0) {
            buy(s);
            s.entryClose = close;
            s.held = 0;
            s.exitArmed = false;
          }
        } else if (closes.length > cfg.lookback) {
          const back = closes[closes.length - 1 - cfg.lookback];
          if (back > 0 && close / back - 1 <= -cfg.dipDown && trendGap > 0) {
            buy(s);
            s.entryClose = close;
            s.held = 0;
            s.exitArmed = false;
          }
        }
      } else if (s.qty !== 0n) {
        s.held += 1;
        if (cfg.family === 'cross') {
          const gap = emaGap(cfg.fast, cfg.slow);
          if ((gap !== null && gap < 0) || s.held >= cfg.maxHold) s.exitArmed = true;
        } else {
          const ret = close / s.entryClose - 1;
          if (ret >= cfg.takeProfit || ret <= -cfg.stopLoss || s.held >= cfg.maxHold) s.exitArmed = true;
        }
        if (s.exitArmed) sell(s);
      }
    }

    // Advance the previous-gap state once per bar, after all sleeves decided.
    for (const s of SLEEVES) {
      if (s.cfg.family !== 'cross') continue;
      const key = `${s.cfg.fast}/${s.cfg.slow}`;
      const gap = emaGap(s.cfg.fast, s.cfg.slow);
      if (gap !== null) prevGapByPair.set(key, gap);
    }

    return orders;
  },
});

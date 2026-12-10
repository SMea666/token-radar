// Token Radar model v2 ("radar-2"): comps-based implied launch value + launch score.
//
// One sealed snapshot in, one ranked board out. The board ranks every protocol in the snapshot that
// records no token and is not a wrapped, staked, bridged or versioned product of one that trades
// (the watchlist's own definition, applied at every TVL). The snapshot's watchlist is therefore
// covered by construction, and the board also carries the smaller pre-token protocols below the
// watchlist floor: the early rows a radar exists to find.
//
// Implied value is priced off the market's own evidence, not a house constant:
//
//   comp ratio  = median(mcap / TVL) of live-token protocols in the same category,
//                 shrunk toward the global median when the category has few comps:
//                 ratio = (n * categoryMedian + K * globalMedian) / (n + K),  K = 4.
//                 Ratios are clamped to [0.005, 10] so one outlier cannot price a category.
//                 CEX rows are excluded from comps: an exchange's "TVL" is reserves, not product TVL.
//   implied     = TVL * comp ratio * momentum * maturity * chain breadth
//   momentum    = 1 + clamp(change_7d, -40, 80) / 100 * 0.35        (no 7d figure: 1.00)
//   maturity    = 0.85 under 90 days, ramping to 1.10 at 730 days     (unknown age: 0.95)
//   chains      = 1 + min(chains - 1, 9) * 0.015                       (no chains named: 0.97)
//
// A low/high range comes from the category's 25th/75th percentile ratios, shrunk the same way.
// The launch score (0-100) is a separate, stated judgement of farm-worthiness: size, momentum,
// category heat, maturity, chain coverage and implied-value percentile. Tiers: S >= 72, A >= 58,
// B >= 44, else C. No protocol name is ever special-cased: the same function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  ratio_floor: number;
  ratio_cap: number;
  shrink_k: number;
  momentum_floor: number;
  momentum_cap: number;
  momentum_weight: number;
  maturity_young: number;
  maturity_old: number;
  maturity_ramp_days: number;
  maturity_unknown: number;
  chain_step: number;
  chain_max_steps: number;
  chain_none: number;
  tier_s: number;
  tier_a: number;
  tier_b: number;
}

export const MODEL: ModelConstants = {
  ratio_floor: 0.005,
  ratio_cap: 10,
  shrink_k: 4,
  momentum_floor: -40,
  momentum_cap: 80,
  momentum_weight: 0.35,
  maturity_young: 0.85,
  maturity_old: 1.1,
  maturity_ramp_days: 730,
  maturity_unknown: 0.95,
  chain_step: 0.015,
  chain_max_steps: 9,
  chain_none: 0.97,
  tier_s: 72,
  tier_a: 58,
  tier_b: 44,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the comps view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The comps evidence behind one row's implied value. */
export interface CompEvidence {
  category: string;
  category_n: number;
  category_median_ratio: number | null;
  global_median_ratio: number;
  ratio_used: number;
  ratio_low: number;
  ratio_high: number;
}

/** The six launch-score components, each already weighted to its points. */
export interface ScoreComponents {
  size: number;
  momentum: number;
  category_heat: number;
  maturity: number;
  chains: number;
  value: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  on_watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  launch_score: number;
  tier: 'S' | 'A' | 'B' | 'C';
  score_components: ScoreComponents;
  reasons: string[];
  comp: CompEvidence;
  model: {
    comp_ratio: number;
    momentum_multiplier: number;
    maturity_multiplier: number;
    chain_multiplier: number;
  };
  farm_steps: string[];
}

/** The dashboard's view of one row: the board row plus its farm plan, rendered as-is. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  on_watchlist: boolean;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  launch_score: number;
  tier: 'S' | 'A' | 'B' | 'C';
  score_components: ScoreComponents;
  reasons: string[];
  comp: CompEvidence;
  momentum_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  farm_steps: string[];
}

/** A live-token protocol used as a comp: the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  ratio: number | null;
  change_7d: number | null;
}

/** One category's comps summary for the dashboard's evidence table. */
export interface CategoryComp {
  category: string;
  n: number;
  median_ratio: number;
  p25_ratio: number;
  p75_ratio: number;
  ratio_used: number;
  board_rows: number;
}

/** Everything the dashboard needs: the board, the comps evidence, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  scanned: number;
  comp_count: number;
  global_median_ratio: number;
  total_implied_usd: number;
  tier_counts: { S: number; A: number; B: number; C: number };
  rows: RadarRow[];
  live: LiveRow[];
  categories: CategoryComp[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the watchlist rule excludes: products of a token that already trades, or exchanges. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** A wrapped, staked or exchange-branded product name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and not a wrapped, staked, bridged or
 * versioned product of a token that trades. This is the watchlist's definition with the TVL floor
 * removed, so every watchlist slug qualifies and smaller pre-token protocols join as early rows.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !EXCLUDED_CATEGORIES.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_PREFIX.test(p.name)
  );
}

/** The category label a protocol is grouped under; null becomes 'Uncategorized'. */
function categoryOf(p: SnapshotProtocol): string {
  return p.category ?? 'Uncategorized';
}

/** A percentile of a sorted array, linearly interpolated. */
function percentile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0]!;
  const at = q * (sorted.length - 1);
  const lo = Math.floor(at);
  const hi = Math.min(lo + 1, sorted.length - 1);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (at - lo);
}

/** The comps market: every live-token protocol's clamped mcap/TVL ratio, grouped by category. */
export interface CompMarket {
  global: { n: number; median: number; p25: number; p75: number };
  byCategory: Map<string, { n: number; median: number; p25: number; p75: number }>;
  /** Median 7d TVL change of every protocol in the category (heat), comps and pre-token alike. */
  heatByCategory: Map<string, number>;
}

export function buildComps(snapshot: Snapshot, model: ModelConstants = MODEL): CompMarket {
  const all: number[] = [];
  const grouped = new Map<string, number[]>();
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0 || p.category === 'CEX') continue;
    const ratio = clamp(p.mcap_usd / p.tvl_usd, model.ratio_floor, model.ratio_cap);
    all.push(ratio);
    const key = categoryOf(p);
    const list = grouped.get(key) ?? [];
    list.push(ratio);
    grouped.set(key, list);
  }
  all.sort((a, b) => a - b);
  const summarize = (list: number[]) => ({
    n: list.length,
    median: percentile(list, 0.5),
    p25: percentile(list, 0.25),
    p75: percentile(list, 0.75),
  });
  const byCategory = new Map<string, { n: number; median: number; p25: number; p75: number }>();
  for (const [key, list] of grouped) byCategory.set(key, summarize(list.slice().sort((a, b) => a - b)));

  const changes = new Map<string, number[]>();
  for (const p of snapshot.protocols) {
    if (p.change_7d === null || !Number.isFinite(p.change_7d)) continue;
    const key = categoryOf(p);
    const list = changes.get(key) ?? [];
    list.push(clamp(p.change_7d, -90, 300));
    changes.set(key, list);
  }
  const heatByCategory = new Map<string, number>();
  for (const [key, list] of changes) heatByCategory.set(key, percentile(list.slice().sort((a, b) => a - b), 0.5));

  return { global: summarize(all), byCategory, heatByCategory };
}

/**
 * A category ratio shrunk toward its global counterpart by sample size, in log space: ratios are
 * multiplicative, so the blend is geometric. One outlier comp (n=1) moves the estimate far less
 * under geometric shrinkage than arithmetic, while a well-populated category keeps its own median.
 */
function shrunk(catValue: number | undefined, globalValue: number, n: number, k: number): number {
  if (catValue === undefined || n === 0) return globalValue;
  return Math.exp((n * Math.log(catValue) + k * Math.log(globalValue)) / (n + k));
}

/** The comps evidence and multipliers one protocol is priced with. */
export function priceProtocol(p: SnapshotProtocol, asOf: string, comps: CompMarket, model: ModelConstants): {
  comp: CompEvidence;
  momentumMult: number;
  maturityMult: number;
  chainMult: number;
  implied: number;
  impliedLow: number;
  impliedHigh: number;
  age: number | null;
} {
  const cat = comps.byCategory.get(categoryOf(p));
  const n = cat?.n ?? 0;
  const ratio = shrunk(cat?.median, comps.global.median, n, model.shrink_k);
  const ratioLow = Math.min(ratio, shrunk(cat?.p25, comps.global.p25, n, model.shrink_k));
  const ratioHigh = Math.max(ratio, shrunk(cat?.p75, comps.global.p75, n, model.shrink_k));

  const growth = p.change_7d === null ? null : clamp(p.change_7d, model.momentum_floor, model.momentum_cap);
  const momentumMult = growth === null ? 1 : 1 + (growth / 100) * model.momentum_weight;

  const age = ageDays(asOf, p.listed_at);
  const maturityMult =
    age === null
      ? model.maturity_unknown
      : model.maturity_young + clamp(age / model.maturity_ramp_days, 0, 1) * (model.maturity_old - model.maturity_young);

  const chainMult = p.chains.length === 0 ? model.chain_none : 1 + Math.min(p.chains.length - 1, model.chain_max_steps) * model.chain_step;

  const base = p.tvl_usd * momentumMult * maturityMult * chainMult;
  const dollars = (r: number): number => clamp(Math.round(base * r), 1, 100_000_000_000_000);
  return {
    comp: {
      category: categoryOf(p),
      category_n: n,
      category_median_ratio: cat === undefined ? null : round4(cat.median),
      global_median_ratio: round4(comps.global.median),
      ratio_used: round4(ratio),
      ratio_low: round4(ratioLow),
      ratio_high: round4(ratioHigh),
    },
    momentumMult,
    maturityMult,
    chainMult,
    implied: dollars(ratio),
    impliedLow: dollars(ratioLow),
    impliedHigh: dollars(ratioHigh),
    age,
  };
}

/** Percentile rank of `value` within `sortedAsc`, 0..1. */
function percentileRank(sortedAsc: number[], value: number): number {
  if (sortedAsc.length <= 1) return 0.5;
  let lo = 0;
  let hi = sortedAsc.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sortedAsc[mid]! < value) lo = mid + 1;
    else hi = mid;
  }
  return lo / (sortedAsc.length - 1);
}

/** The launch score's six components for one priced protocol. */
export function scoreProtocol(
  p: SnapshotProtocol,
  priced: ReturnType<typeof priceProtocol>,
  comps: CompMarket,
  tvlSorted: number[],
  impliedSorted: number[],
): { score: number; components: ScoreComponents } {
  const size = 30 * percentileRank(tvlSorted, p.tvl_usd);
  const momentum = p.change_7d === null ? 8 : 20 * ((clamp(p.change_7d, -50, 100) + 50) / 150);
  const heat = comps.heatByCategory.get(categoryOf(p));
  const categoryHeat = heat === undefined ? 7.5 : 15 * ((clamp(heat, -20, 40) + 20) / 60);
  const age = priced.age;
  const maturityFrac = age === null ? 0.5 : age < 30 ? 0.3 : age < 180 ? 0.6 : age <= 730 ? 0.6 + ((age - 180) / 550) * 0.4 : 0.9;
  const maturity = 15 * maturityFrac;
  const chains = 10 * Math.min(1, Math.sqrt(Math.max(p.chains.length, 0) / 8));
  const value = 10 * percentileRank(impliedSorted, priced.implied);
  const components: ScoreComponents = {
    size: round4(size),
    momentum: round4(momentum),
    category_heat: round4(categoryHeat),
    maturity: round4(maturity),
    chains: round4(chains),
    value: round4(value),
  };
  const score = Math.round((size + momentum + categoryHeat + maturity + chains + value) * 10) / 10;
  return { score: clamp(score, 0, 100), components };
}

export function tierOf(score: number, model: ModelConstants = MODEL): 'S' | 'A' | 'B' | 'C' {
  if (score >= model.tier_s) return 'S';
  if (score >= model.tier_a) return 'A';
  if (score >= model.tier_b) return 'B';
  return 'C';
}

/** Compact dollars for reason strings: $2.75B, $412M, $38.2M. */
function usdShort(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

/** The explainable drivers behind one row's value and score, strongest first, risks included. */
export function reasonsFor(p: SnapshotProtocol, priced: ReturnType<typeof priceProtocol>, comps: CompMarket, tvlSorted: number[]): string[] {
  const out: string[] = [];
  const pct = Math.round(percentileRank(tvlSorted, p.tvl_usd) * 100);
  const suffix = pct % 100 >= 11 && pct % 100 <= 13 ? 'th' : pct % 10 === 1 ? 'st' : pct % 10 === 2 ? 'nd' : pct % 10 === 3 ? 'rd' : 'th';
  out.push(`TVL ${usdShort(p.tvl_usd)} sits at the ${pct}${suffix} percentile of the pre-token board.`);
  const c = priced.comp;
  if (c.category_n >= 4 && c.category_median_ratio !== null) {
    out.push(`${c.category} comps (n=${c.category_n}) trade at a median ${c.category_median_ratio.toFixed(2)}x TVL; the model prices this row at ${c.ratio_used.toFixed(2)}x after shrinkage.`);
  } else if (c.category_n > 0) {
    out.push(`Only ${c.category_n} live ${c.category} comp${c.category_n === 1 ? '' : 's'} exist, so the ratio is shrunk toward the global median ${c.global_median_ratio.toFixed(2)}x (used: ${c.ratio_used.toFixed(2)}x).`);
  } else {
    out.push(`No live ${c.category} comps in the snapshot, so the global median ${c.global_median_ratio.toFixed(2)}x TVL prices this row.`);
  }
  if (p.change_7d !== null) {
    const dir = p.change_7d >= 0 ? 'grew' : 'shrank';
    out.push(`TVL ${dir} ${Math.abs(p.change_7d).toFixed(1)}% in 7 days (momentum x${priced.momentumMult.toFixed(2)}).`);
  } else {
    out.push('No 7-day TVL change is reported, so momentum is held neutral at x1.00.');
  }
  const heat = comps.heatByCategory.get(categoryOf(p));
  if (heat !== undefined) out.push(`The ${c.category} category's median protocol moved ${heat >= 0 ? '+' : ''}${heat.toFixed(1)}% in 7 days.`);
  if (priced.age !== null) {
    const years = (priced.age / 365).toFixed(1);
    out.push(priced.age >= 180 ? `Tracked for ${years} years: old enough to have a real user base, young enough that a launch window is plausible.` : `Tracked for only ${priced.age} days: the user base is still forming, which caps the maturity factor.`);
  } else {
    out.push('No listing date is reported, so maturity is held at the neutral 0.95.');
  }
  if (p.chains.length >= 4) out.push(`Live on ${p.chains.length} chains, widening the user base a launch could reward.`);
  else if (p.chains.length === 1) out.push(`Single-chain (${p.chains[0]}): cheaper to farm, but the launch audience is narrower.`);
  if (p.change_7d !== null && p.change_7d <= -15) out.push(`Risk: TVL fell ${Math.abs(p.change_7d).toFixed(1)}% this week; check whether liquidity is leaving before farming.`);
  if (p.tvl_usd < 10_000_000) out.push('Risk: sub-$10M TVL means thin liquidity and higher contract risk; size positions accordingly.');
  return out.slice(0, 6);
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** Chains where a first transaction is cheap, in preference order. */
const CHEAP_CHAINS = ['Base', 'Arbitrum', 'Optimism', 'Solana', 'Polygon', 'BSC', 'Avalanche', 'zkSync Era', 'Linea', 'Scroll', 'Blast', 'Mantle'];

/** The cheapest chain the protocol runs on, else its first chain. */
function farmChain(p: SnapshotProtocol): string {
  for (const c of CHEAP_CHAINS) if (p.chains.includes(c)) return c;
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from TVL size and launch tier. */
function capitalFor(p: SnapshotProtocol, tier: string): number {
  let base = 50;
  if (p.tvl_usd >= 1_000_000_000) base = 250;
  else if (p.tvl_usd >= 250_000_000) base = 150;
  else if (p.tvl_usd >= 100_000_000) base = 100;
  if (tier === 'S') base = Math.round(base * 1.5);
  return base;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 75;
  if (age < 365) return 60;
  if (age < 730) return 45;
  return 30;
}

/** The category's core farm action, concrete enough to follow without a second source. */
function coreAction(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} of USDC into a ${name} curated vault on ${chain}. Read the curator's strategy page first: check which markets the vault allocates to and whether withdrawals are instant or queued.`;
  if (c.includes('lend') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain}, then borrow a small amount (under 20% of the deposit) so both sides of the market see activity. Keep the health factor above 2.0.`;
  if (c.includes('cdp')) return `Open a vault on ${name} on ${chain} with $${capital} of collateral and mint a modest amount of its stablecoin. Keep the collateral ratio at least 1.8x the minimum so a price dip cannot liquidate you.`;
  if (c.includes('dex') || c.includes('liquidity')) return `Provide $${capital} of liquidity to ${name}'s deepest stablecoin or blue-chip pair on ${chain}. Use a wide range if it is concentrated liquidity, and note the impermanent-loss risk on volatile pairs.`;
  if (c.includes('basis')) return `Deposit $${capital} of USDC into ${name}'s delta-neutral vault on ${chain}. Check the current funding rate and the vault's drawdown history; negative funding can make the position bleed slowly.`;
  if (c.includes('rwa')) return `Mint or buy $${capital} of ${name}'s yield asset on ${chain} and hold it. Read the redemption terms first: some RWA products settle in days, not minutes, and may have minimums.`;
  if (c.includes('yield') || c.includes('farm')) return `Deposit $${capital} of USDC into ${name}'s main yield vault on ${chain} and auto-compound if the app offers it. Compare the vault's APY source: real fees age better than emissions.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name} and open one small, hedged position (for example a tiny long fully offset by spot). Trading volume is usually what counts; avoid leverage you cannot monitor.`;
  if (c.includes('prediction')) return `Fund $${capital} on ${name} and take two or three small positions in liquid markets. Keep sizes small: prediction positions can go to zero.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and use it once in a partner app (a swap or a lend) so the balance shows real usage, not just a mint.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} for a protocol you already use, and keep the policy active for its full term.`;
  if (c.includes('payments')) return `Route $${capital} of real payments or transfers through ${name} on ${chain} over several days. Payment protocols reward genuine volume, not one circular transfer.`;
  if (c.includes('chain')) return `Bridge $${capital} to ${name}'s chain and use its native apps: one swap, one lend and one bridge back later. Chain-level programs usually count distinct active days.`;
  if (c.includes('restak') || c.includes('staking')) return `Stake $${capital} of the staking asset through ${name} on ${chain} and keep the receipt token. Check the unbonding period before you commit.`;
  if (c.includes('governance')) return `Take part in ${name}'s governance or incentive program on ${chain} with $${capital} deployed in the incentivised market, and vote or claim through the official app when prompted.`;
  if (c.includes('privacy')) return `Move $${capital} through ${name} on ${chain} using its standard deposit flow. Keep amounts ordinary and keep your own records of the deposit notes offline.`;
  if (c.includes('cedefi')) return `Deposit $${capital} through ${name}'s on-chain product on ${chain}. CeDeFi adds custodian risk on top of contract risk, so keep the position at test size until withdrawals prove out.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} through its official app and keep the position open. Start with the product the homepage leads with; that is usually the one a points program measures.`;
}

/** A weekly qualifying action matched to the category, rotated to look like real use. */
function weeklyAction(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'top up the supply by a small amount one week and repay part of the borrow the next, so both directions register';
  if (c.includes('dex') || c.includes('liquidity')) return 'add or remove a small slice of liquidity, and route one genuine swap through the pool';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return 'open and close one small hedged trade, keeping total volume modest and consistent';
  if (c.includes('payments')) return 'make one real payment or transfer of a different size than last week';
  if (c.includes('chain')) return 'use one native app you have not touched yet: a swap, a lend or a mint';
  if (c.includes('rwa') || c.includes('basis') || c.includes('yield') || c.includes('curator') || c.includes('allocator')) return 'add a small top-up or claim and restake any accrued yield';
  return 'make one genuine product action: a deposit, a swap, a borrow or a claim, varying the amount slightly';
}

/**
 * A protocol's farm plan: five steps derived from its own record (category, chains, TVL, age,
 * tier), each with a cost and a time, carrying the standing risks. No step promises an airdrop:
 * a token may never come, and the plan is written to be worth following either way.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, tier: string): FarmStep[] {
  const chain = farmChain(p);
  const capital = capitalFor(p, tier);
  const hold = holdDaysFor(age);
  const cheap = CHEAP_CHAINS.includes(chain);
  return [
    {
      text: `Set up one dedicated wallet for ${p.name} on ${chain}, funded only with what you plan to farm. One real wallet, used consistently, survives sybil filters that catch clusters of look-alike wallets; keep the seed phrase offline and never type it into a website.`,
      cost: cheap ? 'under $2 of gas to fund and approve' : 'about $5-10 of gas on this chain',
      time: '10 minutes',
    },
    {
      text: coreAction(p, capital, chain),
      cost: `$${capital} of capital plus ${cheap ? 'about $2' : 'about $6'} of gas`,
      time: '20 minutes, including reading the product page',
    },
    {
      text: `Stay active weekly: ${weeklyAction(p)}. Vary amounts and timing a little; identical scripted transactions across many wallets are what sybil filters remove.`,
      cost: cheap ? 'about $1 of gas a week' : 'about $3 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position at least ${hold} days and check the protocol's official announcements weekly. Smart-contract risk is real: never farm with money you cannot afford to lose, watch for exploit or depeg news, and withdraw early if the protocol pauses or its TVL collapses.`,
      cost: `the $${capital} stays deployed; budget the weekly gas above`,
      time: `${hold} days`,
    },
    {
      text: `If a points page, checker or claim appears, reach it only from ${p.name}'s official site or verified social account, and verify the contract address before signing. Legitimate claims never ask for a payment or a seed phrase. Log the wallet, dates and transaction hashes so you can repeat or unwind the position.`,
      cost: 'free to check; never pay to claim',
      time: '10 minutes',
    },
  ];
}

/** The live-token comps, by market cap, for the dashboard's evidence view. */
export function liveRows(snapshot: Snapshot, model: ModelConstants = MODEL): LiveRow[] {
  return snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      ratio: round4(clamp((p.mcap_usd ?? 0) / p.tvl_usd, model.ratio_floor, model.ratio_cap)),
      change_7d: p.change_7d,
    }));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const comps = buildComps(snapshot, model);
  const watchlist = new Set(snapshot.watchlist);
  const candidates = snapshot.protocols.filter(isRankable);
  // The watchlist is the floor: include every watchlist slug even if a future snapshot's record
  // would fail isRankable, so coverage is never gambled on a filter.
  const chosen = new Map<string, SnapshotProtocol>();
  for (const p of candidates) chosen.set(p.slug, p);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined && !chosen.has(slug)) chosen.set(slug, p);
  }

  const pricedAll = [...chosen.values()].map((p) => ({ p, priced: priceProtocol(p, snapshot.as_of, comps, model) }));
  const tvlSorted = pricedAll.map((x) => x.p.tvl_usd).sort((a, b) => a - b);
  const impliedSorted = pricedAll.map((x) => x.priced.implied).sort((a, b) => a - b);

  const scored = pricedAll.map(({ p, priced }) => {
    const { score, components } = scoreProtocol(p, priced, comps, tvlSorted, impliedSorted);
    return { p, priced, score, components, tier: tierOf(score, model) };
  });
  scored.sort((a, b) => b.priced.implied - a.priced.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    on_watchlist: watchlist.has(s.p.slug),
    age_days: s.priced.age,
    implied_value_usd: s.priced.implied,
    implied_low_usd: s.priced.impliedLow,
    implied_high_usd: s.priced.impliedHigh,
    launch_score: s.score,
    tier: s.tier,
    score_components: s.components,
    reasons: reasonsFor(s.p, s.priced, comps, tvlSorted),
    comp: s.priced.comp,
    model: {
      comp_ratio: s.priced.comp.ratio_used,
      momentum_multiplier: round4(s.priced.momentumMult),
      maturity_multiplier: round4(s.priced.maturityMult),
      chain_multiplier: round4(s.priced.chainMult),
    },
    farm_steps: farmSteps(s.p, s.priced.age, s.tier).map(stepText),
  }));
}

/** A board row's dashboard form. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    on_watchlist: row.on_watchlist,
    implied_value_usd: row.implied_value_usd,
    implied_low_usd: row.implied_low_usd,
    implied_high_usd: row.implied_high_usd,
    launch_score: row.launch_score,
    tier: row.tier,
    score_components: row.score_components,
    reasons: row.reasons,
    comp: row.comp,
    momentum_multiplier: row.model.momentum_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const comps = buildComps(snapshot, model);
  const live = liveRows(snapshot, model);
  const early = board.filter((r) => !r.on_watchlist).length;
  const tierCounts = { S: 0, A: 0, B: 0, C: 0 };
  for (const r of board) tierCounts[r.tier]++;

  const boardByCategory = new Map<string, number>();
  for (const r of board) boardByCategory.set(r.comp.category, (boardByCategory.get(r.comp.category) ?? 0) + 1);
  const categories: CategoryComp[] = [...comps.byCategory.entries()]
    .map(([category, s]) => ({
      category,
      n: s.n,
      median_ratio: round4(s.median),
      p25_ratio: round4(s.p25),
      p75_ratio: round4(s.p75),
      ratio_used: round4(shrunk(s.median, comps.global.median, s.n, model.shrink_k)),
      board_rows: boardByCategory.get(category) ?? 0,
    }))
    .sort((a, b) => b.n - a.n || (a.category < b.category ? -1 : 1));

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    scanned: snapshot.protocols.length,
    comp_count: comps.global.n,
    global_median_ratio: round4(comps.global.median),
    total_implied_usd: board.reduce((n, r) => n + r.implied_value_usd, 0),
    tier_counts: tierCounts,
    rows: board.map(radarRow),
    live,
    categories,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100) return `the board holds ${board.length} rows: at least 100 are required`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'the board names a slug twice';
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

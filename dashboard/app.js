// Token Radar dashboard (radar-2). Reads window.RADAR from ../data.js — written by main.ts from
// the same board as board.json, so every number, reason and farm step on this page is the board's
// own. No framework, no network: the page renders entirely from that one data script.
//
// Views: the ranked board (filter by search, category, chain and tier; sort four ways), a detail
// drawer per protocol (value build-up, score components, reasons, farm plan, risks, category
// comps), a comps-evidence view, and the model stated in full. Hash deep links (#detail=<slug>,
// #cat=<category>&tier=<S>) open the same states the screenshots show.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var app = document.getElementById('board');
  var drawerRoot = document.getElementById('drawer-root');
  if (!DATA) { app.textContent = 'data.js did not load.'; return; }

  var state = { q: '', category: 'all', chain: 'all', tier: 'all', sort: 'implied', view: 'board', selected: null };

  // ---------- formatting ----------
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return 'x' + n.toFixed(2); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- hash state ----------
  function readHash() {
    var h = location.hash.replace(/^#/, '');
    var params = {};
    h.split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i > 0) params[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1));
    });
    if (params.detail) state.selected = params.detail;
    if (params.cat) state.category = params.cat;
    if (params.chain) state.chain = params.chain;
    if (params.tier) state.tier = params.tier;
    if (params.q) state.q = params.q;
    if (params.view) state.view = params.view;
  }
  function writeHash() {
    var parts = [];
    if (state.selected) parts.push('detail=' + encodeURIComponent(state.selected));
    if (state.category !== 'all') parts.push('cat=' + encodeURIComponent(state.category));
    if (state.chain !== 'all') parts.push('chain=' + encodeURIComponent(state.chain));
    if (state.tier !== 'all') parts.push('tier=' + encodeURIComponent(state.tier));
    if (state.view !== 'board') parts.push('view=' + state.view);
    var h = parts.length ? '#' + parts.join('&') : '#';
    if (location.hash !== h) history.replaceState(null, '', h);
  }

  // ---------- filtering & sorting ----------
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Uncategorized') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.tier !== 'all' && r.tier !== state.tier) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function sorted(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      if (key === 'score') return b.launch_score - a.launch_score || a.rank - b.rank;
      if (key === 'tvl') return b.tvl_usd - a.tvl_usd || a.rank - b.rank;
      if (key === 'change') return (b.change_7d === null ? -999 : b.change_7d) - (a.change_7d === null ? -999 : a.change_7d) || a.rank - b.rank;
      return a.rank - b.rank;
    });
  }

  // ---------- page chrome ----------
  var MARK = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="2.2" fill="#2ee6a8"/>' +
    '<path d="M12 12 L19.5 5.5" stroke="#2ee6a8" stroke-width="1.6" stroke-linecap="round"/>' +
    '<circle cx="12" cy="12" r="6.5" stroke="#2ee6a8" stroke-opacity="0.45" stroke-width="1.3"/>' +
    '<circle cx="12" cy="12" r="10" stroke="#2ee6a8" stroke-opacity="0.2" stroke-width="1.3"/></svg>';

  function header() {
    return '<div class="topbar"><div class="mark">' + MARK + '</div>' +
      '<div class="brand"><h1>TOKEN <span class="thin">RADAR</span></h1>' +
      '<p>Pre-token protocols ranked by implied launch value — and exactly how to farm each one</p></div>' +
      '<div class="spacer"></div>' +
      '<div class="snapshot-meta">Snapshot <b>' + esc(DATA.as_of) + '</b> · model <b>' + esc(DATA.model_version) + '</b><br>' +
      esc(DATA.source.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim()) + '</div></div>';
  }

  function kpis() {
    var t = DATA.tier_counts;
    return '<div class="kpis">' +
      kpi('Protocols scanned', DATA.scanned, 'every protocol in the snapshot') +
      kpi('Pre-token ranked', DATA.board_size, DATA.early_size + ' beyond the 40-protocol watchlist') +
      kpi('Watchlist covered', DATA.watchlist_size + '<small> / ' + DATA.watchlist_size + '</small>', 'no watchlist protocol left off the board') +
      kpi('Comps median', DATA.global_median_ratio.toFixed(2) + '<small> x TVL</small>', DATA.comp_count + ' live-token protocols priced') +
      kpi('Total implied value', fmtUsd(DATA.total_implied_usd), 'S ' + t.S + ' · A ' + t.A + ' · B ' + t.B + ' · C ' + t.C) +
      '</div>';
  }
  function kpi(label, value, note) {
    return '<div class="kpi"><div class="label">' + label + '</div><div class="value num">' + value + '</div><div class="note">' + note + '</div></div>';
  }

  function controls(count) {
    var cats = [];
    DATA.rows.forEach(function (r) { var c = r.category || 'Uncategorized'; if (cats.indexOf(c) < 0) cats.push(c); });
    cats.sort();
    var chains = [];
    DATA.rows.forEach(function (r) { r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); }); });
    chains.sort();
    function opts(list, current, allLabel) {
      var h = '<option value="all"' + (current === 'all' ? ' selected' : '') + '>' + allLabel + '</option>';
      list.forEach(function (v) { h += '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(v) + '</option>'; });
      return h;
    }
    function pill(tier, label, cls) {
      return '<button type="button" class="pill ' + (cls || '') + '" data-tier="' + tier + '" aria-pressed="' + (state.tier === tier) + '">' + label + '</button>';
    }
    function tab(view, label) {
      return '<button type="button" class="tab" data-view="' + view + '" aria-pressed="' + (state.view === view) + '">' + label + '</button>';
    }
    return '<div class="controls">' +
      '<input type="search" id="q" placeholder="Search protocol, slug, category…" value="' + esc(state.q) + '" aria-label="Search">' +
      '<select id="cat" aria-label="Category">' + opts(cats, state.category, 'All categories') + '</select>' +
      '<select id="chain" aria-label="Chain">' + opts(chains, state.chain, 'All chains') + '</select>' +
      '<div class="pills">' + pill('all', 'All tiers') + pill('S', 'S', 'tier-s') + pill('A', 'A') + pill('B', 'B') + pill('C', 'C') + '</div>' +
      '<select id="sort" aria-label="Sort by">' +
      '<option value="implied"' + (state.sort === 'implied' ? ' selected' : '') + '>Sort: implied value</option>' +
      '<option value="score"' + (state.sort === 'score' ? ' selected' : '') + '>Sort: launch score</option>' +
      '<option value="tvl"' + (state.sort === 'tvl' ? ' selected' : '') + '>Sort: TVL</option>' +
      '<option value="change"' + (state.sort === 'change' ? ' selected' : '') + '>Sort: 7d change</option></select>' +
      '<span class="result-count">' + count + ' of ' + DATA.board_size + ' shown</span>' +
      '<div class="tabs">' + tab('board', 'Board') + tab('comps', 'Comps evidence') + tab('model', 'Model') + '</div>' +
      '</div>';
  }

  // ---------- board ----------
  function boardView() {
    var list = sorted(filtered());
    var h = controls(list.length);
    if (list.length === 0) {
      h += '<div class="board-card"><div class="empty">No protocol matches these filters.<br><button type="button" id="clear">Clear filters</button></div></div>';
      return h;
    }
    h += '<div class="board-card"><table><thead><tr>' +
      '<th>#</th><th>Protocol</th><th>Tier</th><th>Launch score</th><th class="r">TVL</th><th class="r">7d</th>' +
      '<th class="r">Implied launch value</th><th class="r hide-s">Comp ratio</th><th class="hide-s">Chains</th><th class="r hide-s">Age</th>' +
      '</tr></thead><tbody>';
    list.forEach(function (r) {
      var chg = r.change_7d === null ? '<span class="muted">n/a</span>' : '<span class="' + (r.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(r.change_7d) + '</span>';
      var chains = r.chains.length ? esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') : '—';
      h += '<tr class="row" tabindex="0" data-slug="' + esc(r.slug) + '">' +
        '<td class="rank' + (r.rank <= 3 ? ' top' : '') + '">' + r.rank + '</td>' +
        '<td><div class="proto-name">' + (r.on_watchlist ? '<span class="watch-dot" title="On the watchlist"></span>' : '') + esc(r.name) + '</div>' +
        '<div class="proto-sub">' + esc(r.category || 'Uncategorized') + (r.on_watchlist ? ' · watchlist' : ' · beyond watchlist') + '</div></td>' +
        '<td><span class="tier ' + r.tier + '">' + r.tier + '</span></td>' +
        '<td class="score-cell"><span class="num">' + r.launch_score.toFixed(1) + '</span><div class="score-bar"><i class="' + (r.tier === 'S' ? 's' : '') + '" style="width:' + r.launch_score.toFixed(1) + '%"></i></div></td>' +
        '<td class="r num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="r num">' + chg + '</td>' +
        '<td class="r"><span class="implied num">' + fmtUsd(r.implied_value_usd) + '</span><div class="range">' + fmtUsd(r.implied_low_usd) + ' – ' + fmtUsd(r.implied_high_usd) + '</div></td>' +
        '<td class="r num hide-s">' + r.comp.ratio_used.toFixed(2) + 'x</td>' +
        '<td class="chains-cell hide-s">' + chains + '</td>' +
        '<td class="r num hide-s">' + fmtAge(r.age_days) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="foot">Implied value = TVL x category comp ratio (median mcap/TVL of live-token peers, shrunk toward the global median) x momentum x maturity x chain breadth. ' +
      'The range under each value uses the category\'s 25th–75th percentile ratios. A green dot marks the snapshot\'s watchlist; every watchlist protocol is on this board. ' +
      'Click any row for the full value build-up and its farm plan. Implied values are this radar\'s own estimates, not predictions: a protocol may never issue a token.</p>';
    return h;
  }

  // ---------- comps view ----------
  function compsView() {
    var h = controls(DATA.board_size);
    h += '<div class="panel"><h2>How the market prices a token today</h2>' +
      '<p>Every implied value on the board starts from these live-token protocols: the market cap the market already gives each one, per dollar of TVL. ' +
      'The model takes the median ratio inside the protocol\'s own category and shrinks it toward the global median (' + DATA.global_median_ratio.toFixed(2) + 'x across ' + DATA.comp_count + ' comps) ' +
      'when the category has few comps, so one outlier cannot price a whole category. Ratios are clamped to 0.005x–10x; exchanges are excluded because an exchange\'s "TVL" is reserves, not product TVL.</p>' +
      '<div class="formula">implied = TVL x shrunk category median(mcap/TVL) x momentum x maturity x chain breadth</div></div>';
    h += '<div class="board-card"><table><thead><tr><th>Category</th><th class="r">Live comps</th><th class="r">Median ratio</th><th class="r">25th–75th pct</th><th class="r">Ratio used</th><th class="r">Board rows priced</th></tr></thead><tbody>';
    DATA.categories.forEach(function (c) {
      h += '<tr><td>' + esc(c.category) + '</td><td class="r num">' + c.n + '</td><td class="r num">' + c.median_ratio.toFixed(2) + 'x</td>' +
        '<td class="r num">' + c.p25_ratio.toFixed(2) + 'x – ' + c.p75_ratio.toFixed(2) + 'x</td><td class="r num">' + c.ratio_used.toFixed(2) + 'x</td><td class="r num">' + c.board_rows + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<div class="panel" style="margin-top:12px"><h2>Largest live comps</h2><p>The biggest live-token protocols in the snapshot, with the ratio the market gives each. These rows are evidence, not board entries: they already trade.</p></div>';
    h += '<div class="board-card"><table><thead><tr><th>Protocol</th><th>Category</th><th class="r">TVL</th><th class="r">Market cap</th><th class="r">mcap/TVL</th><th class="r">7d</th></tr></thead><tbody>';
    DATA.live.forEach(function (r) {
      h += '<tr><td><span class="proto-name">' + esc(r.name) + '</span></td><td class="muted">' + esc(r.category || 'Uncategorized') + '</td>' +
        '<td class="r num">' + fmtUsd(r.tvl_usd) + '</td><td class="r num">' + fmtUsd(r.mcap_usd) + '</td><td class="r num">' + (r.ratio === null ? 'n/a' : r.ratio.toFixed(2) + 'x') + '</td>' +
        '<td class="r num">' + (r.change_7d === null ? 'n/a' : '<span class="' + (r.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(r.change_7d) + '</span>') + '</td></tr>';
    });
    h += '</tbody></table></div>';
    return h;
  }

  // ---------- model view ----------
  function modelView() {
    var m = DATA.model;
    var h = controls(DATA.board_size);
    h += '<div class="panel"><h2>The model, stated in full (' + esc(DATA.model_version) + ')</h2>' +
      '<p>The board ranks every protocol in the snapshot that records no token and is not a wrapped, staked, bridged or versioned product of a token that already trades — the watchlist\'s own definition with the $50M floor removed, so all ' + DATA.watchlist_size + ' watchlist protocols are covered and ' + DATA.early_size + ' smaller pre-token protocols join as early rows. "Records no token" is DefiLlama\'s record, not proof: a protocol here may still have a token its record does not carry.</p>' +
      '<div class="formula">implied = TVL x ratio x momentum x maturity x chains</div>' +
      '<p><b>Ratio.</b> Median mcap/TVL of live-token protocols in the same category, each ratio clamped to ' + m.ratio_floor + 'x–' + m.ratio_cap + 'x, then shrunk toward the global median in log space (ratios are multiplicative, so the blend is geometric): exp((n x ln category median + ' + m.shrink_k + ' x ln global median) / (n + ' + m.shrink_k + ')). A category with one outlier comp therefore moves the estimate only slightly, while a well-populated category keeps its own median. Categories with no comps use the global median. The low–high range uses the 25th and 75th percentile ratios, shrunk the same way.</p>' +
      '<p><b>Momentum.</b> 1 + clamp(7d TVL change, ' + m.momentum_floor + '%, +' + m.momentum_cap + '%) x ' + m.momentum_weight + '. A missing 7d figure holds momentum at x1.00 rather than inventing one.</p>' +
      '<p><b>Maturity.</b> x' + m.maturity_young + ' for a protocol tracked under a few months, ramping to x' + m.maturity_old + ' at ' + m.maturity_ramp_days + ' days; an unknown listing date holds x' + m.maturity_unknown + '.</p>' +
      '<p><b>Chain breadth.</b> x1.00 on one chain, +0.015 per extra chain up to nine extra; no chains named holds x' + m.chain_none + '.</p></div>';
    h += '<div class="two-col"><div class="panel"><h2>Launch score (0–100)</h2>' +
      '<p>A separate judgement of farm-worthiness, so a huge but stagnant protocol does not automatically top the farming list:</p>' +
      '<div class="formula">score = size 30 + momentum 20 + category heat 15 + maturity 15 + chains 10 + value 10</div>' +
      '<p>Size and value are percentile ranks within this board. Momentum maps the 7d TVL change (-50% to +100%). Category heat is the category\'s median 7d move. Maturity peaks for protocols tracked 6 months to 2 years. Chains reward reach with diminishing returns.</p>' +
      '<p><b>Tiers:</b> S ≥ ' + m.tier_s + ' · A ≥ ' + m.tier_a + ' · B ≥ ' + m.tier_b + ' · C below ' + m.tier_b + '. Rank order on the board is by implied value; the tier tells you where farming effort is best spent.</p></div>' +
      '<div class="panel"><h2>Farm plans &amp; risks</h2>' +
      '<p>Every row carries a five-step plan derived from its own record: a dedicated wallet on its cheapest chain, a category-specific core action with a capital size matched to its TVL and tier, a weekly qualifying action, a hold period matched to its age, and a claim-safety step. Amounts are starting points for a small test position, not advice.</p>' +
      '<p><b>Standing risks.</b> Smart-contract exploits, depegs, impermanent loss and lockups can cost the whole position. Sybil filters remove clusters of look-alike wallets, so one real wallet used consistently beats many scripted ones. Gas on expensive chains can erase a small farm\'s edge. And the central uncertainty: a pre-token protocol may never issue a token, or may reward users by rules nobody can see in advance. Nothing here promises an airdrop.</p></div></div>';
    var top = DATA.rows[0];
    h += '<div class="panel"><h2>Worked example: the farm plan for rank #1, ' + esc(top.name) + '</h2>' +
      '<p>Every board row carries a plan at this level of detail, generated from its own category, chains, TVL, age and tier — the same text board.json carries:</p><ol class="steps">';
    top.farm_steps.forEach(function (step) {
      var m = step.match(/^(.*) Cost: (.*)\. Time: (.*)\.$/);
      h += '<li><span class="step-n"></span><div><div class="step-text">' + esc(m ? m[1] : step) + '</div>' + (m ? '<div class="step-meta">Cost: ' + esc(m[2]) + ' · Time: ' + esc(m[3]) + '</div>' : '') + '</div></li>';
    });
    h += '</ol></div>';
    h += '<div class="panel"><h2>Data &amp; limits</h2><p>Source: ' + esc(DATA.source) + ' (snapshot date ' + esc(DATA.as_of) + '). The snapshot is frozen: TVL, market caps and ages are as of that fetch, and the board does not update itself. Market cap is missing for many live protocols, so comps cover ' + DATA.comp_count + ' of the snapshot\'s token-bearing rows; thin categories lean on the global median, which the detail view states openly. Implied value answers "what would this protocol\'s token be worth if it priced like its live peers today" — a comparison device for choosing where to farm, not a forecast of any launch.</p></div>';
    return h;
  }

  // ---------- detail drawer ----------
  function buildBar(label, value, frac, gold) {
    return '<div class="build-row"><span>' + label + '</span><span class="bar"><i class="' + (gold ? 'gold' : '') + '" style="width:' + Math.max(2, Math.min(100, frac * 100)).toFixed(1) + '%"></i></span><span class="v">' + value + '</span></div>';
  }
  function detailHtml(r) {
    var c = r.comp;
    var peers = DATA.live.filter(function (l) { return (l.category || 'Uncategorized') === c.category; }).slice(0, 5);
    var logMin = Math.log10(Math.max(1, r.implied_low_usd));
    var logMax = Math.log10(Math.max(2, r.implied_high_usd));
    var dotAt = logMax > logMin ? ((Math.log10(r.implied_value_usd) - logMin) / (logMax - logMin)) * 100 : 50;
    var sc = r.score_components;
    var h = '<div class="scrim" id="scrim"></div><aside class="drawer" role="dialog" aria-label="' + esc(r.name) + ' detail">';
    h += '<div class="drawer-head"><button type="button" class="close-btn" id="close" aria-label="Close">✕</button>' +
      '<h2><span class="tier ' + r.tier + '">' + r.tier + '</span> ' + esc(r.name) + '</h2>' +
      '<div class="sub">Rank #' + r.rank + ' · ' + esc(r.category || 'Uncategorized') + ' · ' + (r.on_watchlist ? 'on the watchlist' : 'beyond the watchlist') + ' · records no token</div></div>';
    h += '<div class="drawer-body">';
    h += '<div class="stat-grid">' +
      stat('Implied value', fmtUsd(r.implied_value_usd)) +
      stat('Launch score', r.launch_score.toFixed(1) + ' · ' + r.tier) +
      stat('TVL', fmtUsd(r.tvl_usd)) +
      stat('Comp ratio used', c.ratio_used.toFixed(2) + 'x') +
      '</div>';
    h += '<p class="meta-line">7d TVL <b>' + (r.change_7d === null ? 'n/a' : fmtPct(r.change_7d)) + '</b> · chains <b>' + (r.chains.length || '—') + '</b> · tracked <b>' + fmtAge(r.age_days) + '</b> · category comps <b>' + c.category_n + ' live</b></p>';
    h += '<div class="section"><h3>How the implied value is built</h3>' +
      buildBar('TVL', fmtUsd(r.tvl_usd), 1, false) +
      buildBar('x comp ratio (' + esc(c.category) + ')', c.ratio_used.toFixed(2) + 'x', c.ratio_used / 3, true) +
      buildBar('x momentum (7d)', fmtMult(r.momentum_multiplier), r.momentum_multiplier / 1.3, false) +
      buildBar('x maturity (' + fmtAge(r.age_days) + ')', fmtMult(r.maturity_multiplier), r.maturity_multiplier / 1.15, false) +
      buildBar('x chain breadth (' + r.chains.length + ')', fmtMult(r.chain_multiplier), r.chain_multiplier / 1.15, false) +
      '<div class="range-track"><div class="range-fill" style="left:0;right:0"></div><div class="range-dot" style="left:' + dotAt.toFixed(1) + '%"></div></div>' +
      '<div class="range-labels"><span>' + fmtUsd(r.implied_low_usd) + ' (25th pct ratio)</span><span>' + fmtUsd(r.implied_value_usd) + '</span><span>' + fmtUsd(r.implied_high_usd) + ' (75th pct)</span></div>' +
      '<p class="muted" style="font-size:12.5px;margin-top:8px">' + compNote(c) + '</p></div>';
    h += '<div class="section"><h3>Farm plan — what to do, in order</h3><ol class="steps">';
    r.farm_steps.forEach(function (step) {
      var m = step.match(/^(.*) Cost: (.*)\. Time: (.*)\.$/);
      var text = m ? m[1] : step;
      var meta = m ? 'Cost: ' + m[2] + ' · Time: ' + m[3] : '';
      h += '<li><span class="step-n"></span><div><div class="step-text">' + esc(text) + '</div>' + (meta ? '<div class="step-meta">' + esc(meta) + '</div>' : '') + '</div></li>';
    });
    h += '</ol></div>';
    h += '<div class="section"><h3>Launch score breakdown</h3>' +
      buildBar('Size (TVL percentile)', sc.size.toFixed(1) + ' / 30', sc.size / 30, false) +
      buildBar('Momentum (7d)', sc.momentum.toFixed(1) + ' / 20', sc.momentum / 20, false) +
      buildBar('Category heat', sc.category_heat.toFixed(1) + ' / 15', sc.category_heat / 15, false) +
      buildBar('Maturity', sc.maturity.toFixed(1) + ' / 15', sc.maturity / 15, false) +
      buildBar('Chain coverage', sc.chains.toFixed(1) + ' / 10', sc.chains / 10, false) +
      buildBar('Implied value percentile', sc.value.toFixed(1) + ' / 10', sc.value / 10, true) +
      '</div>';
    h += '<div class="section"><h3>Why this rank</h3><ul class="reasons">';
    r.reasons.forEach(function (reason) {
      h += '<li' + (reason.indexOf('Risk:') === 0 ? ' class="risk"' : '') + '>' + esc(reason) + '</li>';
    });
    h += '</ul></div>';
    h += '<div class="section"><h3>Risks before you farm</h3><div class="risk-box">Smart-contract and depeg risk can cost the whole position; impermanent loss applies to liquidity positions; some products lock withdrawals. Sybil filters remove clusters of look-alike wallets — one real wallet, used consistently, is the safer pattern. ' +
      esc(r.name) + ' may never issue a token, and any future reward rules are unknowable today: farm only with funds you can afford to lose, and treat this plan as a starting point, not financial advice.</div></div>';
    if (peers.length) {
      h += '<div class="section"><h3>Live ' + esc(c.category) + ' comps</h3><table class="peer-table"><thead><tr><th>Protocol</th><th class="r">TVL</th><th class="r">Market cap</th><th class="r">mcap/TVL</th></tr></thead><tbody>';
      peers.forEach(function (l) {
        h += '<tr><td>' + esc(l.name) + '</td><td class="r num">' + fmtUsd(l.tvl_usd) + '</td><td class="r num">' + fmtUsd(l.mcap_usd) + '</td><td class="r num">' + (l.ratio === null ? 'n/a' : l.ratio.toFixed(2) + 'x') + '</td></tr>';
      });
      h += '</tbody></table></div>';
    } else {
      h += '<div class="section"><h3>Category comps</h3><p class="muted">No live ' + esc(c.category) + ' protocol with a market cap appears in the snapshot\'s top comps, so this row is priced from the global median ratio of ' + c.global_median_ratio.toFixed(2) + 'x across ' + DATA.comp_count + ' live protocols. Treat its range as wider than the numbers suggest.</p></div>';
    }
    h += '<div class="section"><h3>Chains</h3><p class="muted">' + (r.chains.length ? esc(r.chains.join(' · ')) : 'No chains named in the snapshot.') + '</p></div>';
    h += '</div></aside>';
    return h;
  }
  function stat(label, value) {
    return '<div class="stat"><div class="label">' + label + '</div><div class="value num">' + value + '</div></div>';
  }
  function compNote(c) {
    if (c.category_n >= 4 && c.category_median_ratio !== null) {
      return c.category_n + ' live ' + c.category + ' protocols trade at a median ' + c.category_median_ratio.toFixed(2) + 'x TVL; shrinkage toward the global ' + c.global_median_ratio.toFixed(2) + 'x gives the ' + c.ratio_used.toFixed(2) + 'x used here.';
    }
    if (c.category_n > 0) {
      return 'Only ' + c.category_n + ' live ' + c.category + ' comp' + (c.category_n === 1 ? '' : 's') + ' exist' + (c.category_n === 1 ? 's' : '') + ', so the category median is shrunk hard toward the global ' + c.global_median_ratio.toFixed(2) + 'x: ' + c.ratio_used.toFixed(2) + 'x is used.';
    }
    return 'No live ' + c.category + ' comps in the snapshot; the global median ' + c.global_median_ratio.toFixed(2) + 'x prices this row.';
  }

  // ---------- render & events ----------
  function render() {
    var body = state.view === 'comps' ? compsView() : state.view === 'model' ? modelView() : boardView();
    app.innerHTML = '<div class="wrap">' + header() + kpis() + body + '</div>';
    app.setAttribute('aria-busy', 'false');
    bindControls();
    renderDrawer();
    writeHash();
  }
  function renderDrawer() {
    if (!state.selected) { drawerRoot.innerHTML = ''; return; }
    var r = null;
    DATA.rows.forEach(function (x) { if (x.slug === state.selected) r = x; });
    if (!r) { drawerRoot.innerHTML = ''; return; }
    drawerRoot.innerHTML = detailHtml(r);
    document.getElementById('close').addEventListener('click', closeDetail);
    document.getElementById('scrim').addEventListener('click', closeDetail);
  }
  function closeDetail() { state.selected = null; renderDrawer(); writeHash(); }
  function bindControls() {
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; render(); var nq = document.getElementById('q'); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); });
    var cat = document.getElementById('cat');
    if (cat) cat.addEventListener('change', function () { state.category = cat.value; render(); });
    var chain = document.getElementById('chain');
    if (chain) chain.addEventListener('change', function () { state.chain = chain.value; render(); });
    var sort = document.getElementById('sort');
    if (sort) sort.addEventListener('change', function () { state.sort = sort.value; render(); });
    document.querySelectorAll('[data-tier]').forEach(function (b) {
      b.addEventListener('click', function () { state.tier = b.getAttribute('data-tier'); render(); });
    });
    document.querySelectorAll('[data-view]').forEach(function (b) {
      b.addEventListener('click', function () { state.view = b.getAttribute('data-view'); render(); });
    });
    var clear = document.getElementById('clear');
    if (clear) clear.addEventListener('click', function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.tier = 'all'; render(); });
    document.querySelectorAll('tr.row').forEach(function (tr) {
      tr.addEventListener('click', function () { state.selected = tr.getAttribute('data-slug'); renderDrawer(); writeHash(); });
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); state.selected = tr.getAttribute('data-slug'); renderDrawer(); writeHash(); } });
    });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.selected) closeDetail(); });

  readHash();
  render();
})();

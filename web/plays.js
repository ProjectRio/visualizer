// plays.js: the page the Fielding and Running demos share.
//
// The panel of options, the player, the cards, the chart and the table of
// every character, around a play stage (playstage.js). Each page passes what
// differs: its moves, options and columns, and where its scenes come from. The
// server works out where everyone is on every frame, so nothing here knows a
// game rule. All frames are the game's own, 60 a second.
import { buildControls } from './controls.js';
import { PLAY_COLORS as COLORS, PLAY_VIEWS as VIEWS, createPlayStage } from './playstage.js';
import { HitRenderer } from './renderer.js';

const $ = (id) => document.getElementById(id);
const FPS = 60;
const LINKS = [['/', 'Hits'], ['/fielding', 'Fielding'], ['/running', 'Running']];

function markup(page) {
  const who = page.who.toLowerCase();
  const links = LINKS.filter(([href]) => href !== page.path).map(([href, text]) => `<a href="${href}">${text}</a>`).join(' ');
  return `<div id="app">
  <div id="panel">
    <header><h1>${page.title}</h1><nav>${links}</nav></header>
    <div id="tabs" class="btnrow"></div>
    <div id="status" role="alert"></div>
    <div>
      <div class="label">${page.who}s</div>
      <div id="slots"></div>
      <div class="btnrow">
        <button id="add" class="seg" type="button">Add a ${who}</button>
        <button id="opentable" class="seg" type="button">Compare all characters</button>
      </div>
    </div>
    <div id="options"></div>
    <div id="hitform"></div>
    <div>
      <div class="label">Show</div>
      <div id="shows"></div>
    </div>
    <ul id="notes"></ul>
  </div>
  <div id="viewport">
    <div id="labels"></div>
    <div id="banner"></div>
    <div id="views"></div>
    <div id="player">
      <button id="play" type="button">Pause</button>
      <input id="scrub" type="range" min="0" max="1" value="0" aria-label="Frame">
      <span id="clock"></span>
      <div id="speeds" class="btnrow" style="flex-wrap:nowrap"></div>
    </div>
  </div>
  <div id="drawer"><div id="cards"></div><div id="chart"></div></div>
</div>
<dialog id="table">
  <header><div><strong>Every character</strong><p>${page.tableNote} Click a row to add or remove that ${who}.</p></div><button id="closetable" type="button">Close</button></header>
  <div id="tablewrap"></div>
</dialog>`;
}

/**
 * Build the page. `page` is:
 *   path, title, who ('Fielder'), tableNote
 *   api       where its scene and roster endpoints are ('/api/fielding')
 *   state     what the options start at (move, characters and one key per option)
 *   moves     [[value, text]], the tabs
 *   options   [{key, send?, label, moves, when?, options | range | character}]
 *   shows     [[layer, text]], the stage layers that can be hidden
 *   columns   [[key, text, 'text' | decimals]] of the table, and `sort` to start with
 *   hitForm   sections of the hit form (controls.js), for a move called 'hit'
 *   tidy      (state) => puts right a combination of options that can't be, if any
 *   setup     (state) => a key for the play; the camera moves when it changes
 *   framing   (state, view) => how to frame it (see playstage.js frameView)
 */
export function startPage(page) {
  document.body.insertAdjacentHTML('afterbegin', markup(page));
  const state = { stadium: null, ...page.state };

  try {
    Object.assign(state, JSON.parse(decodeURIComponent(location.hash.slice(1)) || '{}'));
  } catch { /* a mangled link: start from the defaults */ }

  const renderer = new HitRenderer({ viewport: $('viewport'), labels: $('labels'), orbit: true });
  const stage = createPlayStage(renderer);
  new ResizeObserver(() => renderer.resize()).observe($('viewport'));

  let characters = [];
  let roster = [];
  let stadiums = [];
  let sceneData = null;
  let frame = 0;
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let speed = 1;
  let framedFor = null;   // the setup the camera was last placed for

  // ------------------------------------------------------------ small helpers

  function el(tag, props = {}, ...children) {
    const { style, ...rest } = props;
    const e = Object.assign(document.createElement(tag), rest);
    if (style) for (const [k, v] of Object.entries(style)) e.style.setProperty(k, v);
    e.append(...children);
    return e;
  }

  function segmented(options, current, onPick, label) {
    const row = el('div', { className: options.length > 6 ? 'btnrow many' : 'btnrow', role: 'group', ariaLabel: label });
    for (const [value, text] of options) {
      const b = el('button', { type: 'button', textContent: text, className: value === current ? 'seg on' : 'seg', ariaPressed: String(value === current) });
      b.addEventListener('click', () => onPick(value));
      row.append(b);
    }
    return row;
  }

  // ------------------------------------------------------------ options

  const active = () => page.options.filter(o => o.moves.includes(state.move) && (!o.when || o.when(state)));

  function buildOptions() {
    $('tabs').replaceChildren(...segmented(page.moves, state.move, v => { state.move = v; rebuild(); }, 'Move').children);
    const box = $('options');
    box.replaceChildren();
    const park = el('select', { id: 'stadium' });
    for (const name of stadiums) park.append(el('option', { value: name, textContent: name, selected: name === state.stadium }));
    park.addEventListener('change', async () => {
      state.stadium = park.value;
      await loadStadium();
      request();
    });
    box.append(el('div', { className: 'row' }, el('label', { htmlFor: 'stadium', textContent: 'Stadium' }), park));
    for (const o of active()) {
      const row = el('div', { className: 'row' });
      if (o.character) {
        const pick = el('select', { id: `o-${o.key}` });
        for (const ch of characters) pick.append(el('option', { value: ch.id, textContent: ch.name, selected: ch.id === state[o.key] }));
        pick.addEventListener('change', () => { state[o.key] = Number(pick.value); request(); });
        row.append(el('label', { htmlFor: pick.id, textContent: o.label }), pick);
      } else if (o.options) {
        row.append(el('div', { className: 'label', textContent: o.label }),
          segmented(o.options, state[o.key], v => { state[o.key] = v; rebuild(); }, o.label));
      } else {
        const [min, max, step] = o.range;
        const id = `o-${o.key}`;
        const value = el('span', { className: 'val', textContent: state[o.key] });
        const input = el('input', { type: 'range', id, min, max, step });
        input.value = state[o.key];
        input.addEventListener('input', () => {
          state[o.key] = Number(input.value);
          value.textContent = input.value;
          request();
        });
        row.append(el('label', { htmlFor: id }, `${o.label}: `, value), input);
      }
      box.append(row);
    }
    $('hitform').hidden = state.move !== 'hit';
  }

  function buildSlots() {
    const box = $('slots');
    box.replaceChildren();
    state.characters.forEach((c, i) => {
      const pick = el('select', { ariaLabel: `${page.who} ${i + 1}` });
      for (const ch of characters) pick.append(el('option', { value: ch.id, textContent: ch.name, selected: ch.id === c.id }));
      pick.addEventListener('change', () => { c.id = Number(pick.value); rebuild(); });
      const star = el('input', { type: 'checkbox', checked: c.starred });
      star.addEventListener('change', () => { c.starred = star.checked; request(); });
      const drop = el('button', { type: 'button', textContent: '×', ariaLabel: `Remove ${page.who.toLowerCase()} ${i + 1}`, disabled: state.characters.length === 1 });
      drop.addEventListener('click', () => { state.characters.splice(i, 1); rebuild(); });
      box.append(el('div', { className: 'slot' },
        el('span', { className: 'dot', style: { background: COLORS[i] } }), pick,
        el('label', { className: 'inline', title: 'Superstar: the starred stats' }, star, 'Star'), drop));
    });
    $('add').disabled = state.characters.length >= COLORS.length;
  }

  function rebuild() {
    page.tidy?.(state);
    buildSlots();
    buildOptions();
    drawTable();
    request();
  }

  // ------------------------------------------------------------ requests

  let asked = 0;
  let timer;
  function request() {
    clearTimeout(timer);
    timer = setTimeout(load, 120);
  }

  async function load() {
    const body = { move: state.move, stadium: state.stadium, characters: state.characters };
    for (const o of active()) body[o.send || o.key] = state[o.key];
    if (state.move === 'hit') body.hit = state.hit;
    history.replaceState(null, '', '#' + encodeURIComponent(JSON.stringify(state)));
    const mine = ++asked;
    let data;
    try {
      const resp = await fetch(`${page.api}/scene`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      data = await resp.json();
    } catch {
      if (mine === asked) $('status').textContent = "Can't reach the visualizer's server.";
      return;
    }
    if (mine !== asked) return;   // a newer request is on its way
    $('status').textContent = data.error || (data.errors || []).join('\n');
    if (data.error) return;
    sceneData = data;
    showScene();
    buildCards();
    buildBanner();
    buildChart();
    $('notes').replaceChildren(...data.notes.map(n => el('li', { textContent: n })));
  }

  async function loadStadium() {
    const resp = await fetch(`/api/stadium/${encodeURIComponent(state.stadium)}`);
    renderer.setStadium(state.stadium, await resp.json());
    framedFor = null;
  }

  // ------------------------------------------------------------ the stage

  function showScene() {
    stage.setScene(sceneData);
    $('scrub').max = Math.max(sceneData.frames - 1, 0);
    const setup = page.setup(state);
    if (setup !== framedFor) { framedFor = setup; frame = 0; frameView('close'); }
    if (frame >= sceneData.frames) frame = 0;
    pose();
  }

  function pose() {
    if (!sceneData || !sceneData.actors.length) return;
    const f = Math.floor(frame);
    stage.setFrame(f);
    $('scrub').value = f;
    const press = sceneData.actors[0].press;
    const same = press !== null && sceneData.actors.every(a => a.press === press);
    const since = same ? (f < press ? `, ${press - f} before A` : `, ${f - press} after A`) : '';
    $('clock').textContent = `Frame ${f}${since}`;
  }

  const frameView = (view) => stage.frameView(view, page.framing(state, view));

  // ------------------------------------------------------------ cards, banner, chart

  function buildCards() {
    $('cards').replaceChildren(...sceneData.actors.map((a, i) => {
      const list = el('dl');
      for (const s of a.stats) list.append(el('div', {}, el('dt', { textContent: s.label }), el('dd', { textContent: s.value })));
      const icon = a.caught === null ? '' : a.caught ? '✓ ' : '✕ ';
      return el('section', { className: 'card', style: { '--c': a.color ?? COLORS[i] } },
        el('h2', { textContent: a.name + (a.starred ? ' ★' : '') }),
        el('div', { className: 'verdict', textContent: icon + a.verdict }), list);
    }));
  }

  const OUTCOMES = {
    home_run: "it's a home run", foul: "it's foul", ground_rule_double: "it's a ground rule double",
    in_play: 'it stays in play', stopped: 'it rolls to a stop', fielded: "it's fielded on the ground", caught: "it's caught",
  };

  function buildBanner() {
    const h = sceneData.hit;
    if (!h) { $('banner').replaceChildren(); return; }
    const who = sceneData.actors.filter(a => a.caught).map(a => a.name);
    const all = who.length === sceneData.actors.length;
    $('banner').replaceChildren(
      el('strong', { textContent: !who.length ? '✕ Not catchable' : all ? '✓ Catchable' : `✓ Catchable by ${who.join(', ')}` }),
      el('span', { textContent: `If nobody catches it: ${OUTCOMES[h.outcome.toLowerCase().replaceAll(' ', '_')] ?? h.outcome}. ${h.distance.toFixed(1)} carry, ${h.hang} frames in the air, ${h.apex.toFixed(1)} at its highest` }));
  }

  const SVG = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function niceStep(span, count) {
    const raw = span / count, p = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5, 10].map(m => m * p).find(s => s >= raw);
  }

  function buildChart() {
    const box = $('chart');
    const c = sceneData.curves;
    const series = (c?.series ?? []).map((s, i) => ({ ...s, i })).filter(s => s.points.length);
    if (!series.length) { box.replaceChildren(); return; }
    const tip = el('div', { id: 'tip' });
    const plot = svg('svg', { role: 'img', 'aria-label': `${c.title}, by ${c.x.toLowerCase()}` });
    box.replaceChildren(el('h2', { textContent: c.title }), plot, tip);
    const W = box.clientWidth || 360, H = 194, L = 30, R = 84, T = 8, B = 30;
    plot.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const xs = series.flatMap(s => s.points.map(p => p[0])), ys = series.flatMap(s => s.points.map(p => p[1]));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys) * 1.05;
    const X = v => L + (v - x0) / (x1 - x0 || 1) * (W - L - R), Y = v => H - B - v / y1 * (H - T - B);
    for (let v = 0, s = niceStep(y1, 4); v <= y1; v += s) {
      plot.append(svg('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: '#2c2c3a' }),
        svg('text', { x: L - 5, y: Y(v) + 3.5, 'text-anchor': 'end' }, +v.toFixed(2)));
    }
    const sx = niceStep(x1 - x0 || 1, 5);
    for (let v = Math.ceil(x0 / sx) * sx; v <= x1; v += sx) plot.append(svg('text', { x: X(v), y: H - B + 14, 'text-anchor': 'middle' }, v));
    plot.append(svg('text', { x: (L + W - R) / 2, y: H - 3, 'text-anchor': 'middle' }, c.x));
    const ends = [];
    for (const s of series) {
      plot.append(svg('path', { d: 'M' + s.points.map(p => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('L'), fill: 'none', stroke: COLORS[s.i], 'stroke-width': 2, 'stroke-linejoin': 'round' }));
      const last = s.points[s.points.length - 1];
      ends.push({ s, x: X(last[0]), y: Y(last[1]), at: Y(last[1]) });
    }
    // names at the line ends, nudged apart where the lines finish together
    ends.sort((a, b) => a.at - b.at);
    for (let k = 1; k < ends.length; k++) ends[k].at = Math.max(ends[k].at, ends[k - 1].at + 13);
    const over = ends[ends.length - 1].at - (H - B);
    if (over > 0) for (const e of ends) e.at -= over;
    for (const e of ends) {
      plot.append(svg('line', { x1: e.x + 2, y1: e.y, x2: W - R + 8, y2: e.at, stroke: COLORS[e.s.i], 'stroke-width': 1, opacity: 0.6 }),
        svg('circle', { cx: W - R + 11, cy: e.at, r: 4, fill: COLORS[e.s.i] }),
        svg('text', { x: W - R + 18, y: e.at + 3.5, class: 'end' }, e.s.name));
    }
    const cross = svg('line', { y1: T, y2: H - B, stroke: '#a2a2b4', visibility: 'hidden' });
    plot.append(cross);
    plot.addEventListener('pointermove', ev => {
      const r = plot.getBoundingClientRect();
      const v = Math.round(x0 + (ev.clientX - r.left - L) / (W - L - R) * (x1 - x0));
      if (v < x0 || v > x1) { cross.setAttribute('visibility', 'hidden'); tip.style.display = 'none'; return; }
      cross.setAttribute('x1', X(v)); cross.setAttribute('x2', X(v)); cross.setAttribute('visibility', 'visible');
      tip.replaceChildren(el('div', { textContent: `${c.x}: ${v}` }), ...series.map(s => {
        const near = s.points.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a));
        const has = Math.abs(near[0] - v) <= 2;
        return el('div', {}, el('span', { className: 'dot', style: { background: COLORS[s.i], width: '8px', height: '8px' } }), ` ${s.name}: ${has ? near[1].toFixed(2) : 'none'}`);
      }));
      tip.style.display = 'block';
      tip.style.left = `${Math.min(X(v) + 10, W - tip.offsetWidth)}px`;
      tip.style.top = '24px';
    });
    plot.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); tip.style.display = 'none'; });
  }

  // ------------------------------------------------------------ the table

  let sort = page.sort;

  function drawTable() {
    if (!$('table').open) return;
    const rows = [...roster].sort((a, b) => {
      const x = a[sort.key], y = b[sort.key];
      if (x === y) return a.id - b.id;
      if (x === null || x === '') return 1;
      if (y === null || y === '') return -1;
      return (x > y ? 1 : -1) * (sort.down ? -1 : 1);
    });
    const head = el('tr');
    for (const [key, text, kind] of page.columns) {
      const th = el('th', { className: kind === 'text' ? 'text' : '' });
      if (key === sort.key) th.setAttribute('aria-sort', sort.down ? 'descending' : 'ascending');
      const b = el('button', { type: 'button', textContent: text + (key === sort.key ? (sort.down ? ' ↓' : ' ↑') : '') });
      b.addEventListener('click', () => { sort = { key, down: key === sort.key ? !sort.down : kind !== 'text' }; drawTable(); });
      th.append(b);
      head.append(th);
    }
    const body = el('tbody');
    for (const r of rows) {
      const slot = state.characters.findIndex(c => c.id === r.id);
      const tr = el('tr', { className: slot >= 0 ? 'on' : '' });
      for (const [key, , kind] of page.columns) {
        const v = r[key];
        const td = el('td', { className: kind === 'text' ? 'text' : '' });
        if (key === 'name') {
          const b = el('button', { type: 'button', ariaPressed: String(slot >= 0) });
          if (slot >= 0) b.append(el('span', { className: 'dot', style: { background: COLORS[slot] } }), ' ');
          b.append(v);
          td.append(b);
        } else td.textContent = v === null || v === '' ? '' : Array.isArray(v) ? v.join(', ') : kind === 'text' ? v : v.toFixed(kind);
        tr.append(td);
      }
      tr.addEventListener('click', () => {
        if (slot >= 0) { if (state.characters.length > 1) state.characters.splice(slot, 1); }
        else if (state.characters.length < COLORS.length) state.characters.push({ id: r.id, starred: false });
        else state.characters[COLORS.length - 1] = { id: r.id, starred: false };
        rebuild();
      });
      body.append(tr);
    }
    $('tablewrap').replaceChildren(el('table', {}, el('thead', {}, head), body));
  }

  // ------------------------------------------------------------ player

  function setPlaying(on) {
    playing = on;
    $('play').textContent = on ? 'Pause' : 'Play';
  }
  function buildSpeeds() {
    $('speeds').replaceChildren(...segmented([[1, '1×'], [0.5, '½×'], [0.25, '¼×']], speed, v => { speed = v; buildSpeeds(); }, 'Speed').children);
  }
  $('play').addEventListener('click', () => setPlaying(!playing));
  $('scrub').addEventListener('input', () => { setPlaying(false); frame = Number($('scrub').value); pose(); });
  window.addEventListener('keydown', e => {
    if (e.target.closest('input, select, button, a, summary, dialog')) return;
    if (e.key === ' ') { e.preventDefault(); setPlaying(!playing); }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      setPlaying(false);
      const total = Math.max(sceneData?.frames ?? 1, 1);
      frame = (Math.floor(frame) + (e.key === 'ArrowRight' ? 1 : total - 1)) % total;
      pose();
    }
  });

  let last = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    const elapsed = Math.min(now - last, 100);
    last = now;
    if (!playing || !sceneData?.frames) return;
    frame = (frame + elapsed / 1000 * FPS * speed) % sceneData.frames;
    pose();
  }

  // ------------------------------------------------------------ start

  async function init() {
    const get = async (url) => (await fetch(url)).json();
    const [chars, parks, all] = await Promise.all([get('/api/characters'), get('/api/stadiums'), get(`${page.api}/roster`)]);
    characters = chars.characters;
    roster = all.characters;
    stadiums = parks.stadiums;
    if (!stadiums.includes(state.stadium)) state.stadium = parks.default;

    $('add').addEventListener('click', () => {
      const next = characters.find(c => !state.characters.some(s => s.id === c.id));
      state.characters.push({ id: next.id, starred: false });
      rebuild();
    });
    $('opentable').addEventListener('click', () => { $('table').showModal(); drawTable(); });
    $('closetable').addEventListener('click', () => $('table').close());
    for (const [key, text] of page.shows) {
      const box = el('input', { type: 'checkbox', checked: true });
      box.addEventListener('change', () => stage.setShow({ [key]: box.checked }));
      $('shows').append(el('div', {}, el('label', { className: 'inline' }, box, text)));
    }
    for (const [view, text] of VIEWS) {
      const b = el('button', { type: 'button', textContent: text });
      b.addEventListener('click', () => frameView(view));
      $('views').append(b);
    }
    buildSpeeds();
    setPlaying(playing);
    if (page.hitForm) await buildControls($('hitform'), hit => { state.hit = hit; request(); }, { sections: page.hitForm, initial: state.hit });
    await loadStadium();
    buildSlots();
    buildOptions();
    await load();
    requestAnimationFrame(tick);
  }
  window.addEventListener('resize', () => { if (sceneData) buildChart(); });
  init();
  // for checking the page from a script
  window.playsDemo = { state, rebuild, frameView, setFrame: (n) => { setPlaying(false); frame = n; pose(); }, scene: () => sceneData };
}

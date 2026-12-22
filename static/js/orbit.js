// The centre button and the pogs orbiting it.
const RING_START = 128;
const RING_GAP = 54;
const ORB = 44;
const MAX_ORBITING = 160;
const MAX_PER_STACK = 40;
const CLICK_BATCH = 30;
const FLUSH_MS = 350;
const HEIST_FLUSH_MS = 100;
const HEIST_GRACE_MS = 900;

let orbitDrawn = '';
let unsent = 0;
let inflight = 0;
let flushing = false;
let flushTimer;
let resolvingHeist = false;
let resultOpen = false;

// Clicks the server hasn't confirmed yet, shown straight away so the button feels instant.
const pendingMoney = () => (unsent + inflight) * (state?.click || 0);

function orbitingPogs() {
    return Object.entries(state.items)
        .flatMap(([key, n]) => (byKey.has(key) ? Array(Math.min(n, MAX_PER_STACK)).fill(byKey.get(key)) : []))
        .sort((a, b) => b.income - a.income || a.key.localeCompare(b.key))
        .slice(0, MAX_ORBITING);
}

// Rarest pogs get the inner rings. Each ring holds as many as fit around it.
function ringsFor(pogs) {
    const rings = [];
    let left = [...pogs];
    for (let i = 0; left.length; i++) {
        const radius = RING_START + i * RING_GAP;
        const capacity = Math.max(1, Math.floor((2 * Math.PI * radius) / (ORB + 8)));
        rings.push({ radius, pogs: left.slice(0, capacity) });
        left = left.slice(capacity);
    }
    return rings;
}

/* ---------- The thief ---------- */

const flushDelay = () => (state?.heist ? HEIST_FLUSH_MS : FLUSH_MS);
const heistLeft = () => (state.heist ? state.heist.msLeft - (Date.now() - syncedAt) : 0);
const heistProgress = () => (state?.heist ? Math.min(state.heist.need, state.heist.hits + unsent + inflight) : 0);

function renderHeist() {
    const heist = state.heist;
    $('heist').hidden = !heist;
    $('orbit').classList.toggle('robbed', Boolean(heist));
    if (!heist) {
        resolvingHeist = false;
        return;
    }
    $('heistBar').max = heist.need;
    $('heistBar').value = heistProgress();
    $('heistTime').textContent = `${heistProgress()} / ${heist.need} · ${Math.max(0, heistLeft() / 1000).toFixed(1)}s`;
}

// Out of time: send what is left and ask the server how it ended.
setInterval(() => {
    if (!state?.heist) return;
    renderHeist();
    if (heistLeft() < -HEIST_GRACE_MS && !resolvingHeist) {
        resolvingHeist = true;
        flushClicks().finally(() => sync());
    }
}, 100);

function renderHeistResult() {
    const result = state.heistResult;
    if (!result || resultOpen) return;
    resultOpen = true;
    const stolen = result.stolen.map((key) => byKey.get(key)).filter(Boolean);
    openDialog(false,
        el('img', { class: 'thief-art', src: '/static/img/thief.jpg', alt: 'Mr. Smith' }),
        el('h2', { class: 'center' }, result.won ? 'You drove Mr. Smith off!' : 'Mr. Smith got away…'),
        result.won
            ? el('p', { class: 'center' }, `Your pogs are safe. You found $${fmt(result.bonus)} he dropped.`)
            : el('div', { class: 'stack' },
                el('p', { class: 'center' }, stolen.length ? 'Mr. Smith stole:' : 'Mr. Smith found nothing worth taking.'),
                el('div', { class: 'grid' }, stolen.map((pog) => el('div', { class: 'pog', 'data-rarity': pog.rarity }, disc(pog), el('strong', {}, pog.name), el('small', {}, pog.color)))),
                el('p', { class: 'muted center' }, 'Lock your favourite pogs and Mr. Smith can\'t take them.')),
        el('div', { class: 'actions' }, cancelButton('Done')));
    dialog.addEventListener('close', () => {
        resultOpen = false;
        send('/api/heist/dismiss').catch(() => {});
    }, { once: true });
}

function renderOrbit() {
    renderHeist();
    const key = JSON.stringify([state.items, state.locked]);
    if (key !== orbitDrawn) {
        orbitDrawn = key;
        const rings = ringsFor(orbitingPogs());
        const outer = rings.length ? rings[rings.length - 1].radius : RING_START;
        const size = (outer + ORB) * 2;
        $('orbitField').dataset.size = size;
        $('orbitField').style.width = $('orbitField').style.height = `${size}px`;
        $('orbitRings').replaceChildren(...rings.map((ring, i) => el('div', {
            class: 'ring',
            style: `animation-duration:${50 + i * 14}s;animation-direction:${i % 2 ? 'reverse' : 'normal'};animation-delay:${-i * 7}s`
        }, ring.pogs.map((pog, j) => {
            const angle = (360 / ring.pogs.length) * j;
            return el('button', {
                class: 'orb', 'data-rarity': pog.rarity, title: `${pog.name} (${pog.color})`, 'aria-label': `${pog.name} (${pog.color})`,
                style: `transform:rotate(${angle}deg) translateX(${ring.radius}px) rotate(${-angle}deg)`,
                onclick: () => showPog(pog)
            }, disc(pog));
        }))));
        fitOrbit();
    }
    const hidden = Object.keys(state.items).length ? 0 : 1;
    $('orbitHint').hidden = !hidden;
    $('coreValue').textContent = `+$${fmt(state.click)}`;
    $('core').dataset.skin = state.look.skin || '';
    $('orbitInfo').textContent = `${fmt(state.used)} pogs collected · ${Math.round(state.crit * 100)}% crit for ×${+state.critMult.toFixed(2)} · ${fmt(state.clicks)} total clicks`;
}

// Shrink the whole field to fit a narrow screen.
function fitOrbit() {
    const field = $('orbitField');
    const size = Number(field.dataset.size) || 0;
    if (!size) return;
    const stage = $('orbitStage');
    // On tall pages the stage is as high as it needs to be; in a fixed-height window it shrinks the field to fit.
    const fixed = getComputedStyle(field).top !== '0px';
    const room = fixed ? Math.min(stage.clientWidth, stage.clientHeight) : stage.clientWidth;
    if (room <= 0) return;
    const scale = Math.min(1, room / size);
    field.style.transform = fixed ? `translate(-50%, -50%) scale(${scale})` : `translateX(-50%) scale(${scale})`;
    field.dataset.scale = scale;
    if (!fixed) stage.style.height = `${size * scale}px`;
    else stage.style.height = '';
}
window.addEventListener('resize', () => tab === 'orbit' && fitOrbit());
new ResizeObserver(() => tab === 'orbit' && fitOrbit()).observe($('orbitStage'));

function floatText(text, x, y, cls = '') {
    const node = el('span', { class: `float ${cls}`, style: `left:${x}px;top:${y}px` }, text);
    $('orbitField').append(node);
    setTimeout(() => node.remove(), 900);
}

async function flushClicks() {
    clearTimeout(flushTimer);
    flushTimer = null;
    if (flushing || !unsent) return;
    flushing = true;
    const count = Math.min(unsent, CLICK_BATCH);
    unsent -= count;
    inflight += count;
    try {
        const response = await api('/api/click', { count });
        inflight -= count;
        const crits = response.crits;
        apply(response);
        if (crits) floatText(`CRIT ×${crits}`, $('orbitField').offsetWidth / 2, $('orbitField').offsetHeight / 2 - 130, 'crit');
    } catch (err) {
        inflight -= count;
        showError(err);
    }
    flushing = false;
    if (unsent) flushTimer = setTimeout(flushClicks, flushDelay());
}

$('core').addEventListener('click', (event) => {
    const field = $('orbitField');
    const rect = field.getBoundingClientRect();
    const scale = Number(field.dataset.scale) || 1;
    // Keyboard clicks have no position, so they float from the middle.
    const x = event.detail ? (event.clientX - rect.left) / scale : field.offsetWidth / 2;
    const y = event.detail ? (event.clientY - rect.top) / scale : field.offsetHeight / 2;
    floatText(`+$${fmt(state.click)}`, x + (Math.random() * 30 - 15), y - 20);
    unsent++;
    renderStats();
    if (unsent >= CLICK_BATCH) flushClicks();
    else if (!flushTimer) flushTimer = setTimeout(flushClicks, flushDelay());
    renderHeist();
    if (heistProgress() >= state.heist?.need) flushClicks();
});

// Pogs pay out as they orbit: now and then one throws off a little coin.
setInterval(() => {
    if (!state || tab !== 'orbit' || document.hidden || !state.income) return;
    const orbs = $('orbitRings').querySelectorAll('.orb');
    if (!orbs.length) return;
    const orb = orbs[Math.floor(Math.random() * orbs.length)];
    const rect = orb.getBoundingClientRect();
    const field = $('orbitField').getBoundingClientRect();
    const scale = Number($('orbitField').dataset.scale) || 1;
    floatText('$', (rect.left + rect.width / 2 - field.left) / scale, (rect.top - field.top) / scale, 'coin');
}, 450);

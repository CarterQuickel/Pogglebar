
let catalog;
let byKey;
let state;
let syncedAt;
let drawn = '';
let quantity = 1;
let tab = 'orbit';

/* ---------- Server ---------- */

function apply(response) {
    state = response.state;
    syncedAt = Date.now();
    render();
    return response;
}

const send = (url, body = {}) => api(url, body).then(apply);
// ?home=1 tells the server the Play page is open, which is the only place a thief can appear.
const sync = () => api('/api/state?home=1').then(apply).catch(() => {});

/* ---------- Drawing ---------- */

function renderStats() {
    $('money').textContent = `$${fmt(state.money + pendingMoney() + state.income * (Date.now() - syncedAt) / 1000)}`;
}

function renderBoosts() {
    const { income, luck, clarity } = state.boosts;
    const left = (ms) => Math.ceil((ms - (Date.now() - syncedAt)) / 1000);
    $('boosts').textContent = [
        left(income) > 0 && `Wealth boost ${left(income)}s`,
        left(luck) > 0 && `Fortune boost ${left(luck)}s`,
        clarity && `Clarity: ${clarity.left} previews left`
    ].filter(Boolean).join(' · ');
}

function crateCard(crate, index) {
    const next = state.boosts.clarity?.next[index];
    const odds = Object.entries(crate.odds);
    return el('article', { class: 'card crate', 'data-crate': index },
        el('div', { class: 'crate-art' }, el('span', { class: 'box' }, '📦'), el('span', { class: 'sparkle s1' }, '✦'), el('span', { class: 'sparkle s2' }, '✦')),
        el('h3', {}, crate.name),
        el('div', { class: 'odds' }, odds.map(([rarity, chance]) => el('i', { 'data-rarity': rarity, style: `flex:${chance}` }))),
        el('small', {}, odds.map(([rarity, chance]) => `${rarity} ${+(chance * 100).toFixed(1)}%`).join(' · ')),
        next && el('strong', { class: 'peek', 'data-rarity': next }, `Next: ${next}`),
        index === 0 && state.freeCrate
            ? el('button', { class: 'primary open', onclick: action(() => payWithMoney(index, 1)) }, '🎁 Open your FREE crate!')
            : [
                el('button', { class: 'primary open', onclick: () => buyCrates(index) }, `⚡ OPEN ×${quantity} · ${fmt(state.crateDigipogs[index][quantity])} digipogs`),
                el('button', { onclick: action(() => payWithMoney(index, quantity)) }, `Open ×${quantity} · $${fmt(state.crateMoney[index][quantity])}`)
            ]);
}

function pogTile(pog, { count, onclick, unknown = false }) {
    const bonus = state.combos[pog.name];
    const label = unknown ? '???' : `${pog.name} (${pog.color})`;
    return el('button', { class: unknown ? 'pog unknown' : 'pog', 'data-rarity': pog.rarity, title: label, 'aria-label': label, onclick },
        unknown ? el('span', { class: 'disc' }, '?') : disc(pog),
        count && el('span', { class: 'count' }, `×${count}`),
        count && bonus && el('span', { class: 'combo', title: 'Combo bonus' }, `+${Math.round((bonus - 1) * 100)}%`),
        count && state.locked.includes(pog.key) && el('span', { class: 'lock', title: 'Locked' }, '🔒'));
}

const sorters = {
    name: (a, b) => a.name.localeCompare(b.name),
    rarity: (a, b) => b.income - a.income || sorters.name(a, b),
    value: (a, b) => b.sell * (state.items[b.key] || 1) - a.sell * (state.items[a.key] || 1)
};

// The pogs currently listed, after tab, search and sort.
function listed() {
    const search = $('search').value.trim().toLowerCase();
    const pogs = tab === 'inventory' ? Object.keys(state.items).map((key) => byKey.get(key)).filter(Boolean) : catalog.pogs;
    // Searching must not reveal pogs you haven't found.
    const hidden = (pog) => tab === 'collection' && !state.discovered.includes(pog.key);
    return pogs
        .filter((pog) => !search || (!hidden(pog) && `${pog.name} ${pog.color}`.toLowerCase().includes(search)))
        .sort(sorters[$('sort').value]);
}

function renderGrid() {
    const tiles = listed().map((pog) => {
        if (tab === 'inventory') return pogTile(pog, { count: state.items[pog.key], onclick: () => showPog(pog) });
        const unknown = !state.discovered.includes(pog.key);
        return pogTile(pog, { unknown, onclick: () => !unknown && showPog(pog, false) });
    });
    const empty = $('search').value ? 'No pogs match your search.' : 'No pogs yet. Open a crate to get started.';
    $('grid').replaceChildren(...(tiles.length ? tiles : [el('p', { class: 'empty' }, empty)]));
}

function render() {
    // A thief is on the way: get back to the button.
    if (state.heist && tab !== 'orbit') {
        tab = 'orbit';
        for (const button of $('tabs').children) button.setAttribute('aria-pressed', String(button.dataset.tab === 'orbit'));
        if (dialog.open) closeDialog();
    }
    renderStats();
    renderBoosts();
    $('income').textContent = `$${fmt(state.income)}/s`;
    $('level').textContent = `Level ${state.level}`;
    $('xp').max = state.maxXp;
    $('xp').value = state.xp;
    $('xpText').textContent = `${fmt(state.xp)} / ${fmt(state.maxXp)} XP`;
    $('wishCount').textContent = `${state.wishes} / ${catalog.rules.wishCost}`;
    $('space').textContent = `${state.used}/${state.slots}`;
    $('found').textContent = `${state.discovered.length}/${catalog.pogs.length}`;
    // The Wish of Plenty adds a button for the biggest pull.
    $('maxPull').hidden = state.maxPull <= 10;
    $('maxPull').dataset.count = state.maxPull;
    $('maxPull').textContent = `×${state.maxPull}`;
    if (!state.crateMoney[0][quantity]) {
        quantity = 1;
        for (const button of $('quantity').children) button.setAttribute('aria-pressed', String(button.dataset.count === '1'));
    }
    const listing = tab === 'inventory' || tab === 'collection';
    $('toolbar').hidden = !listing;
    $('grid').hidden = !listing;
    $('orbit').hidden = tab !== 'orbit';
    $('skills').hidden = tab !== 'skills';
    $('sellAll').hidden = tab !== 'inventory';
    $('buySlots').hidden = tab !== 'inventory' || state.baseSlots >= catalog.rules.maxSlots;
    $('pointCount').textContent = state.points;
    $('pointsCard').classList.toggle('glow', state.points > 0);
    if (tab === 'orbit') renderOrbit();
    renderHeistResult();
    if (tab === 'skills') showSkills().catch(showError);

    // Only rebuild the lists when something in them changed, to keep the page smooth.
    const next = JSON.stringify([tab, quantity, $('search').value, $('sort').value, state.items, state.locked, state.discovered, state.boosts.clarity, state.crateMoney, state.crateDigipogs, state.freeCrate]);
    if (next === drawn) return;
    drawn = next;
    $('crates').replaceChildren(...catalog.crates.map(crateCard));
    renderGrid();
}

/* ---------- Dialogs ---------- */

function payForm(title, fields, total, buy) {
    const price = el('strong', {}, `${fmt(total())} digipogs`);
    const pin = el('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', required: '', maxlength: 6 });
    openDialog(false,
        el('h2', {}, title),
        el('form', { class: 'stack', onsubmit: action(() => buy(pin.value)), oninput: () => { price.textContent = `${fmt(total())} digipogs`; } },
            fields,
            el('p', {}, 'Total: ', price),
            el('label', {}, 'Formbar PIN', pin),
            el('div', { class: 'actions' }, cancelButton(), el('button', { class: 'primary' }, 'Pay'))));
    pin.focus();
}

function buyCrates(index, count = quantity) {
    const crate = catalog.crates[index];
    if (state.used + count > state.slots) return toast('Not enough inventory space', 'error');
    payForm(`${crate.name} ×${count}`, null, () => state.crateDigipogs[index][count], async (pin) => {
        const { pogs } = await send(`/api/crates/${index}`, { count, pin });
        await reveal(pogs.map((key) => byKey.get(key)), () => buyCrates(index, count));
    });
}

async function payWithMoney(index, count) {
    const { pogs } = await send(`/api/crates/${index}`, { count, pay: 'money' });
    await reveal(pogs.map((key) => byKey.get(key)), () => payWithMoney(index, count).catch(showError));
}

const RARITIES = ['Trash', 'Common', 'Uncommon', 'Mythic', 'Unique', 'Otherworldly'];
const best = (pogs) => pogs.reduce((a, b) => (RARITIES.indexOf(b.rarity) > RARITIES.indexOf(a.rarity) ? b : a));

// A slot-machine style reel that slows down and lands on the best pog.
function spin(top) {
    const face = el('div', { class: 'reel-face' });
    const faces = catalog.pogs.filter((pog) => pog.img);
    const show = (pog) => {
        face.dataset.rarity = pog.rarity;
        face.replaceChildren(disc(pog, true));
    };
    openDialog(false, el('h2', { class: 'center' }, 'Opening…'), el('div', { class: 'reel' }, face));
    return new Promise((resolve) => {
        let delay = 60;
        let elapsed = 0;
        const tick = () => {
            elapsed += delay;
            if (elapsed >= 1400) {
                show(top);
                face.classList.add('landed');
                return setTimeout(resolve, 450);
            }
            show(faces[Math.floor(Math.random() * faces.length)] ?? top);
            delay *= 1.12;
            setTimeout(tick, delay);
        };
        tick();
    });
}

function confetti(rank) {
    const colors = ['#fbbf24', '#e879f9', '#22d3ee', '#4ade80', '#f87171', '#fff'];
    return el('div', { class: 'confetti' }, Array.from({ length: 24 + rank * 14 }, () => el('i', {
        style: `--x:${Math.round(Math.random() * 360 - 180)}px;--y:${Math.round(-60 - Math.random() * 260)}px;--r:${Math.round(Math.random() * 720)}deg;--c:${colors[Math.floor(Math.random() * colors.length)]};animation-delay:${(Math.random() * 0.25).toFixed(2)}s`
    })));
}

async function reveal(pogs, again) {
    const top = best(pogs);
    await spin(top);
    const rank = RARITIES.indexOf(top.rarity);
    openDialog(pogs.length > 1,
        el('div', { class: 'burst', 'data-rarity': top.rarity, 'data-rank': rank }),
        rank >= 3 && confetti(rank),
        el('h2', { class: 'center' }, rank >= 4 ? `✨ ${top.rarity.toUpperCase()}! ✨` : rank === 3 ? 'Nice pull!' : 'You got'),
        el('div', { class: 'grid' }, pogs.map((pog, i) => {
            const tile = el('div', { class: 'pog reveal', 'data-rarity': pog.rarity, style: `animation-delay:${i * 0.12}s` },
                disc(pog, pogs.length === 1),
                el('strong', {}, pog.name),
                el('small', {}, pog.color),
                el('span', { class: 'tag' }, pog.rarity));
            if (pogs.length === 1) tile.style.gridColumn = '1 / -1';
            return tile;
        })),
        el('div', { class: 'actions' }, cancelButton('Done'),
            again && el('button', { class: 'primary open', onclick: () => { closeDialog(); again(); } }, '🔁 Open again')));
}

function showPog(pog, manage = true) {
    const count = state.items[pog.key] || 0;
    const locked = state.locked.includes(pog.key);
    const { mergeCost } = catalog.rules;
    const act = (label, url, body, done, disabled = false) => {
        const button = el('button', {
            onclick: action(async () => {
                await send(url, { key: pog.key, ...body });
                done();
            })
        }, label);
        button.disabled = disabled;
        return button;
    };
    const stay = () => (state.items[pog.key] ? showPog(pog) : closeDialog());

    openDialog(false,
        disc(pog, true),
        el('div', { class: 'center' },
            el('h2', {}, pog.name),
            el('p', { class: 'muted' }, `${pog.color} · by ${pog.creator}`),
            el('p', { class: 'tag', 'data-rarity': pog.rarity }, pog.rarity)),
        el('p', {}, pog.description),
        battleInfo(pog),
        statBars(pog),
        el('p', { class: 'muted' }, `Earns $${fmt(pog.income)}/s · sells for $${fmt(Math.round(pog.sell * (1 + state.sellBonus)))}${manage ? ` · you own ${count}` : ''}`),
        manage && el('div', { class: 'actions' },
            act('Sell 1', '/api/sell', { amount: 1 }, stay, locked),
            count > 1 && act(`Sell all ${count}`, '/api/sell', { amount: count }, closeDialog, locked),
            pog.mergesInto && act(`Merge ${mergeCost}`, '/api/merge', {}, () => { toast(`Merged into a ${byKey.get(pog.mergesInto).name}`); stay(); }, locked || count < mergeCost),
            pog.name === 'Dragon Ball' && act('Turn into a wish', '/api/wish', {}, stay, locked),
            act(locked ? 'Unlock' : 'Lock', '/api/lock', {}, stay)),
        el('div', { class: 'actions' }, cancelButton('Close')));
}

// Wishes are permanent upgrades: each costs wishCost wishes and raises one level.
function showWishes() {
    const { wishCost, wishUpgrades } = catalog.rules;
    const unit = { cost: (n) => `-${Math.round(n * 100)}%`, luck: (n) => `+${Math.round(n * 100)}%`, bulk: (n) => `${10 + n} per pull` };
    openDialog(false,
        el('h2', {}, 'Make a wish'),
        el('p', { class: 'muted' }, `You have ${state.wishes} wishes. Each upgrade costs ${wishCost} and lasts forever. Turn Dragon Balls into wishes to get more.`),
        Object.entries(wishUpgrades).map(([type, upgrade]) => {
            const level = state.wishLevels[type];
            const now = type === 'bulk' ? unit.bulk(level * upgrade.per) : unit[type](level * upgrade.per);
            const button = el('button', { onclick: action(async () => { await send('/api/wish/upgrade', { type }); showWishes(); }) },
                el('strong', {}, `${upgrade.name} · level ${level}/${upgrade.max}`), el('br'),
                upgrade.text, el('br'),
                el('small', { class: 'muted' }, level >= upgrade.max ? `Maxed out (${now})` : `Now ${now}`));
            button.disabled = state.wishes < wishCost || level >= upgrade.max;
            return button;
        }),
        el('div', { class: 'actions' }, cancelButton('Close')));
}

function buySlots() {
    const { slotPrice, maxSlots } = catalog.rules;
    const amount = el('input', { type: 'number', min: 1, max: maxSlots - state.baseSlots, value: 1, required: '' });
    payForm('Buy inventory slots', el('label', {}, 'How many', amount), () => slotPrice * amount.value, async (pin) => {
        await send('/api/slots', { amount: Number(amount.value), pin });
        toast('Slots added');
        closeDialog();
    });
}

async function sellListed() {
    const keys = listed().map((pog) => pog.key).filter((key) => !state.locked.includes(key));
    const count = keys.reduce((sum, key) => sum + state.items[key], 0);
    if (!count) return toast('Nothing to sell', 'error');
    if (!confirm(`Sell ${count} pogs? Locked pogs are kept.`)) return;
    const { earned } = await send('/api/sell-all', { keys });
    toast(`Sold ${count} pogs for $${fmt(earned)}`);
}

/* ---------- Events ---------- */

function choose(group, event, set) {
    const button = event.target.closest('button');
    if (!button) return;
    for (const other of $(group).children) other.setAttribute('aria-pressed', String(other === button));
    set(button.dataset);
    render();
}

$('quantity').addEventListener('click', (e) => choose('quantity', e, (data) => { quantity = Number(data.count); }));
$('tabs').addEventListener('click', (e) => choose('tabs', e, (data) => {
    tab = data.tab;
    if (tab === 'collection') send('/api/inspect').catch(showError);
}));
$('search').addEventListener('input', render);
$('sort').value = localStorage.getItem('sort') || 'name';
$('sort').addEventListener('change', () => {
    localStorage.setItem('sort', $('sort').value);
    render();
});
$('wishes').addEventListener('click', showWishes);
document.addEventListener('pogglebar:changed', () => sync());
$('pointsCard').addEventListener('click', () => choose('tabs', { target: document.querySelector('[data-tab=skills]') }, (data) => { tab = data.tab; }));
$('buySlots').addEventListener('click', buySlots);
$('sellAll').addEventListener('click', () => sellListed().catch(showError));

(async () => {
    try {
        catalog = await api('/api/pogs');
        byKey = new Map(catalog.pogs.map((pog) => [pog.key, pog]));
        apply(await api('/api/state?home=1'));
        setInterval(() => { renderStats(); renderBoosts(); }, 1000);
        setInterval(sync, 10000);
    } catch (err) {
        showError(err);
    }
})();

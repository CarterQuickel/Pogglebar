const $ = (id) => document.getElementById(id);
const dialog = $('dialog');

const BOOSTS = [
    ['income', 'Wish of Wealth', '+30% income for 5 minutes'],
    ['luck', 'Wish of Fortune', 'Better drop rates for 5 minutes'],
    ['clarity', 'Wish of Clarity', 'See the rarity of your next 5 crates']
];

let catalog;
let byKey;
let state;
let syncedAt;
let drawn = '';
let quantity = 1;
let tab = 'inventory';

/* ---------- Server ---------- */

function apply(response) {
    state = response.state;
    syncedAt = Date.now();
    render();
    return response;
}

const send = (url, body = {}) => api(url, body).then(apply);
const sync = () => api('/api/state').then(apply).catch(() => {});

/* ---------- Drawing ---------- */

function renderStats() {
    $('money').textContent = `$${fmt(state.money + state.income * (Date.now() - syncedAt) / 1000)}`;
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
    return el('article', { class: 'card crate' },
        el('h3', {}, crate.name),
        el('div', { class: 'odds' }, odds.map(([rarity, chance]) => el('i', { 'data-rarity': rarity, style: `flex:${chance}` }))),
        el('small', {}, odds.map(([rarity, chance]) => `${rarity} ${+(chance * 100).toFixed(1)}%`).join(' · ')),
        next && el('strong', { class: 'peek', 'data-rarity': next }, `Next: ${next}`),
        el('button', { class: 'primary', onclick: () => buyCrates(index) }, `Open ×${quantity} · ${fmt(crate.price * quantity)} digipogs`));
}

function pogTile(pog, { count, onclick, unknown = false }) {
    const bonus = state.combos[pog.name];
    return el('button', { class: unknown ? 'pog unknown' : 'pog', 'data-rarity': pog.rarity, onclick },
        unknown ? el('span', { class: 'disc' }, '?') : disc(pog),
        el('strong', {}, unknown ? '???' : pog.name),
        !unknown && el('small', {}, pog.color),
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
    $('sellAll').hidden = tab !== 'inventory';
    $('buySlots').hidden = tab !== 'inventory' || state.slots >= catalog.rules.maxSlots;

    // Only rebuild the lists when something in them changed, to keep the page smooth.
    const next = JSON.stringify([tab, quantity, $('search').value, $('sort').value, state.items, state.locked, state.discovered, state.boosts.clarity]);
    if (next === drawn) return;
    drawn = next;
    $('crates').replaceChildren(...catalog.crates.map(crateCard));
    renderGrid();
}

/* ---------- Dialogs ---------- */

function open(wide, ...content) {
    dialog.className = wide ? 'wide' : '';
    dialog.replaceChildren(el('div', { class: 'stack' }, content));
    if (!dialog.open) dialog.showModal();
}

const close = () => dialog.close();
const cancelButton = (label = 'Cancel') => el('button', { type: 'button', onclick: close }, label);

// Run a button's action once, showing any error.
const action = (run) => async (event) => {
    event.preventDefault();
    const button = event.submitter ?? event.currentTarget;
    button.disabled = true;
    try {
        await run();
    } catch (err) {
        showError(err);
    }
    button.disabled = false;
};

function payForm(title, fields, total, buy) {
    const price = el('strong', {}, `${fmt(total())} digipogs`);
    const pin = el('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', required: '', maxlength: 6 });
    open(false,
        el('h2', {}, title),
        el('form', { class: 'stack', onsubmit: action(() => buy(pin.value)), oninput: () => { price.textContent = `${fmt(total())} digipogs`; } },
            fields,
            el('p', {}, 'Total: ', price),
            el('label', {}, 'Formbar PIN', pin),
            el('div', { class: 'actions' }, cancelButton(), el('button', { class: 'primary' }, 'Pay'))));
    pin.focus();
}

function buyCrates(index) {
    const crate = catalog.crates[index];
    const count = quantity;
    if (state.used + count > state.slots) return toast('Not enough inventory space', 'error');
    payForm(`${crate.name} ×${count}`, null, () => crate.price * count, async (pin) => {
        const { pogs } = await send(`/api/crates/${index}`, { count, pin });
        reveal(pogs.map((key) => byKey.get(key)));
    });
}

function reveal(pogs) {
    open(pogs.length > 1,
        el('h2', { class: 'center' }, 'You got'),
        el('div', { class: 'grid' }, pogs.map((pog, i) => {
            const tile = el('div', { class: 'pog reveal', 'data-rarity': pog.rarity, style: `animation-delay:${i * 0.12}s` },
                disc(pog, pogs.length === 1),
                el('strong', {}, pog.name),
                el('small', {}, pog.color),
                el('span', { class: 'tag' }, pog.rarity));
            if (pogs.length === 1) tile.style.gridColumn = '1 / -1';
            return tile;
        })),
        el('div', { class: 'actions' }, cancelButton('Done')));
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
    const stay = () => (state.items[pog.key] ? showPog(pog) : close());

    open(false,
        disc(pog, true),
        el('div', { class: 'center' },
            el('h2', {}, pog.name),
            el('p', { class: 'muted' }, `${pog.color} · by ${pog.creator}`),
            el('p', { class: 'tag', 'data-rarity': pog.rarity }, pog.rarity)),
        el('p', {}, pog.description),
        el('p', { class: 'muted' }, `Earns $${fmt(pog.income)}/s · sells for $${fmt(pog.sell)}${manage ? ` · you own ${count}` : ''}`),
        manage && el('div', { class: 'actions' },
            act('Sell 1', '/api/sell', { amount: 1 }, stay, locked),
            count > 1 && act(`Sell all ${count}`, '/api/sell', { amount: count }, close, locked),
            pog.mergesInto && act(`Merge ${mergeCost}`, '/api/merge', {}, () => { toast(`Merged into a ${byKey.get(pog.mergesInto).name}`); stay(); }, locked || count < mergeCost),
            pog.name === 'Dragon Ball' && act('Turn into a wish', '/api/wish', {}, stay, locked),
            act(locked ? 'Unlock' : 'Lock', '/api/lock', {}, stay)),
        el('div', { class: 'actions' }, cancelButton('Close')));
}

function showWishes() {
    const { wishCost } = catalog.rules;
    open(false,
        el('h2', {}, 'Make a wish'),
        el('p', { class: 'muted' }, `You have ${state.wishes} of ${wishCost} wishes. Turn Dragon Balls into wishes to get more.`),
        BOOSTS.map(([type, name, description]) => {
            const button = el('button', { onclick: action(async () => { await send('/api/boost', { type }); close(); }) },
                el('strong', {}, name), el('br'), description);
            button.disabled = state.wishes < wishCost;
            return button;
        }),
        el('div', { class: 'actions' }, cancelButton('Close')));
}

function buySlots() {
    const { slotPrice, maxSlots } = catalog.rules;
    const amount = el('input', { type: 'number', min: 1, max: maxSlots - state.slots, value: 1, required: '' });
    payForm('Buy inventory slots', el('label', {}, 'How many', amount), () => slotPrice * amount.value, async (pin) => {
        await send('/api/slots', { amount: Number(amount.value), pin });
        toast('Slots added');
        close();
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
$('buySlots').addEventListener('click', buySlots);
$('sellAll').addEventListener('click', () => sellListed().catch(showError));
dialog.addEventListener('click', (e) => e.target === dialog && close());

(async () => {
    try {
        catalog = await api('/api/pogs');
        byKey = new Map(catalog.pogs.map((pog) => [pog.key, pog]));
        apply(await api('/api/state'));
        setInterval(() => { renderStats(); renderBoosts(); }, 1000);
        setInterval(sync, 10000);
    } catch (err) {
        showError(err);
    }
})();

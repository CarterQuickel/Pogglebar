const form = document.getElementById('offerForm');
let byKey;
let data;
let drawn = '';
let optionsFor = '';

const label = (pog) => `${pog.name} (${pog.color})`;
const option = (value, text) => el('option', { value }, text);

function fillSelect(select, placeholder, pogs, text = label) {
    const chosen = select.value;
    select.replaceChildren(option('', placeholder), ...pogs.map((pog) => option(pog.key, text(pog))));
    select.value = pogs.some((pog) => pog.key === chosen) ? chosen : '';
}

const has = (key) => data.items[key] > 0 && !data.locked.includes(key);

function side(title, key) {
    const pog = byKey.get(key);
    return el('div', { 'data-rarity': pog.rarity },
        el('small', {}, title),
        disc(pog),
        el('strong', {}, pog.name),
        el('small', {}, pog.color));
}

function offerCard(trade) {
    const run = (url, method, message) => async (event) => {
        event.target.disabled = true;
        try {
            await api(url, undefined, method);
            toast(message);
        } catch (err) {
            showError(err);
        }
        await refresh();
    };
    let button;
    if (trade.mine) {
        button = el('button', { onclick: run(`/api/trades/${trade.id}`, 'DELETE', 'Offer cancelled') }, 'Cancel offer');
    } else {
        const can = has(trade.want) && !data.banned;
        button = el('button', { class: 'primary', onclick: run(`/api/trades/${trade.id}/accept`, 'POST', 'Trade complete') },
            can ? 'Accept trade' : 'You don\'t have it');
        button.disabled = !can;
    }
    return el('article', { class: trade.mine ? 'card offer you' : 'card offer' },
        el('header', {},
            el('img', { class: 'avatar', src: `/avatar/${trade.playerId}`, alt: '' }),
            el('strong', {}, trade.mine ? 'Your offer' : trade.name),
            el('time', {}, new Date(trade.createdAt).toLocaleDateString())),
        el('div', { class: 'swap' }, side('Gives', trade.give), '⇄', side('Wants', trade.want)),
        trade.message && el('p', {}, trade.message),
        button);
}

function render() {
    const inventory = JSON.stringify([data.items, data.locked]);
    if (inventory !== optionsFor) {
        optionsFor = inventory;
        const mine = Object.keys(data.items).filter(has).map((key) => byKey.get(key)).filter((pog) => pog?.tradeable);
        fillSelect(form.give, 'Choose your pog', mine, (pog) => `${label(pog)} ×${data.items[pog.key]}`);
    }
    document.getElementById('banned').hidden = !data.banned;
    form.hidden = data.banned;

    const next = JSON.stringify(data);
    if (next === drawn) return;
    drawn = next;
    const cards = data.trades.filter((t) => byKey.has(t.give) && byKey.has(t.want)).map(offerCard);
    document.getElementById('offers').replaceChildren(...(cards.length ? cards : [el('p', { class: 'empty' }, 'No open offers yet.')]));
}

async function refresh() {
    data = await api('/api/trades');
    render();
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
        await api('/api/trades', Object.fromEntries(new FormData(form)));
        form.reset();
        toast('Offer posted');
        await refresh();
    } catch (err) {
        showError(err);
    }
});

(async () => {
    try {
        const { pogs } = await api('/api/pogs');
        byKey = new Map(pogs.map((pog) => [pog.key, pog]));
        const tradeable = pogs.filter((pog) => pog.tradeable).sort((a, b) => label(a).localeCompare(label(b)));
        fillSelect(form.want, 'Choose a pog', tradeable);
        await refresh();
        setInterval(() => !document.hidden && refresh().catch(() => {}), 5000);
    } catch (err) {
        showError(err);
    }
})();

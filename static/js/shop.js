let shop;
let state;
let syncedAt;

function apply(response) {
    state = response.state;
    syncedAt = Date.now();
    render();
    return response;
}

const send = (url, body = {}) => api(url, body).then(apply);

function renderLive() {
    $('money').textContent = `$${fmt(state.money + state.income * (Date.now() - syncedAt) / 1000)}`;
    const { income, luck, clarity } = state.boosts;
    const left = (ms) => Math.ceil((ms - (Date.now() - syncedAt)) / 1000);
    $('boosts').textContent = [
        left(income) > 0 && `Wealth boost ${left(income)}s`,
        left(luck) > 0 && `Fortune boost ${left(luck)}s`,
        clarity && `Clarity: ${clarity.left} previews left`
    ].filter(Boolean).join(' · ');
}

function themeCard(theme) {
    const owned = theme.id === 'default' || state.themes.includes(theme.id);
    const active = state.theme === theme.id;
    const button = owned
        ? el('button', { onclick: action(() => equip(theme)) }, active ? 'Equipped' : 'Equip')
        : el('button', { class: 'primary', onclick: action(() => buyTheme(theme)) }, `Buy · $${fmt(theme.price)}`);
    button.disabled = active || (!owned && state.money < theme.price);
    return el('article', { class: active ? 'card item active' : 'card item' },
        el('div', { class: 'swatch' }, theme.colors.map((color) => el('i', { style: `background:${color}` }))),
        el('h3', {}, theme.name),
        button);
}

function boostCard(boost) {
    const button = el('button', { class: 'primary', onclick: action(() => buyBoost(boost)) }, `Buy · $${fmt(boost.price)}`);
    button.disabled = state.money < boost.price;
    return el('article', { class: 'card item' }, el('h3', {}, boost.name), el('small', { class: 'muted' }, boost.description), button);
}

function render() {
    $('income').textContent = `$${fmt(state.income)}/s`;
    document.documentElement.dataset.theme = state.theme;
    renderLive();
    $('boostList').replaceChildren(...shop.boosts.map(boostCard));
    $('themeList').replaceChildren(...shop.themes.map(themeCard));
}

async function buyBoost(boost) {
    await send('/api/shop/boost', { type: boost.type });
    toast(`${boost.name} activated`);
}

async function buyTheme(theme) {
    await send('/api/shop/theme', { id: theme.id });
    toast(`${theme.name} unlocked`);
}

const equip = (theme) => send('/api/shop/equip', { id: theme.id });

(async () => {
    try {
        shop = await api('/api/shop');
        apply(await api('/api/state'));
        setInterval(renderLive, 1000);
        setInterval(() => api('/api/state').then(apply).catch(() => {}), 10000);
    } catch (err) {
        showError(err);
    }
})();

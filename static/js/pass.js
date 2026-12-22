// The Battle Pass: a stage for the selected reward on top and the row of 80 tiers along the bottom.
const ICONS = { theme: '🎨', skin: '🔘', border: '🖼️', banner: '🚩', title: '🏷️', font: '🔤', color: '🌈', frame: '⭕', money: '💰', boost: '⚡', points: '✨' };
const PREVIEWED_ON_PLATE = ['banner', 'title', 'font', 'color', 'frame'];

let pass;
let state;
let selected = 1;
let drawn = '';
let picked = false;

function apply(response) {
    state = response.state;
    document.documentElement.dataset.theme = state.theme;
    render();
    return response;
}

const send = (url, body = {}) => api(url, body).then(apply);

/* ---------- Rewards ---------- */

const iconOf = (reward) => ICONS[reward.kind === 'cosmetic' ? reward.slot : reward.kind];
const catalogItem = (slot, id) => (slot === 'theme' ? pass.themes : pass.catalog[slot]).find((c) => c.id === id);

function describe(reward) {
    if (reward.kind === 'money') return { name: `$${fmt(reward.amount)}`, type: 'Money', text: 'Added to your balance when you claim it.' };
    if (reward.kind === 'points') return { name: `${reward.amount} skill point${reward.amount > 1 ? 's' : ''}`, type: 'Skill points', text: 'Spend them in the skill tree.' };
    if (reward.kind === 'boost') return { name: pass.boosts[reward.type], type: 'Boost', text: 'Starts as soon as you claim it and lasts 5 minutes.' };
    const where = {
        theme: 'Recolours the whole website for you.',
        skin: 'Changes the look of the big button on the Play page.',
        border: 'Frames your pogs when they are on your team in a battle. Your opponent sees it too.',
        banner: 'Shown behind your name on the leaderboard, in trades and in battles.',
        title: 'Shown under your name for everyone to see.',
        font: 'Changes the font of your name everywhere other players see it.',
        color: 'Changes the colour of your name everywhere other players see it.',
        frame: 'Puts a frame around your picture wherever other players see you.'
    }[reward.slot];
    return { name: catalogItem(reward.slot, reward.id).name, type: pass.slots[reward.slot], text: where };
}

const owns = (reward) => reward.kind === 'cosmetic' && (reward.slot === 'theme'
    ? reward.id === 'default' || state.themes.includes(reward.id)
    : state.owned.includes(`${reward.slot}:${reward.id}`));
const worn = (reward) => (reward.slot === 'theme' ? state.theme === reward.id : state.look[reward.slot] === reward.id);

// Your own look as other players see it, with one item swapped in to preview.
function lookWith(slot, id) {
    const look = { ...state.look, [slot]: id };
    const title = look.title && catalogItem('title', look.title);
    return { ...look, titleText: title?.name };
}

function preview(reward) {
    if (reward.kind !== 'cosmetic') return el('div', { class: 'big-icon' }, iconOf(reward));
    const { slot, id } = reward;
    if (slot === 'theme') {
        return el('div', { class: 'mini-ui', 'data-theme': id },
            el('div', { class: 'mini-bar' }, el('i'), el('i'), el('i')),
            el('div', { class: 'mini-card' }, el('b', {}, 'Pogglebar'), el('small', {}, 'Open crates, collect pogs')),
            el('div', { class: 'mini-card' }, el('small', {}, '$1.2K/s')),
            el('span', { class: 'mini-btn' }, 'Open crate'));
    }
    if (slot === 'skin') return el('div', { class: 'core sample', 'data-skin': id }, el('span', { class: 'core-label' }, 'TAP'), el('strong', {}, `+$${fmt(state.click)}`));
    if (slot === 'border') {
        return el('div', { class: 'fighter sample', 'data-border': id, 'data-rarity': 'Mythic' },
            el('span', { class: 'disc big' }, '✦'), el('strong', {}, 'Your pog'), el('small', {}, 'In battle'), el('progress', { value: 70, max: 100 }));
    }
    return el('div', { class: 'preview-plate' }, nameplate({ ...state.me, look: lookWith(slot, id) }));
}

/* ---------- Drawing ---------- */

function entryState(entry) {
    const claimed = state.pass.claimed.includes(entry.tier);
    if (claimed) return 'claimed';
    if (state.pass.claimable.includes(entry.tier)) return 'ready';
    if (entry.tier > state.pass.tier) return 'locked';
    return 'premium';
}

function tile(entry) {
    const info = describe(entry.reward);
    const status = entryState(entry);
    const mark = { claimed: '✓', ready: 'Claim', locked: '', premium: '🔒' }[status];
    return el('button', {
        class: `tier ${entry.free ? 'free' : 'paid'}`, 'data-state': status, 'data-tier': entry.tier,
        'data-current': entry.tier === state.pass.tier, 'aria-pressed': entry.tier === selected,
        'aria-label': `Tier ${entry.tier}: ${info.name}`,
        onclick: () => select(entry.tier, true)
    },
        el('small', { class: 'tier-no' }, `Tier ${entry.tier}`),
        el('span', { class: 'tier-icon' }, iconOf(entry.reward)),
        el('span', { class: 'tier-name' }, info.name),
        el('small', { class: 'tier-mark' }, entry.free ? `FREE${mark ? ` · ${mark}` : ''}` : mark || 'PREMIUM'));
}

function stageButtons(entry) {
    const { reward } = entry;
    const status = entryState(entry);
    const buttons = [];
    if (status === 'ready') {
        buttons.push(el('button', { class: 'primary', onclick: action(() => claim(entry)) }, 'Claim reward'));
    }
    if (reward.kind === 'cosmetic' && owns(reward)) {
        const on = worn(reward);
        buttons.push(el('button', { class: status === 'ready' ? '' : 'primary', onclick: action(() => wear(reward, on)) }, on ? 'Take off' : 'Equip'));
    }
    if (!entry.free && !state.pass.premium && status !== 'claimed' && !owns(reward)) {
        buttons.push(el('button', { class: 'primary gold', onclick: buyPremium }, `Unlock with Premium · ${fmt(pass.price)} digipogs`));
    }
    return buttons;
}

function stageNote(entry) {
    const status = entryState(entry);
    const wait = (entry.tier - state.pass.tier) * pass.xpPerTier - (state.pass.xp % pass.xpPerTier);
    if (status === 'claimed') return 'You have claimed this reward.';
    if (entry.tier > state.pass.tier) return `Reach tier ${entry.tier} first: ${fmt(wait)} XP to go.`;
    if (!entry.free && !state.pass.premium) return 'You\'ve reached this tier, but this reward is part of the premium pass.';
    return 'Ready to claim.';
}

function renderStage() {
    const entry = pass.tiers[selected - 1];
    const info = describe(entry.reward);
    $('stage').replaceChildren(
        el('div', { class: 'stage-preview' }, preview(entry.reward)),
        el('div', { class: 'stage-info' },
            el('div', { class: 'chips' }, el('span', { class: 'chip' }, `Tier ${entry.tier}`), el('span', { class: entry.free ? 'chip free' : 'chip paid' }, entry.free ? 'Free' : '★ Premium'), el('span', { class: 'chip' }, info.type)),
            el('h2', {}, info.name),
            el('p', { class: 'muted' }, info.text),
            el('p', {}, stageNote(entry)),
            el('div', { class: 'actions left' }, stageButtons(entry))));
}

function renderTrack() {
    const next = JSON.stringify([state.pass, state.look, state.theme, state.owned]);
    if (next === drawn) {
        for (const node of $('track').children) node.setAttribute('aria-pressed', String(Number(node.dataset.tier) === selected));
        return;
    }
    drawn = next;
    const left = $('track').scrollLeft;
    $('track').replaceChildren(...pass.tiers.map(tile));
    $('track').scrollLeft = left;
}

function render() {
    const { tier, xp, premium, claimable } = state.pass;
    const into = tier >= pass.tiers.length ? pass.xpPerTier : xp % pass.xpPerTier;
    $('passTier').textContent = `Tier ${tier} / ${pass.tiers.length}`;
    $('passXp').max = pass.xpPerTier;
    $('passXp').value = into;
    $('passXpText').textContent = tier >= pass.tiers.length ? 'Max tier' : `${Math.floor(into)} / ${pass.xpPerTier} XP to tier ${tier + 1}`;
    $('premiumBadge').hidden = !premium;
    $('goPremium').hidden = premium;
    $('goPremium').textContent = `Get Premium · ${fmt(pass.price)} digipogs`;
    $('claimAll').hidden = !claimable.length;
    $('claimAll').textContent = `Claim all (${claimable.length})`;
    if (!picked) selected = claimable[0] || tier;
    renderStage();
    renderTrack();
}

function select(tier, byUser = false) {
    selected = tier;
    picked = picked || byUser;
    renderStage();
    renderTrack();
}

function scrollToTier(tier, smooth = false) {
    const node = $('track').querySelector(`[data-tier='${tier}']`);
    if (node) $('track').scrollTo({ left: node.offsetLeft - $('track').clientWidth / 2 + node.clientWidth / 2, behavior: smooth ? 'smooth' : 'instant' });
}

/* ---------- Actions ---------- */

async function claim(entry) {
    await send('/api/pass/claim', { tier: entry.tier });
    toast(`Claimed ${describe(entry.reward).name}`, 'gold');
}

async function wear(reward, off) {
    await send('/api/pass/equip', { slot: reward.slot, id: off ? null : reward.id });
    toast(off ? 'Taken off' : `Equipped ${describe(reward).name}`);
}

function buyPremium() {
    const pin = el('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', required: '', maxlength: 6 });
    openDialog(false,
        el('h2', {}, 'Premium Battle Pass'),
        el('p', { class: 'muted' }, 'Unlocks the reward on every one of the 80 tiers. Rewards are claimed as you reach each tier, including the ones you have already passed.'),
        el('form', {
            class: 'stack',
            onsubmit: action(async () => {
                await send('/api/pass/premium', { pin: pin.value });
                closeDialog();
                toast('Premium Battle Pass unlocked', 'gold');
            })
        },
        el('p', {}, 'Total: ', el('strong', {}, `${fmt(pass.price)} digipogs`)),
        el('label', {}, 'Formbar PIN', pin),
        el('div', { class: 'actions' }, cancelButton(), el('button', { class: 'primary' }, 'Pay'))));
    pin.focus();
}

$('goPremium').addEventListener('click', buyPremium);
document.addEventListener('pogglebar:changed', () => api('/api/state').then(apply).catch(() => {}));
$('claimAll').addEventListener('click', action(async () => {
    const { claimed } = await send('/api/pass/claim-all');
    toast(`Claimed ${claimed} reward${claimed === 1 ? '' : 's'}`, 'gold');
}));
const page = (direction) => $('track').scrollBy({ left: direction * $('track').clientWidth * 0.8, behavior: 'smooth' });
$('trackPrev').addEventListener('click', () => page(-1));
$('trackNext').addEventListener('click', () => page(1));
// The mouse wheel scrolls the row sideways.
$('track').addEventListener('wheel', (event) => {
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    $('track').scrollLeft += event.deltaY;
}, { passive: false });

(async () => {
    try {
        pass = await api('/api/pass');
        // /pass?tier=12 opens on that tier, which is where the settings window sends you for a locked reward.
        const linked = Number(new URLSearchParams(location.search).get('tier'));
        if (linked >= 1 && linked <= pass.tiers.length) {
            selected = linked;
            picked = true;
        }
        apply(await api('/api/state'));
        scrollToTier(selected);
        setInterval(() => api('/api/state').then(apply).catch(() => {}), 10000);
    } catch (err) {
        showError(err);
    }
})();

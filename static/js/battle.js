let byKey;
let perkByName;
let setup; // teams, perks and rank
let battle; // the latest /api/battle answer
let picking = null; // the move waiting for a target
let drawn = '';
let healthBefore = new Map();
let timer;
let requests = 0;

/* ---------- Server ---------- */

// Only the newest answer is shown, so a slow poll can't undo a move.
async function call(url, body, method) {
    const request = ++requests;
    try {
        const data = await api(url, body, method);
        if (request === requests) await show(data);
    } finally {
        // Even after an error, keep polling.
        schedule();
    }
}

const poll = () => call('/api/battle').catch(showError);

// Keep checking while something can happen without us.
function schedule() {
    clearTimeout(timer);
    const live = !battle || battle.status === 'waiting' || (battle.status === 'battle' && !battle.result);
    if (live) timer = setTimeout(poll, 1000);
}

async function show(data) {
    const wasLive = battle?.status === 'battle' && !battle.result;
    // A new turn starts with a basic attack already selected.
    if (data.active !== battle?.active || data.result) picking = data.moves?.length ? 'basic' : null;
    battle = data;
    if (wasLive && data.result) await loadSetup();
    render();
}

async function loadSetup() {
    setup = { ...setup, ...await api('/api/team') };
    perkByName = new Map(setup.allPerks.map((perk) => [perk.name, perk]));
    drawLobby();
}

/* ---------- Team ---------- */

// A loadout without the pogs that have since been sold or traded.
const teamAt = (index) => setup.teams[index].filter((slot) => byKey.has(slot.key) && setup.items[slot.key]);
const currentTeam = () => teamAt(setup.selected);

async function save(team, index = setup.selected) {
    Object.assign(setup, await api('/api/team', { index, team }));
    drawLobby();
}

const notchMarks = (n) => (n ? '⬣'.repeat(n) : 'free');

// The same rule the server applies.
function fits(pog, names) {
    const perks = names.map((name) => perkByName.get(name));
    const total = (field) => perks.reduce((sum, perk) => sum + (perk[field] || 0), 0);
    const notches = { used: total('notches'), max: pog.notches + total('bonusNotches') };
    const slots = { used: perks.length, max: setup.baseSlots + total('bonusSlots') };
    return { ok: notches.used <= notches.max && slots.used <= slots.max, notches, slots };
}

// Perks are drawn as tarot cards: the roman numeral is the notch cost, the symbol is the perk's type.
const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const PERK_SYMBOLS = { attack: '⚔', defense: '✠', element: '☄', support: '✚', utility: '☉' };

function perkCard(perk, props = {}, tag = 'div') {
    return el(tag, { class: 'perk', 'data-type': perk.type, ...props },
        el('span', { class: 'perk-num' }, ROMAN[perk.notches] ?? String(perk.notches)),
        el('span', { class: 'perk-art', 'aria-hidden': 'true' }, PERK_SYMBOLS[perk.type] ?? '✦'),
        el('strong', {}, perk.name),
        el('small', { class: 'perk-type' }, perk.type),
        el('small', { class: 'perk-text' }, perk.description),
        el('span', { class: 'notches', title: `${perk.notches} notches` }, notchMarks(perk.notches)));
}

// Lays the cards out like a hand: they overlap just enough to fit the row, and never closer than MIN_STEP.
const MIN_STEP = 64;
function fan(row) {
    const cards = row?.querySelectorAll(':scope > .perk');
    if (!cards?.length) return;
    const style = getComputedStyle(row);
    const room = row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const width = cards[0].offsetWidth;
    const step = cards.length > 1 ? Math.min(width + 12, Math.max(MIN_STEP, (room - width) / (cards.length - 1))) : width;
    row.style.setProperty('--overlap', `${step - width}px`);
}
const fanAll = () => document.querySelectorAll('.perks').forEach(fan);
window.addEventListener('resize', fanAll);
// The lobby row is hidden while a battle is on, so it needs measuring again whenever it is shown or resized.
new ResizeObserver(() => fan($('perks'))).observe($('perks'));
// The wheel moves along a row that is wider than the screen.
document.addEventListener('wheel', (event) => {
    const row = event.target.closest?.('.perks');
    if (!row || row.scrollWidth <= row.clientWidth || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    const next = row.scrollLeft + event.deltaY;
    if (next < 0 || next > row.scrollWidth - row.clientWidth) return;
    event.preventDefault();
    row.scrollLeft = next;
}, { passive: false });

function slotCard(slot, index) {
    if (!slot) {
        return el('button', { class: 'slot empty-slot', onclick: () => pickPog(index) }, el('span', { class: 'plus' }, '+'), 'Add pog');
    }
    const pog = byKey.get(slot.key);
    return el('button', { class: 'pog slot', 'data-rarity': pog.rarity, onclick: () => editSlot(index) },
        disc(pog),
        el('strong', {}, pog.name),
        el('small', {}, `${pog.color} · ${pog.role}`),
        statBars(pog),
        el('small', { class: 'notches' }, slot.perks.length ? slot.perks.join(', ') : 'No perks'));
}

function pickPog(index) {
    const team = currentTeam();
    const taken = new Set(team.map((slot) => slot.key));
    const search = el('input', { type: 'search', placeholder: 'Search by name or class', 'aria-label': 'Search pogs' });
    const grid = el('div', { class: 'grid' });
    const pogs = Object.keys(setup.items)
        .filter((key) => byKey.has(key) && !taken.has(key))
        .map((key) => byKey.get(key))
        // Fighters with a class first, then the ones with the most room for perks.
        .sort((a, b) => (a.role === 'None') - (b.role === 'None') || b.notches - a.notches || a.name.localeCompare(b.name));

    const list = () => {
        const text = search.value.trim().toLowerCase();
        const found = pogs.filter((pog) => `${pog.name} ${pog.color} ${pog.role}`.toLowerCase().includes(text));
        grid.replaceChildren(...(found.length ? found : []).map((pog) => el('button', {
            class: 'pog', 'data-rarity': pog.rarity,
            onclick: action(async () => {
                const next = [...team];
                next[index] = { key: pog.key, perks: [] };
                await save(next.filter(Boolean));
                closeDialog();
            })
        }, disc(pog), el('strong', {}, pog.name), el('small', {}, pog.color), el('span', { class: 'tag' }, pog.role))));
        if (!found.length) grid.append(el('p', { class: 'empty' }, 'No other pogs to add. Open more crates.'));
    };
    search.addEventListener('input', list);
    list();
    openDialog(true, el('h2', {}, 'Choose a pog'), search, grid, el('div', { class: 'actions' }, cancelButton()));
}

function editSlot(index) {
    const team = currentTeam();
    const slot = team[index];
    const pog = byKey.get(slot.key);
    const { notches, slots } = fits(pog, slot.perks);

    const toggle = (name, equipped) => action(async () => {
        const perks = equipped ? slot.perks.filter((p) => p !== name) : [...slot.perks, name];
        // Taking off a perk that added room can leave the rest too big.
        if (!fits(pog, perks).ok) return toast('Remove another perk first', 'error');
        await save(team.with(index, { key: slot.key, perks }));
        editSlot(index);
    });

    const owned = setup.perks.map((name) => perkByName.get(name)).sort((a, b) => a.notches - b.notches);
    openDialog(true,
        disc(pog, true),
        el('div', { class: 'center' }, el('h2', {}, pog.name), el('p', { class: 'muted' }, pog.color), battleInfo(pog)),
        statBars(pog),
        el('p', {}, `Notches ${notches.used}/${notches.max} · Perk slots ${slots.used}/${slots.max}`),
        el('div', { class: 'perks' }, owned.map((perk) => {
            const equipped = slot.perks.includes(perk.name);
            const button = perkCard(perk, { 'aria-pressed': equipped, onclick: toggle(perk.name, equipped) }, 'button');
            button.disabled = !equipped && !fits(pog, [...slot.perks, perk.name]).ok;
            return button;
        })),
        !owned.length && el('p', { class: 'muted' }, 'You have no perks yet. Unlock achievements to earn them.'),
        el('div', { class: 'actions' },
            el('button', { onclick: action(async () => { await save(team.toSpliced(index, 1)); closeDialog(); }) }, 'Remove'),
            el('button', { onclick: () => pickPog(index) }, 'Change pog'),
            el('button', { class: 'primary', onclick: closeDialog }, 'Done')));
    fanAll();
}

function drawLobby() {
    $('record').textContent = `${setup.rank} · ${setup.sr} SR · ${setup.wins} wins · ${setup.losses} losses`;
    $('loadouts').replaceChildren(...setup.teams.map((_, i) => el('button', {
        'aria-pressed': i === setup.selected,
        onclick: action(() => save(teamAt(i), i))
    }, `Team ${i + 1}`)));
    const team = currentTeam();
    $('team').replaceChildren(...Array.from({ length: setup.teamSize }, (_, i) => slotCard(team[i], team[i] ? i : team.length)));
    $('perkCount').textContent = `${setup.perks.length}/${setup.allPerks.length}`;
    $('claim').hidden = !setup.claimable;
    $('claim').textContent = `Claim ${setup.claimable} ${setup.claimable === 1 ? 'perk' : 'perks'}`;
    const owned = setup.perks.map((name) => perkByName.get(name));
    $('perks').replaceChildren(...(owned.length ? owned.map((perk) => perkCard(perk)) : [el('p', { class: 'empty' }, 'No perks yet.')]));
    fan($('perks'));
}

/* ---------- Arena ---------- */

function play(kind, target) {
    picking = 'basic';
    return call('/api/battle/act', { kind, target }).catch(showError);
}

function chooseMove(move) {
    if (!move.pick) return play(move.kind);
    picking = move.kind;
    render();
}

function fighter(unit, move) {
    const targetable = move?.targets.includes(unit.uid);
    const change = healthBefore.has(unit.uid) ? unit.hp - healthBefore.get(unit.uid) : 0;
    const classes = ['fighter', unit.hp <= 0 && 'down', unit.uid === battle.active && 'active', targetable && 'target'];
    return el('button', {
        class: classes.filter(Boolean).join(' '),
        'data-rarity': unit.rarity,
        'data-border': battle.sides[unit.side].look?.border || '',
        title: [unit.color, unit.element, ...unit.perks].join(' · '),
        onclick: () => targetable && play(move.kind, unit.uid)
    },
        disc(unit),
        el('strong', {}, unit.name),
        el('small', {}, `${unit.role} · ${unit.element}`),
        el('progress', { class: 'health', value: unit.hp, max: unit.max, 'aria-label': 'Health' }),
        el('small', {}, `${unit.hp} HP${unit.shield ? ` + ${unit.shield}` : ''}`),
        el('progress', { value: unit.energy, max: unit.cost, 'aria-label': 'Ultimate energy' }),
        el('small', { class: 'notches' }, unit.statuses.join(', ')),
        change !== 0 && el('span', { class: change < 0 ? 'change' : 'change healed' }, change < 0 ? String(change) : `+${change}`));
}

function drawArena() {
    const { side, units, sides, moves, order, result } = battle;
    const byUid = new Map(units.map((unit) => [unit.uid, unit]));
    const move = moves.find((m) => m.kind === picking);
    const active = byUid.get(battle.active);
    const points = '●'.repeat(sides[side].sp) + '○'.repeat(5 - sides[side].sp);

    $('versus').replaceChildren(nameplate(sides[side]), el('span', { class: 'muted' }, battle.practice ? 'vs (practice)' : 'vs'), nameplate(sides[1 - side]));
    $('order').replaceChildren(...order.map((uid) => {
        const unit = byUid.get(uid);
        return el('span', { class: unit.side === side ? 'mine' : 'theirs', 'data-rarity': unit.rarity, title: `${unit.name} (${unit.color})` }, disc(unit));
    }));
    $('foes').replaceChildren(...units.filter((u) => u.side !== side).map((u) => fighter(u, move)));
    $('allies').replaceChildren(...units.filter((u) => u.side === side).map((u) => fighter(u, move)));
    $('moves').replaceChildren(...moves.map((m) => {
        const cost = {
            basic: `Gains a skill point · ${points}`,
            skill: `Uses a skill point · ${points}`,
            ultimate: `Energy ${active.energy}/${active.cost}`
        }[m.kind];
        const button = el('button', { class: 'move', 'aria-pressed': m.kind === picking, onclick: () => chooseMove(m) },
            el('strong', {}, m.name), el('small', {}, m.text), el('small', { class: 'muted' }, cost));
        button.disabled = !m.usable;
        return button;
    }));
    $('log').replaceChildren(...battle.log.toReversed().map((line) => el('li', {}, line)));
    $('forfeit').hidden = Boolean(result);
    $('leave').hidden = !result;
    healthBefore = new Map(units.map((unit) => [unit.uid, unit.hp]));
}

function promptText() {
    const { result, side, sides, units, seconds, practice } = battle;
    if (result === 'win') return `You won!${practice ? '' : ' +30 SR'}`;
    if (result === 'loss') return `You lost.${practice ? '' : ' -15 SR'}`;
    if (result === 'draw') return 'It\'s a draw.';
    const active = units.find((unit) => unit.uid === battle.active);
    if (active.side !== side) return `${sides[active.side].name} is choosing… ${seconds}s`;
    return `${active.name}'s turn: choose a move, then a target. ${seconds}s`;
}

/* ---------- Page ---------- */

function render() {
    const fighting = battle.status === 'battle';
    $('lobby').hidden = fighting;
    $('arena').hidden = !fighting;
    $('start').hidden = battle.status === 'waiting';
    $('waiting').hidden = battle.status !== 'waiting';
    if (!fighting) {
        healthBefore = new Map();
        drawn = '';
        return;
    }
    $('prompt').textContent = promptText();
    // Only rebuild the arena when something other than the clock changed.
    const next = JSON.stringify([{ ...battle, seconds: 0 }, picking]);
    if (next === drawn) return;
    drawn = next;
    drawArena();
}

$('find').addEventListener('click', action(() => call('/api/battle/queue', {})));
$('practice').addEventListener('click', action(() => call('/api/battle/practice', {})));
$('cancel').addEventListener('click', action(() => call('/api/battle/queue', undefined, 'DELETE')));
$('leave').addEventListener('click', action(() => call('/api/battle/leave', {})));
$('forfeit').addEventListener('click', action(async () => {
    if (confirm('Forfeit this battle?')) await call('/api/battle/forfeit', {});
}));
$('claim').addEventListener('click', action(async () => {
    const { granted, ...roster } = await api('/api/perks/claim', {});
    Object.assign(setup, roster);
    granted.forEach((name) => toast(`New perk: ${name}`, 'gold'));
    drawLobby();
}));

(async () => {
    try {
        const { pogs } = await api('/api/pogs');
        byKey = new Map(pogs.map((pog) => [pog.key, pog]));
        await loadSetup();
        await poll();
    } catch (err) {
        showError(err);
    }
})();

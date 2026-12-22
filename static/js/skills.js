// The skill tree: a zoomable, draggable map of skills growing out of the centre.
const SVG = 'http://www.w3.org/2000/svg';
const RADIUS = 22;
const CAPSTONE_TIER = 8;

let tree;
let treeBuilt = false;
let camera = { x: 0, y: 0, k: 0.7 };
let picked = null;

function svg(tag, props = {}, ...children) {
    const node = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(props)) node.setAttribute(name, value);
    node.append(...children.flat().filter(Boolean));
    return node;
}

const skillById = (id) => tree.skills.find((skill) => skill.id === id);
const owns = (id) => id === 'core' || state.skills.includes(id);
const reachable = (skill) => skill.parents.some(owns);
const status = (skill) => (owns(skill.id) ? 'owned' : reachable(skill) ? (state.points >= skill.cost ? 'ready' : 'near') : 'locked');

function placeCamera() {
    $('skillWorld').setAttribute('transform', `translate(${camera.x} ${camera.y}) scale(${camera.k})`);
}

function centerCamera() {
    const box = $('skillMap').getBoundingClientRect();
    camera = { x: box.width / 2, y: box.height / 2, k: Math.min(0.85, Math.max(0.3, Math.min(box.width, box.height) / 1000)) };
    placeCamera();
}

function zoomAt(factor, x, y) {
    const k = Math.min(2.2, Math.max(0.22, camera.k * factor));
    camera.x = x - ((x - camera.x) * k) / camera.k;
    camera.y = y - ((y - camera.y) * k) / camera.k;
    camera.k = k;
    placeCamera();
}

function buildTree() {
    treeBuilt = true;
    const colors = Object.fromEntries(tree.branches.map((b) => [b.id, b.color]));
    colors.core = 'var(--gold)';
    const edges = tree.skills.flatMap((skill) => skill.parents.map((parent) => {
        const from = skillById(parent);
        return svg('line', { class: 'edge', 'data-from': parent, 'data-to': skill.id, x1: from.x, y1: from.y, x2: skill.x, y2: skill.y, style: `--c:${colors[skill.branch]}` });
    }));
    const nodes = tree.skills.map((skill) => {
        const big = skill.tier === CAPSTONE_TIER || skill.id === 'core';
        const group = svg('g', { class: 'node', 'data-id': skill.id, transform: `translate(${skill.x} ${skill.y})`, style: `--c:${colors[skill.branch]}`, tabindex: 0, role: 'button', 'aria-label': `${skill.name}: ${skill.desc}` },
            svg('circle', { r: big ? RADIUS * 1.4 : RADIUS }),
            svg('text', { class: 'mark', y: 5 }, skill.id === 'core' ? '✦' : String(skill.cost)),
            svg('text', { class: 'label', y: (big ? RADIUS * 1.4 : RADIUS) + 16 }, skill.name));
        group.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick(skill.id)));
        return group;
    });
    const titles = tree.branches.map((branch) => {
        const a = (branch.angle * Math.PI) / 180;
        return svg('text', { class: 'branch', x: Math.cos(a) * 1000, y: Math.sin(a) * 1000, style: `--c:${branch.color}` }, branch.name.toUpperCase());
    });
    $('skillWorld').replaceChildren(...edges, ...titles, ...nodes);
}

function pick(id) {
    picked = id;
    renderSkills();
}

function skillSummary() {
    const totals = {};
    for (const id of state.skills) {
        const skill = skillById(id);
        if (skill?.stat) totals[skill.stat] = (totals[skill.stat] || 0) + skill.value;
    }
    const labels = { click: 'click value', clickIncome: 'income per click', crit: 'crit chance', critMult: 'crit damage', income: 'income', boostTime: 'boost time', slots: 'slots', combo: 'combo', sell: 'sell value', discount: 'crate discount', xp: 'XP' };
    const flat = new Set(['click', 'slots']);
    const chips = Object.entries(totals).map(([stat, value]) => el('span', { class: 'chip' }, `+${flat.has(stat) ? value : `${+(value * 100).toFixed(1)}%`} ${labels[stat]}`));
    return chips.length ? chips : [el('span', { class: 'muted' }, 'No skills yet. Pick one next to the core.')];
}

function renderInfo() {
    const box = $('skillInfo');
    if (!picked) {
        box.replaceChildren(el('p', { class: 'muted' }, 'Pick a skill to see what it does. Drag to move around and scroll to zoom.'));
        return;
    }
    const skill = skillById(picked);
    const st = status(skill);
    const buy = el('button', { class: 'primary', onclick: action(async () => {
        await send('/api/skills/buy', { id: skill.id });
        toast(`Learned ${skill.name}`);
    }) }, `Learn · ${skill.cost} point${skill.cost > 1 ? 's' : ''}`);
    buy.disabled = st !== 'ready';
    const note = { owned: 'Learned', ready: 'Ready to learn', near: `Need ${skill.cost - state.points} more point${skill.cost - state.points > 1 ? 's' : ''}`, locked: 'Learn a connected skill first' }[st];
    box.replaceChildren(
        el('h3', {}, skill.name),
        el('p', { class: 'skill-desc' }, skill.desc),
        el('small', { class: 'muted' }, `${skill.branch === 'core' ? 'Centre' : tree.branches.find((b) => b.id === skill.branch).name} · tier ${skill.tier} · ${note}`),
        skill.id !== 'core' && st !== 'owned' && buy);
}

function renderSkills() {
    if (!tree) return;
    if (!treeBuilt) {
        buildTree();
        centerCamera();
    }
    $('skillPoints').textContent = `${state.points} point${state.points === 1 ? '' : 's'} to spend`;
    $('skillPointsText').textContent = `${state.pointsEarned} earned from levels, crates and achievements`;
    $('resetSkills').disabled = !state.skills.length;
    $('resetSkills').textContent = `Reset · $${fmt(state.respecCost)}`;
    for (const node of $('skillWorld').querySelectorAll('.node')) {
        const skill = skillById(node.dataset.id);
        node.dataset.status = status(skill);
        node.classList.toggle('picked', skill.id === picked);
    }
    for (const edge of $('skillWorld').querySelectorAll('.edge')) {
        edge.classList.toggle('lit', owns(edge.dataset.from) && owns(edge.dataset.to));
        edge.classList.toggle('open', owns(edge.dataset.from) && !owns(edge.dataset.to));
    }
    $('skillSummary').replaceChildren(...skillSummary());
    renderInfo();
}

async function showSkills() {
    tree ||= await api('/api/skills');
    renderSkills();
}

/* Dragging and zooming */
(() => {
    const map = $('skillMap');
    let drag = null;
    map.addEventListener('pointerdown', (e) => {
        drag = { x: e.clientX, y: e.clientY, cx: camera.x, cy: camera.y, moved: false };
        map.setPointerCapture(e.pointerId);
    });
    map.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        camera.x = drag.cx + dx;
        camera.y = drag.cy + dy;
        placeCamera();
    });
    map.addEventListener('pointerup', (e) => {
        const wasClick = drag && !drag.moved;
        drag = null;
        if (!wasClick) return;
        const node = document.elementFromPoint(e.clientX, e.clientY)?.closest('.node');
        if (node) pick(node.dataset.id);
    });
    map.addEventListener('pointercancel', () => { drag = null; });
    map.addEventListener('wheel', (e) => {
        e.preventDefault();
        const box = map.getBoundingClientRect();
        zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - box.left, e.clientY - box.top);
    }, { passive: false });
    const middle = () => {
        const box = map.getBoundingClientRect();
        return [box.width / 2, box.height / 2];
    };
    $('zoomIn').addEventListener('click', () => zoomAt(1.25, ...middle()));
    $('zoomOut').addEventListener('click', () => zoomAt(0.8, ...middle()));
    $('zoomReset').addEventListener('click', centerCamera);
})();

$('resetSkills').addEventListener('click', action(async () => {
    if (!confirm(`Reset every skill for $${fmt(state.respecCost)}? You get all your points back.`)) return;
    await send('/api/skills/reset');
    picked = null;
    toast('Skills reset');
}));

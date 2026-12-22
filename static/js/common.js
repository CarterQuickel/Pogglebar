// Helpers shared by every page.
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const fmt = (n) => compact.format(Math.floor(n));

// el('button', { class: 'primary', onclick: save }, 'Save')
function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
        if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
        else node.setAttribute(name, value);
    }
    node.append(...children.flat(Infinity).filter((child) => child !== false && child != null));
    return node;
}

function toast(message, type = '') {
    const box = document.getElementById('toasts');
    const node = el('div', { class: `toast ${type}` }, message);
    box.append(node);
    // Popovers sit above modal dialogs. Reopening one moves it back to the front.
    if (box.matches(':popover-open')) box.hidePopover();
    box.showPopover();
    setTimeout(() => node.remove(), 4000);
}

async function api(url, body, method = body ? 'POST' : 'GET') {
    const res = await fetch(url, {
        method,
        headers: body && { 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body)
    });
    if (res.status === 401) {
        location.href = '/login';
        throw new Error('Please log in again');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong');
    data.unlocked?.forEach((name) => toast(`Achievement unlocked: ${name}`, 'gold'));
    return data;
}

// The picture of a pog, or a coloured disc if it has no artwork.
function disc(pog, big = false) {
    const size = big ? 'disc big' : 'disc';
    return pog.img
        ? el('img', { class: size, src: pog.img, alt: '', loading: 'lazy' })
        : el('span', { class: size }, pog.name[0]);
}

const showError = (err) => toast(err.message, 'error');

// A player's avatar, name and title, dressed in whatever they have equipped. look comes from the server's publicLook.
function nameplate(person, { compact = false } = {}) {
    const look = person.look || {};
    return el('span', { class: compact ? 'plate compact' : 'plate', 'data-banner': (!compact && look.banner) || '' },
        el('img', { class: 'avatar', src: `/avatar/${person.id}`, alt: '', 'data-frame': look.frame || '' }),
        el('span', { class: 'who' },
            el('b', { class: 'pname', 'data-font': look.font || '', 'data-color': look.color || '' }, person.name),
            !compact && look.titleText && el('small', { class: 'ptitle' }, look.titleText)));
}

const $ = (id) => document.getElementById(id);
const dialog = $('dialog');

function openDialog(wide, ...content) {
    dialog.className = wide ? 'wide' : '';
    dialog.replaceChildren(el('div', { class: 'stack' }, content));
    if (!dialog.open) dialog.showModal();
}

const closeDialog = () => dialog.close();
const cancelButton = (label = 'Cancel') => el('button', { type: 'button', onclick: closeDialog }, label);
dialog?.addEventListener('click', (e) => e.target === dialog && closeDialog());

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

// Battle stats as labelled bars, scaled to the best of any class.
const statBars = (pog) => el('dl', { class: 'bars' }, [['HP', pog.hp, 6600], ['ATK', pog.atk, 3200], ['DEF', pog.def, 2800], ['SPD', pog.spd, 150]]
    .flatMap(([name, value, max]) => [
        el('dt', {}, name),
        el('dd', {}, el('progress', { value, max })),
        el('dd', {}, String(value))
    ]));

const battleInfo = (pog) => el('p', { class: 'muted center' }, `${pog.role} (${pog.group}) · ${pog.element} · ${pog.notches} perk notches`);

// Shrink profile pictures before uploading so pages stay fast.
document.getElementById('avatarInput')?.addEventListener('change', async (event) => {
    try {
        const image = await createImageBitmap(event.target.files[0]);
        const canvas = el('canvas', { width: 96, height: 96 });
        const side = Math.min(image.width, image.height);
        canvas.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 96, 96);
        await api('/api/avatar', { image: canvas.toDataURL('image/webp', 0.85) });
        location.reload();
    } catch (err) {
        showError(err);
    }
});

document.addEventListener('click', (event) => {
    const menu = document.querySelector('.menu[open]');
    if (menu && !menu.contains(event.target)) menu.open = false;
});

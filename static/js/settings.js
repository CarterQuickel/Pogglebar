// The player settings window, opened from the profile button in the top right: profile, picture, log out,
// and every Battle Pass cosmetic in one place. Wrapped up so it can't clash with the page's own scripts.
(() => {
    const button = document.getElementById('profileButton');
    const box = document.getElementById('settings');
    if (!button || !box) return;

    const DESCRIPTIONS = {
        theme: 'Recolours the whole website for you.',
        skin: 'The big button on the Play page.',
        border: 'Frames your team\'s pogs in battle.',
        banner: 'Behind your name on the leaderboard, in trades and in battles.',
        title: 'Shown under your name.',
        font: 'The font of your name.',
        color: 'The colour of your name.',
        frame: 'A frame around your picture.'
    };
    // These are what other players see. Themes and skins are only for you.
    const SHARED = new Set(['border', 'banner', 'title', 'font', 'color', 'frame']);

    let data = null; // { state, pass }
    let tab = 'profile';
    let sections = new Map();

    /* ---------- Data ---------- */

    async function load() {
        const [{ state }, pass] = await Promise.all([api('/api/state'), data?.pass ?? api('/api/pass')]);
        data = { state, pass };
    }

    const tiers = () => new Map(data.pass.tiers.filter((t) => t.reward.kind === 'cosmetic').map((t) => [`${t.reward.slot}:${t.reward.id}`, t]));
    const itemsOf = (slot) => (slot === 'theme' ? data.pass.themes : data.pass.catalog[slot]);
    const owned = (slot, id) => (slot === 'theme'
        ? id === 'default' || data.state.themes.includes(id)
        : data.state.owned.includes(`${slot}:${id}`));
    const worn = (slot, id) => (slot === 'theme' ? data.state.theme === (id ?? 'default') : (data.state.look[slot] ?? null) === id);

    // Your look as other players see it.
    function myLook() {
        const { look } = data.state;
        const title = look.title && data.pass.catalog.title.find((c) => c.id === look.title);
        return { ...look, titleText: title?.name };
    }
    const me = () => ({ ...data.state.me, look: myLook() });

    // Send an action, keep the new state, and bring the rest of the page up to date.
    async function change(url, body) {
        data.state = (await api(url, body)).state;
        document.documentElement.dataset.theme = data.state.theme;
        button.replaceChildren(nameplate(me(), { compact: true }));
        document.dispatchEvent(new Event('pogglebar:changed'));
        render();
    }

    /* ---------- Customization ---------- */

    function preview(slot, item) {
        const { id } = item;
        if (id === null) return el('span', { class: 'cos-none' }, '∅');
        if (slot === 'theme') return el('span', { class: 'cos-swatch' }, item.colors.map((color) => el('i', { style: `background:${color}` })));
        if (slot === 'skin') return el('span', { class: 'core mini', 'data-skin': id });
        if (slot === 'border') return el('span', { class: 'fighter mini', 'data-border': id });
        if (slot === 'banner') return el('span', { class: 'plate', 'data-banner': id }, el('b', { class: 'pname' }, 'Banner'));
        if (slot === 'font') return el('b', { class: 'pname cos-text', 'data-font': id }, 'Aa');
        if (slot === 'color') return el('b', { class: 'pname cos-text', 'data-color': id }, 'Name');
        if (slot === 'frame') return el('img', { class: 'avatar', 'data-frame': id, src: `/avatar/${data.state.me.id}`, alt: '' });
        return el('span', { class: 'cos-text' }, '🏷️');
    }

    function itemCard(slot, item, tierOf) {
        const entry = tierOf.get(`${slot}:${item.id}`);
        const have = item.id === null || owned(slot, item.id);
        const on = worn(slot, item.id);
        const claimable = !have && entry && data.state.pass.claimable.includes(entry.tier);
        const status = on ? 'Equipped' : have ? 'Owned' : claimable ? 'Claim & equip'
            : entry ? `${entry.free ? 'Free' : 'Premium'} · Tier ${entry.tier}` : '';
        const choose = async () => {
            if (have) return change('/api/pass/equip', { slot, id: on && slot !== 'theme' ? null : item.id });
            if (claimable) {
                await change('/api/pass/claim', { tier: entry.tier });
                return change('/api/pass/equip', { slot, id: item.id });
            }
            location.href = entry ? `/pass?tier=${entry.tier}` : '/pass';
        };
        return el('button', {
            class: 'cos', 'data-have': have, 'aria-pressed': on, title: item.name, onclick: action(choose)
        }, el('span', { class: 'cos-preview' }, preview(slot, item)), el('strong', {}, item.name), el('small', {}, status));
    }

    function section(slot, tierOf) {
        const list = itemsOf(slot);
        const have = list.filter((item) => owned(slot, item.id)).length;
        const cards = list.map((item) => itemCard(slot, item, tierOf));
        // Everything except themes can be taken off.
        if (slot !== 'theme') cards.unshift(itemCard(slot, { id: null, name: 'None' }, tierOf));
        const node = el('section', { class: 'cos-section' },
            el('div', { class: 'cos-head' },
                el('h3', {}, data.pass.slots[slot], ' ', el('small', { class: 'muted' }, `${have}/${list.length}`)),
                SHARED.has(slot) && el('span', { class: 'chip' }, 'Seen by other players')),
            el('p', { class: 'muted' }, DESCRIPTIONS[slot]),
            el('div', { class: 'cos-grid' }, cards));
        sections.set(slot, node);
        return node;
    }

    function customization() {
        const tierOf = tiers();
        sections = new Map();
        const body = Object.keys(data.pass.slots).map((slot) => section(slot, tierOf));
        const jump = Object.entries(data.pass.slots).map(([slot, name]) =>
            el('button', { onclick: () => sections.get(slot).scrollIntoView({ behavior: 'smooth', block: 'start' }) }, name));
        return [
            el('div', { class: 'cos-top' },
                el('div', { class: 'preview-plate' }, nameplate(me())),
                el('div', { class: 'toolbar cos-jump' }, jump)),
            ...body,
            el('p', { class: 'muted center' }, 'Unlock more on the ', el('a', { href: '/pass' }, 'Battle Pass'), '.')
        ];
    }

    /* ---------- Profile ---------- */

    async function uploadPicture(file) {
        await uploadAvatar(file);
        const url = `/avatar/${data.state.me.id}?t=${Date.now()}`;
        for (const img of document.querySelectorAll('img.avatar')) {
            if (img.getAttribute('src')?.startsWith(`/avatar/${data.state.me.id}`)) img.src = url;
        }
        toast('Picture updated');
    }

    function profile() {
        const { state } = data;
        const picture = el('input', { type: 'file', accept: 'image/*', hidden: '', onchange: async (event) => {
            try {
                await uploadPicture(event.target.files[0]);
            } catch (err) {
                showError(err);
            }
        } });
        const motion = el('input', { type: 'checkbox', onchange: (event) => {
            localStorage.setItem('reduceMotion', event.target.checked ? '1' : '0');
            document.documentElement.dataset.motion = event.target.checked ? 'reduced' : '';
        } });
        motion.checked = localStorage.getItem('reduceMotion') === '1';
        return [
            el('div', { class: 'preview-plate' }, nameplate(me())),
            el('p', { class: 'muted center' }, `Level ${state.level} · $${fmt(state.money)} · Battle Pass tier ${state.pass.tier}${state.pass.premium ? ' · ★ Premium' : ''}`),
            el('div', { class: 'settings-list' },
                el('div', { class: 'settings-row' },
                    el('div', {}, el('strong', {}, 'Profile picture'), el('small', { class: 'muted' }, 'Shown next to your name for everyone.')),
                    el('label', { class: 'button' }, 'Change picture', picture)),
                el('div', { class: 'settings-row' },
                    el('div', {}, el('strong', {}, 'Customization'), el('small', { class: 'muted' }, 'Themes, banners, titles, fonts and more from the Battle Pass.')),
                    el('button', { onclick: () => { tab = 'customize'; render(); } }, 'Open')),
                el('label', { class: 'settings-row' },
                    el('div', {}, el('strong', {}, 'Reduce motion'), el('small', { class: 'muted' }, 'Turns off animations on this device.')),
                    motion),
                el('div', { class: 'settings-row' },
                    el('div', {}, el('strong', {}, 'Found a problem?'), el('small', { class: 'muted' }, 'Opens the issue tracker.')),
                    el('a', { class: 'button', href: 'https://github.com/CarterQuickel/Pogglebar/issues', target: '_blank', rel: 'noopener' }, 'Report an issue')),
                el('form', { class: 'settings-row', method: 'post', action: '/logout' },
                    el('div', {}, el('strong', {}, 'Log out'), el('small', { class: 'muted' }, 'Your save stays safe.')),
                    el('button', {}, 'Log out')))
        ];
    }

    /* ---------- Window ---------- */

    function render() {
        const body = el('div', { class: 'settings-body' }, tab === 'profile' ? profile() : customization());
        const keep = box.querySelector('.settings-body')?.scrollTop ?? 0;
        box.replaceChildren(
            el('div', { class: 'settings-head' },
                el('h2', {}, 'Settings'),
                el('div', { class: 'segmented' }, [['profile', 'Profile'], ['customize', 'Customization']].map(([id, label]) =>
                    el('button', { 'aria-pressed': tab === id, onclick: () => { tab = id; render(); } }, label))),
                el('button', { class: 'close', 'aria-label': 'Close', onclick: () => box.close() }, '✕')),
            body);
        body.scrollTop = keep;
    }

    async function open() {
        box.replaceChildren(el('p', { class: 'muted center' }, 'Loading…'));
        if (!box.open) box.showModal();
        try {
            await load();
            render();
        } catch (err) {
            box.close();
            showError(err);
        }
    }

    button.addEventListener('click', open);
    box.addEventListener('click', (event) => event.target === box && box.close());
})();

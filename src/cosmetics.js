// Everything the Battle Pass can give out. This file is plain data plus lookups: the rules live in game.js.
// Each id matches a CSS rule in static/css/app.css, so a new cosmetic needs an entry here and a rule there.

const PASS_TIERS = 80;
const PASS_PRICE = 500; // digipogs
const XP_PER_TIER = 100;
// Tiers anyone can claim without the premium pass.
const FREE_TIERS = [1, 4, 10, 14, 20, 30, 40, 50];

// Where each kind of cosmetic shows up. Theme and skin only change your own view; the rest are seen by other players.
const SLOTS = {
    theme: 'Theme',
    skin: 'Button skin',
    border: 'Battle border',
    banner: 'Banner',
    title: 'Title',
    font: 'Name font',
    color: 'Name colour',
    frame: 'Avatar frame'
};

const DEFAULT_THEME = { id: 'default', name: 'Midnight', colors: ['#0f1117', '#181b25', '#8b7cf6'] };

const item = (id, name, extra = {}) => ({ id, name, ...extra });

const CATALOG = {
    theme: [
        item('neon', 'Neon Nights', { colors: ['#0a0612', '#160d26', '#ff3df2'] }),
        item('aurora', 'Aurora', { colors: ['#071318', '#0d2229', '#5eead4'] }),
        item('volcano', 'Volcano', { colors: ['#160a08', '#241210', '#ef4444'] }),
        item('candy', 'Mint Candy', { colors: ['#effcf6', '#ffffff', '#10b981'] }),
        item('cyber', 'Cyberpunk', { colors: ['#0b0b10', '#14141d', '#f5ff3c'] }),
        item('sakura', 'Sakura', { colors: ['#fdf2f4', '#ffffff', '#fb7185'] }),
        item('mono', 'Monochrome', { colors: ['#0a0a0a', '#141414', '#e5e5e5'] }),
        item('void', 'The Void', { colors: ['#000000', '#0a0a0f', '#7c3aed'] }),
        // The old shop themes.
        item('ocean', 'Ocean', { colors: ['#08141f', '#0f2233', '#38bdf8'] }),
        item('forest', 'Forest', { colors: ['#0c150f', '#14231a', '#4ade80'] }),
        item('sunset', 'Sunset', { colors: ['#1a0f14', '#2a1820', '#fb923c'] }),
        item('rose', 'Rose', { colors: ['#190e16', '#2a1627', '#f472b6'] }),
        item('light', 'Daylight', { colors: ['#f3f4f8', '#ffffff', '#6d5ef0'] }),
        item('gold', 'Royal Gold', { colors: ['#14110a', '#221d10', '#fbbf24'] })
    ],
    skin: [
        item('sun', 'Sunburst'), item('ocean', 'Ocean Orb'), item('lava', 'Lava Core'), item('frost', 'Frostball'),
        item('neon', 'Neon Ring'), item('emerald', 'Emerald'), item('eclipse', 'Eclipse'), item('prism', 'Prism')
    ],
    border: [
        item('bronze', 'Bronze'), item('silver', 'Silver'), item('gold', 'Gold'), item('emerald', 'Emerald'),
        item('ruby', 'Ruby'), item('frost', 'Frostbite'), item('flame', 'Wildfire'), item('storm', 'Stormfront'), item('royal', 'Royal Aura')
    ],
    banner: [
        item('dusk', 'Dusk'), item('stripes', 'Candy Stripes'), item('checker', 'Checkerboard'), item('waves', 'Ocean Waves'),
        item('sunburst', 'Sunburst'), item('stars', 'Starfield'), item('circuit', 'Circuit Board'), item('holo', 'Hologram'), item('throne', 'Golden Throne')
    ],
    title: [
        item('newcomer', 'Newcomer'), item('collector', 'Pog Collector'), item('cracker', 'Crate Cracker'), item('tapper', 'Tap Champion'),
        item('orbiter', 'Orbit Keeper'), item('combo', 'Combo Master'), item('baron', 'Pog Baron'), item('legend', 'Legend of the Bar')
    ],
    font: [
        item('serif', 'Classic Serif'), item('mono', 'Typewriter'), item('script', 'Handwritten'), item('heavy', 'Heavy'),
        item('rounded', 'Rounded'), item('elegant', 'Elegant'), item('terminal', 'Terminal'), item('fancy', 'Fancy')
    ],
    color: [
        item('sky', 'Sky Blue'), item('mint', 'Mint'), item('peach', 'Peach'), item('gold', 'Gold'),
        item('violet', 'Violet'), item('sunset', 'Sunset Fade'), item('aurora', 'Aurora Fade'), item('rainbow', 'Rainbow')
    ],
    frame: [
        item('azure', 'Azure Ring'), item('gilded', 'Gilded'), item('double', 'Double Ring'), item('dashed', 'Dashed'),
        item('ember', 'Ember'), item('ice', 'Ice'), item('prism', 'Prism'), item('crown', 'Crown Glow')
    ]
};

const BOOST_NAMES = { income: 'Wealth Boost', luck: 'Fortune Boost', clarity: 'Clarity Boost' };

// What each ten-tier stretch hands out, in order. 'special' tiers (every tenth) are listed in SPECIAL.
const PATTERN = ['title', 'color', 'banner', 'filler', 'border', 'font', 'frame', 'theme', 'skin', 'special'];
const SPECIAL = [
    ['theme', 'ocean'], ['theme', 'forest'], ['theme', 'sunset'], ['theme', 'rose'], ['theme', 'light'], ['theme', 'gold'],
    ['banner', 'throne'], ['border', 'royal']
];
const FILLERS = [
    { kind: 'money', amount: 5000 }, { kind: 'boost', type: 'income' }, { kind: 'points', amount: 1 }, { kind: 'money', amount: 25000 },
    { kind: 'boost', type: 'luck' }, { kind: 'points', amount: 2 }, { kind: 'boost', type: 'clarity' }, { kind: 'money', amount: 250000 }
];

function buildTrack() {
    const reserved = new Set(SPECIAL.map(([slot, id]) => `${slot}:${id}`));
    const queues = Object.fromEntries(Object.entries(CATALOG).map(([slot, list]) => [slot, list.filter((c) => !reserved.has(`${slot}:${c.id}`))]));
    let filler = 0;
    const track = Array.from({ length: PASS_TIERS }, (_, i) => {
        const tier = i + 1;
        const kind = PATTERN[i % PATTERN.length];
        let reward;
        if (kind === 'special') {
            const [slot, id] = SPECIAL[Math.floor(i / PATTERN.length)];
            reward = { kind: 'cosmetic', slot, id };
        } else if (kind === 'filler') {
            reward = FILLERS[filler++];
        } else {
            reward = { kind: 'cosmetic', slot: kind, id: queues[kind].shift().id };
        }
        return { tier, free: FREE_TIERS.includes(tier), reward };
    });
    if (Object.values(queues).some((q) => q.length) || filler !== FILLERS.length) throw new Error('Battle pass rewards don\'t add up');
    return track;
}

const TRACK = buildTrack();

const find = (slot, id) => (slot === 'theme' && id === DEFAULT_THEME.id ? DEFAULT_THEME : CATALOG[slot]?.find((c) => c.id === id));
const THEMES = [DEFAULT_THEME, ...CATALOG.theme];

// A short name for a reward, for tooltips and toasts.
function rewardName(reward) {
    if (reward.kind === 'money') return `$${reward.amount.toLocaleString('en')}`;
    if (reward.kind === 'boost') return BOOST_NAMES[reward.type];
    if (reward.kind === 'points') return `${reward.amount} skill point${reward.amount > 1 ? 's' : ''}`;
    return find(reward.slot, reward.id).name;
}

// The parts of someone's look that other players see, with anything unknown dropped.
function publicLook(look = {}) {
    const out = {};
    for (const slot of ['border', 'banner', 'title', 'font', 'color', 'frame']) {
        const found = find(slot, look[slot]);
        if (found) out[slot] = found.id;
    }
    if (out.title) out.titleText = find('title', out.title).name;
    return out;
}

module.exports = { PASS_TIERS, PASS_PRICE, XP_PER_TIER, FREE_TIERS, SLOTS, CATALOG, THEMES, DEFAULT_THEME, BOOST_NAMES, TRACK, find, rewardName, publicLook };

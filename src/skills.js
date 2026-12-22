// The skill tree. Six branches grow out of a central node; every skill needs a neighbour closer to the centre.
// Each skill adds to one stat. `skillStats` totals them for a player.

const CENTER = { x: 0, y: 0 };
const TIER_GAP = 100;
const FIRST_RING = 120;

// stat: [label, format]. Percent stats are stored as fractions.
const STATS = {
    click: ['click value', 'flat'],
    clickIncome: ['of your income per click', 'pct'],
    crit: ['crit chance', 'pct'],
    critMult: ['crit damage', 'pct'],
    income: ['income', 'pct'],
    boostTime: ['boost duration', 'pct'],
    slots: ['inventory slots', 'flat'],
    combo: ['combo bonus', 'pct'],
    sell: ['sell value', 'pct'],
    discount: ['crate discount', 'pct'],
    xp: ['XP gain', 'pct']
};

// Tiers hold 1-3 skills. Each skill cycles through the branch's stats and grows stronger every lap.
const BRANCHES = [
    {
        id: 'tap', name: 'Tapping', angle: -90, color: '#f472b6',
        stats: [['click', 2, 2], ['clickIncome', 0.004, 0.003], ['crit', 0.03, 0.02], ['critMult', 0.25, 0.15]],
        names: ['Firm Press', 'Quick Finger', 'Pog Magnet', 'Lucky Tap', 'Heavy Hand', 'Double Tap', 'Steady Rhythm', 'Sharp Eye',
            'Finger Workout', 'Resonance', 'Power Slam', 'Perfect Timing', 'Thunder Palm', 'Echo Strike', 'Golden Touch', 'Critical Mass']
    },
    {
        id: 'orbit', name: 'Orbit', angle: -30, color: '#8b7cf6',
        stats: [['income', 0.05, 0.03], ['boostTime', 0.1, 0.05], ['income', 0.08, 0.04]],
        names: ['Gentle Spin', 'Wider Orbit', 'Gravity Well', 'Tailwind', 'Momentum', 'Slingshot', 'Magnetic Field', 'Binary System',
            'Event Horizon', 'Celestial Dance', 'Solar Wind', 'Pulsar', 'Starlight', 'Dark Matter', 'Big Bang', 'Eternal Engine']
    },
    {
        id: 'hoard', name: 'Hoarding', angle: 30, color: '#4ade80',
        stats: [['slots', 2, 1], ['combo', 0.03, 0.02], ['income', 0.03, 0.02]],
        names: ['Bigger Tray', 'Neat Stacks', 'Matching Set', 'Shelf Space', 'Display Case', 'Collector\u2019s Eye', 'Vault Door', 'Showroom',
            'Warehouse', 'Museum Wing', 'Curated Taste', 'Archive', 'Grand Gallery', 'Complete Set', 'Treasure Hold', 'Living Collection']
    },
    {
        id: 'trade', name: 'Trading', angle: 90, color: '#fbbf24',
        stats: [['sell', 0.05, 0.03], ['discount', 0.03, 0.015], ['income', 0.03, 0.02]],
        names: ['Haggling', 'Bulk Order', 'Pawn Shop', 'Wholesale', 'Silver Tongue', 'Loyalty Card', 'Market Insight', 'Broker',
            'Auction House', 'Trade Route', 'Merchant Guild', 'Monopoly Money', 'Stock Options', 'Tycoon', 'Golden Handshake', 'Bank Breaker']
    },
    {
        id: 'study', name: 'Studying', angle: 150, color: '#38bdf8',
        stats: [['xp', 0.08, 0.05], ['boostTime', 0.08, 0.04], ['click', 1, 1]],
        names: ['Pog Trivia', 'Taking Notes', 'Pop Quiz', 'Flashcards', 'Study Group', 'All-Nighter', 'Honour Roll', 'Thesis',
            'Lab Work', 'Peer Review', 'Doctorate', 'Eureka', 'Grand Theory', 'Enlightenment', 'Omniscience', 'Final Exam']
    },
    {
        id: 'chaos', name: 'Chaos', angle: 210, color: '#fb923c',
        stats: [['crit', 0.02, 0.015], ['discount', 0.02, 0.01], ['clickIncome', 0.003, 0.002], ['income', 0.04, 0.025]],
        names: ['Wild Card', 'Loaded Dice', 'Roll the Bones', 'Snake Eyes', 'Gambler\u2019s Hunch', 'All In', 'Jackpot', 'Double or Nothing',
            'House Edge', 'Rigged Odds', 'Fortune\u2019s Fool', 'Black Swan', 'Chaos Theory', 'Butterfly Effect', 'Pandora\u2019s Box', 'Infinite Gamble']
    }
];
// Skills per tier, outwards from the centre. The last tier is a single capstone.
const TIERS = [1, 2, 2, 3, 2, 3, 2, 1];
const CAPSTONE_MULT = 3;

const round = (n) => Math.round(n * 1000) / 1000;

function build() {
    const skills = [{ id: 'core', name: 'Core', desc: 'Where it all begins.', branch: 'core', tier: 0, cost: 0, parents: [], x: 0, y: 0, stat: null, value: 0 }];
    for (const branch of BRANCHES) {
        const base = (branch.angle * Math.PI) / 180;
        let previous = [];
        let n = 0;
        TIERS.forEach((count, t) => {
            const last = t === TIERS.length - 1;
            const radius = FIRST_RING + t * TIER_GAP;
            const spread = count === 1 ? 0 : Math.min(0.85, 0.22 + t * 0.07);
            const current = [];
            for (let lane = 0; lane < count; lane++) {
                const [stat, start, step] = branch.stats[n % branch.stats.length];
                const lap = Math.floor(n / branch.stats.length);
                let value = start + step * lap;
                if (last) value *= CAPSTONE_MULT;
                if (stat === 'slots' || stat === 'click') value = Math.round(value);
                else value = round(value);
                const offset = count === 1 ? 0 : -spread / 2 + (spread * lane) / (count - 1);
                const angle = base + offset;
                const parents = t === 0
                    ? ['core']
                    : [previous[Math.min(previous.length - 1, Math.round((lane / Math.max(1, count - 1)) * (previous.length - 1)))]];
                // Wide tiers also link to their neighbouring lane so branches feel like a web.
                if (t > 0 && previous.length > 1 && count > 1 && lane > 0 && lane < count - 1) {
                    const other = previous[Math.min(previous.length - 1, lane)];
                    if (!parents.includes(other)) parents.push(other);
                }
                const id = `${branch.id}${n}`;
                current.push(id);
                skills.push({
                    id, branch: branch.id, tier: t + 1, stat, value, parents,
                    name: last ? branch.names[branch.names.length - 1] : branch.names[n],
                    cost: 1 + Math.floor(t / 2) + (last ? 2 : 0),
                    x: Math.round(CENTER.x + Math.cos(angle) * radius), y: Math.round(CENTER.y + Math.sin(angle) * radius)
                });
                n++;
            }
            previous = current;
        });
    }
    for (const skill of skills) skill.desc = describe(skill);
    return skills;
}

function describe({ stat, value }) {
    if (!stat) return 'Where it all begins.';
    const [label, format] = STATS[stat];
    return format === 'pct' ? `+${round(value * 100)}% ${label}` : `+${value} ${label}`;
}

const SKILLS = build();
const byId = new Map(SKILLS.map((skill) => [skill.id, skill]));

// Points come from levelling up, opening crates and earning achievements.
const pointsEarned = (player) => (player.level - 1) + (player.bonusPoints || 0) + Math.floor(player.opened / 25) + Math.floor(player.achievements.length / 2);
const owned = (player) => (player.skills || []).map((id) => byId.get(id)).filter(Boolean);
const pointsSpent = (player) => owned(player).reduce((sum, skill) => sum + skill.cost, 0);
const pointsLeft = (player) => pointsEarned(player) - pointsSpent(player);

function skillStats(player) {
    const stats = Object.fromEntries(Object.keys(STATS).map((key) => [key, 0]));
    for (const skill of owned(player)) if (skill.stat) stats[skill.stat] += skill.value;
    return stats;
}

// Skills can be bought when a parent skill (or the core) is already owned.
function canBuy(player, id) {
    const skill = byId.get(id);
    if (!skill || skill.id === 'core') return 'Unknown skill';
    if (player.skills.includes(id)) return 'You already have that skill';
    if (!skill.parents.some((parent) => parent === 'core' || player.skills.includes(parent))) return 'Unlock a connected skill first';
    if (pointsLeft(player) < skill.cost) return 'Not enough skill points';
    return null;
}

const RESPEC_COST = 25000;

module.exports = { SKILLS, BRANCHES, STATS, byId, pointsEarned, pointsSpent, pointsLeft, skillStats, canBuy, RESPEC_COST };

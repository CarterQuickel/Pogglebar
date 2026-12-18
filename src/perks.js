// Perk cards. A pog has a number of notches (set by rarity) and 3 perk slots to spend them in.
const perk = (name, type, notches, description, extra) => ({ name, type, notches, description, ...extra });

const PERKS = [
    perk('Critical Strike', 'attack', 1, 'The main target takes +5% damage for every target hit.'),
    perk('Element Inflictor', 'element', 1, 'Basic attacks (10%) and skills (5%) can cause a random element effect.'),
    perk('Attack+', 'attack', 1, 'Attack increased by 4%.'),
    perk('Health+', 'utility', 1, 'Health increased by 4%.'),
    perk('Resistance+', 'defense', 2, 'Defense increased by 6%.'),
    perk('Resonance', 'attack', 2, 'Attacks hit a second time for 20% damage.'),
    perk('Vow Against', 'support', 2, 'Heal 3% of damage dealt (1% when hitting several targets).'),
    perk('Elemental Block', 'defense', 2, 'Enemy element effects are 12% less likely to land.'),
    perk('Forged Fury', 'attack', 3, '+15% damage while below 35% health.'),
    perk('Incantation Wizard', 'element', 3, 'Your damage-over-time effects last an extra turn.'),
    perk('Pierce', 'attack', 3, 'Attacks ignore 20% of the target\'s defense.'),
    perk('Inflictor\'s Bane', 'element', 3, 'Your damage-over-time effects deal 30% more damage.'),
    perk('Medic', 'support', 3, '20% more healing from all sources.'),
    perk('Health for Attack', 'utility', 3, 'Attack and defense swap.'),
    perk('Strong Spammer', 'utility', 3, 'Ultimate costs 8% less each time it is used.'),
    perk('Unveil', 'support', 4, 'Defeating a target restores 15% of max health.'),
    perk('Last Stand', 'support', 4, 'Dropping below 30% health charges your ultimate by 65.'),
    perk('Thorns', 'defense', 4, 'Attackers take damage equal to 15% of your defense.'),
    perk('Anchor', 'element', 4, 'Your slows are 16% stronger, and slows on you are halved.'),
    perk('Swift as the Night', 'utility', 4, 'Speed increased by 18%.'),
    perk('Ricochet', 'attack', 5, 'Basic attacks bounce to up to 4 more enemies.'),
    perk('Half-hearted', 'attack', 5, 'Half max health, but skills deal 30% more damage.'),
    perk('Avenge the Fallen', 'attack', 5, '+10% damage for every defeated ally.'),
    perk('Overcharge', 'support', 5, 'Extra healing becomes bonus damage on your next attack.'),
    perk('Strategic Skill', 'defense', 5, 'Every other turn, immune to skills but takes 3x from basic attacks.'),
    perk('Heaviest Grudge', 'defense', 6, 'Enemies who hit you with a skill suffer a random element effect.'),
    perk('Walking Nuke', 'attack', 6, 'Attack becomes 0, but every attack poisons all enemies with fallout.'),
    perk('Samurai', 'attack', 6, 'Attacks cause bleed that stacks 8 times. +20% speed.'),
    perk('Walking Dead', 'support', 6, 'Revive once with 30% health.'),
    perk('Bringing it Down', 'attack', 6, 'If your killer is below 50% health, they fall on their next turn.'),
    perk('Chain Reaction', 'attack', 6, 'Skills and ultimates deal 15% more damage to adjacent enemies.'),
    perk('Don\'t Forget Protection!', 'support', 6, 'Healing a full-health ally shields them for 20% of it.'),
    // v1 wrote these two around equipment slots, which never existed. They trade notches against perk slots.
    perk('Eye for an Eye', 'utility', 0, '2 fewer notches, but 2 more perk slots.', { bonusNotches: -2, bonusSlots: 2 }),
    perk('Aye for an Aye', 'utility', 0, '2 more notches, but 1 fewer perk slot.', { bonusNotches: 2, bonusSlots: -1 })
];

const byName = new Map(PERKS.map((p) => [p.name, p]));
const BASE_SLOTS = 3;

// Whether a pog with this many notches can carry these perks.
function fits(notches, names) {
    const perks = names.map((name) => byName.get(name));
    const total = (field) => perks.reduce((sum, p) => sum + (p[field] || 0), 0);
    return new Set(names).size === names.length
        && perks.length <= BASE_SLOTS + total('bonusSlots')
        && total('notches') <= notches + total('bonusNotches');
}

module.exports = { PERKS, BASE_SLOTS, fits };

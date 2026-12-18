// What a pog is like in battle. Stats come from its class, as they did in v1.
const ROLES = {
    None: { group: 'Rookie', hp: 67, def: 67, spd: 67, atk: 67 },
    Shielder: { group: 'Tank', hp: 2300, def: 2800, spd: 100, atk: 1000 },
    Absorber: { group: 'Tank', hp: 6600, def: 1500, spd: 120, atk: 1000 },
    DoT: { group: 'DPS', hp: 2000, def: 1500, spd: 130, atk: 3000 },
    Hunter: { group: 'DPS', hp: 2500, def: 1200, spd: 140, atk: 3200 },
    Blast: { group: 'DPS', hp: 3000, def: 1300, spd: 135, atk: 2700 },
    AOE: { group: 'DPS', hp: 2500, def: 1100, spd: 125, atk: 2800 },
    AA: { group: 'Support', hp: 3200, def: 1600, spd: 120, atk: 1500 },
    Booster: { group: 'Support', hp: 3000, def: 1400, spd: 120, atk: 2200 },
    Zoner: { group: 'Support', hp: 3500, def: 1300, spd: 90, atk: 1500 },
    Weakness: { group: 'Debuffer', hp: 3000, def: 1500, spd: 140, atk: 1800 },
    Stun: { group: 'Debuffer', hp: 2800, def: 1600, spd: 150, atk: 1400 },
    Penetrate: { group: 'Debuffer', hp: 2800, def: 1600, spd: 150, atk: 1400 },
    HoT: { group: 'Healer', hp: 3800, def: 1500, spd: 100, atk: 1000 },
    Energy: { group: 'Healer', hp: 4200, def: 1400, spd: 130, atk: 1200 }
};

// burst: bonus damage when it lands. dot: damage per turn. slow: how far it pushes the next turn back.
// ehr: chance to land. All damage numbers are percentages of the attacker's attack.
const ELEMENTS = {
    Fire: { status: 'burn', ehr: 0.3, burst: 0, dot: 10, slow: 0 },
    Ice: { status: 'freeze', ehr: 0.4, burst: 10, dot: 6, slow: 0.2 },
    Lightning: { status: 'shock', ehr: 0.5, burst: 15, dot: 0, slow: 0 },
    Poison: { status: 'poison', ehr: 0.2, burst: 5, dot: 14, slow: 0 },
    Water: { status: 'drench', ehr: 0.3, burst: 8, dot: 4, slow: 0.1 },
    Wind: { status: 'windshear', ehr: 0.4, burst: 12, dot: 0, slow: 0.15 },
    Dark: { status: 'fear', ehr: 0.25, burst: 20, dot: 8, slow: 0 },
    Physical: { status: 'bleed', ehr: 0.3, burst: 5, dot: 6, slow: 0 }
};

module.exports = { ROLES, ELEMENTS };

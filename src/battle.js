// The turn-based battle engine. A battle is plain data plus a random function, so it can be tested.
// Damage and turn order follow v1's formulas: hit = attack / 5, reduced by defense / 10000,
// 5% chance of a 1.5x critical, and a unit acts every 10000 / speed.
const { ELEMENTS } = require('./fighters');
const { check } = require('./game');

const MAX_SP = 5;
const ULT_COST = 100;
const TURN_LIMIT = 200;
const KINDS = ['basic', 'skill', 'ultimate'];

const has = (unit, perk) => unit.perks.includes(perk);
const byUid = (battle, uid) => battle.units.find((u) => u.uid === uid);
const living = (battle, side) => battle.units.filter((u) => u.hp > 0 && (side === undefined || u.side === side));
const foes = (battle, me) => living(battle, 1 - me.side);
const allies = (battle, me) => living(battle, me.side);
const beside = (battle, unit) => living(battle, unit.side).filter((u) => Math.abs(u.pos - unit.pos) === 1);
const amounts = (unit, kind) => unit.statuses.filter((s) => s.kind === kind).map((s) => s.amount);
const total = (unit, kind) => amounts(unit, kind).reduce((sum, n) => sum + n, 0);
const randomElement = (battle) => Object.keys(ELEMENTS)[Math.floor(battle.random() * Object.keys(ELEMENTS).length)];

function log(battle, text) {
    battle.log.push(text);
    if (battle.log.length > 30) battle.log.shift();
}

/* ---------- Effects ---------- */

// `stacks` is how many copies of one status a unit can carry.
function addStatus(battle, unit, status, stacks = 1) {
    const same = unit.statuses.filter((s) => s.name === status.name);
    if (same.length >= stacks) unit.statuses.splice(unit.statuses.indexOf(same[0]), 1);
    unit.statuses.push({ ...status, at: battle.actions });
}

function addDot(battle, source, target, name, amount, stacks) {
    addStatus(battle, target, {
        kind: 'dot', name, by: source.uid,
        amount: amount * (has(source, 'Inflictor\'s Bane') ? 1.3 : 1),
        turns: has(source, 'Incantation Wizard') ? 3 : 2
    }, stacks);
}

function heal(battle, source, target, amount) {
    if (target.hp <= 0) return;
    amount = Math.round(amount * (has(target, 'Medic') ? 1.2 : 1));
    if (has(source, 'Don\'t Forget Protection!') && target.hp === target.max) {
        target.shield = Math.min(target.max, target.shield + Math.round(amount * 0.2));
    }
    const excess = target.hp + amount - target.max;
    target.hp = Math.min(target.max, target.hp + amount);
    if (excess > 0 && has(target, 'Overcharge')) target.charge = Math.min(1000, target.charge + excess);
}

const charge = (unit, amount) => { unit.energy = Math.min(unit.cost, unit.energy + amount); };

function fall(battle, unit, killer) {
    if (has(unit, 'Walking Dead') && !unit.revived) {
        unit.revived = true;
        unit.hp = Math.round(unit.max * 0.3);
        return log(battle, `${unit.label} gets back up`);
    }
    Object.assign(unit, { hp: 0, shield: 0, statuses: [] });
    log(battle, `${unit.label} is defeated`);
    if (!killer || killer.side === unit.side || killer.hp <= 0) return;
    if (has(killer, 'Unveil')) heal(battle, killer, killer, killer.max * 0.15);
    if (has(unit, 'Bringing it Down') && killer.hp < killer.max * 0.5) killer.doomed = true;
}

// Damage after guards and shields. Returns the health actually lost.
function hurt(battle, target, amount, source, redirected = false) {
    if (target.hp <= 0) return 0;
    const guard = !redirected && allies(battle, target).find((u) => u !== target && u.statuses.some((s) => s.kind === 'guard'));
    if (guard) {
        hurt(battle, guard, amount * 0.3, source, true);
        amount *= 0.5;
    }
    const blocked = Math.min(target.shield, Math.round(amount));
    const lost = Math.min(target.hp, Math.round(amount) - blocked);
    target.shield -= blocked;
    target.hp -= lost;
    charge(target, 10);
    if (target.hp <= 0) fall(battle, target, source);
    else if (has(target, 'Last Stand') && !target.stood && target.hp < target.max * 0.3) {
        target.stood = true;
        charge(target, 65);
    }
    return lost;
}

// Pushes the target's next turn back.
function slow(source, target, amount) {
    if (has(source, 'Anchor')) amount *= 1.16;
    if (has(target, 'Anchor')) amount *= 0.5;
    target.next += (10000 / target.spd) * amount;
}

const advance = (battle, unit, share) => { unit.next = Math.max(battle.time, unit.next - (10000 / unit.spd) * share); };

function inflict(battle, source, target, element, chance) {
    if (has(target, 'Elemental Block')) chance *= 0.88;
    if (target.hp <= 0 || battle.random() >= chance) return;
    const { status, burst, dot, slow: drag } = ELEMENTS[element];
    log(battle, `${target.label} suffers ${status}`);
    if (dot) addDot(battle, source, target, status, source.power * dot / 100);
    if (drag) slow(source, target, drag);
    if (burst) hurt(battle, target, source.power * burst / 100, source);
}

/* ---------- Attacking ---------- */

// Returns false if the target shrugged it off.
function strike(battle, me, target, power, kind, targetCount) {
    if (target.hp <= 0 || me.hp <= 0) return false;
    if (has(target, 'Strategic Skill') && target.turns % 2 === 1) {
        if (kind === 'skill') {
            log(battle, `${target.label} is immune to the skill`);
            return false;
        }
        if (kind === 'basic') power *= 3;
    }

    const raw = (me.atk * (1 + total(me, 'atkUp')) / 5) * power;
    const defense = target.def * (1 - total(target, 'defDown')) * (has(me, 'Pierce') ? 0.8 : 1);
    let bonus = 1;
    if (has(me, 'Forged Fury') && me.hp < me.max * 0.35) bonus += 0.15;
    if (has(me, 'Half-hearted') && kind === 'skill') bonus += 0.3;
    if (has(me, 'Avenge the Fallen')) bonus += 0.1 * battle.units.filter((u) => u.side === me.side && u.hp <= 0).length;
    if (target.statuses.some((s) => s.kind === 'weak' && s.element === me.element)) bonus += 0.35;
    const crit = battle.random() < 0.05;
    // Zones add "true" damage, which ignores defense.
    const zone = Math.max(0, ...allies(battle, me).flatMap((u) => amounts(u, 'zone')));
    const damage = raw * Math.max(0.1, 1 - defense / 10000) * bonus * (1 + total(target, 'exposed')) * (crit ? 1.5 : 1)
        + raw * zone + me.charge;
    me.charge = 0;

    const lost = hurt(battle, target, damage, me);
    log(battle, `${me.label} hits ${target.label} for ${lost}${crit ? ' (critical)' : ''}`);

    if (has(me, 'Vow Against')) heal(battle, me, me, lost * (targetCount > 1 ? 0.01 : 0.03));
    if (lost && has(target, 'Thorns')) hurt(battle, me, target.def * 0.15, target);
    if (kind !== 'basic' && has(target, 'Heaviest Grudge')) inflict(battle, target, me, randomElement(battle), 1);
    if (has(me, 'Samurai')) addDot(battle, me, target, 'bleed', me.power * 0.06, 8);
    if (kind !== 'ultimate' && has(me, 'Element Inflictor')) {
        inflict(battle, me, target, randomElement(battle), kind === 'basic' ? 0.1 : 0.05);
    }
    return true;
}

// One attack. `list` holds [target, power] pairs, main target first. Returns the survivors it landed on.
function attack(battle, me, kind, list) {
    if (has(me, 'Chain Reaction') && kind !== 'basic' && list.length) {
        const [[main, power]] = list;
        for (const near of beside(battle, main)) {
            const entry = list.find(([target]) => target === near);
            if (entry) entry[1] += power * 0.15;
            else list.push([near, power * 0.15]);
        }
    }
    const focus = has(me, 'Critical Strike') ? 1 + 0.05 * list.length : 1;
    const struck = [];
    list.forEach(([target, power], i) => {
        if (i === 0) power *= focus;
        if (strike(battle, me, target, power, kind, list.length)) struck.push(target);
        if (has(me, 'Resonance')) strike(battle, me, target, power * 0.2, kind, list.length);
    });
    if (has(me, 'Walking Nuke')) {
        for (const target of foes(battle, me)) addDot(battle, me, target, 'fallout', me.power * 0.06);
    }
    return struck.filter((target) => target.hp > 0);
}

/* ---------- Moves ---------- */

// target: 'foe' or 'ally' (pick one), 'other' (an ally besides yourself), 'all' (nothing to pick).
const move = (name, target, text, use) => ({ name, target, text, use });

const single = (power) => (battle, me, target, kind) => attack(battle, me, kind, [[target, power]]);
const blast = (power, splash) => (battle, me, target, kind) =>
    attack(battle, me, kind, [[target, power], ...beside(battle, target).map((u) => [u, splash])]);
// Every enemy, the centre-most one first.
const sweep = (power) => (battle, me, _, kind) => attack(battle, me, kind, foes(battle, me)
    .toSorted((a, b) => Math.abs(a.pos - 1.5) - Math.abs(b.pos - 1.5))
    .map((u) => [u, power]));
// An attack followed by an effect on everyone it landed on.
const then = (hit, effect) => (battle, me, target, kind) =>
    hit(battle, me, target, kind).forEach((u) => effect(battle, me, u));

const infect = (extra) => (battle, me, target) => inflict(battle, me, target, me.element, ELEMENTS[me.element].ehr + extra);
const shield = (share) => (battle, me) => allies(battle, me).forEach((u) => {
    u.shield = Math.max(u.shield, Math.round(me.def * share));
});
const guard = (battle, me, turns) => addStatus(battle, me, { kind: 'guard', name: 'guarding', turns });
const boost = (amount) => (battle, unit) => addStatus(battle, unit, { kind: 'atkUp', name: 'attack up', amount, turns: 2 });
const zone = (battle, me, amount) => addStatus(battle, me, { kind: 'zone', name: 'zone', amount, turns: 3 });
// The element of your team's hardest hitter.
const weaken = (battle, me, target) => {
    // Starts from `me`, who may be the only one left (or have just fallen to Thorns).
    const { element } = allies(battle, me).reduce((best, u) => (u.atk > best.atk ? u : best), me);
    addStatus(battle, target, { kind: 'weak', name: `weak to ${element}`, element, turns: 3 });
};
const stun = (chance) => (battle, me, target) => {
    slow(me, target, 0.3);
    if (battle.random() < chance) addStatus(battle, target, { kind: 'stun', name: 'stunned', turns: 1 });
};
const breach = (battle, me, target) => {
    addStatus(battle, target, { kind: 'defDown', name: 'defense down', amount: 0.3, turns: 2 });
    addStatus(battle, target, { kind: 'exposed', name: 'exposed', amount: 0.15, turns: 2 });
};
// Heals by the healer's own max health.
const mend = (battle, me, target, share) => heal(battle, me, target, me.max * share);
const regen = (battle, me, target) =>
    addStatus(battle, target, { kind: 'regen', name: 'regen', by: me.uid, amount: me.max * 0.07, turns: 2 });
const recharge = (battle, me, target, share, energy) => {
    mend(battle, me, target, share);
    if (target !== me) charge(target, energy);
};

const BASIC = move('Strike', 'foe', '100% damage to one enemy', (battle, me, target, kind) => {
    const bounces = has(me, 'Ricochet') ? foes(battle, me).filter((u) => u !== target).slice(0, 4) : [];
    const struck = attack(battle, me, kind, [[target, 1], ...bounces.map((u) => [u, 0.4])]);
    if (me.role === 'DoT') struck.forEach((u) => infect(0)(battle, me, u));
});

const MOVES = {
    None: {
        skill: move('Wild Flail', 'foe', '130% damage to one enemy', single(1.3)),
        ultimate: move('Six Seven', 'foe', '200% damage to one enemy', single(2))
    },
    Shielder: {
        skill: move('Bulwark', 'all', 'Shield your team for 25% of your defense', shield(0.25)),
        ultimate: move('Fortress', 'all', 'Shield your team for 45% of your defense', shield(0.45))
    },
    Absorber: {
        skill: move('Guard', 'all', 'For 2 turns allies take half damage, and you take 30% of it',
            (battle, me) => guard(battle, me, 2)),
        ultimate: move('Last Wall', 'all', 'Guard for 3 turns and heal yourself 30%', (battle, me) => {
            guard(battle, me, 3);
            mend(battle, me, me, 0.3);
        })
    },
    DoT: {
        skill: move('Hex', 'foe', '100% damage, very likely to cause your element effect', then(single(1), infect(0.5))),
        ultimate: move('Plague', 'all', '80% damage to all enemies, likely to cause your element effect',
            then(sweep(0.8), infect(0.4)))
    },
    Hunter: {
        skill: move('Aimed Shot', 'foe', '200% damage to one enemy', single(2)),
        ultimate: move('Execution', 'foe', '350% damage to one enemy', single(3.5))
    },
    Blast: {
        skill: move('Shockwave', 'foe', '150% damage, 70% to the enemies beside', blast(1.5, 0.7)),
        ultimate: move('Cataclysm', 'foe', '250% damage, 120% to the enemies beside', blast(2.5, 1.2))
    },
    AOE: {
        skill: move('Barrage', 'all', '90% damage to all enemies', sweep(0.9)),
        ultimate: move('Supernova', 'all', '170% damage to all enemies', sweep(1.7))
    },
    AA: {
        skill: move('Encore', 'other', 'An ally takes their turn next', (battle, me, target) => advance(battle, target, 1)),
        ultimate: move('Rally', 'all', 'Your allies\' turns come 50% sooner',
            (battle, me) => allies(battle, me).filter((u) => u !== me).forEach((u) => advance(battle, u, 0.5)))
    },
    Booster: {
        skill: move('Cheer', 'ally', 'An ally gets +40% attack for 2 turns', (battle, me, target) => boost(0.4)(battle, target)),
        ultimate: move('Anthem', 'all', 'Your team gets +30% attack for 2 turns',
            (battle, me) => allies(battle, me).forEach((u) => boost(0.3)(battle, u)))
    },
    Zoner: {
        skill: move('Zone', 'all', 'Your team deals 25% extra true damage for 3 turns', (battle, me) => zone(battle, me, 0.25)),
        ultimate: move('Domain', 'all', '60% damage to all enemies, then 50% extra true damage for 3 turns',
            (battle, me, target, kind) => {
                sweep(0.6)(battle, me, target, kind);
                zone(battle, me, 0.5);
            })
    },
    Weakness: {
        skill: move('Expose', 'foe', '80% damage and a weakness to your top attacker\'s element', then(single(0.8), weaken)),
        ultimate: move('Unravel', 'all', '60% damage and that weakness on all enemies', then(sweep(0.6), weaken))
    },
    Stun: {
        skill: move('Jolt', 'foe', '100% damage, delays the target, 50% to stun', then(single(1), stun(0.5))),
        ultimate: move('Lockdown', 'all', '60% damage to all enemies, delays them, 35% to stun', then(sweep(0.6), stun(0.35)))
    },
    Penetrate: {
        skill: move('Breach', 'foe', '80% damage, lowers defense and raises damage taken', then(single(0.8), breach)),
        ultimate: move('Shatter', 'all', '50% damage and the same debuffs on all enemies', then(sweep(0.5), breach))
    },
    HoT: {
        skill: move('Mend', 'ally', 'Heal an ally, then heal them for 2 more turns', (battle, me, target) => {
            mend(battle, me, target, 0.18);
            regen(battle, me, target);
        }),
        ultimate: move('Renewal', 'all', 'Heal your team, then heal them for 2 more turns', (battle, me) => {
            for (const ally of allies(battle, me)) {
                mend(battle, me, ally, 0.15);
                regen(battle, me, ally);
            }
        })
    },
    Energy: {
        skill: move('Recharge', 'ally', 'Heal an ally and give them 25 energy',
            (battle, me, target) => recharge(battle, me, target, 0.15, 25)),
        ultimate: move('Surge', 'all', 'Heal your team and give your allies 30 energy',
            (battle, me) => allies(battle, me).forEach((u) => recharge(battle, me, u, 0.12, 30)))
    }
};

const movesFor = (unit) => ({ basic: BASIC, ...MOVES[unit.role] });

function targets(battle, me, { target }) {
    if (target === 'foe') return foes(battle, me);
    if (target === 'ally') return allies(battle, me);
    if (target === 'other') return allies(battle, me).filter((u) => u !== me);
    return [];
}

function usable(battle, me, kind) {
    if (kind === 'skill' && battle.sides[me.side].sp < 1) return false;
    if (kind === 'ultimate' && me.energy < me.cost) return false;
    const chosen = movesFor(me)[kind];
    return chosen.target === 'all' || targets(battle, me, chosen).length > 0;
}

/* ---------- Turns ---------- */

function decide(battle) {
    if (battle.winner !== null) return;
    if (living(battle, 0).length && living(battle, 1).length && battle.actions < TURN_LIMIT) return;
    // At the turn limit, the team with more of its health left wins.
    const [a, b] = [0, 1].map((side) => {
        const units = battle.units.filter((u) => u.side === side);
        return units.reduce((sum, u) => sum + u.hp / u.max, 0) / units.length;
    });
    battle.winner = a === b ? 'draw' : a > b ? 0 : 1;
}

// Statuses count down at the end of their holder's turn, but not the turn they were added.
function endTurn(battle, me) {
    me.statuses = me.statuses.filter((s) => s.at === battle.actions || --s.turns > 0);
    battle.actions++;
    decide(battle);
}

// Runs the clock until someone needs to choose a move, or the battle ends.
function nextTurn(battle) {
    while (battle.winner === null) {
        const me = living(battle).reduce((first, u) => (u.next < first.next ? u : first));
        battle.time = me.next;
        battle.active = me.uid;
        me.next += 10000 / me.spd;
        me.turns++;
        if (me.doomed) {
            me.doomed = false;
            fall(battle, me);
        }
        for (const s of me.statuses.filter((s) => s.kind === 'dot')) hurt(battle, me, s.amount, byUid(battle, s.by));
        for (const s of me.statuses.filter((s) => s.kind === 'regen')) heal(battle, byUid(battle, s.by), me, s.amount);
        decide(battle);
        if (battle.winner !== null) return;
        if (me.hp > 0 && !me.statuses.some((s) => s.kind === 'stun')) return;
        if (me.hp > 0) log(battle, `${me.label} is stunned`);
        endTurn(battle, me);
    }
}

function makeUnit({ pog, perks }, side, pos, owner) {
    let { hp, atk, def, spd } = pog;
    if (perks.includes('Health for Attack')) [atk, def] = [def, atk];
    const scale = (perk, value, factor) => (perks.includes(perk) ? value * factor : value);
    atk = scale('Attack+', atk, 1.04);
    def = scale('Resistance+', def, 1.06);
    hp = Math.round(scale('Half-hearted', scale('Health+', hp, 1.04), 0.5));
    spd = scale('Samurai', scale('Swift as the Night', spd, 1.18), 1.2);
    return {
        uid: side * 4 + pos, side, pos, perks, label: `${owner}'s ${pog.name}`,
        name: pog.name, color: pog.color, rarity: pog.rarity, img: pog.img, role: pog.role, element: pog.element,
        // `power` is what elements scale from, so Walking Nuke keeps it while its attack is 0.
        atk: perks.includes('Walking Nuke') ? 0 : atk, power: atk, def, spd, hp, max: hp,
        shield: 0, energy: 30, cost: ULT_COST, charge: 0, statuses: [], turns: 0, next: 10000 / spd
    };
}

// sides: two of { id, name, team: [{ pog, perks }] }
function createBattle(sides, random = Math.random) {
    const battle = {
        random, time: 0, actions: 0, active: null, winner: null, log: [],
        sides: sides.map(({ id, name, look }) => ({ id, name, look, sp: 3 })),
        units: sides.flatMap(({ name, team }, side) => team.map((slot, pos) => makeUnit(slot, side, pos, name)))
    };
    // A little noise so equal speeds don't always favour the same side.
    for (const unit of battle.units) unit.next *= 1 + random() / 1000;
    nextTurn(battle);
    return battle;
}

function act(battle, side, kind, targetUid) {
    check(battle.winner === null, 'The battle is over');
    const me = byUid(battle, battle.active);
    check(me.side === side, 'It isn\'t your turn');
    check(KINDS.includes(kind) && usable(battle, me, kind), 'You can\'t use that now');
    const chosen = movesFor(me)[kind];
    const target = targets(battle, me, chosen).find((u) => u.uid === targetUid);
    check(chosen.target === 'all' || target, 'Pick a target');

    log(battle, `${me.label} uses ${chosen.name}`);
    const player = battle.sides[side];
    if (kind === 'basic') {
        player.sp = Math.min(MAX_SP, player.sp + 1);
        charge(me, 25);
    } else if (kind === 'skill') {
        player.sp--;
        charge(me, 35);
    } else {
        me.energy = 0;
        if (has(me, 'Strong Spammer')) me.cost = Math.round(me.cost * 0.92);
    }
    chosen.use(battle, me, target, kind);
    endTurn(battle, me);
    nextTurn(battle);
}

// Plays the current turn: the practice bot (smart), or a player who ran out of time.
function autoMove(battle, smart) {
    const me = byUid(battle, battle.active);
    let kind = 'basic';
    if (smart && usable(battle, me, 'ultimate')) kind = 'ultimate';
    else if (smart && usable(battle, me, 'skill') && battle.random() < 0.6) kind = 'skill';
    const chosen = movesFor(me)[kind];
    // Hit or help whoever has the least health left. Turns go to the biggest attacker.
    const [target] = targets(battle, me, chosen).toSorted(chosen.target === 'other'
        ? (a, b) => b.atk - a.atk
        : (a, b) => a.hp / a.max - b.hp / b.max);
    act(battle, me.side, kind, target?.uid);
}

function forfeit(battle, side) {
    if (battle.winner !== null) return;
    battle.winner = 1 - side;
    log(battle, `${battle.sides[side].name} left the battle`);
}

const activeSide = (battle) => byUid(battle, battle.active).side;

// Who acts next, for the turn order strip.
function upcoming(battle, count = 8) {
    const queue = living(battle).map((u) => ({ uid: u.uid, at: u.next, step: 10000 / u.spd }));
    const later = Array.from({ length: count - 1 }, () => {
        const first = queue.reduce((a, b) => (b.at < a.at ? b : a));
        first.at += first.step;
        return first.uid;
    });
    return [battle.active, ...later];
}

// Status names, with a count for the ones that stack.
const statusNames = (unit) => Object.entries(Object.groupBy(unit.statuses, (s) => s.name))
    .map(([name, { length }]) => (length > 1 ? `${name} ×${length}` : name));

// What one side's browser gets to see.
function view(battle, side) {
    const over = battle.winner !== null;
    const me = byUid(battle, battle.active);
    const moves = !over && me.side === side ? KINDS.map((kind) => {
        const chosen = movesFor(me)[kind];
        return {
            kind, name: chosen.name, text: chosen.text, pick: chosen.target !== 'all',
            targets: targets(battle, me, chosen).map((u) => u.uid), usable: usable(battle, me, kind)
        };
    }) : [];
    return {
        side,
        moves,
        active: over ? null : battle.active,
        order: over ? [] : upcoming(battle),
        result: !over ? null : battle.winner === 'draw' ? 'draw' : battle.winner === side ? 'win' : 'loss',
        sides: battle.sides.map(({ id, name, sp, look }) => ({ id, name, sp, look })),
        units: battle.units.map((u) => ({
            uid: u.uid, side: u.side, name: u.name, color: u.color, rarity: u.rarity, img: u.img, role: u.role,
            element: u.element, perks: u.perks, hp: u.hp, max: u.max, shield: u.shield, energy: u.energy,
            cost: u.cost, statuses: statusNames(u)
        })),
        log: battle.log
    };
}

module.exports = { createBattle, act, autoMove, forfeit, activeSide, view };

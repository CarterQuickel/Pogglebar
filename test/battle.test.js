const { test } = require('node:test');
const assert = require('node:assert/strict');
const game = require('../src/game');
const team = require('../src/team');
const engine = require('../src/battle');
const { all } = require('../src/pogs');
const { ROLES } = require('../src/fighters');
const { PERKS, fits } = require('../src/perks');

const byRole = (role) => all.find((p) => p.role === role);
// No criticals and no lucky element effects.
const steady = () => 0.999;
const fighter = (role, ...perks) => ({ pog: byRole(role), perks });
const fight = (a, b, random = steady) => engine.createBattle([
    { id: 1, name: 'A', team: a },
    { id: 2, name: 'B', team: b }
], random);
const unit = (battle, side, pos = 0) => battle.units.find((u) => u.side === side && u.pos === pos);

test('every class has stats, and every pog has a class, element and notches', () => {
    for (const role of Object.keys(ROLES)) assert.ok(byRole(role), role);
    for (const pog of all) {
        assert.ok(pog.hp > 0 && pog.atk > 0 && pog.def > 0 && pog.spd > 0, pog.key);
        assert.ok(pog.element && pog.notches >= 4, pog.key);
    }
});

test('the faster unit goes first, and damage follows the v1 formula', () => {
    const battle = fight([fighter('Hunter')], [fighter('DoT')]);
    const [hunter, target] = [unit(battle, 0), unit(battle, 1)];
    assert.equal(battle.active, hunter.uid);
    engine.act(battle, 0, 'basic', target.uid);
    // 3200 / 5, reduced by 1500 / 10000
    assert.equal(target.hp, 2000 - 544);
    assert.equal(battle.sides[0].sp, 4);
    assert.equal(hunter.energy, 55);
});

test('moves are checked', () => {
    const battle = fight([fighter('Hunter')], [fighter('DoT')]);
    const target = unit(battle, 1).uid;
    assert.throws(() => engine.act(battle, 1, 'basic', 0), /isn't your turn/);
    assert.throws(() => engine.act(battle, 0, 'ultimate', target), /can't use/);
    assert.throws(() => engine.act(battle, 0, 'constructor', target), /can't use/);
    assert.throws(() => engine.act(battle, 0, 'basic', 0), /Pick a target/);
    battle.sides[0].sp = 0;
    assert.throws(() => engine.act(battle, 0, 'skill', target), /can't use/);
});

test('perks change the fight', () => {
    const plain = fight([fighter('Hunter')], [fighter('DoT')]);
    const pierce = fight([fighter('Hunter', 'Pierce')], [fighter('DoT', 'Thorns')]);
    for (const battle of [plain, pierce]) engine.act(battle, 0, 'basic', unit(battle, 1).uid);
    assert.ok(unit(pierce, 1).hp < unit(plain, 1).hp);
    assert.equal(unit(pierce, 0).hp, 2500 - 225);

    const tough = fight([fighter('Hunter')], [fighter('DoT', 'Walking Dead')]);
    unit(tough, 1).hp = 10;
    engine.act(tough, 0, 'basic', unit(tough, 1).uid);
    assert.equal(unit(tough, 1).hp, 600);
    assert.equal(tough.winner, null);
});

test('a defeated team loses', () => {
    const battle = fight([fighter('Hunter')], [fighter('DoT')]);
    unit(battle, 1).hp = 1;
    engine.act(battle, 0, 'basic', unit(battle, 1).uid);
    assert.equal(engine.view(battle, 0).result, 'win');
    assert.equal(engine.view(battle, 1).result, 'loss');
    assert.throws(() => engine.act(battle, 1, 'basic', 0), /over/);
});

test('any mix of classes and perks plays out to the end', () => {
    let seed = 1;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = (list) => list[Math.floor(random() * list.length)];
    const roles = Object.keys(ROLES);
    const loadout = () => Array.from({ length: 1 + Math.floor(random() * 4) }, () => {
        const pog = byRole(pick(roles));
        const perks = [];
        for (let i = 0; i < 6; i++) {
            const { name } = pick(PERKS);
            if (fits(pog.notches + 4, [...perks, name])) perks.push(name);
        }
        return { pog, perks };
    });
    for (let game = 0; game < 1500; game++) {
        const battle = fight(loadout(), loadout(), random);
        let turns = 0;
        while (battle.winner === null) {
            engine.autoMove(battle, true);
            assert.ok(++turns <= 250, 'battle never ended');
        }
        for (const u of battle.units) {
            assert.ok(Number.isInteger(u.hp) && u.hp >= 0 && u.hp <= u.max, `${u.label} has ${u.hp} health`);
            assert.ok(Number.isFinite(u.next) && Number.isFinite(u.shield));
        }
    }
});

test('perk notches and slots limit a loadout', () => {
    assert.ok(fits(4, ['Attack+', 'Health+', 'Resistance+']));
    assert.ok(!fits(4, ['Walking Dead']));
    assert.ok(!fits(9, ['Attack+', 'Health+', 'Pierce', 'Medic']));
    assert.ok(fits(9, ['Eye for an Eye', 'Attack+', 'Health+', 'Pierce']));
    assert.ok(fits(4, ['Aye for an Aye', 'Walking Dead']));
    assert.ok(!fits(9, ['Attack+', 'Attack+']));
});

test('achievements earn perks, and teams are validated', () => {
    const player = { ...game.newState(), achievements: ['one', 'two'] };
    assert.equal(team.claimPerks(player, () => 0).length, 2);
    assert.throws(() => team.claimPerks(player), /achievements/);

    const { key } = byRole('Hunter');
    assert.throws(() => team.saveTeam(player, 0, [{ key, perks: [] }]), /own that pog/);
    game.add(player, key);
    assert.throws(() => team.saveTeam(player, 'length', []), /loadout/);
    assert.throws(() => team.saveTeam(player, 0, [{ key, perks: ['Walking Dead'] }]), /own that perk/);
    assert.throws(() => team.saveTeam(player, 0, [{ key, perks: [] }, { key, perks: [] }]), /once/);
    team.saveTeam(player, 1, [{ key, perks: [player.perks[0]] }]);
    assert.equal(team.fighters(player).length, 1);
    game.add(player, key, -1);
    assert.equal(team.fighters(player).length, 0);

    team.record(player, 'loss');
    team.record(player, 'win');
    assert.deepEqual([player.sr, player.wins, player.losses], [30, 1, 1]);
    assert.equal(team.rankName(player.sr), 'Bronze');
});

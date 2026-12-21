const { test } = require('node:test');
const assert = require('node:assert/strict');
const game = require('../src/game');
const { all, byKey, CRATES, droppable } = require('../src/pogs');
const categories = require('../src/achievements');

const NOW = 1_000_000_000;
const player = (extra) => ({ ...game.newState(), money: 0, seenAt: NOW, ...extra });

test('every achievement has its icon', () => {
    const fs = require('node:fs');
    for (const { icon } of Object.values(categories).flat()) assert.ok(fs.existsSync(`.${icon}`), icon);
});

test('crate odds add up, and luck improves them', () => {
    for (const crate of CRATES) {
        for (const lucky of [false, true]) {
            const odds = game.crateOdds(crate, lucky);
            assert.ok(Math.abs(Object.values(odds).reduce((a, b) => a + b) - 1) < 1e-9);
        }
        assert.ok(game.crateOdds(crate, true).Mythic > crate.odds.Mythic);
        assert.ok(game.crateOdds(crate, true).Trash < crate.odds.Trash);
    }
});

test('crates can be bought with in-game money, and the first Trash Crate is free', () => {
    const p = player();
    game.buyCrates(p, 0, 1, NOW, () => 0);
    assert.equal(p.money, 0);
    assert.throws(() => game.buyCrates(p, 0, 1, NOW), /Not enough money/);
    p.money = 6000;
    game.buyCrates(p, 0, 1, NOW, () => 0);
    assert.equal(p.money, 5000);
    game.buyCrates(p, 1, 1, NOW, () => 0);
    assert.equal(p.money, 0);
    assert.equal(game.itemCount(p), 3);
    // Only the Trash Crate is ever free.
    assert.throws(() => game.buyCrates(player(), 1, 1, NOW), /Not enough money/);
});

test('rolls only drop pogs from the CSV', () => {
    assert.equal(game.roll(CRATES[0], false, () => 0).rarity, 'Trash');
    assert.equal(game.roll(CRATES[0], false, () => 0.9999).rarity, 'Unique');
    assert.ok(droppable.Unique.every((p) => p.name !== 'God Pog'));
});

test('opening crates fills the inventory and gives XP', () => {
    const p = player();
    assert.throws(() => game.checkCrate(p, 0, 3), /1, 5 or 10/);
    game.checkCrate(p, 0, 10);
    game.openCrates(p, 0, 10, NOW, () => 0);
    assert.equal(game.itemCount(p), 10);
    assert.equal(p.opened, 10);
    assert.ok(p.level > 1);
    assert.throws(() => game.checkCrate(p, 0, 1), /space/);
});

test('selling respects locks and counts', () => {
    const p = player({ items: { CP0: 3, CP1: 1 } });
    game.toggleLock(p, 'CP1');
    assert.throws(() => game.sell(p, 'CP1', 1), /locked/);
    assert.throws(() => game.sell(p, 'CP0', 4), /enough/);
    assert.deepEqual(game.sellAll(p, ['CP0', 'CP1', 'nope']), { count: 3, earned: 3 * game.sellValue(byKey.get('CP0')) });
    assert.deepEqual(p.items, { CP1: 1 });
});

test('five pogs merge into the next tier, up to God Pog', () => {
    const p = player({ items: { 'Bronze Pog0': 5 } });
    game.merge(p, 'Bronze Pog0');
    assert.deepEqual(p.items, { 'Silver Pog0': 1 });
    assert.throws(() => game.merge(p, 'Silver Pog0'), /enough/);
    assert.throws(() => game.merge(p, 'CP0'), /merged/);
    assert.equal(game.mergeTarget('Astral Pog0'), 'God Pog0');
    assert.equal(game.mergeTarget('God Pog0'), undefined);
});

test('income has combo, level and wish bonuses and only builds while playing', () => {
    const one = player({ items: { CP0: 1 } });
    const three = player({ items: { CP0: 2, CP1: 1 } });
    assert.ok(game.income(three, NOW) > 3 * game.income(one, NOW));
    three.boosts.income = NOW + 60_000;
    const boosted = game.income(three, NOW);
    assert.ok(boosted > game.income(three, NOW + 120_000));

    const away = player({ items: { CP0: 1 }, seenAt: NOW - 86_400_000 });
    game.accrue(away, NOW);
    assert.equal(away.money, game.income(away, NOW) * 65);
});

test('dragon balls become wishes, and seven buy a boost', () => {
    const p = player({ items: { 'Dragon Ball0': 1 }, wishes: 6 });
    assert.throws(() => game.useBoost(p, 'luck', NOW), /wishes/);
    game.makeWish(p, 'Dragon Ball0');
    game.useBoost(p, 'clarity', NOW);
    assert.equal(p.wishes, 0);
    const shown = p.boosts.clarity.next[3];
    assert.equal(game.openCrates(p, 3, 1, NOW)[0].key, shown);
    assert.equal(p.boosts.clarity.left, 4);
});

test('trades swap one pog each way', () => {
    const offerer = player({ items: { CP0: 1 } });
    const accepter = player({ items: { CP1: 2 } });
    game.swap(offerer, accepter, 'CP0', 'CP1');
    assert.deepEqual(offerer.items, { CP1: 1 });
    assert.deepEqual(accepter.items, { CP1: 1, CP0: 1 });
    assert.equal(byKey.get('Dragon Ball0').tradeable, false);
});

test('achievements unlock once', () => {
    const p = player({ items: { CP0: 3 }, opened: 1, bestCombo: 3 });
    const first = game.unlockAchievements(p, 20, NOW);
    assert.ok(first.includes('Full Combo!') && first.includes('First Steps'));
    assert.ok(!first.includes('Monopoly'));
    assert.deepEqual(game.unlockAchievements(p, 20, NOW), []);
});

test('completionist can be unlocked', () => {
    const main = Object.entries(categories).filter(([name]) => name !== 'Unique').flatMap(([, list]) => list);
    const p = player({ achievements: main.filter((a) => !a.meta && !a.hidden).map((a) => a.name) });
    assert.ok(game.unlockAchievements(p, 20, NOW).includes('Completionist'));
    assert.ok(all.length > 270);
});

test('shop: themes are bought with money, owned once, and can be equipped', () => {
    const p = player({ money: 30000 });
    game.buyTheme(p, 'ocean');
    assert.equal(p.theme, 'ocean');
    assert.equal(p.money, 5000);
    assert.throws(() => game.buyTheme(p, 'ocean'), /already own/);
    assert.throws(() => game.buyTheme(p, 'gold'), /Not enough/);
    assert.throws(() => game.equipTheme(p, 'gold'), /don't own/);
    game.equipTheme(p, 'default');
    assert.equal(p.theme, 'default');
});

test('shop: boosts cost money and start the boost', () => {
    const p = player({ money: 25000 });
    game.buyBoost(p, 'income', NOW);
    assert.equal(p.money, 5000);
    assert.ok(p.boosts.income > NOW);
    assert.throws(() => game.buyBoost(p, 'luck', NOW), /Not enough/);
});

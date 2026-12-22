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
    // Money prices rise by 1% of the base price with every crate opened.
    assert.equal(game.crateCost(p, 0, 1), 1010);
    p.money = 6000;
    game.buyCrates(p, 0, 1, NOW, () => 0);
    assert.equal(p.money, 6000 - 1010);
    assert.equal(game.crateCost(p, 1, 1), 5000 * 1.02);
    p.money = 5100;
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
    assert.throws(() => game.checkCrate(p, 0, 11), /1 to 10/);
    assert.throws(() => game.checkCrate(p, 0, 0), /1 to 10/);
    game.checkCrate(p, 0, 3);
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

test('dragon balls become wishes, and seven buy a permanent upgrade', () => {
    const p = player({ items: { 'Dragon Ball0': 1 }, wishes: 6 });
    assert.throws(() => game.wishUpgrade(p, 'luck'), /wishes/);
    game.makeWish(p, 'Dragon Ball0');
    game.wishUpgrade(p, 'luck');
    assert.equal(p.wishes, 0);
    assert.equal(p.wishLevels.luck, 1);
    assert.throws(() => game.wishUpgrade(p, 'nope'), /Unknown/);
    p.wishes = 100;
    for (let i = 1; i < 5; i++) game.wishUpgrade(p, 'luck');
    assert.throws(() => game.wishUpgrade(p, 'luck'), /fully upgraded/);
});

test('wishes lower crate prices, raise high drop rates and allow bigger pulls', () => {
    const base = player({ opened: 1 });
    const wished = player({ opened: 1, slots: 100, wishLevels: { cost: 5, luck: 5, bulk: 2 } });
    // Digipogs and money are both 25% cheaper at the top level.
    assert.equal(game.crateDigipogs(base, 1, 1), 100);
    assert.equal(game.crateDigipogs(wished, 1, 1), 75);
    assert.equal(game.crateCost(wished, 1, 1), Math.round(5050 * 0.75));
    // Bigger pulls: 10 + 5 per level.
    assert.throws(() => game.checkCrate(base, 0, 11), /1 to 10/);
    game.checkCrate(wished, 0, 20);
    assert.throws(() => game.checkCrate(wished, 0, 21), /1 to 20/);
    assert.equal(game.view(wished, NOW).maxPull, 20);
    assert.equal(game.view(wished, NOW).crateDigipogs[1][20], 1500);
    // Odds still add up, and Mythic and Unique rise in every crate.
    for (const crate of CRATES) {
        const odds = game.crateOdds(crate, false, 0.75);
        assert.ok(Math.abs(Object.values(odds).reduce((a, b) => a + b) - 1) < 1e-9);
        assert.ok(odds.Mythic > crate.odds.Mythic && odds.Unique > crate.odds.Unique);
        assert.ok(Object.values(odds).every((n) => n >= 0));
    }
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

test('clicking pays a small amount, is rate limited, and crits', () => {
    const p = player({ clickAt: NOW });
    const never = () => 0.99;
    const { earned, clicks } = game.click(p, 5, NOW, never);
    assert.equal(clicks, 5);
    assert.equal(earned, 5 * game.clickValue(p, NOW));
    assert.equal(p.money, earned);
    // The bucket holds 30 clicks, so a flood is cut short.
    const flood = game.click(p, 30, NOW, never);
    assert.equal(flood.clicks, 25);
    assert.equal(game.click(p, 5, NOW, never).clicks, 0);
    // It refills over time.
    assert.equal(game.click(p, 30, NOW + 1000, never).clicks, 12);
    assert.equal(game.click(player({ clickAt: NOW }), 1, NOW, () => 0).earned, 2 * game.clickValue(p, NOW));
    assert.throws(() => game.click(p, 0, NOW), /Invalid/);
    assert.throws(() => game.click(p, 31, NOW), /Invalid/);
});

test('skills need a connected skill and points, and reset for money', () => {
    const skills = require('../src/skills');
    const p = player({ level: 5 });
    assert.equal(skills.pointsLeft(p), 4);
    assert.throws(() => game.buySkill(p, 'tap1'), /connected/);
    game.buySkill(p, 'tap0');
    assert.throws(() => game.buySkill(p, 'tap0'), /already/);
    assert.equal(skills.pointsLeft(p), 3);
    assert.equal(game.clickValue(p, NOW), Math.round(1 + 5 / 4 + 2));
    assert.throws(() => game.buySkill(p, 'nope'), /Unknown/);
    assert.throws(() => game.respec(p), /Not enough money/);
    p.money = skills.RESPEC_COST;
    game.respec(p);
    assert.deepEqual(p.skills, []);
    assert.equal(p.money, 0);
});

test('every skill is reachable from the core, and the tree is big', () => {
    const { SKILLS, byId } = require('../src/skills');
    assert.ok(SKILLS.length > 90);
    for (const skill of SKILLS) {
        let at = skill;
        for (let i = 0; i < 20 && at.id !== 'core'; i++) at = byId.get(at.parents[0]);
        assert.equal(at.id, 'core', skill.id);
    }
});

test('skill bonuses apply to income, selling, slots and crates', () => {
    const p = player({ level: 1, items: { CP0: 2 }, skills: ['orbit0', 'trade0', 'hoard0'], money: 1e6 });
    const plain = player({ items: { CP0: 2 } });
    assert.ok(game.income(p, NOW) > game.income(plain, NOW));
    assert.equal(game.totalSlots(p), 12);
    assert.equal(game.sell(p, 'CP0', 1).earned, game.sellValue(byKey.get('CP0'), 0.05));
});

test('the battle pass has 80 tiers, a few free, and every cosmetic appears once', () => {
    const cosmetics = require('../src/cosmetics');
    assert.equal(cosmetics.TRACK.length, 80);
    assert.deepEqual(cosmetics.TRACK.filter((t) => t.free).map((t) => t.tier), cosmetics.FREE_TIERS);
    const seen = cosmetics.TRACK.filter((t) => t.reward.kind === 'cosmetic').map((t) => `${t.reward.slot}:${t.reward.id}`);
    assert.equal(new Set(seen).size, seen.length);
    const total = Object.values(cosmetics.CATALOG).reduce((sum, list) => sum + list.length, 0);
    assert.equal(seen.length, total);
});

test('pass xp comes from playing, and tiers need the premium pass', () => {
    const p = player({ clickAt: NOW });
    assert.equal(game.passTier(p), 1);
    game.claimTier(p, 1, NOW);
    assert.deepEqual(p.owned, ['title:newcomer']);
    assert.throws(() => game.claimTier(p, 1, NOW), /already/);
    assert.throws(() => game.claimTier(p, 4, NOW), /haven't reached/);
    game.gainPass(p, 300);
    assert.equal(game.passTier(p), 4);
    game.claimTier(p, 4, NOW);
    assert.equal(p.money, 5000);
    assert.throws(() => game.claimTier(p, 2, NOW), /premium/);
    assert.throws(() => game.claimAll(p, NOW), /Nothing to claim/);
    p.pass.premium = true;
    assert.equal(game.claimAll(p, NOW), 2);
    assert.equal(p.pass.claimed.length, 4);
    game.gainPass(p, 1e9);
    assert.equal(game.passTier(p), 80);
    game.click(p, 1, NOW);
    game.openCrates(p, 0, 1, NOW);
    assert.ok(p.pass.xp > 0);
});

test('cosmetics must be owned to wear, and can be taken off', () => {
    const p = player({ owned: ['border:gold'], themes: ['ocean'] });
    game.equip(p, 'border', 'gold');
    assert.equal(p.look.border, 'gold');
    assert.throws(() => game.equip(p, 'border', 'bronze'), /don't own/);
    assert.throws(() => game.equip(p, 'border', 'nope'), /Unknown/);
    assert.throws(() => game.equip(p, 'cape', 'gold'), /Unknown/);
    game.equip(p, 'border', null);
    assert.equal(p.look.border, undefined);
    game.equip(p, 'theme', 'ocean');
    assert.equal(p.theme, 'ocean');
    assert.throws(() => game.equip(p, 'theme', 'gold'), /don't own/);
    game.equip(p, 'theme', null);
    assert.equal(p.theme, 'default');
    assert.deepEqual(require('../src/cosmetics').publicLook({ font: 'serif', title: 'baron', banner: 'bogus' }), { font: 'serif', title: 'baron', titleText: 'Pog Baron' });
});

test('opening more crates raises the money price but never the digipog price', () => {
    const fresh = player({ opened: 1 });
    const veteran = player({ opened: 101 });
    assert.equal(game.crateCost(fresh, 1, 1), 5050);
    assert.equal(game.crateCost(veteran, 1, 1), 10050);
    // A batch is priced crate by crate: 5 crates from #101 cost the base price times 2.01 + 2.02 + ... + 2.05.
    assert.equal(game.crateCost(veteran, 0, 5), Math.round(1000 * (2.01 + 2.02 + 2.03 + 2.04 + 2.05)));
    assert.equal(game.view(veteran, NOW).crateMoney[1][1], 10050);
    assert.deepEqual(CRATES.map((c) => c.price), [20, 100, 200, 1400]);
});

test('a thief steals unlocked pogs unless the button is mashed in time', () => {
    const start = (extra) => {
        const p = player({ clickAt: NOW, items: { CP0: 2, CP1: 1, CP2: 1, CP3: 1 }, locked: ['CP3'], ...extra });
        assert.equal(game.maybeHeist(p, NOW, 1, () => 0), true);
        return p;
    };
    // He only comes for players with something to steal, and not again straight away.
    assert.equal(game.maybeHeist(player({ items: { CP0: 1 }, locked: ['CP0'] }), NOW, 1, () => 0), false);
    const p = start();
    assert.equal(game.maybeHeist(p, NOW + 1, 1, () => 0), false);
    // Mashing in time wins.
    game.click(p, 30, NOW + 1000, () => 0.99);
    assert.ok(p.heist.hits === 30);
    game.click(p, 12, NOW + 2000, () => 0.99);
    assert.equal(p.heist, null);
    assert.equal(p.heistResult.won, true);
    assert.equal(game.itemCount(p), 5);
    // Running out of time loses up to three unlocked pogs, never a locked one.
    const loser = start();
    game.settleHeist(loser, NOW + 1000, () => 0);
    assert.ok(loser.heist, 'still within the time limit');
    game.settleHeist(loser, NOW + 20000, () => 0);
    assert.equal(loser.heist, null);
    assert.equal(loser.heistResult.won, false);
    assert.equal(loser.heistResult.stolen.length, 3);
    assert.equal(game.itemCount(loser), 2);
    assert.equal(loser.items.CP3, 1);
    // Late clicks don't count.
    const late = start();
    game.click(late, 30, NOW + 9000, () => 0.99);
    assert.equal(late.heist.hits, 0);
});

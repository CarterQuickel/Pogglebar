// Game rules. Functions change the player object passed in; nothing here touches the database.
const { CRATES, MERGE_CHAIN, byKey, droppable } = require('./pogs');
const categories = require('./achievements');
const skills = require('./skills');
const cosmetics = require('./cosmetics');

const MERGE_COST = 5;
const WISH_COST = 7;
// Wishes are permanent. Each costs WISH_COST wishes and raises one upgrade a level, up to max.
const WISH_UPGRADES = {
    cost: { name: 'Wish of Thrift', max: 5, per: 0.05, text: 'Every crate costs 5% less, in digipogs and in money' },
    luck: { name: 'Wish of Fortune', max: 5, per: 0.15, text: 'Mythic and Unique drop rates are 15% higher' },
    bulk: { name: 'Wish of Plenty', max: 5, per: 5, text: 'Open 5 more crates at once' }
};
const BASE_PULL = 10;
const SLOT_PRICE = 25;
const MAX_SLOTS = 100;
const MAX_LEVEL = 101;
const BOOST_MS = 5 * 60 * 1000;
// The thief: mash the centre button HEIST_NEED times within HEIST_MS or he takes a few unlocked pogs.
const HEIST_MS = 8000;
const HEIST_GRACE_MS = 800;
const HEIST_NEED = 40;
const HEIST_COOLDOWN_MS = 4 * 60 * 1000;
const HEIST_MAX_STEAL = 3;
// Every crate you open makes the next one cost this much more of its base price, in money only. Digipog prices never change.
const CRATE_PRICE_GROWTH = 0.01;
// Clicks are rate limited on the server: a bucket that refills at CLICKS_PER_SECOND.
const CLICKS_PER_SECOND = 12;
const CLICK_BUCKET = 30;
// Income only builds up while the game is open. Background tabs sync about once a minute.
const MAX_IDLE_MS = 65 * 1000;

class GameError extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}

function check(condition, message) {
    if (!condition) throw new GameError(message);
}

const newState = () => ({
    slots: 10, xp: 0, level: 1, sold: 0, opened: 0, merges: 0, bestCombo: 0, wishes: 0,
    inspected: false, seenAt: 0, skills: [], bonusPoints: 0, pass: { xp: 0, premium: false, claimed: [] }, owned: [], look: {}, wishLevels: { cost: 0, luck: 0, bulk: 0 }, clicks: 0, clickBank: CLICK_BUCKET, clickAt: 0, heist: null, heistAt: 0, heistResult: null, boosts: {}, themes: [], theme: 'default', items: {}, locked: [], discovered: [], achievements: [],
    // Battle
    perks: [], teams: [[], [], [], []], team: 0, sr: 0, wins: 0, losses: 0
});

const quantity = (player, key) => player.items[key] || 0;
const itemCount = (player) => Object.values(player.items).reduce((sum, n) => sum + n, 0);
const owned = (player) => Object.entries(player.items)
    .filter(([key]) => byKey.has(key))
    .map(([key, n]) => [byKey.get(key), n]);

// Colour variants share a name, so they combo together.
function countByName(player) {
    const counts = {};
    for (const [pog, n] of owned(player)) counts[pog.name] = (counts[pog.name] || 0) + n;
    return counts;
}

const comboBonus = (n, extra = 0) => (n >= 3 ? Math.min(3 + extra, 1 + n * 0.05 + extra) : 1);
const levelBonus = (level) => 1 + (level / 16) ** (level / 100);
const sellValue = (pog, bonus = 0) => Math.round(pog.income * 5.921 * (1 + bonus));

function maxXp(level) {
    let max = 30;
    for (let l = 1; l < level; l++) max = Math.floor(max * 1.4);
    return max;
}

const totalSlots = (player) => player.slots + skills.skillStats(player).slots;

function baseIncome(player) {
    const counts = countByName(player);
    const stats = skills.skillStats(player);
    const total = owned(player).reduce((sum, [pog, n]) => sum + n * Math.round(pog.income * comboBonus(counts[pog.name], stats.combo)), 0);
    return Math.floor(total * levelBonus(player.level) * (1 + stats.income));
}

function income(player, now) {
    const base = baseIncome(player);
    return player.boosts.income > now ? Math.floor(base * 1.3) : base;
}

// Money for one click: a small flat amount that grows with skills and a sliver of income.
function clickValue(player, now) {
    const stats = skills.skillStats(player);
    return Math.max(1, Math.round(1 + player.level / 4 + stats.click + income(player, now) * stats.clickIncome));
}

// Pays out a batch of clicks. Only as many as the bucket allows count, so a script can't flood the server.
function click(player, count, now, random = Math.random) {
    check(Number.isInteger(count) && count > 0 && count <= CLICK_BUCKET, 'Invalid click count');
    const refill = Math.max(0, now - player.clickAt) * CLICKS_PER_SECOND / 1000;
    player.clickBank = Math.min(CLICK_BUCKET, player.clickBank + refill);
    player.clickAt = now;
    const taken = Math.min(count, Math.floor(player.clickBank));
    player.clickBank -= taken;
    const stats = skills.skillStats(player);
    const value = clickValue(player, now);
    let earned = 0;
    let crits = 0;
    for (let i = 0; i < taken; i++) {
        const crit = random() < Math.min(0.95, 0.05 + stats.crit);
        if (crit) crits++;
        earned += crit ? Math.round(value * (2 + stats.critMult)) : value;
    }
    player.money += earned;
    player.clicks += taken;
    const thief = player.heist;
    if (thief && now <= thief.until + HEIST_GRACE_MS) {
        thief.hits += taken;
        if (thief.hits >= thief.need) {
            const bonus = value * 60;
            player.money += bonus;
            player.heist = null;
            player.heistResult = { won: true, stolen: [], bonus };
        }
    }
    gainPass(player, taken * PASS_XP.click);
    return { clicks: taken, earned, crits };
}

// One entry per pog the thief could take. Locked pogs are safe.
function stealable(player) {
    return owned(player).filter(([pog]) => !player.locked.includes(pog.key)).flatMap(([pog, n]) => Array(n).fill(pog.key));
}

// Maybe sends the thief. Only called while the Play page is open, so you always get to fight back.
function maybeHeist(player, now, chance, random = Math.random) {
    if (player.heist || player.heistResult || now - player.heistAt < HEIST_COOLDOWN_MS) return false;
    if (!stealable(player).length || random() >= chance) return false;
    player.heist = { until: now + HEIST_MS, need: HEIST_NEED, hits: 0 };
    player.heistAt = now;
    return true;
}

// If time ran out, he takes up to HEIST_MAX_STEAL pogs.
function settleHeist(player, now, random = Math.random) {
    if (!player.heist || now <= player.heist.until + HEIST_GRACE_MS) return;
    const pool = stealable(player);
    const stolen = [];
    while (pool.length && stolen.length < HEIST_MAX_STEAL) {
        const key = pool.splice(Math.floor(random() * pool.length), 1)[0];
        add(player, key, -1);
        stolen.push(key);
    }
    player.heist = null;
    player.heistResult = { won: false, stolen, bonus: 0 };
}

function buySkill(player, id) {
    const problem = skills.canBuy(player, id);
    check(!problem, problem);
    player.skills.push(id);
}

function respec(player) {
    check(player.skills.length, 'You have no skills to reset');
    check(player.money >= skills.RESPEC_COST, 'Not enough money');
    player.money -= skills.RESPEC_COST;
    player.skills = [];
}

function accrue(player, now) {
    const from = Math.max(player.seenAt, now - MAX_IDLE_MS);
    const boosted = Math.max(0, Math.min(player.boosts.income || 0, now) - from);
    player.money += baseIncome(player) * (now - from + boosted * 0.3) / 1000;
    player.seenAt = now;
}

function add(player, key, n = 1) {
    const total = quantity(player, key) + n;
    if (total > 0) player.items[key] = total;
    else delete player.items[key];
    if (n <= 0) return;
    if (!player.discovered.includes(key)) player.discovered.push(key);
    player.bestCombo = Math.max(player.bestCombo, countByName(player)[byKey.get(key).name]);
}

function requireUnlocked(player, key, amount = 1) {
    check(byKey.has(key) && quantity(player, key) >= amount, 'You don\'t have enough of that pog');
    check(!player.locked.includes(key), 'That pog is locked');
}

function gainXp(player, amount) {
    player.xp += Math.floor(amount);
    let needed = maxXp(player.level);
    while (player.xp >= needed && player.level < MAX_LEVEL) {
        player.xp -= needed;
        needed = maxXp(++player.level);
    }
    player.xp = Math.min(player.xp, needed);
}

const luckBonus = (player) => player.wishLevels.luck * WISH_UPGRADES.luck.per;
const maxPull = (player) => BASE_PULL + player.wishLevels.bulk * WISH_UPGRADES.bulk.per;
const pullOptions = (player) => [...new Set([1, 5, BASE_PULL, maxPull(player)])];

// The luck boost raises Mythic and Unique odds by half, and the Wish of Fortune by more. The extra comes
// out of the worst rarities, and never more than they have.
function crateOdds(crate, lucky, bonus = 0) {
    const factor = (lucky ? 1.5 : 1) * (1 + bonus);
    if (factor === 1) return crate.odds;
    const odds = { ...crate.odds };
    const top = odds.Mythic + odds.Unique;
    let extra = Math.min(top * (factor - 1), odds.Trash + odds.Common + odds.Uncommon);
    const scale = 1 + extra / top;
    odds.Mythic *= scale;
    odds.Unique *= scale;
    for (const rarity of ['Trash', 'Common', 'Uncommon']) {
        const taken = Math.min(odds[rarity], extra);
        odds[rarity] -= taken;
        extra -= taken;
    }
    return odds;
}

function roll(crate, lucky, random = Math.random, bonus = 0) {
    let remaining = random();
    let rarity;
    for (const [name, chance] of Object.entries(crateOdds(crate, lucky, bonus))) {
        rarity = name;
        remaining -= chance;
        if (remaining < 0) break;
    }
    const pool = droppable[rarity];
    return pool[Math.floor(random() * pool.length)];
}

function checkCrate(player, index, count) {
    check(CRATES[index], 'Unknown crate');
    check(Number.isInteger(count) && count >= 1 && count <= maxPull(player), `You can open 1 to ${maxPull(player)} crates at once`);
    check(itemCount(player) + count <= totalSlots(player), 'Not enough inventory space');
}

function openCrates(player, index, count, now, random = Math.random) {
    const crate = CRATES[index];
    const lucky = player.boosts.luck > now;
    const bonus = luckBonus(player);
    return Array.from({ length: count }, () => {
        const { clarity } = player.boosts;
        let pog;
        // The clarity boost shows the next pog of each crate before you buy it.
        if (clarity?.until > now) {
            pog = byKey.get(clarity.next[index]);
            clarity.next[index] = roll(crate, lucky, random, bonus).key;
            if (--clarity.left === 0) delete player.boosts.clarity;
        }
        pog ??= roll(crate, lucky, random, bonus);
        add(player, pog.key);
        player.opened++;
        gainPass(player, PASS_XP.crate);
        gainXp(player, pog.income * player.level * (1 + skills.skillStats(player).xp));
        return pog;
    });
}

// A player's very first Trash Crate is free.
const hasFreeCrate = (player) => player.opened === 0;

// Skills and the Wish of Thrift both lower crate prices, together by at most 60%.
const crateDiscount = (player) => Math.min(0.6, skills.skillStats(player).discount + player.wishLevels.cost * WISH_UPGRADES.cost.per);

// What a pull costs in digipogs.
const crateDigipogs = (player, index, count) => (CRATES[index] ? Math.max(1, Math.round(CRATES[index].price * count * (1 - crateDiscount(player)))) : 0);

// The money price of opening several crates in a row. Each one costs more than the last, and the free first crate costs nothing.
function crateCost(player, index, count) {
    let total = 0;
    for (let i = index === 0 && hasFreeCrate(player) ? 1 : 0; i < count; i++) {
        total += CRATES[index].money * (1 + (player.opened + i) * CRATE_PRICE_GROWTH);
    }
    return Math.round(total * (1 - crateDiscount(player)));
}

function buyCrates(player, index, count, now, random = Math.random) {
    checkCrate(player, index, count);
    const cost = crateCost(player, index, count);
    check(player.money >= cost, 'Not enough money');
    player.money -= cost;
    return openCrates(player, index, count, now, random);
}

function sell(player, key, amount) {
    check(Number.isInteger(amount) && amount > 0, 'Invalid amount');
    requireUnlocked(player, key, amount);
    const earned = sellValue(byKey.get(key), skills.skillStats(player).sell) * amount;
    add(player, key, -amount);
    player.money += earned;
    player.sold += amount;
    return { count: amount, earned };
}

function sellAll(player, keys) {
    check(Array.isArray(keys), 'Nothing selected');
    const result = { count: 0, earned: 0 };
    for (const key of new Set(keys)) {
        if (!byKey.has(key) || !quantity(player, key) || player.locked.includes(key)) continue;
        const sale = sell(player, key, quantity(player, key));
        result.count += sale.count;
        result.earned += sale.earned;
    }
    return result;
}

function toggleLock(player, key) {
    check(quantity(player, key), 'You don\'t own that pog');
    const index = player.locked.indexOf(key);
    if (index === -1) player.locked.push(key);
    else player.locked.splice(index, 1);
}

const mergeTarget = (key) => (MERGE_CHAIN.includes(key) ? MERGE_CHAIN[MERGE_CHAIN.indexOf(key) + 1] : undefined);

function merge(player, key) {
    const target = mergeTarget(key);
    check(target, 'That pog can\'t be merged');
    requireUnlocked(player, key, MERGE_COST);
    add(player, key, -MERGE_COST);
    add(player, target);
    player.merges++;
    gainPass(player, PASS_XP.merge);
    player.sold += MERGE_COST;
}

function makeWish(player, key) {
    requireUnlocked(player, key);
    check(byKey.get(key).name === 'Dragon Ball', 'Only a Dragon Ball grants wishes');
    add(player, key, -1);
    player.wishes++;
}

function startBoost(player, type, now) {
    const duration = BOOST_MS * (1 + skills.skillStats(player).boostTime);
    if (type !== 'clarity') {
        player.boosts[type] = now + duration;
        return;
    }
    const lucky = player.boosts.luck > now;
    player.boosts.clarity = { until: now + duration, left: 5, next: CRATES.map((crate) => roll(crate, lucky, Math.random, luckBonus(player)).key) };
}

function wishUpgrade(player, type) {
    const upgrade = WISH_UPGRADES[type];
    check(upgrade, 'Unknown wish');
    check(player.wishLevels[type] < upgrade.max, 'That wish is fully upgraded');
    check(player.wishes >= WISH_COST, `You need ${WISH_COST} wishes`);
    player.wishes -= WISH_COST;
    player.wishLevels[type]++;
}

// Battle pass. XP comes from playing; each tier holds one reward. Free tiers need no premium pass.
const PASS_XP = { crate: 20, click: 0.5, merge: 20, achievement: 100, win: 100, loss: 40, draw: 40 };
const MAX_PASS_XP = (cosmetics.PASS_TIERS - 1) * cosmetics.XP_PER_TIER;

const passTier = (player) => Math.min(cosmetics.PASS_TIERS, 1 + Math.floor(player.pass.xp / cosmetics.XP_PER_TIER));

function gainPass(player, amount) {
    player.pass.xp = Math.min(MAX_PASS_XP, player.pass.xp + amount);
}

const ownsCosmetic = (player, slot, id) => (slot === 'theme'
    ? id === cosmetics.DEFAULT_THEME.id || player.themes.includes(id)
    : player.owned.includes(`${slot}:${id}`));

function grant(player, reward, now) {
    if (reward.kind === 'money') player.money += reward.amount;
    else if (reward.kind === 'points') player.bonusPoints += reward.amount;
    else if (reward.kind === 'boost') startBoost(player, reward.type, now);
    else if (!ownsCosmetic(player, reward.slot, reward.id)) {
        if (reward.slot === 'theme') player.themes.push(reward.id);
        else player.owned.push(`${reward.slot}:${reward.id}`);
    }
}

function canClaim(player, tier) {
    const entry = cosmetics.TRACK[tier - 1];
    return Boolean(entry) && tier <= passTier(player) && !player.pass.claimed.includes(tier) && (entry.free || player.pass.premium);
}

function claimTier(player, tier, now) {
    check(Number.isInteger(tier) && cosmetics.TRACK[tier - 1], 'Unknown tier');
    check(!player.pass.claimed.includes(tier), 'You already claimed that reward');
    check(tier <= passTier(player), 'You haven\'t reached that tier yet');
    check(cosmetics.TRACK[tier - 1].free || player.pass.premium, 'That reward needs the premium pass');
    grant(player, cosmetics.TRACK[tier - 1].reward, now);
    player.pass.claimed.push(tier);
}

function claimAll(player, now) {
    const tiers = cosmetics.TRACK.map((entry) => entry.tier).filter((tier) => canClaim(player, tier));
    check(tiers.length, 'Nothing to claim');
    for (const tier of tiers) claimTier(player, tier, now);
    return tiers.length;
}

// Wear something you own, or pass null to take it off.
function equip(player, slot, id) {
    check(cosmetics.SLOTS[slot], 'Unknown cosmetic type');
    if (id === null || id === undefined) {
        if (slot === 'theme') player.theme = cosmetics.DEFAULT_THEME.id;
        else delete player.look[slot];
        return;
    }
    check(cosmetics.find(slot, id), 'Unknown cosmetic');
    check(ownsCosmetic(player, slot, id), 'You don\'t own that');
    if (slot === 'theme') player.theme = id;
    else player.look[slot] = id;
}

function checkSlots(player, amount) {
    check(Number.isInteger(amount) && amount > 0, 'Invalid amount');
    check(player.slots + amount <= MAX_SLOTS, `You can have at most ${MAX_SLOTS} slots`);
}

// One-for-one swap: the offerer hands over `give` and receives `want`.
function swap(offerer, accepter, give, want) {
    check(quantity(offerer, give) && !offerer.locked.includes(give), 'They no longer have that pog to trade');
    requireUnlocked(accepter, want);
    add(offerer, give, -1);
    add(accepter, want, -1);
    add(offerer, want);
    add(accepter, give);
}

const allAchievements = Object.values(categories).flat();
// "Completionist" and friends don't require the Unique category.
const required = Object.entries(categories)
    .filter(([name]) => name !== 'Unique')
    .flatMap(([, list]) => list)
    .filter((a) => !a.meta);

// Returns the names unlocked just now.
function unlockAchievements(player, rank, now) {
    const matching = (text) => owned(player).filter(([pog]) => pog.name.toLowerCase().includes(text));
    const stats = {
        ...player,
        rank,
        income: income(player, now),
        total: itemCount(player),
        count: (text) => matching(text).reduce((sum, [, n]) => sum + n, 0),
        variants: (text) => matching(text).length,
        earnedAll: (filter) => required.filter(filter).every((a) => player.achievements.includes(a.name))
    };
    const unlocked = allAchievements
        .filter((a) => !player.achievements.includes(a.name) && a.test(stats))
        .map((a) => a.name);
    player.achievements.push(...unlocked);
    gainPass(player, unlocked.length * PASS_XP.achievement);
    return unlocked;
}

// What the browser needs to draw the game.
function view(player, now) {
    const { clarity } = player.boosts;
    const stats = skills.skillStats(player);
    const combos = Object.entries(countByName(player)).filter(([, n]) => n >= 3).map(([name, n]) => [name, comboBonus(n, stats.combo)]);
    return {
        money: player.money,
        income: income(player, now),
        level: player.level,
        xp: player.xp,
        maxXp: maxXp(player.level),
        slots: totalSlots(player),
        baseSlots: player.slots,
        used: itemCount(player),
        wishes: player.wishes,
        themes: player.themes,
        theme: player.theme,
        me: { id: player.id, name: player.name },
        look: player.look,
        owned: player.owned,
        pass: {
            xp: player.pass.xp, tier: passTier(player), premium: player.pass.premium, claimed: player.pass.claimed,
            claimable: cosmetics.TRACK.filter((entry) => canClaim(player, entry.tier)).map((entry) => entry.tier)
        },
        freeCrate: hasFreeCrate(player),
        click: clickValue(player, now),
        heist: player.heist ? { msLeft: Math.max(0, player.heist.until - now), need: player.heist.need, hits: player.heist.hits } : null,
        heistResult: player.heistResult,
        clicks: player.clicks,
        sellBonus: stats.sell,
        crateDiscount: crateDiscount(player),
        crateMoney: CRATES.map((crate, index) => Object.fromEntries(pullOptions(player).map((count) => [count, crateCost(player, index, count)]))),
        crateDigipogs: CRATES.map((crate, index) => Object.fromEntries(pullOptions(player).map((count) => [count, crateDigipogs(player, index, count)]))),
        maxPull: maxPull(player),
        wishLevels: player.wishLevels,
        skills: player.skills,
        points: skills.pointsLeft(player),
        pointsEarned: skills.pointsEarned(player),
        respecCost: skills.RESPEC_COST,
        crit: Math.min(0.95, 0.05 + stats.crit),
        critMult: 2 + stats.critMult,
        items: player.items,
        combos: Object.fromEntries(combos),
        locked: player.locked,
        discovered: player.discovered,
        boosts: {
            income: Math.max(0, (player.boosts.income || 0) - now),
            luck: Math.max(0, (player.boosts.luck || 0) - now),
            clarity: clarity?.until > now
                ? { left: clarity.left, next: clarity.next.map((key) => byKey.get(key).rarity) }
                : null
        }
    };
}

module.exports = {
    GameError, check, newState, itemCount, quantity, maxXp, sellValue, income, accrue, add,
    crateOdds, roll, checkCrate, openCrates, buyCrates, sell, sellAll, toggleLock, mergeTarget, merge,
    click, clickValue, crateCost, maybeHeist, settleHeist, HEIST_NEED, buySkill, gainPass, PASS_XP, passTier, claimTier, claimAll, equip, canClaim, respec, totalSlots, makeWish, wishUpgrade, crateDigipogs, WISH_UPGRADES, checkSlots, swap, unlockAchievements, view,
    MERGE_COST, WISH_COST, SLOT_PRICE, MAX_SLOTS
};

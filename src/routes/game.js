const express = require('express');
const db = require('../db');
const formbar = require('../formbar');
const game = require('../game');
const skills = require('../skills');
const cosmetics = require('../cosmetics');
const { all, CRATES } = require('../pogs');
const { adminIds, heistChance } = require('../config');

const router = express.Router();
const AVATAR_PATTERN = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i;

// Load, pay out idle income, apply the action, unlock achievements, save.
function play(req, action = () => {}, { heist = false } = {}) {
    const now = Date.now();
    const player = db.get(req.session.playerId);
    game.accrue(player, now);
    game.settleHeist(player, now);
    if (heist) game.maybeHeist(player, now, heistChance);
    const result = action(player, now);
    const unlocked = game.unlockAchievements(player, db.rank(player.money), now);
    db.save(player);
    return { ...result, unlocked, state: game.view(player, now) };
}

const paying = new Set();

// Check first, charge, then apply to a fresh copy: other requests run while Formbar answers.
async function purchase(req, { price, reason, validate, apply }) {
    const { playerId, formbarId, token } = req.session;
    game.check(!paying.has(playerId), 'A purchase is already in progress');
    paying.add(playerId);
    try {
        validate(db.get(playerId));
        if (!adminIds.includes(formbarId)) {
            await formbar.charge({ token, from: formbarId, amount: price, pin: req.body.pin, reason: `Pogglebar - ${reason}` });
        }
        return play(req, apply);
    } finally {
        paying.delete(playerId);
    }
}

router.get('/api/pogs', (req, res) => res.json({
    pogs: all.map((pog) => ({ ...pog, sell: game.sellValue(pog), mergesInto: game.mergeTarget(pog.key) })),
    crates: CRATES,
    rules: { mergeCost: game.MERGE_COST, wishCost: game.WISH_COST, wishUpgrades: game.WISH_UPGRADES, slotPrice: game.SLOT_PRICE, maxSlots: game.MAX_SLOTS }
}));

router.get('/api/skills', (req, res) => res.json({
    skills: skills.SKILLS, branches: skills.BRANCHES.map(({ id, name, color, angle }) => ({ id, name, color, angle }))
}));

router.get('/api/pass', (req, res) => res.json({
    tiers: cosmetics.TRACK, catalog: cosmetics.CATALOG, themes: cosmetics.THEMES, slots: cosmetics.SLOTS,
    price: cosmetics.PASS_PRICE, xpPerTier: cosmetics.XP_PER_TIER, boosts: cosmetics.BOOST_NAMES
}));

// Only the Play page asks with ?home=1, so a thief never turns up where you can't fight him.
router.get('/api/state', (req, res) => res.json(play(req, undefined, { heist: req.query.home === '1' })));

router.post('/api/crates/:index', async (req, res) => {
    const index = Number(req.params.index);
    const count = Number(req.body.count);
    if (req.body.pay === 'money') {
        return res.json(play(req, (player, now) => ({ pogs: game.buyCrates(player, index, count, now).map((pog) => pog.key) })));
    }
    res.json(await purchase(req, {
        price: game.crateDigipogs(db.get(req.session.playerId), index, count),
        reason: `${CRATES[index]?.name} x${count}`,
        validate: (player) => game.checkCrate(player, index, count),
        apply: (player, now) => ({ pogs: game.openCrates(player, index, count, now).map((pog) => pog.key) })
    }));
});

router.post('/api/pass/premium', async (req, res) => {
    res.json(await purchase(req, {
        price: cosmetics.PASS_PRICE,
        reason: 'Premium Battle Pass',
        validate: (player) => game.check(!player.pass.premium, 'You already have the premium pass'),
        apply: (player) => { player.pass.premium = true; }
    }));
});

router.post('/api/slots', async (req, res) => {
    const amount = Number(req.body.amount);
    res.json(await purchase(req, {
        price: game.SLOT_PRICE * amount,
        reason: `Slots x${amount}`,
        validate: (player) => game.checkSlots(player, amount),
        apply: (player) => { player.slots += amount; }
    }));
});

const actions = {
    sell: (player, { key, amount }) => game.sell(player, key, amount),
    'sell-all': (player, { keys }) => game.sellAll(player, keys),
    lock: (player, { key }) => game.toggleLock(player, key),
    merge: (player, { key }) => game.merge(player, key),
    wish: (player, { key }) => game.makeWish(player, key),
    'wish/upgrade': (player, { type }) => game.wishUpgrade(player, type),
    'pass/claim': (player, { tier }, now) => game.claimTier(player, Number(tier), now),
    'pass/claim-all': (player, body, now) => ({ claimed: game.claimAll(player, now) }),
    'pass/equip': (player, { slot, id }) => game.equip(player, slot, id),
    click: (player, { count }, now) => game.click(player, Number(count), now),
    'skills/buy': (player, { id }) => game.buySkill(player, id),
    'skills/reset': (player) => game.respec(player),
    'heist/dismiss': (player) => { player.heistResult = null; },
    inspect: (player) => { player.inspected = true; }
};

for (const [name, action] of Object.entries(actions)) {
    router.post(`/api/${name}`, (req, res) => res.json(play(req, (player, now) => action(player, req.body, now))));
}

router.post('/api/avatar', (req, res) => {
    const { image } = req.body;
    game.check(typeof image === 'string' && image.length < 100000 && AVATAR_PATTERN.test(image), 'That picture can\'t be used');
    db.setAvatar(req.session.playerId, image);
    res.json({});
});

router.get('/avatar/:id', (req, res) => {
    const match = db.avatar(Number(req.params.id))?.match(/^data:(image\/(?:png|jpeg|gif|webp));base64,(.*)$/s);
    if (!match) return res.redirect('/static/img/avatar.webp');
    res.set({ 'Cache-Control': 'private, max-age=60', 'X-Content-Type-Options': 'nosniff' })
        .type(match[1])
        .send(Buffer.from(match[2], 'base64'));
});

module.exports = router;

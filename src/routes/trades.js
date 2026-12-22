const express = require('express');
const db = require('../db');
const game = require('../game');
const { byKey } = require('../pogs');
const { publicLook } = require('../cosmetics');

const router = express.Router();

function trader(req) {
    const player = db.get(req.session.playerId);
    game.check(!player.banned, 'You are banned from trading');
    return player;
}

router.get('/api/trades', (req, res) => {
    const me = db.get(req.session.playerId);
    res.json({
        items: me.items,
        locked: me.locked,
        banned: me.banned,
        trades: db.trades().map((t) => ({
            id: t.id, playerId: t.player_id, name: t.name, look: publicLook(JSON.parse(t.state).look), give: t.give, want: t.want,
            message: t.message, createdAt: t.created_at, mine: t.player_id === me.id
        }))
    });
});

router.post('/api/trades', (req, res) => {
    const me = trader(req);
    const { give, want } = req.body;
    game.check(byKey.get(give)?.tradeable && byKey.get(want)?.tradeable, 'Pick two tradeable pogs');
    game.check(give !== want, 'You can\'t trade a pog for itself');
    game.check(game.quantity(me, give) && !me.locked.includes(give), 'You don\'t have that pog unlocked');
    db.addTrade(me.id, give, want, String(req.body.message ?? '').slice(0, 200));
    res.json({});
});

router.post('/api/trades/:id/accept', (req, res) => {
    res.json(db.transaction(() => {
        const me = trader(req);
        const trade = db.trade(Number(req.params.id));
        game.check(trade, 'That offer is gone');
        game.check(trade.player_id !== me.id, 'That\'s your own offer');
        const them = db.get(trade.player_id);
        game.swap(them, me, trade.give, trade.want);
        const unlocked = game.unlockAchievements(me, db.rank(me.money), Date.now());
        db.save(them);
        db.save(me);
        db.deleteTrade(trade.id);
        return { unlocked };
    }));
});

router.delete('/api/trades/:id', (req, res) => {
    const trade = db.trade(Number(req.params.id));
    game.check(trade?.player_id === req.session.playerId, 'You can only cancel your own offers');
    db.deleteTrade(trade.id);
    res.json({});
});

module.exports = router;

// Matchmaking, turns and teams. Battles live in memory, so a restart ends the ones in progress.
const express = require('express');
const db = require('../db');
const game = require('../game');
const team = require('../team');
const engine = require('../battle');
const { PERKS, BASE_SLOTS } = require('../perks');
const { droppable } = require('../pogs');
const { publicLook } = require('../cosmetics');

const TURN_MS = 30 * 1000;
const BOT_MS = 900;
// Missing this many turns in a row loses the battle.
const MAX_TIMEOUTS = 3;
// Someone waiting for a match who stops asking has left.
const QUEUE_MS = 5 * 1000;
const STALE_MS = 10 * 60 * 1000;
const BOT = 0;

const router = express.Router();
const matches = new Map(); // player id -> match
let waiting = null;

const botPool = [...droppable.Common, ...droppable.Uncommon].filter((pog) => pog.role !== 'None');
const botTeam = (size) => botPool
    .toSorted(() => Math.random() - 0.5)
    .slice(0, size)
    .map((pog) => ({ pog, perks: [] }));

function restartClock(match, now) {
    match.deadline = now + TURN_MS;
    match.botAt = now + BOT_MS;
}

function start(sides, practice, now) {
    for (const [id, match] of matches) {
        if (now - match.seen > STALE_MS) matches.delete(id);
    }
    const match = {
        battle: engine.createBattle(sides), ids: sides.map((s) => s.id),
        practice, timeouts: [0, 0], settled: false, seen: now
    };
    restartClock(match, now);
    for (const id of match.ids) if (id !== BOT) matches.set(id, match);
}

// Records the result once. Practice battles don't count.
function settle(match) {
    const { winner } = match.battle;
    if (winner === null || match.settled) return;
    match.settled = true;
    if (match.practice) return;
    match.ids.forEach((id, side) => {
        const player = db.get(id);
        team.record(player, winner === 'draw' ? 'draw' : winner === side ? 'win' : 'loss');
        db.save(player);
    });
}

// Moves for the bot, and for players who have run out of time. Runs whenever someone checks in.
function tick(match, now) {
    const { battle } = match;
    if (battle.winner !== null) return;
    const side = engine.activeSide(battle);
    if (match.ids[side] === BOT) {
        if (now < match.botAt) return;
        engine.autoMove(battle, true);
    } else {
        if (now < match.deadline) return;
        if (++match.timeouts[side] >= MAX_TIMEOUTS) engine.forfeit(battle, side);
        else engine.autoMove(battle, false);
    }
    restartClock(match, now);
    settle(match);
}

function status(id, now = Date.now()) {
    const match = matches.get(id);
    if (match) {
        match.seen = now;
        tick(match, now);
        return {
            status: 'battle',
            practice: match.practice,
            seconds: Math.max(0, Math.ceil((match.deadline - now) / 1000)),
            ...engine.view(match.battle, match.ids.indexOf(id))
        };
    }
    if (waiting?.id !== id) return { status: 'idle' };
    waiting.seen = now;
    return { status: 'waiting' };
}

// Clears anything finished and returns the player as one side of a new battle.
function enter(req, res) {
    const id = req.session.playerId;
    const match = matches.get(id);
    game.check(!match || match.battle.winner !== null, 'You\'re already in a battle');
    const roster = team.fighters(res.locals.me);
    game.check(roster.length, 'Add at least one pog to your team first');
    matches.delete(id);
    if (waiting?.id === id) waiting = null;
    return { id, name: res.locals.me.name, look: publicLook(res.locals.me.look), team: roster };
}

function current(req) {
    const id = req.session.playerId;
    const match = matches.get(id);
    game.check(match, 'You\'re not in a battle');
    return { id, match, side: match.ids.indexOf(id) };
}

router.get('/api/battle', (req, res) => res.json(status(req.session.playerId)));

router.post('/api/battle/queue', (req, res) => {
    game.check(!res.locals.me.banned, 'You can\'t battle other players');
    const me = enter(req, res);
    const now = Date.now();
    if (waiting && now - waiting.seen < QUEUE_MS) {
        start([waiting, me], false, now);
        waiting = null;
    } else {
        waiting = { ...me, seen: now };
    }
    res.json(status(me.id, now));
});

router.delete('/api/battle/queue', (req, res) => {
    if (waiting?.id === req.session.playerId) waiting = null;
    res.json(status(req.session.playerId));
});

router.post('/api/battle/practice', (req, res) => {
    const me = enter(req, res);
    start([me, { id: BOT, name: 'Bot', team: botTeam(me.team.length) }], true, Date.now());
    res.json(status(me.id));
});

router.post('/api/battle/act', (req, res) => {
    const { id, match, side } = current(req);
    engine.act(match.battle, side, req.body.kind, req.body.target);
    match.timeouts[side] = 0;
    restartClock(match, Date.now());
    settle(match);
    res.json(status(id));
});

router.post('/api/battle/forfeit', (req, res) => {
    const { id, match, side } = current(req);
    engine.forfeit(match.battle, side);
    settle(match);
    res.json(status(id));
});

router.post('/api/battle/leave', (req, res) => {
    const { id, match } = current(req);
    game.check(match.battle.winner !== null, 'The battle isn\'t over');
    matches.delete(id);
    res.json(status(id));
});

/* ---------- Teams and perks ---------- */

const roster = (player) => ({
    teams: player.teams, selected: player.team, items: player.items,
    perks: player.perks, claimable: team.claimable(player),
    sr: player.sr, rank: team.rankName(player.sr), wins: player.wins, losses: player.losses
});

router.get('/api/team', (req, res) => res.json({
    ...roster(res.locals.me),
    allPerks: PERKS, baseSlots: BASE_SLOTS, teamSize: team.TEAM_SIZE
}));

router.post('/api/team', (req, res) => {
    const player = res.locals.me;
    team.saveTeam(player, req.body.index, req.body.team);
    db.save(player);
    res.json(roster(player));
});

router.post('/api/perks/claim', (req, res) => {
    const player = res.locals.me;
    const granted = team.claimPerks(player);
    db.save(player);
    res.json({ granted, ...roster(player) });
});

module.exports = router;

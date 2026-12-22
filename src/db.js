const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { dbFile, legacyDbFile } = require('./config');
const importLegacy = require('./import-legacy');
const { newState } = require('./game');

const STARTING_MONEY = 300;

fs.mkdirSync(path.dirname(dbFile), { recursive: true });
const db = new Database(dbFile);
db.pragma('journal_mode = WAL');
db.exec(`
    CREATE TABLE IF NOT EXISTS players (
        id INTEGER PRIMARY KEY,
        formbar_id INTEGER UNIQUE,
        name TEXT NOT NULL,
        money REAL NOT NULL,
        avatar TEXT,
        banned INTEGER NOT NULL DEFAULT 0,
        state TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS players_money ON players (money DESC);
    CREATE TABLE IF NOT EXISTS trades (
        id INTEGER PRIMARY KEY,
        player_id INTEGER NOT NULL REFERENCES players (id),
        give TEXT NOT NULL,
        want TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at INTEGER NOT NULL
    );
`);

importLegacy(db, legacyDbFile);

const sql = {
    get: db.prepare('SELECT id, name, money, banned, state FROM players WHERE id = ?'),
    save: db.prepare('UPDATE players SET money = ?, state = ? WHERE id = ?'),
    byFormbarId: db.prepare('SELECT id FROM players WHERE formbar_id = ?'),
    unclaimed: db.prepare('SELECT id FROM players WHERE formbar_id IS NULL AND name = ?'),
    claim: db.prepare('UPDATE players SET formbar_id = ?, name = ? WHERE id = ?'),
    insert: db.prepare('INSERT INTO players (formbar_id, name, money, state) VALUES (?, ?, ?, ?)'),
    avatar: db.prepare('SELECT avatar FROM players WHERE id = ?'),
    setAvatar: db.prepare('UPDATE players SET avatar = ? WHERE id = ?'),
    rank: db.prepare('SELECT COUNT(*) + 1 AS rank FROM players WHERE money > ?'),
    top: db.prepare('SELECT id, name, money, state FROM players ORDER BY money DESC LIMIT 50'),
    trades: db.prepare(`SELECT trades.*, players.name, players.state FROM trades
        JOIN players ON players.id = player_id ORDER BY trades.id DESC LIMIT 50`),
    trade: db.prepare('SELECT * FROM trades WHERE id = ?'),
    addTrade: db.prepare('INSERT INTO trades (player_id, give, want, message, created_at) VALUES (?, ?, ?, ?, ?)'),
    deleteTrade: db.prepare('DELETE FROM trades WHERE id = ?')
};

// Saves made before a field existed get its default.
const toPlayer = ({ state, banned, ...row }) => ({ ...newState(), ...JSON.parse(state), ...row, banned: Boolean(banned) });

module.exports = {
    get: (id) => {
        const row = sql.get.get(id);
        return row && toPlayer(row);
    },
    save: ({ id, name, money, banned, ...state }) => sql.save.run(money, JSON.stringify(state), id),

    // Finds this Formbar user's save. A save imported from v1 is claimed by display name.
    login(formbarId, name, newState) {
        const found = sql.byFormbarId.get(formbarId) ?? sql.unclaimed.get(name);
        if (!found) return Number(sql.insert.run(formbarId, name, STARTING_MONEY, JSON.stringify(newState)).lastInsertRowid);
        sql.claim.run(formbarId, name, found.id);
        return found.id;
    },

    avatar: (id) => sql.avatar.get(id)?.avatar,
    setAvatar: (id, avatar) => sql.setAvatar.run(avatar, id),
    rank: (money) => sql.rank.get(money).rank,
    top: () => sql.top.all().map(toPlayer),

    trades: () => sql.trades.all(),
    trade: (id) => sql.trade.get(id),
    addTrade: (playerId, give, want, message) => sql.addTrade.run(playerId, give, want, message, Date.now()),
    deleteTrade: (id) => sql.deleteTrade.run(id),

    transaction: (fn) => db.transaction(fn)()
};

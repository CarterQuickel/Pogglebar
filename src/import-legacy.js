// One-time copy of v1 saves into the new database. The old database is only read.
const fs = require('fs');
const Database = require('better-sqlite3');
const { all, byKey } = require('./pogs');
const { newState } = require('./game');
const { PERKS } = require('./perks');

// Every JSON column we read holds a list. Anything else counts as empty.
function list(text) {
    try {
        const value = JSON.parse(text);
        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
}

// v1 saved pogs in several shapes, so match from most to least specific.
function findPog(item) {
    const exact = byKey.get(item?.code2);
    if (exact && (!item.name || exact.name === item.name)) return exact;
    return all.find((p) => p.name === item?.name && p.color === item.pogcol)
        ?? all.find((p) => p.name === item?.name)
        ?? all.find((p) => p.id === Number(item?.pogid));
}

function oldInventory(old, row, tables) {
    const saved = list(row.inventory);
    if (saved.length || !tables.has('inventory')) return saved;
    return old.prepare('SELECT pog_uid, quantity FROM inventory WHERE user_uid = ?').all(row.uid)
        .flatMap((r) => Array(r.quantity || 1).fill({ pogid: r.pog_uid }));
}

// v1 kept up to four named loadouts of { id, name } in their own table.
function oldTeams(old, row, tables, state) {
    if (!tables.has('team')) return;
    const saved = old.prepare('SELECT * FROM team WHERE displayname = ?').get(row.displayname);
    if (!saved) return;
    state.teams = [1, 2, 3, 4].map((n) => {
        const keys = list(saved[`loadout_${n}`]).map((item) => item && all.find((p) => p.id === Number(item.id))?.key);
        return [...new Set(keys)].filter((key) => state.items[key]).slice(0, 4).map((key) => ({ key, perks: [] }));
    });
    state.team = [0, 1, 2, 3].includes(Number(saved.selected_team)) ? Number(saved.selected_team) : 0;
}

function convert(old, row, tables) {
    const state = newState();
    Object.assign(state, {
        slots: Math.min(100, Math.max(10, row.Isize || 10)),
        xp: row.xp || 0,
        level: row.level || 1,
        sold: row.totalSold || 0,
        opened: row.cratesOpened || 0,
        merges: row.mergeCount || 0,
        bestCombo: row.highestCombo || 0,
        wishes: row.wish || 0,
        achievements: list(row.achievements).flat().filter((a) => a?.status).map((a) => a.name)
    });
    for (const item of oldInventory(old, row, tables)) {
        const pog = findPog(item);
        if (!pog) continue;
        state.items[pog.key] = (state.items[pog.key] || 0) + 1;
        if (item.locked && !state.locked.includes(pog.key)) state.locked.push(pog.key);
    }
    const seen = list(row.pogamount).map(findPog).filter(Boolean).map((p) => p.key);
    state.discovered = [...new Set([...seen, ...Object.keys(state.items)])];
    const owned = list(row.perks).map((p) => p?.name ?? p);
    state.perks = PERKS.map((p) => p.name).filter((name) => owned.includes(name));
    oldTeams(old, row, tables, state);
    return state;
}

module.exports = function importLegacy(db, file) {
    if (!fs.existsSync(file) || db.prepare('SELECT 1 FROM players LIMIT 1').get()) return;

    const old = new Database(file, { fileMustExist: true });
    try {
        const tables = new Set(old.prepare('SELECT name FROM sqlite_master WHERE type = \'table\'').pluck().all());
        if (!tables.has('userSettings')) return;

        const banned = tables.has('userBan')
            ? list(old.prepare('SELECT bannedList FROM userBan').pluck().get())
            : [];
        const isBanned = (row) => banned.some((b) => (b.fid && Number(b.fid) === row.fid) || (b.name && b.name === row.displayname));

        const insert = db.prepare('INSERT INTO players (name, money, avatar, banned, state) VALUES (?, ?, ?, ?, ?)');
        const rows = old.prepare('SELECT * FROM userSettings WHERE displayname IS NOT NULL').all();
        db.transaction(() => {
            for (const row of rows) {
                const avatar = row.pfp?.startsWith('data:image/') ? row.pfp : null;
                insert.run(row.displayname, row.score || 0, avatar, isBanned(row) ? 1 : 0, JSON.stringify(convert(old, row, tables)));
            }
        })();
        console.log(`Imported ${rows.length} saves from ${file}`);
    } finally {
        old.close();
    }
};

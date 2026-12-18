const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');
const { root } = require('./config');
const { ROLES, ELEMENTS } = require('./fighters');

const RARITIES = {
    Trash: { income: 4, rank: 1 },
    Common: { income: 15, rank: 2 },
    Uncommon: { income: 27, rank: 3 },
    Mythic: { income: 63, rank: 4 },
    Unique: { income: 134, rank: 5 },
    Otherworldly: { income: 694206741, rank: 6 }
};

// price is in digipogs. money is the much steeper in-game price.
const CRATES = [
    { name: 'Trash Crate', price: 20, money: 1000, odds: { Trash: 0.59, Common: 0.2, Uncommon: 0.2, Mythic: 0.007, Unique: 0.003 } },
    { name: 'Common Crate', price: 100, money: 5000, odds: { Trash: 0.13, Common: 0.6, Uncommon: 0.16, Mythic: 0.1, Unique: 0.01 } },
    { name: 'Uncommon Crate', price: 200, money: 10000, odds: { Trash: 0.11, Common: 0.4, Uncommon: 0.27, Mythic: 0.2, Unique: 0.02 } },
    { name: 'Mythic Crate', price: 1400, money: 70000, odds: { Trash: 0.1, Common: 0.18, Uncommon: 0.17, Mythic: 0.5, Unique: 0.05 } }
];

// Only obtainable by merging. The ids match what old saves stored.
const MERGE_ONLY = [
    { id: 286, name: 'Silver Pog', color: 'Silver', income: 620, creator: 'Silversmith', description: 'A pog made from pure silver.' },
    { id: 287, name: 'Gold Pog', color: 'Gold', income: 7400, creator: 'King Midas', description: 'A pog made from pure gold.' },
    { id: 288, name: 'Diamond Pog', color: 'Diamond', income: 83000, creator: 'Gemmaster', description: 'A pog made from the hardest material on Earth.' },
    { id: 289, name: 'Astral Pog', color: 'Astral', income: 1000000, creator: 'Celestial Smith', description: 'A pog infused with the power of the stars.' },
    { id: 290, name: 'God Pog', color: 'White', income: RARITIES.Otherworldly.income, rarity: 'Otherworldly', creator: 'Ancient Deity', description: 'The ultimate pog, said to be created by the gods themselves.' }
];

const imageFor = (key) => fs.existsSync(path.join(root, 'static/img/pogs', `${key}.webp`))
    ? `/static/img/pogs/${encodeURIComponent(key)}.webp`
    : null;

function pog({ id, key, name, color, rarity, income, description, creator, subclass }) {
    const role = ROLES[subclass] ? subclass : 'None';
    const elements = Object.keys(ELEMENTS);
    return {
        id: Number(id), key, name, color, rarity, income, description, creator,
        img: imageFor(key),
        // Unique and Otherworldly pogs can't be traded.
        tradeable: RARITIES[rarity].rank < RARITIES.Unique.rank,
        // Battle. v1 never assigned elements, so they're dealt out by id.
        role,
        ...ROLES[role],
        element: elements[id % elements.length],
        notches: RARITIES[rarity].rank + 3
    };
}

const fromCsv = parse(fs.readFileSync(path.join(root, 'data/pogs.csv'), 'utf8'), {
    bom: true,
    trim: true,
    relax_column_count: true,
    columns: ['id', 'name', 'color', 'code', 'number', 'key', 'description', 'type', 'rarity', 'creator', 'subclass']
}).map((row) => pog({ ...row, income: RARITIES[row.rarity].income }));

const merged = MERGE_ONLY.map((p) => pog({ rarity: 'Unique', ...p, key: `${p.name}0` }));

const all = [...fromCsv, ...merged];
const byKey = new Map(all.map((p) => [p.key, p]));

// Crates never drop merge-only pogs.
const droppable = Object.groupBy(fromCsv, (p) => p.rarity);

// Five of a pog merge into the next one in this list.
const MERGE_CHAIN = ['Bronze Pog0', ...merged.map((p) => p.key)];

module.exports = { RARITIES, CRATES, MERGE_CHAIN, all, byKey, droppable };

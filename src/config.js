const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ quiet: true });

const env = process.env;
const root = path.join(__dirname, '..');
const port = env.PORT || 3000;

module.exports = {
    root,
    port,
    // Accepts the old style of THIS_URL, which ended in /login.
    baseUrl: (env.THIS_URL || `http://localhost:${port}`).replace(/\/+$/, '').replace(/\/login$/, ''),
    clientUrl: env.FORMBAR_CLIENT_URL || 'https://formbeta.yorktechapps.com',
    apiUrl: env.FORMBAR_API_URL || 'https://formbarapi.yorktechapps.com',
    // Who receives the digipogs for crates and slots.
    payee: { id: Number(env.PAYEE_ID || 30), type: env.PAYEE_TYPE || 'pool' },
    // Formbar ids that are never charged.
    adminIds: (env.ADMIN_IDS || '').split(',').map(Number).filter(Boolean),
    // Chance that each time the Play page checks in, a thief shows up (once the cooldown is over).
    heistChance: env.HEIST_CHANCE === undefined ? 0.05 : Number(env.HEIST_CHANCE),
    sessionSecret: env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    dbFile: path.resolve(root, env.DB_FILE || 'data/pogglebar.sqlite'),
    legacyDbFile: path.resolve(root, env.LEGACY_DB_FILE || 'data/usersettings.sqlite')
};

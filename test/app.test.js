// Runs the real server against a stand-in for Formbar, starting from a v1 database.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const Database = require('better-sqlite3');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pogglebar-'));
const exchanges = [];
let formbar;
let server;
let base;

const listen = (srv) => new Promise((resolve) => srv.listen(0, () => resolve(srv.address().port)));

function fakeFormbar(req, res) {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
        const id = Number(req.headers.authorization?.split('-')[1]);
        const send = (status, data) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
        if (req.url === '/api/v1/user/me') return id ? send(200, { id: String(id), displayName: id === 7 ? 'Veteran' : 'Rookie' }) : send(401, {});
        const exchange = JSON.parse(body);
        exchanges.push(exchange);
        if (exchange.from.pin !== '1234') return send(401, { success: false, error: { message: 'Invalid PIN' } });
        send(200, { success: true, data: { exchangeId: '1' } });
    });
}

function writeLegacyDatabase(file) {
    const db = new Database(file);
    db.exec(`CREATE TABLE userSettings (uid INTEGER PRIMARY KEY, fid INTEGER, score INTEGER, inventory TEXT, Isize INTEGER,
        xp INTEGER, level INTEGER, totalSold INTEGER, cratesOpened INTEGER, pogamount TEXT, achievements TEXT,
        mergeCount INTEGER, highestCombo INTEGER, wish INTEGER, pfp TEXT, displayname TEXT, perks TEXT);
        CREATE TABLE team (displayname TEXT PRIMARY KEY, selected_team TEXT,
        loadout_1 TEXT, loadout_2 TEXT, loadout_3 TEXT, loadout_4 TEXT)`);
    const inventory = [
        { name: 'CP', code2: 'CP0', pogcol: 'Black & Yellow', locked: true },
        { name: 'Silver Pog', pogid: 286 }
    ];
    db.prepare(`INSERT INTO userSettings (fid, score, inventory, Isize, level, achievements, displayname)
        VALUES (99, 5000, ?, 20, 4, ?, 'Veteran')`)
        .run(JSON.stringify(inventory), JSON.stringify([[{ name: 'First Steps', status: true }]]));
    db.prepare('UPDATE userSettings SET perks = ?').run(JSON.stringify([{ name: 'Thorns' }, { name: 'Not a perk' }]));
    // v1 teams held { id, name }. The third loadout is junk and should be skipped.
    db.prepare('INSERT INTO team VALUES (\'Veteran\', \'1\', NULL, ?, \'{"a":1}\', NULL)')
        .run(JSON.stringify([{ id: '286', name: 'Silver Pog' }, null, { id: '999999', name: 'Gone' }]));
    db.close();
}

// A browser-like client that keeps its own cookie.
async function client(id) {
    let cookie = '';
    const request = async (url, body, method = body ? 'POST' : 'GET') => {
        const res = await fetch(base + url, {
            method,
            redirect: 'manual',
            headers: { cookie, ...(body && { 'Content-Type': 'application/json' }) },
            body: body && JSON.stringify(body)
        });
        cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
        const text = await res.text();
        return { status: res.status, location: res.headers.get('location'), text, json: text.startsWith('{') ? JSON.parse(text) : null };
    };
    if (id) {
        await request('/auth/formbar');
        assert.equal((await request(`/login?token=user-${id}`)).location, '/');
    }
    return request;
}

before(async () => {
    formbar = http.createServer(fakeFormbar);
    const formbarUrl = `http://localhost:${await listen(formbar)}`;
    const probe = http.createServer();
    const port = await listen(probe);
    probe.close();
    base = `http://localhost:${port}`;
    writeLegacyDatabase(path.join(dir, 'old.sqlite'));

    server = spawn(process.execPath, ['app.js'], {
        cwd: path.join(__dirname, '..'),
        env: {
            ...process.env,
            PORT: String(port), THIS_URL: `${base}/login`, FORMBAR_API_URL: formbarUrl, FORMBAR_CLIENT_URL: formbarUrl,
            HEIST_CHANCE: '0', DB_FILE: path.join(dir, 'new.sqlite'), LEGACY_DB_FILE: path.join(dir, 'old.sqlite'), ADMIN_IDS: ''
        },
        stdio: ['ignore', 'pipe', 'inherit']
    });
    await new Promise((resolve, reject) => {
        server.on('exit', reject);
        server.stdout.on('data', (data) => String(data).includes('running') && resolve());
    });
});

after(async () => {
    server.kill();
    formbar.close();
    await new Promise((resolve) => server.on('exit', resolve));
    fs.rmSync(dir, { recursive: true, force: true });
});

test('login is required and can\'t be forced by a link', async () => {
    const guest = await client();
    assert.equal((await guest('/')).location, '/login');
    assert.equal((await guest('/api/state')).status, 401);
    assert.equal((await guest('/login?token=user-7')).status, 200);
    assert.equal((await guest('/')).location, '/login');
    const redirect = new URL((await guest('/auth/formbar')).location);
    assert.equal(redirect.searchParams.get('redirectURL'), `${base}/login`);
    assert.equal((await guest('/login?token=bad')).status, 401);
});

test('v1 saves are imported and claimed by name', async () => {
    const veteran = await client(7);
    const { state } = (await veteran('/api/state')).json;
    assert.deepEqual(state.items, { CP0: 1, 'Silver Pog0': 1 });
    assert.deepEqual(state.locked, ['CP0']);
    assert.equal(state.slots, 20);
    assert.ok(state.money >= 5000);
    assert.match((await veteran('/achievements')).text, /First Steps/);
    const { teams, selected, perks } = (await veteran('/api/team')).json;
    assert.deepEqual(perks, ['Thorns']);
    assert.equal(selected, 1);
    assert.deepEqual(teams, [[], [{ key: 'Silver Pog0', perks: [] }], [], []]);
});

test('every page renders', async () => {
    const player = await client(8);
    for (const url of ['/', '/battle', '/trade', '/achievements', '/leaderboard']) {
        const res = await player(url);
        assert.equal(res.status, 200, url);
        assert.match(res.text, /Rookie/);
    }
    assert.equal((await player('/marketplace')).location, '/');
});

test('crates and slots are paid for through a Formbar exchange', async () => {
    const player = await client(8);
    const wrong = await player('/api/crates/0', { count: 1, pin: '0000' });
    assert.equal(wrong.status, 402);
    assert.equal(wrong.json.error, 'Invalid PIN');

    const opened = await player('/api/crates/1', { count: 5, pin: '1234' });
    assert.equal(opened.status, 200);
    assert.equal(opened.json.pogs.length, 5);
    assert.equal(opened.json.state.used, 5);
    assert.ok(opened.json.unlocked.includes('First Steps'));
    assert.deepEqual(exchanges.at(-1), {
        from: { id: 8, type: 'user', offer: { 0: 500 }, pin: '1234' },
        to: { id: 30, type: 'pool', request: {} },
        reason: 'Pogglebar - Common Crate x5'
    });

    const charged = exchanges.length;
    assert.equal((await player('/api/crates/0', { count: 10, pin: '1234' })).status, 400);
    assert.equal((await player('/api/slots', { amount: 500, pin: '1234' })).status, 400);
    assert.equal(exchanges.length, charged, 'nothing is charged when the request can\'t be filled');

    assert.equal((await player('/api/slots', { amount: 4, pin: '1234' })).json.state.slots, 14);
    assert.equal(exchanges.at(-1).from.offer[0], 100);

    const [key, n] = Object.entries(opened.json.state.items)[0];
    assert.equal((await player('/api/sell', { key, amount: n })).json.state.used, 5 - n);
});

test('crates bought with in-game money skip Formbar', async () => {
    const player = await client(9);
    const before = exchanges.length;
    assert.equal((await player('/api/state')).json.state.freeCrate, true);
    const free = await player('/api/crates/0', { count: 1, pay: 'money' });
    assert.equal(free.json.pogs.length, 1);
    assert.equal(free.json.state.freeCrate, false);
    assert.equal(free.json.state.money >= 300, true, 'the free crate costs nothing');
    assert.equal((await player('/api/crates/0', { count: 1, pay: 'money' })).json.error, 'Not enough money');
    assert.equal(exchanges.length, before);
});

// A player with one pog from their free crate, set as their team.
async function battler(id) {
    const player = await client(id);
    const [key] = (await player('/api/crates/0', { count: 1, pay: 'money' })).json.pogs;
    assert.equal((await player('/api/team', { index: 0, team: [{ key, perks: [] }] })).status, 200);
    return player;
}

test('two players battle each other online', async () => {
    const empty = await client(12);
    assert.match((await empty('/api/battle/queue', {})).json.error, /team/);

    const [first, second] = [await battler(10), await battler(11)];
    assert.equal((await first('/api/battle/queue', {})).json.status, 'waiting');
    assert.equal((await first('/api/battle')).json.status, 'waiting');
    assert.equal((await second('/api/battle/queue', {})).json.status, 'battle');
    assert.equal((await first('/api/battle/queue', {})).status, 400, 'already in a battle');

    const players = [first, second];
    let view = (await first('/api/battle')).json;
    assert.equal(view.side, 0);
    for (let turn = 0; !view.result; turn++) {
        assert.ok(turn < 250, 'battle never ended');
        const active = view.units.find((u) => u.uid === view.active);
        const mover = players[active.side];
        const idle = players[1 - active.side];
        const { moves } = (await mover('/api/battle')).json;
        assert.equal((await idle('/api/battle/act', { kind: 'basic', target: active.uid })).status, 400);
        const basic = moves.find((m) => m.kind === 'basic');
        const res = await mover('/api/battle/act', { kind: 'basic', target: basic.targets[0] });
        assert.equal(res.status, 200, res.text);
        view = res.json;
    }

    const results = [(await first('/api/battle')).json.result, (await second('/api/battle')).json.result];
    const records = [(await first('/api/team')).json, (await second('/api/team')).json];
    results.forEach((result, i) => {
        assert.equal(records[i].wins, result === 'win' ? 1 : 0);
        assert.equal(records[i].sr, result === 'win' ? 30 : 0);
    });
    assert.equal((await first('/api/battle/leave', {})).json.status, 'idle');
});

test('practice battles and forfeits', async () => {
    const player = await battler(13);
    const started = (await player('/api/battle/practice', {})).json;
    assert.equal(started.status, 'battle');
    assert.equal(started.units.length, 2);
    const ended = (await player('/api/battle/forfeit', {})).json;
    assert.equal(ended.result, 'loss');
    assert.equal((await player('/api/team')).json.losses, 0, 'practice doesn\'t count');
});

test('achievements earn perks', async () => {
    const player = await battler(14);
    assert.ok((await player('/api/team')).json.claimable >= 1);
    const claimed = (await player('/api/perks/claim', {})).json;
    assert.equal(claimed.claimable, 0);
    assert.equal(claimed.perks.length, claimed.granted.length);
});

test('trading', async () => {
    const veteran = await client(7);
    const player = await client(8);
    await veteran('/api/lock', { key: 'CP0' });
    assert.equal((await veteran('/api/trades', { give: 'CP0', want: 'CP1', message: '<b>hi</b>' })).status, 200);
    const [offer] = (await player('/api/trades')).json.trades;
    assert.equal(offer.name, 'Veteran');
    assert.equal((await player(`/api/trades/${offer.id}`, undefined, 'DELETE')).status, 400);
    assert.equal((await veteran(`/api/trades/${offer.id}/accept`, {})).status, 400);
    assert.equal((await veteran(`/api/trades/${offer.id}`, undefined, 'DELETE')).status, 200);
    assert.equal((await player('/api/trades')).json.trades.length, 0);
});

test('profile pictures are checked and served', async () => {
    const player = await client(8);
    assert.equal((await player('/api/avatar', { image: 'data:image/svg+xml;base64,AAAA' })).status, 400);
    assert.equal((await player('/api/avatar', { image: 'data:image/png;base64,AAAA' })).status, 200);
});

test('clicking and the skill tree work over the API', async () => {
    const fan = await client(7);
    const before = (await fan('/api/state')).json.state;
    const clicked = await fan('/api/click', { count: 3 });
    assert.equal(clicked.status, 200);
    assert.equal(clicked.json.clicks, 3);
    assert.ok(clicked.json.state.money > before.money);
    assert.equal((await fan('/api/click', { count: 'lots' })).status, 400);
    const tree = (await fan('/api/skills')).json;
    assert.ok(tree.skills.length > 90 && tree.branches.length === 6);
    assert.equal((await fan('/api/skills/buy', { id: 'tap5' })).status, 400);
    assert.equal((await fan('/api/skills/buy', { id: 'tap0' })).status, 200);
    assert.deepEqual((await fan('/api/state')).json.state.skills, ['tap0']);
});

test('the battle pass: free tiers, premium purchase through Formbar, and equipping', async () => {
    const fan = await client(7);
    const pass = (await fan('/api/pass')).json;
    assert.equal(pass.tiers.length, 80);
    assert.equal(pass.price, 500);
    assert.equal((await fan('/shop')).location, '/');
    assert.match((await fan('/pass')).text, /Battle Pass/);
    // The first tier is free.
    assert.equal((await fan('/api/pass/claim', { tier: 1 })).status, 200);
    assert.equal((await fan('/api/pass/equip', { slot: 'title', id: 'newcomer' })).json.state.look.title, 'newcomer');
    assert.equal((await fan('/api/pass/equip', { slot: 'title', id: 'baron' })).status, 400);
    // Premium costs 500 digipogs and needs the right PIN.
    const before = exchanges.length;
    assert.equal((await fan('/api/pass/premium', { pin: '0000' })).status, 402);
    const bought = await fan('/api/pass/premium', { pin: '1234' });
    assert.equal(bought.status, 200);
    assert.equal(bought.json.state.pass.premium, true);
    assert.equal(Object.values(exchanges.at(-1).from.offer)[0], 500);
    assert.equal(exchanges.length, before + 2);
    assert.equal((await fan('/api/pass/premium', { pin: '1234' })).status, 400);
    // Other pages show the look to everyone.
    assert.match((await fan('/leaderboard')).text, /data-banner|class="plate/);
    const trades = (await fan('/api/trades')).json;
    assert.ok(Array.isArray(trades.trades));
});

test('the profile button opens settings instead of a menu', async () => {
    const fan = await client(7);
    const page = (await fan('/')).text;
    assert.match(page, /id="profileButton"/);
    assert.match(page, /id="settings"/);
    assert.doesNotMatch(page, /avatarInput|class="menu"/);
    assert.match((await fan('/static/js/settings.js')).text, /Customization/);
});

test('navigation is icons and the patch notes page lists every update', async () => {
    const fan = await client(7);
    const home = (await fan('/')).text;
    assert.match(home, /aria-label="Patch Notes"/);
    assert.match(home, /<svg/);
    const notes = (await fan('/patches')).text;
    assert.match(notes, /Rebuild Update/);
    assert.match(notes, /Launch Update/);
    assert.match(notes, /Pogipedia Update/);
});

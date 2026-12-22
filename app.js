const path = require('path');
const express = require('express');
const session = require('express-session');
const config = require('./src/config');
const db = require('./src/db');
const game = require('./src/game');
const categories = require('./src/achievements');
const auth = require('./src/routes/auth');

const app = express();
app.locals.plate = require('./src/plate');
const asset = (dir) => path.join(config.root, 'static', dir);

app.set('view engine', 'ejs');
app.set('views', path.join(config.root, 'views'));
app.set('trust proxy', 1);
app.use('/static/img', express.static(asset('img'), { maxAge: '7d' }));
app.use('/static', express.static(asset('')));
app.use(express.json({ limit: '200kb' }));
app.use((req, res, next) => {
    req.body ??= {};
    next();
});
app.use(session({
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: 'auto', maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

app.use(auth.router);
app.use(auth.requireLogin);
app.use(require('./src/routes/game'));
app.use(require('./src/routes/trades'));
app.use(require('./src/routes/battle'));

app.get('/', (req, res) => res.render('home'));
app.get('/trade', (req, res) => res.render('trade'));
app.get('/pass', (req, res) => res.render('pass'));
app.get('/battle', (req, res) => res.render('battle'));
app.get('/patches', (req, res) => res.render('patches', { patches: require('./src/patch-notes') }));
app.get('/leaderboard', (req, res) => res.render('leaderboard', { players: db.top() }));

app.get('/achievements', (req, res) => {
    const player = res.locals.me;
    game.unlockAchievements(player, db.rank(player.money), Date.now());
    db.save(player);
    res.render('achievements', { categories });
});

app.use((req, res) => res.redirect('/'));

app.use((err, req, res, next) => {
    if (!(err instanceof game.GameError)) console.error(err);
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    res.status(status).json({ error: status === 500 ? 'Something went wrong' : err.message });
});

app.listen(config.port, () => console.log(`Pogglebar running at ${config.baseUrl}`));

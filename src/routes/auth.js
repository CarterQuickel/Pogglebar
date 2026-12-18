const express = require('express');
const db = require('../db');
const formbar = require('../formbar');
const { newState } = require('../game');

const router = express.Router();

router.get('/auth/formbar', (req, res) => {
    req.session.loginStarted = true;
    res.redirect(formbar.loginUrl());
});

// Formbar sends people back here with ?token=
router.get('/login', async (req, res, next) => {
    const { token } = req.query;
    // Only accept a token if this browser asked to log in, so a shared link can't sign anyone in.
    if (typeof token !== 'string' || !req.session.loginStarted) return res.render('login', { error: null });

    const me = await formbar.getMe(token).catch((err) => console.error('Formbar login failed:', err.message));
    // Show the error here. Redirecting back to Formbar would loop.
    if (!me) return res.status(401).render('login', { error: 'Formbar couldn\'t confirm that login. Please try again.' });

    req.session.regenerate((err) => {
        if (err) return next(err);
        Object.assign(req.session, { playerId: db.login(me.id, me.name, newState()), formbarId: me.id, token });
        res.redirect('/');
    });
});

router.post('/logout', (req, res) => req.session.destroy(() => res.redirect('/login')));

function requireLogin(req, res, next) {
    const player = req.session.playerId && db.get(req.session.playerId);
    if (!player) {
        return req.path.startsWith('/api/') ? res.status(401).json({ error: 'Please log in' }) : res.redirect('/login');
    }
    res.locals.me = player;
    next();
}

module.exports = { router, requireLogin };

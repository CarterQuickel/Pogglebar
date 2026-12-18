// Formbar login and digipog payments. https://github.com/csmith1188/Formbar.js/wiki
const { apiUrl, clientUrl, baseUrl, payee } = require('./config');
const { GameError } = require('./game');

const DIGIPOG_ITEM = '0';

function api(path, token, body) {
    return fetch(new URL(path, apiUrl), {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(10000)
    });
}

function loginUrl() {
    const url = new URL('/oauth', clientUrl);
    url.searchParams.set('redirectURL', `${baseUrl}/login`);
    return url.href;
}

// Formbar checks the token for us. Returns null if it is rejected.
async function getMe(token) {
    const res = await api('/api/v1/user/me', token);
    if (!res.ok) return null;
    const body = await res.json();
    const me = body.data ?? body;
    const id = Number(me.id);
    const name = me.displayName || me.username || me.name;
    return id && name ? { id, name } : null;
}

function isExpired(token) {
    try {
        const { exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'));
        return Boolean(exp) && exp * 1000 < Date.now();
    } catch {
        return false;
    }
}

// A one-way exchange: the player offers digipogs and asks for nothing back.
async function charge({ token, from, amount, pin, reason }) {
    if (isExpired(token)) throw new GameError('Your Formbar login expired. Please log in again.', 401);

    const res = await api('/api/v1/exchanges', token, {
        from: { id: from, type: 'user', offer: { [DIGIPOG_ITEM]: amount }, pin: String(pin ?? '') },
        to: { ...payee, request: {} },
        reason
    }).catch((err) => {
        // The payment may or may not have gone through, so log enough to check.
        console.error(`Formbar payment unconfirmed: user ${from}, ${amount} digipogs, ${reason}:`, err.message);
        throw new GameError('Formbar didn\'t answer. Check your digipogs before trying again.', 502);
    });
    const body = await res.json().catch(() => ({}));
    // 200 means it went through; 201 would only be a pending trade.
    if (res.status !== 200 || body.success === false) {
        throw new GameError(body.error?.message || body.message || `Payment failed (${res.status})`, 402);
    }
}

module.exports = { loginUrl, getMe, charge };

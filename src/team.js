// Loadouts, perk rewards and battle rank. Like game.js, this only changes the player object.
const { check, quantity, gainPass, PASS_XP } = require('./game');
const { byKey } = require('./pogs');
const { PERKS, fits } = require('./perks');

const TEAM_SIZE = 4;
const RANKS = [['Unranked', 0], ['Bronze', 1], ['Silver', 101], ['Gold', 501], ['Platinum', 1751], ['Diamond', 3201]];

const rankName = (sr) => RANKS.findLast(([, min]) => sr >= min)[0];

// Every achievement earns one random perk, until you have them all.
const claimable = (player) => Math.max(0, Math.min(PERKS.length, player.achievements.length) - player.perks.length);

function claimPerks(player, random = Math.random) {
    check(claimable(player), 'Unlock more achievements to earn perks');
    const granted = [];
    while (claimable(player)) {
        const pool = PERKS.filter((perk) => !player.perks.includes(perk.name));
        const { name } = pool[Math.floor(random() * pool.length)];
        player.perks.push(name);
        granted.push(name);
    }
    return granted;
}

// Saves a loadout and makes it the selected one.
function saveTeam(player, index, team) {
    check(Number.isInteger(index) && player.teams[index], 'Unknown loadout');
    check(Array.isArray(team) && team.length <= TEAM_SIZE, `A team has at most ${TEAM_SIZE} pogs`);
    check(new Set(team.map((slot) => slot?.key)).size === team.length, 'Each pog can only be on the team once');
    for (const slot of team) {
        check(byKey.has(slot?.key) && quantity(player, slot.key), 'You don\'t own that pog');
        check(Array.isArray(slot.perks) && slot.perks.every((name) => player.perks.includes(name)), 'You don\'t own that perk');
        check(fits(byKey.get(slot.key).notches, slot.perks), 'Those perks don\'t fit on that pog');
    }
    player.teams[index] = team.map(({ key, perks }) => ({ key, perks: [...perks] }));
    player.team = index;
}

// The selected loadout as fighters. Pogs that have since been sold or traded drop out.
const fighters = (player) => player.teams[player.team]
    .filter(({ key }) => byKey.has(key) && quantity(player, key))
    .map(({ key, perks }) => ({ pog: byKey.get(key), perks }));

// result is 'win', 'loss' or 'draw'.
function record(player, result) {
    gainPass(player, PASS_XP[result]);
    if (result === 'win') {
        player.wins++;
        player.sr += 30;
    } else if (result === 'loss') {
        player.losses++;
        player.sr = Math.max(0, player.sr - 15);
    }
}

module.exports = { TEAM_SIZE, rankName, claimable, claimPerks, saveTeam, fighters, record };

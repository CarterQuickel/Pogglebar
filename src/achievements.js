// Each test receives the player's stats (see unlockAchievements in game.js).
// The icon file is the name in lower case with dashes, e.g. full-combo.webp.
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const open = (name, description, test) => ({ name, description, test, hidden: false, icon: `/static/img/achievements/${slug(name)}.webp` });
const secret = (name, description, test) => ({ ...open(name, description, test), hidden: true });
const meta = (entry) => ({ ...entry, meta: true });

const level = (n) => (s) => s.level >= n;
const money = (n) => (s) => s.money >= n;
const income = (n) => (s) => s.income >= n;
const has = (text, n = 1) => (s) => s.count(text) >= n;
const hasAll = (...texts) => (s) => texts.every((text) => s.count(text) >= 1);
const tiers = ['bronze pog', 'silver pog', 'gold pog', 'diamond pog', 'astral pog', 'god pog'];

module.exports = {
    Collection: [
        open('Full Combo!', 'Get a 3-item combo.', (s) => s.bestCombo >= 3),
        open('Coneisseur', 'Have a 6-item combo.', (s) => s.bestCombo >= 6),
        secret('Candid Coiner', 'Have a 60-item combo.', (s) => s.bestCombo >= 60),
        open('Programming Prodigy', 'Have 1100100 CP pogs.', has('cp', 100)),
        secret('6-7', 'Have 6, then 7, items in your inventory.', (s) => s.total >= 7),
        open('Pristine', 'Have a copper, silver, and gold pog all at once.', hasAll(...tiers.slice(0, 3))),
        open('Exquisite', 'Have a copper, silver, gold, and diamond pog all at once.', hasAll(...tiers.slice(0, 4))),
        open('Mythical', 'Have a copper, silver, gold, diamond, and astral pog all at once.', hasAll(...tiers.slice(0, 5))),
        secret('Mr. Smith', 'Have one of each tier pog at once.', hasAll(...tiers)),
        open('Hoarder', 'Fill your inventory to max when your inventory is greater than 60.', (s) => s.slots >= 60 && s.total >= s.slots),
        secret('Insane Hoarder', 'Own 100 pogs.', (s) => s.total >= 100)
    ],
    Level: [
        open('Rookie', 'Reach level 5.', level(5)),
        open('Getting Better', 'Reach level 10.', level(10)),
        open('Experienced', 'Reach level 15.', level(15)),
        open('Veteran', 'Reach level 25.', level(25)),
        open('Professional', 'Reach level 40.', level(40)),
        open('Halfway There', 'Reach level 50.', level(50)),
        open('Itsumi!', 'Reach level 64.', level(64)),
        open('Prestigious', 'Reach level 75.', level(75)),
        secret('No-Life', 'Reach level 100.', level(100)),
        secret('What color is grass?', 'Reach the max level.', level(101))
    ],
    Progression: [
        open('First Steps', 'Open your first crate.', (s) => s.opened >= 1),
        open('Pogger', 'Open 100 crates.', (s) => s.opened >= 100),
        open('Merge Maniac', 'Merge your first pog.', (s) => s.merges >= 1),
        open('Merge Monster', 'Merge 30 pogs.', (s) => s.merges >= 30),
        open('Merge Master', 'Merge 80 pogs.', (s) => s.merges >= 80),
        secret('God', 'Merge into a God pog.', has('god pog')),
        meta(open('Completionist', 'Unlock all main achievements.', (s) => s.earnedAll((a) => !a.hidden))),
        meta(secret('Secret Achiever', 'Unlock all secret achievements.', (s) => s.earnedAll((a) => a.hidden))),
        meta(open('Platinum Trophy', 'Unlock all achievements.', (s) => s.earnedAll(() => true)))
    ],
    Economy: [
        secret('69', 'Have exactly 69 pogs at once.', (s) => s.total === 69),
        secret('420', 'Sell a total of 420 pogs.', (s) => s.sold >= 420),
        open('Wealthy', 'Make your first 1000 dollars.', money(1000)),
        open('Rich', 'Have 1 million dollars at once.', money(1e6)),
        open('Elon', 'Have 100 million dollars at once.', money(1e8)),
        open('Entrepreneur', 'Make 2000 cash a second.', income(2000)),
        open('Tycoon', 'Make 10000 cash a second.', income(10000)),
        open('Pawn Broker', 'Make 50000 cash a second.', income(50000)),
        open('Bank Breaker', 'Make 100000 cash a second.', income(100000)),
        open('Industrialist', 'Own a Robux pog.', (s) => s.count('robux') + s.count('robuck') > 0),
        open('Capitalist', 'Own a V-Bucks pog.', (s) => s.count('v-bucks') + s.count('vbuck') > 0),
        open('Monopoly', 'Be on the Top 5 leaderboard.', (s) => s.rank <= 5),
        open('Monarch', 'Be the Top 1 on the leaderboard.', (s) => s.rank === 1)
    ],
    Unique: [
        open('Nerdy Inspector', 'Look through your Collection.', (s) => s.inspected),
        secret('Chicken Jockey!', 'Get a chicken jockey.', hasAll('chicken', 'zombie')),
        open('An Ender Pearl', 'Get an endermen combo.', hasAll('upper endermen', 'lower endermen')),
        open('Soda Pop', 'Get a soda pog combo.', has('soda', 3)),
        open('SODA!', 'Get one of each color soda pog.', (s) => s.variants('soda') >= 3),
        open('Sus', 'Have 10 dingus pogs at once.', has('dingus', 10)),
        open('Elden Lord', 'Get an Elden Ring pog combo.', has('elden ring', 3)),
        open('1% of My Power', 'Get a Super Saiyan Shaggy pog combo.', has('saiyan shaggy', 3)),
        secret('Ultimate Despair', 'Get 13 DR (danganronpa) pogs', has('danganronpa', 13)),
        open('Shaw!', 'Get a Hornet pog.', has('hornet')),
        secret('Uhhh', 'Get an I Heart CP pog.', has('i [heart] cp')),
        open('Reflection', 'Get a Fallout Vault pog combo.', has('fallout vault', 3)),
        open('Pineapple Under the Sea', 'Get a SpongeBob pog combo.', has('spongebob squarepants', 3)),
        open('Mog Pog', 'Get a Handsome Squidward pog combo.', has('squidward', 3)),
        secret('Goon', 'Get an anime girl pog combo.', has('anime girl', 3)),
        open('Margot Robbie', 'Get a Barbie pog combo.', has('barbie', 3)),
        open('I am Vengeance', 'Get 4 Batman Robin pog combos.', has('batman & robin', 12)),
        open('Nuke Kaboom', 'Collect a Thomas Nuke pog.', has('thomas nuke')),
        open('Hiding in your WiFi', 'Get a Hatsune Miku pog combo.', has('hatsune miku', 3)),
        secret('Strange Man\'s Game', 'Get a Elf Biker pog combo.', has('elf biker', 3)),
        open('buttr', 'Get a Butter Pog combo.', has('butter pog', 3)),
        open('OAUTH', 'Get a Formbar pog.', has('formbar'))
    ]
};

// Newest first. Add a new entry at the top for each update.
module.exports = [
    {
        version: '2.0', title: 'Rebuild Update', week: 'Version 2',
        notes: [
            'Pogglebar was rebuilt from the ground up on a new server and database; v1 saves are imported automatically',
            'The pog container is now a big button in the middle of the screen. Click it for money while your pogs orbit it',
            'Added a large skill tree with six branches; spend points earned from levels, crates and achievements',
            'The shop is replaced by an 80 tier Battle Pass with free and premium rewards, which costs 500 digipogs',
            'Battle Pass rewards: themes, button skins, battle borders, banners, titles, name fonts and colours, and avatar frames',
            'Banners, titles, fonts, colours and frames are shown to other players on the leaderboard, in trades and in battles',
            'Perks are now gold and black tarot cards, laid out like a hand of cards',
            'The profile button now opens a settings window with your picture, customization and log out',
            'Money prices of crates rise with every crate you open; digipog prices stay the same',
            'The page now fits the window without scrollbars',
            'Wishes are now permanent upgrades (7 wishes each, 5 levels): cheaper crates in digipogs and money, better Mythic and Unique drop rates, and bigger pulls',
            'Navigation is now made of icons',
            'Random thief events: Mr. Smith sometimes shows up on the Play page. Mash the big button to stop him or he steals up to 3 unlocked pogs',
            'Patch notes are back'
        ]
    },
    {
        version: '0.4', title: null, week: 'Week 30',
        notes: [
            'Pog images are now obtained in crates',
            'Income now scales with level',
            'Fixed selling not saving',
            'Attempted to improve image performance'
        ]
    },
    {
        version: '0.3.8', title: null, week: 'Week 29',
        notes: [
            'Pogs in the main page are now displayed as images',
            'Pog css improved',
            'Search bar added to the top',
            'Can finally get perk tiers via achievements!',
            'Perks are unusable for the time being'
        ]
    },
    {
        version: '0.3.7', title: 'Anti-Cheat Update', week: 'Week 28',
        notes: [
            'Fixed a security issue using failsafes where you could edit your data in the console',
            'Income now scales with level',
            'Income css improved',
            'XP css improved',
            'Wishes altered to accomidate for new mechanics (beta)'
        ]
    },
    {
        version: '0.3.6', title: null, week: 'Hotfix Update 27',
        notes: [
            'Uncommon chance in trash crate changed from 15% to 20%',
            'Mythic chance in trash crate changed from 5.5% to 0.7%',
            'Unique chance in trash crate changed from 0.5% to 0.3%',
            'Logout temporarily removed',
            'Marketplace back and fixed'
        ]
    },
    {
        version: '0.3.5', title: 'Pogipedia Update', week: 'Week 26',
        notes: [
            'Pogipedia Created',
            'Can view all pogs and each default attribute outside of the Poggle format',
            'Images for each pog are added',
            'Fixed pog inconsistency issues'
        ]
    },
    {
        version: '0.3.45', title: 'Hotfix Patches', week: 'Week 25',
        notes: [
            'Fixed the Booster names being capitalization-inconsistent',
            'Fixed class names being added improperly',
            'Improved pog descriptions',
            'Altered backend security on authentication',
            'Created custom site alerts',
            'Team page temporarily disabled',
            'Achievement battle pass temporarily disabled',
            'Marketplace temporarily disabled',
            'Leaderboard reduced from Top 100 to Top 50',
            'Can now view players on the playerbase, each having custom tags',
            'Can no longer view players on leaderboard'
        ]
    },
    {
        version: '0.3.4', title: 'Consistency Update', week: 'Week 24',
        notes: [
            'Team icons now display their notches for each pog in the select menu',
            'Play button returns: now says \'Poggle!\'',
            'Binder and Team added to the play tab',
            'Animations made smoother across the site',
            'Pog description added to the right of the screen to remove whitespace',
            'Wishes now displayed as stars',
            'Fixed a "420" achievement description error',
            'New playerbase added, where players cn be viewed and sorted, as well as banned from managers',
            'Leaderboard now starts at the top of the page instead of the middle',
            'Navigation panel simplified',
            'Brought back website scrolling',
            'Custom alert added for not enough inventory slots to open crates'
        ]
    },
    {
        version: '0.3.3', title: 'Viewing Update', week: 'Week 23',
        notes: [
            'Added a color picker that will update the user\'s profile',
            'Can now log out of the account through the player profile',
            'Fixed an issue where subclasses didn\'t load in the binder properly',
            'Removed digital currency from crates',
            'Added up, down, and equal arrows in the binder for previous and current stats',
            'Added custom rarity icons to the binder, will be updated across the whole site next week',
            'Perks are now viewed in the binder',
            'CP pogs no longer show perk slots and stats for they will become equipment',
            'Icons for perks in achievements added'
        ]
    },
    {
        version: '0.3.2', title: 'Teams Update', week: 'Week 22',
        notes: [
            'Added a teams page where 4 pogs can be selected',
            'Added tiers that are unlocked via achievements, which grant rewards',
            'Added color key to the binder',
            'Quality of life css updated',
            'Rare crate removed',
            'Uniques are now possible in all crates',
            'Altered crate changes',
            'Purchasing inventory slots now has a max of 100',
            'Can now only hold up to 100 pogs at once',
            'Scrollbar for inventory returned',
            'Trash income changed from 4 to 2',
            'Common income changed from 15 to 7',
            'Uncommon income changed from 27 to 13',
            'Mythic income changed from 63 to 20',
            'Unique income changed from 134 to 28'
        ]
    },
    {
        version: '0.3.1', title: 'Slot Update', week: 'Week 21',
        notes: [
            'Lightmode removed; site is now permanently darkmode',
            'Css for redirects adjusted to fit the rest of the site',
            'Fixed a bug where the issue report button only worked when clicking the image',
            'Fixed a description coloring issue with the headers',
            'Can now click on the player row to view their stats in the leaderboard',
            'Leaderboard font size increased for better readability',
            'New button added to unlock inventory slots; costs 25 digipogs',
            'Added element type to the binder stats'
        ]
    },
    {
        version: '0.3.0', title: 'Dark Update', week: 'Week 20',
        notes: [
            'Site colors darkened and more consistent',
            'All redirects are now hidden in a burger menu',
            'Sell all displayed beside inventory space',
            'Lightmode button altered; might be removed in next update',
            'Binder now changed to pog selection and data page',
            'This page lets you view each unlocked pog and its stats, as well as equipable perks',
            'Improved perk css',
            'Account profile picture is now displayed with the burger menu',
            'Css implementation improved for faster editing',
            'Pogs now only display in the binder if unlocked'
        ]
    },
    {
        version: '0.2.7', title: 'Marketplace Update', week: 'Week 19',
        notes: [
            'Empty inventory slots are now displayed',
            'Marketplace page created',
            'Progress bar added to the pog binder',
            'Perks added to the page; wonder what they will be used for...',
            'Legacy money price scaling decreased from 20% to 5%',
            'Leveling up no longer grants inventory slots',
            'Trade room css improved',
            'Marketplace can now accept auctions',
            'Gamemode panels created',
            'Fixed a bug where trades persisted even after being accepted'
        ]
    },
    {
        version: '0.2.6', title: 'Trade Update', week: 'Week 18',
        notes: [
            'Color key now renders on the screen properly',
            'Binder now extends the entire screen',
            'Level is now displayed as a number; hovering over it shows the XP',
            'Improved shop banner css',
            'Leaderboard now displays up to 100 players',
            'User select is now disabled on all pages',
            'Chat room added back; is now the trading room',
            'Skip animation added to crate opening'
        ]
    },
    {
        version: '0.2.5', title: 'Gambling Update', week: 'Week 17',
        notes: [
            'Combos can now stack up to 3x',
            'Can now visibly see combo multipliers',
            'Crates are now displayed at all times',
            '+5 and +10 buttons are removed',
            'Crates can now be bought with digipogs',
            'Dropdowns added for purchasing so you can pull 1, 5, or 10 pogs',
            'Shop removed',
            'Improved error displays for create opening failure',
            'Crate money scales with each crate purchased'
        ]
    },
    {
        version: '0.2.45', title: 'User-Interface Update', week: 'Week 16',
        notes: [
            'Enhanced button css',
            'Moved the shop to the tool bar',
            'Chat room temporarily removed'
        ]
    },
    {
        version: '0.2.4', title: 'Dragon Ball Update', week: 'Week 15',
        notes: [
            'Altered the Dragon Ball system to reduce bugs; all Dragon Balls are now lv1, but you need 7 of them',
            'Fixed a bug where income wouldn\'t update on the leaderboard',
            'Fixed a bug where the Godly pog wouldn\'t sort correctly',
            'Removed dragon ball achievements',
            'Improved achievement page css',
            'Fixed a bug where CP pogs wouldn\'t increase the binder count',
            'Made banner css more consistent',
            'Created tools buttons',
            'Added a color key for each rarity'
        ]
    },
    {
        version: '0.2.3', title: 'Animation Update', week: 'Week 14',
        notes: [
            'Pogs are now circles',
            'Pog descriptions are now off to the side, where the description, sell value, and income',
            'Added singular crate opening animations',
            'Added +5 and +10 crate opening animations',
            'Added a binder to view all collected pogs',
            'Fixed a bug where the inventory would not extend the whole length of the screen',
            'Changed all redirects to be icons instead of text',
            'Logo (favicon) added to the site',
            'Removed manual saving; saving now happens automatically',
            'Changed bronze, silver, gold, diamond, astral, and god pog styling',
            'Removed "sort by income"; now changed to "sort by rarity"',
            'Sorting preference stays consistent across redirects, when refreshing, or relogging',
            'Changed crate chances; uniques only drop from mythical crates',
            'Improved lightmode and darkmode color blends',
            'Improved pog selection and lock indication'
        ]
    },
    {
        version: '0.2.2', title: 'Microtransactions Update', week: 'Week 13',
        notes: [
            'Can now buy transactions with Digipogs',
            'Improved leaderboard css',
            'Improved chat room functionality and css',
            'Can no longer view a player\'s pog inventory on the leaderboard',
            'There is now a help button, which shows the simple rules of the game for newcomers',
            'Improved saving performance',
            'Can no longer see the xp/max xp next to your level',
            'XP now scales by (income * (2 * 1 / level)) instead of (income * (15 * level / 15))',
            'Can no longer view your username and profile on seperate pages',
            'Updated crate css; crates are now grayed out when they aren\'t affordable',
            'Made sell values for pogs scale with level to incentivise selling',
            'Fixed a bug with pog selling'
        ]
    },
    {
        version: '0.2.1', title: 'Lock Update', week: 'Week 12',
        notes: [
            'Added a lock system for pogs, which can\'t be sold when locked',
            'Added a shop banner, which will be used to spend digipogs',
            'Added a button that displays the crates for better organization',
            'Added support for mobile devices (shop and leaderboard still need to be worked on)'
        ]
    },
    {
        version: '0.2.0', title: 'Icon Update', week: 'Week 11',
        notes: [
            'Added icons for saving, lightmode, and searching',
            'Profile picture can now be viewed across all pages but can only be changed on the main page',
            'Enhanced extra css',
            'Added custom icons for the tabs',
            'Renamed site to Pogglebar'
        ]
    },
    {
        version: '0.1.2', title: 'Profile Update', week: 'Week 10',
        notes: [
            'God pogs now render the correct color',
            'All merged pogs now have ids, descriptions, and creators',
            'Improved the pog cards css',
            'Made the website page buttons more visually appealing',
            'Added a user profile picture, which will display on the main page and in the player info',
            'Changed crate css'
        ]
    },
    {
        version: '0.1.15', title: 'Tooltip Update', week: 'Week 9',
        notes: [
            'Fixed an issue where the crate costs wouldn\'t save',
            'Added pog information, which shows description, id, and creator of a pog',
            'Created a chat page',
            'An (i) next to the logo shows website details (for now just the version)',
            'Added warnings if you can\'t buy 5 or 10 crates',
            'Improved achievement saves'
        ]
    },
    {
        version: '0.1.1', title: 'Consistency Update', week: 'Week 8',
        notes: [
            'Added achievement icons',
            'Added a sell all button to sell all pogs in the inventory',
            'Sell all also works to sell all searched items',
            'Can now buy 5 and 10 of the same crate',
            'Changed the UI for the locators to the top panel',
            'Improved the organization of player details',
            'Added wishes, which are aquired from having one of each star dragon pog',
            'Created a max number of pogs (999)',
            'Changed the colors of the crates (and the names) to fit the possible pulls',
            'Can now see the rarities of each crate by hovering over the (i) icon',
            'Made combos scale greater than 3 of the same; max is 2x for 20 of the same pog',
            'Added more achievement functionality',
            'Set the starting money to $300'
        ]
    },
    {
        version: '0.1.0', title: 'Public Update', week: 'Week 7',
        notes: [
            'Created a leaderboard page',
            'Top 10 users will be added',
            'Now made the website public by creating an ip address',
            'Added more achievement functionality',
            'Improved formbar login',
            'Fixed an issue where the formbar wouldn\'t save a user due to localhost',
            'Added player info for each player in the leaderboard'
        ]
    },
    {
        version: '0.0.6', title: 'Sorting Update', week: 'Week 6',
        notes: [
            'Improved css for items',
            'Made bronze and silver pog merge functions; they will also show as different colors',
            'Now shows how much each pog will sell for',
            'Added a search system',
            'Added a complex dropdown sorting system',
            'Improved sidebar css',
            'Added more achievement functionality',
            'Added an achievement notification for when an achievement is unlocked',
            'Rehashed the selling function to improve bug fixes'
        ]
    },
    {
        version: '0.0.5', title: 'Pog Update', week: 'Week 5',
        notes: [
            'Added pogs to crates',
            'Made every level give 5 inventory slots; every 5 levels gives you 10 slots',
            'Removed the rarity items from the draw pull',
            'Removed the Godly Crate: Mythical Crate is now the highest tier',
            'Added partial achievement implementation',
            'Fixed an issue where hidden achievements weren\'t rendering properly'
        ]
    },
    {
        version: '0.0.4', title: 'Standards Update', week: 'Week 4',
        notes: [
            'Added first achievements',
            'Added user data saves',
            'Removed the left bar and moved all crates to the right',
            'Added css improvements when the screen is small',
            'Fixed a bug where the XP wasn\'t displayed correctly',
            'Removed load and reset functionality',
            'Added user theme across pages',
            'Added digipogs database',
            'Added achievement functionality'
        ]
    },
    {
        version: '0.0.3', title: 'Money-Making Update', week: 'Week 3',
        notes: [
            'Added an achievements page (not working yet)',
            'Reformatted the main game to look less empty',
            'Fixed inventory and side bar not scaling in height when the window size changed',
            'Fixed some bugs with the income calculation',
            'Changed your start value to make testing easier',
            'Changed a lot of the css as a whole',
            'Saved user data on a database to make saving and loading easier'
        ]
    },
    {
        version: '0.0.2', title: 'Levelup Update', week: 'Week 2',
        notes: [
            'Added XP and Leveling system; each crate opened gives XP',
            'Gave patch logs a seperate page',
            'Moved the save, load, and reset button to the top right',
            'Started hosting the game on formbar.js and node',
            'Removed the rarity sorting'
        ]
    },
    {
        version: '0.0.1', title: 'Launch Update', week: 'Week 1',
        notes: [
            'Added stack bonuses; 3+ of one rarity increases income of that rarity by 1.5x [indicated by a white glow outline]; all items will round to the nearest whole number',
            'Added sorting system from least to most rare',
            'Added cards for each rarity, including income and sell value',
            'Added scrollbar for the inventory rather than the website page',
            'Removed the dropdown for deleting items in the inventory; now each card has its own sell button',
            'Removed page scrolling; all data is stored on the single screen',
            'Added a failsafe that if all items are sold and money is less than a crate, then money will equal 200',
            'Edited the names of the crates to match their higher rarity chances',
            'Added Github functionality for collaboration'
        ]
    }
];

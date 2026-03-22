// ═══════════════════════════════════════════════════════════════
// VOID ARCADE - Coin & Score System (11 Games Edition)
// ═══════════════════════════════════════════════════════════════

const ArcadeSystem = (() => {
    const STORAGE_KEY = 'void_arcade';

    const GAME_IDS = [
        'void-breaker', 'neon-rhythm', 'dodge-master',
        'pixel-breaker', 'snake-neon', 'stack-tower',
        'math-blitz', 'color-clash', 'memory-grid', 'asteroid-miner', 'infinite-stairs',
        'neon-tetris', 'galaga-neon', 'metal-rush', 'dino-dash', 'flap-neon',
        'space-pong', 'fruit-slash', 'bubble-pop', 'reaction-test', 'simon-says',
        'maze-runner', 'whack-a-mole', 'coin-catcher', 'pipe-connect', 'tank-battle',
        'jump-king', 'number-merge', 'archer-hero', 'word-scramble'
    ];

    const defaultData = {
        coins: 5,
        totalGames: 0,
        profile: { name: 'PLAYER', title: 'ROOKIE' },
        bestScores: {},
        rankings: {
            'void-breaker': [
                { name: 'ACE', score: 25000 },
                { name: 'NOVA', score: 18000 },
                { name: 'BLAZE', score: 12000 },
                { name: 'PIXEL', score: 8000 },
                { name: 'ZERO', score: 5000 },
            ],
            'neon-rhythm': [
                { name: 'BEAT', score: 15000 },
                { name: 'SYNC', score: 11000 },
                { name: 'FLOW', score: 8000 },
                { name: 'VIBE', score: 5000 },
                { name: 'DROP', score: 3000 },
            ],
            'dodge-master': [
                { name: 'GHOST', score: 120 },
                { name: 'SWIFT', score: 95 },
                { name: 'DASH', score: 72 },
                { name: 'BLUR', score: 55 },
                { name: 'SLIP', score: 40 },
            ],
            'pixel-breaker': [
                { name: 'BRICK', score: 18000 },
                { name: 'WALL', score: 12000 },
                { name: 'BLOCK', score: 8000 },
                { name: 'TILE', score: 5000 },
                { name: 'CHIP', score: 3000 },
            ],
            'snake-neon': [
                { name: 'VIPER', score: 4500 },
                { name: 'COBRA', score: 3200 },
                { name: 'FANG', score: 2100 },
                { name: 'SCALE', score: 1200 },
                { name: 'TAIL', score: 600 },
            ],
            'stack-tower': [
                { name: 'CRANE', score: 7500 },
                { name: 'BUILD', score: 5200 },
                { name: 'TOWER', score: 3500 },
                { name: 'STACK', score: 2000 },
                { name: 'BRICK', score: 1000 },
            ],
            'math-blitz': [
                { name: 'EULER', score: 12000 },
                { name: 'GAUSS', score: 9000 },
                { name: 'CALC', score: 6000 },
                { name: 'PLUS', score: 3500 },
                { name: 'SUM', score: 2000 },
            ],
            'color-clash': [
                { name: 'PRISM', score: 8500 },
                { name: 'CHROMA', score: 6200 },
                { name: 'HUE', score: 4500 },
                { name: 'TINT', score: 3000 },
                { name: 'SHADE', score: 1500 },
            ],
            'memory-grid': [
                { name: 'MIND', score: 7000 },
                { name: 'BRAIN', score: 5000 },
                { name: 'THINK', score: 3500 },
                { name: 'MEMO', score: 2000 },
                { name: 'CELL', score: 1000 },
            ],
            'asteroid-miner': [
                { name: 'DRILL', score: 4500 },
                { name: 'PICK', score: 3200 },
                { name: 'MINE', score: 2000 },
                { name: 'DIG', score: 1200 },
                { name: 'ROCK', score: 600 },
            ],
            'infinite-stairs': [
                { name: 'CLIMB', score: 180 },
                { name: 'STEP', score: 130 },
                { name: 'RISE', score: 90 },
                { name: 'JUMP', score: 55 },
                { name: 'HOP', score: 30 },
            ],
            'neon-tetris': [{ name:'BLOCK', score:15000 },{ name:'LINE', score:10000 },{ name:'GRID', score:6000 },{ name:'CELL', score:3000 },{ name:'DOT', score:1000 }],
            'galaga-neon': [{ name:'WING', score:30000 },{ name:'BOLT', score:20000 },{ name:'STAR', score:12000 },{ name:'BEAM', score:7000 },{ name:'SHIP', score:3000 }],
            'metal-rush': [{ name:'FURY', score:25000 },{ name:'BLITZ', score:18000 },{ name:'TANK', score:12000 },{ name:'SQUAD', score:7000 },{ name:'BOOT', score:3000 }],
            'dino-dash': [{ name:'DINO', score:200 },{ name:'DASH', score:150 },{ name:'LEAP', score:100 },{ name:'SKIP', score:60 },{ name:'HOP', score:30 }],
            'flap-neon': [{ name:'WING', score:120 },{ name:'SOAR', score:80 },{ name:'GLIDE', score:50 },{ name:'FLAP', score:30 },{ name:'FALL', score:15 }],
            'space-pong': [{ name:'SERVE', score:10000 },{ name:'RALLY', score:7000 },{ name:'SMASH', score:4500 },{ name:'VOLLEY', score:2500 },{ name:'BALL', score:1000 }],
            'fruit-slash': [{ name:'BLADE', score:8000 },{ name:'SLICE', score:5500 },{ name:'CHOP', score:3500 },{ name:'CUT', score:2000 },{ name:'NICK', score:800 }],
            'bubble-pop': [{ name:'POP', score:12000 },{ name:'BURST', score:8000 },{ name:'SNAP', score:5000 },{ name:'FIZZ', score:3000 },{ name:'DRIP', score:1000 }],
            'reaction-test': [{ name:'FLASH', score:5000 },{ name:'SPARK', score:3500 },{ name:'BLINK', score:2000 },{ name:'WINK', score:1200 },{ name:'SLOW', score:500 }],
            'simon-says': [{ name:'ECHO', score:6000 },{ name:'COPY', score:4000 },{ name:'LOOP', score:2500 },{ name:'RING', score:1500 },{ name:'BEEP', score:700 }],
            'maze-runner': [{ name:'PATH', score:8000 },{ name:'MAZE', score:5500 },{ name:'TURN', score:3500 },{ name:'WALK', score:2000 },{ name:'LOST', score:800 }],
            'whack-a-mole': [{ name:'HAMMER', score:6000 },{ name:'SMASH', score:4000 },{ name:'WHACK', score:2500 },{ name:'TAP', score:1500 },{ name:'MISS', score:700 }],
            'coin-catcher': [{ name:'GOLD', score:5000 },{ name:'SILVER', score:3500 },{ name:'BRONZE', score:2000 },{ name:'COPPER', score:1200 },{ name:'PENNY', score:500 }],
            'pipe-connect': [{ name:'FLOW', score:8000 },{ name:'LINK', score:5000 },{ name:'JOIN', score:3000 },{ name:'PIPE', score:1800 },{ name:'DRIP', score:800 }],
            'tank-battle': [{ name:'GENERAL', score:20000 },{ name:'COLONEL', score:14000 },{ name:'MAJOR', score:8000 },{ name:'PRIVATE', score:4000 },{ name:'CADET', score:1500 }],
            'jump-king': [{ name:'CROWN', score:150 },{ name:'KNIGHT', score:100 },{ name:'SQUIRE', score:65 },{ name:'PEASANT', score:35 },{ name:'FROG', score:15 }],
            'number-merge': [{ name:'2048', score:20000 },{ name:'1024', score:12000 },{ name:'512', score:7000 },{ name:'256', score:4000 },{ name:'128', score:1500 }],
            'archer-hero': [{ name:'SNIPER', score:10000 },{ name:'MARKSMAN', score:7000 },{ name:'ARCHER', score:4500 },{ name:'BOWMAN', score:2500 },{ name:'NOVICE', score:1000 }],
            'word-scramble': [{ name:'GENIUS', score:8000 },{ name:'SMART', score:5000 },{ name:'QUICK', score:3000 },{ name:'STEADY', score:1800 },{ name:'SLOW', score:700 }],
        },
    };

    function load() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) {
                const data = JSON.parse(saved);
                return { ...defaultData, ...data, rankings: { ...defaultData.rankings, ...data.rankings } };
            }
        } catch (e) {}
        return JSON.parse(JSON.stringify(defaultData));
    }

    function save(data) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }

    function getCoins() {
        return load().coins;
    }

    function isCrazyGames() {
        return typeof window.CrazyGames !== 'undefined' || window.location.hostname.includes('crazygames');
    }

    function spendCoin() {
        // CrazyGames = free play, no coins needed
        if (isCrazyGames()) {
            const data = load();
            data.totalGames++;
            save(data);
            return true;
        }
        const data = load();
        if (data.coins <= 0) return false;
        data.coins--;
        data.totalGames++;
        save(data);
        return true;
    }

    function addCoins(amount) {
        const data = load();
        data.coins = Math.min(30, data.coins + amount); // max 30 coins
        save(data);
        return data.coins;
    }

    function submitScore(gameId, score) {
        const data = load();

        // Update best score
        if (!data.bestScores[gameId] || score > data.bestScores[gameId]) {
            data.bestScores[gameId] = score;
        }

        // Update rankings
        if (!data.rankings[gameId]) data.rankings[gameId] = [];
        const rankings = data.rankings[gameId];
        const entry = { name: data.profile.name, score, isPlayer: true };

        // Remove old player entry
        const existing = rankings.findIndex(r => r.isPlayer);
        if (existing !== -1 && rankings[existing].score < score) {
            rankings.splice(existing, 1);
        } else if (existing !== -1) {
            save(data);
            return data.bestScores[gameId];
        }

        // Insert in order
        let inserted = false;
        for (let i = 0; i < rankings.length; i++) {
            if (score > rankings[i].score) {
                rankings.splice(i, 0, entry);
                inserted = true;
                break;
            }
        }
        if (!inserted) rankings.push(entry);

        // Keep top 10
        if (rankings.length > 10) rankings.length = 10;

        // Bonus coin for new record
        if (score === data.bestScores[gameId]) {
            data.coins = Math.min(30, data.coins + 1);
        }

        updateTitle(data);
        save(data);
        return data.bestScores[gameId];
    }

    function updateTitle(data) {
        const totalBest = Object.values(data.bestScores).reduce((a, b) => a + b, 0);
        const gamesPlayed = Object.keys(data.bestScores).length;
        if (totalBest >= 100000) data.profile.title = 'ARCADE KING';
        else if (totalBest >= 50000) data.profile.title = 'MASTER';
        else if (totalBest >= 20000) data.profile.title = 'VETERAN';
        else if (totalBest >= 10000) data.profile.title = 'SKILLED';
        else if (totalBest >= 5000) data.profile.title = 'REGULAR';
        else if (gamesPlayed >= 5) data.profile.title = 'EXPLORER';
        else if (data.totalGames >= 10) data.profile.title = 'GAMER';
        else data.profile.title = 'ROOKIE';
    }

    function getRankings(gameId) {
        return load().rankings[gameId] || [];
    }

    function getData() {
        return load();
    }

    function setName(name) {
        const data = load();
        data.profile.name = name.toUpperCase().slice(0, 8);
        save(data);
    }

    function getGameIds() {
        return GAME_IDS;
    }

    // Simulated ad watching (in real app, this calls native AdMob bridge)
    function watchAd() {
        return new Promise(async (resolve) => {
            const earned = 3 + Math.floor(Math.random() * 3);
            // Try CrazyGames rewarded ad first
            if (typeof CrazyAds !== 'undefined' && CrazyAds.isOnCrazyGames()) {
                const success = await CrazyAds.showRewarded();
                if (success) {
                    addCoins(earned);
                    resolve(earned);
                } else {
                    // Ad failed, give 1 coin as consolation
                    addCoins(1);
                    resolve(1);
                }
            } else {
                // Not on CrazyGames, simulate ad
                setTimeout(() => {
                    addCoins(earned);
                    resolve(earned);
                }, 1500);
            }
        });
    }

    return {
        getCoins, spendCoin, addCoins,
        submitScore, getRankings, getData,
        setName, watchAd, getGameIds,
    };
})();

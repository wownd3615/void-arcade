// ═══════════════════════════════════════════════════════════════
// VOID ARCADE - CrazyGames SDK Integration
// Handles ad display: midgame ads (between games) and rewarded ads
// ═══════════════════════════════════════════════════════════════

const CrazyAds = (() => {
    let sdk = null;
    let initialized = false;

    function init() {
        if (initialized) return;
        if (typeof window.CrazyGames !== 'undefined' && window.CrazyGames.SDK) {
            sdk = window.CrazyGames.SDK;
            initialized = true;
            console.log('[CrazyAds] SDK initialized');
        }
    }

    // Show midgame ad (between games, game over → lobby transition)
    function showMidgame() {
        return new Promise((resolve) => {
            init();
            if (!sdk) { resolve(false); return; }
            try {
                sdk.ad.requestAd('midgame', {
                    adFinished: () => { console.log('[CrazyAds] Midgame ad finished'); resolve(true); },
                    adError: (err) => { console.log('[CrazyAds] Midgame ad error:', err); resolve(false); },
                    adStarted: () => { console.log('[CrazyAds] Midgame ad started'); },
                });
            } catch (e) {
                console.log('[CrazyAds] Midgame error:', e);
                resolve(false);
            }
        });
    }

    // Show rewarded ad (watch ad for coins)
    function showRewarded() {
        return new Promise((resolve) => {
            init();
            if (!sdk) { resolve(false); return; }
            try {
                sdk.ad.requestAd('rewarded', {
                    adFinished: () => { console.log('[CrazyAds] Rewarded ad finished'); resolve(true); },
                    adError: (err) => { console.log('[CrazyAds] Rewarded ad error:', err); resolve(false); },
                    adStarted: () => { console.log('[CrazyAds] Rewarded ad started'); },
                });
            } catch (e) {
                console.log('[CrazyAds] Rewarded error:', e);
                resolve(false);
            }
        });
    }

    // Notify SDK about game events (helps with ad timing)
    function gameplayStart() {
        init();
        if (sdk) {
            try { sdk.game.gameplayStart(); } catch(e) {}
        }
    }

    function gameplayStop() {
        init();
        if (sdk) {
            try { sdk.game.gameplayStop(); } catch(e) {}
        }
    }

    // Check if running on CrazyGames
    function isOnCrazyGames() {
        return typeof window.CrazyGames !== 'undefined';
    }

    return { showMidgame, showRewarded, gameplayStart, gameplayStop, isOnCrazyGames, init };
})();

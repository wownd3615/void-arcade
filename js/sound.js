// ═══════════════════════════════════════════════════════════════
// VOID ARCADE - Sound System (Web Audio API, No Files Needed)
// All sounds generated procedurally
// ═══════════════════════════════════════════════════════════════

const Sound = (() => {
    let ctx = null;
    let enabled = true;
    let masterVol = 0.3;

    function init() {
        if (ctx) return;
        try {
            ctx = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {}
    }

    // Auto-init on first user interaction
    function ensureCtx() {
        if (!ctx) init();
        if (ctx && ctx.state === 'suspended') ctx.resume();
        return ctx;
    }

    function setEnabled(v) { enabled = v; }
    function isEnabled() { return enabled; }
    function setVolume(v) { masterVol = Math.max(0, Math.min(1, v)); }

    // ─── Core Synth ───
    function play(freq, dur, type, vol, delay) {
        if (!enabled) return;
        const c = ensureCtx();
        if (!c) return;
        const t = c.currentTime + (delay || 0);
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = type || 'square';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime((vol || 0.15) * masterVol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t);
        osc.stop(t + dur);
    }

    function noise(dur, vol) {
        if (!enabled) return;
        const c = ensureCtx();
        if (!c) return;
        const bufSize = c.sampleRate * dur;
        const buf = c.createBuffer(1, bufSize, c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource();
        const gain = c.createGain();
        src.buffer = buf;
        gain.gain.setValueAtTime((vol || 0.1) * masterVol, c.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
        src.connect(gain);
        gain.connect(c.destination);
        src.start();
    }

    // ─── Game Sound Effects ───

    // Shooting / bullet fire
    function shoot() {
        play(800, 0.05, 'square', 0.08);
        play(600, 0.03, 'square', 0.05, 0.02);
    }

    // Enemy hit
    function hit() {
        play(300, 0.08, 'square', 0.12);
    }

    // Enemy destroyed / small explosion
    function explode() {
        noise(0.15, 0.15);
        play(150, 0.15, 'sawtooth', 0.1);
        play(80, 0.2, 'sine', 0.08, 0.05);
    }

    // Boss explosion (bigger)
    function bossExplode() {
        noise(0.4, 0.2);
        play(100, 0.3, 'sawtooth', 0.15);
        play(60, 0.4, 'sine', 0.12, 0.1);
        play(40, 0.5, 'sine', 0.1, 0.2);
    }

    // Player hit / damage taken
    function playerHit() {
        play(200, 0.15, 'sawtooth', 0.15);
        play(100, 0.2, 'square', 0.1, 0.05);
        noise(0.1, 0.1);
    }

    // Player death
    function death() {
        play(400, 0.1, 'square', 0.15);
        play(300, 0.1, 'square', 0.12, 0.1);
        play(200, 0.15, 'square', 0.1, 0.2);
        play(100, 0.3, 'sawtooth', 0.12, 0.3);
        noise(0.3, 0.15);
    }

    // Item / powerup pickup
    function pickup() {
        play(600, 0.08, 'sine', 0.12);
        play(800, 0.08, 'sine', 0.1, 0.06);
        play(1000, 0.1, 'sine', 0.08, 0.12);
    }

    // Level up / upgrade
    function levelUp() {
        play(523, 0.1, 'sine', 0.12);
        play(659, 0.1, 'sine', 0.1, 0.1);
        play(784, 0.1, 'sine', 0.1, 0.2);
        play(1047, 0.15, 'sine', 0.12, 0.3);
    }

    // Coin earned
    function coin() {
        play(1200, 0.06, 'sine', 0.1);
        play(1600, 0.08, 'sine', 0.08, 0.06);
    }

    // Button click / menu select
    function click() {
        play(1000, 0.03, 'sine', 0.08);
    }

    // Game start
    function gameStart() {
        play(440, 0.08, 'square', 0.1);
        play(554, 0.08, 'square', 0.08, 0.08);
        play(659, 0.08, 'square', 0.08, 0.16);
        play(880, 0.12, 'square', 0.1, 0.24);
    }

    // ─── Rhythm Game Sounds ───
    function rhythmPerfect() {
        play(880, 0.08, 'sine', 0.12);
        play(1320, 0.06, 'sine', 0.06, 0.04);
    }

    function rhythmGreat() {
        play(660, 0.08, 'sine', 0.1);
    }

    function rhythmGood() {
        play(440, 0.08, 'sine', 0.08);
    }

    function rhythmMiss() {
        play(100, 0.08, 'sawtooth', 0.1);
    }

    // ─── Dodge Game Sounds ───
    function dash() {
        play(500, 0.05, 'sine', 0.1);
        play(800, 0.05, 'sine', 0.08, 0.03);
        noise(0.05, 0.05);
    }

    function graze() {
        play(1200, 0.03, 'sine', 0.06);
    }

    // ─── Puzzle / Brain Sounds ───
    function correct() {
        play(880, 0.08, 'sine', 0.1);
        play(1100, 0.06, 'sine', 0.08, 0.05);
    }

    function wrong() {
        play(200, 0.15, 'sawtooth', 0.12);
        play(150, 0.15, 'sawtooth', 0.08, 0.08);
    }

    function tick() {
        play(1000, 0.02, 'sine', 0.04);
    }

    // ─── Stack / Place Sounds ───
    function stackPerfect() {
        play(880, 0.06, 'sine', 0.12);
        play(1100, 0.06, 'sine', 0.1, 0.05);
        play(1320, 0.08, 'sine', 0.08, 0.1);
    }

    function stackPlace() {
        play(300, 0.06, 'square', 0.1);
        noise(0.03, 0.06);
    }

    function stackFall() {
        play(200, 0.1, 'sawtooth', 0.08);
        play(150, 0.15, 'sawtooth', 0.06, 0.08);
    }

    // ─── Mining Sounds ───
    function mine() {
        play(400 + Math.random() * 200, 0.04, 'square', 0.06);
        noise(0.02, 0.04);
    }

    function mineCrit() {
        play(800, 0.06, 'sine', 0.1);
        play(1000, 0.04, 'sine', 0.08, 0.03);
        noise(0.04, 0.06);
    }

    function mineBreak() {
        noise(0.12, 0.12);
        play(200, 0.1, 'sawtooth', 0.08);
        play(150, 0.15, 'sine', 0.06, 0.05);
    }

    // ─── Snake Sounds ───
    function eat() {
        play(600, 0.05, 'sine', 0.1);
        play(900, 0.05, 'sine', 0.08, 0.04);
    }

    function snakeDeath() {
        play(300, 0.08, 'square', 0.1);
        play(200, 0.1, 'square', 0.08, 0.08);
        play(100, 0.2, 'sawtooth', 0.08, 0.16);
    }

    // ─── Stair Sounds ───
    function step() {
        play(500 + Math.random() * 300, 0.04, 'sine', 0.08);
    }

    function stepBonus() {
        play(800, 0.05, 'sine', 0.1);
        play(1000, 0.05, 'sine', 0.08, 0.04);
        play(1200, 0.06, 'sine', 0.06, 0.08);
    }

    // ─── Memory Sounds ───
    function tileReveal() {
        play(600, 0.08, 'sine', 0.08);
    }

    function tileCorrect() {
        play(800, 0.06, 'sine', 0.1);
    }

    function tileWrong() {
        play(200, 0.12, 'sawtooth', 0.1);
    }

    function roundClear() {
        play(523, 0.08, 'sine', 0.1);
        play(659, 0.08, 'sine', 0.08, 0.08);
        play(784, 0.08, 'sine', 0.08, 0.16);
        play(1047, 0.12, 'sine', 0.1, 0.24);
    }

    return {
        init, ensureCtx, setEnabled, isEnabled, setVolume,
        // Common
        shoot, hit, explode, bossExplode, playerHit, death,
        pickup, levelUp, coin, click, gameStart,
        // Rhythm
        rhythmPerfect, rhythmGreat, rhythmGood, rhythmMiss,
        // Dodge
        dash, graze,
        // Brain
        correct, wrong, tick,
        // Stack
        stackPerfect, stackPlace, stackFall,
        // Mining
        mine, mineCrit, mineBreak,
        // Snake
        eat, snakeDeath,
        // Stairs
        step, stepBonus,
        // Memory
        tileReveal, tileCorrect, tileWrong, roundClear,
    };
})();

// Auto-init on first touch/click
document.addEventListener('touchstart', () => Sound.ensureCtx(), { once: true });
document.addEventListener('click', () => Sound.ensureCtx(), { once: true });
document.addEventListener('keydown', () => Sound.ensureCtx(), { once: true });

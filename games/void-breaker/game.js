// ═══════════════════════════════════════════════════════════════
// VOID BREAKER - 100-Point Quality Arcade Shooter
// Gradual difficulty, boss patterns, combo scoring, VS-style leveling
// ═══════════════════════════════════════════════════════════════

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;
const W = 400, H = 650;

// ─── States ───
const STATE = { GUIDE: -1, MENU: 0, PLAYING: 1, GAMEOVER: 2, LEVELUP: 3 };
let gameState = STATE.GUIDE;

// ─── Game Variables ───
let score = 0;
let wave = 1;
let gameTime = 0; // seconds elapsed
let frameCount = 0;
let screenShake = 0;
let screenShakeX = 0, screenShakeY = 0;
let xpBar = 0, xpMax = 180, level = 1;
let levelUpChoices = [];
let combo = 0, comboTimer = 0;
let totalKills = 0, maxCombo = 0, bossKills = 0;
let waveDamaged = false; // for no-damage bonus
let noDamageWaves = 0;
let difficultyMult = 1; // loop multiplier after boss
let spawnTimer = 0;
let bossActive = false;
let miniBossActive = false;
let wave5BossSpawned = false;
let wave6BossSpawned = false;
let wave7BossSpawned = false;

// ─── Stats System (Vampire Survivors style) ───
let stats = { atk: 1, spd: 1, def: 0, luck: 0, fireRate: 8, bulletCount: 1, pierce: false, shield: 0 };

const UPGRADES = [
    { name: 'ATK UP', desc: 'Damage +1', icon: '\u2694', apply: () => { stats.atk++; } },
    { name: 'SPEED UP', desc: 'Move speed +0.5', icon: '\u26A1', apply: () => { stats.spd++; } },
    { name: 'FIRE RATE', desc: 'Shoot faster', icon: '\uD83D\uDD25', apply: () => { stats.fireRate = Math.max(3, stats.fireRate - 1); } },
    { name: 'MULTI SHOT', desc: 'Bullet +1', icon: '\u2727', apply: () => { stats.bulletCount = Math.min(5, stats.bulletCount + 1); } },
    { name: 'DEFENSE', desc: 'Longer invincibility', icon: '\uD83D\uDEE1', apply: () => { stats.def++; } },
    { name: 'LUCK', desc: 'More item drops', icon: '\uD83C\uDF40', apply: () => { stats.luck++; } },
    { name: 'PIERCE', desc: 'Bullets pierce', icon: '\u27B3', apply: () => { stats.pierce = true; } },
    { name: 'SHIELD', desc: 'Shield +1', icon: '\uD83D\uDCA0', apply: () => { stats.shield++; } },
    { name: 'HP UP', desc: 'Heal +2', icon: '\u2764', apply: () => { if (player) player.hp = Math.min(player.maxHp, player.hp + 2); } },
    { name: 'MAX HP', desc: 'Max HP +1', icon: '\u2795', apply: () => { if (player) { player.maxHp++; player.hp++; } } },
];

// ─── Input ───
const keys = {};
const touch = { active: false, x: 0, y: 0, startX: 0, startY: 0 };

window.addEventListener('keydown', e => {
    keys[e.code] = true;
    e.preventDefault();
    if ((e.code === 'Enter' || e.code === 'Space') && gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    if ((e.code === 'Enter' || e.code === 'Space') && gameState === STATE.MENU) { startGame(); return; }
    if (gameState === STATE.GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
        if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (gameState === STATE.LEVELUP) {
        if (e.code === 'Digit1' || e.code === 'Numpad1') pickUpgrade(0);
        if (e.code === 'Digit2' || e.code === 'Numpad2') pickUpgrade(1);
        if (e.code === 'Digit3' || e.code === 'Numpad3') pickUpgrade(2);
    }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const t = e.touches[0];
    touch.active = true;
    touch.x = (t.clientX - rect.left) * (W / rect.width);
    touch.y = (t.clientY - rect.top) * (H / rect.height);
    touch.startX = touch.x;
    touch.startY = touch.y;

    if (gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    if (gameState === STATE.MENU) { startGame(); return; }
    if (gameState === STATE.GAMEOVER) {
        const btn = GameUI.checkGameOverClick(touch.x, touch.y);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (gameState === STATE.LEVELUP) {
        const bw = 110, bh = 80, gap = 12;
        const totalW = 3 * bw + 2 * gap;
        const startX = (W - totalW) / 2;
        const by = H / 2 + 20;
        for (let i = 0; i < 3; i++) {
            const bx = startX + i * (bw + gap);
            if (touch.x >= bx && touch.x <= bx + bw && touch.y >= by && touch.y <= by + bh) {
                pickUpgrade(i);
            }
        }
    }
}, { passive: false });
canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const t = e.touches[0];
    touch.x = (t.clientX - rect.left) * (W / rect.width);
    touch.y = (t.clientY - rect.top) * (H / rect.height);
}, { passive: false });
canvas.addEventListener('touchend', () => { touch.active = false; });

// ─── Colors ───
const C = {
    player: '#00e5ff', bullet: '#ffea00',
    drone: '#ff1744', shooter: '#d500f9', tank: '#ff9100',
    miniBoss: '#e040fb', boss: '#f50057',
    particle: ['#00e5ff', '#ffea00', '#ff1744', '#d500f9', '#76ff03', '#ff9100'],
};

// ─── Objects ───
let player = null;
let bullets = [], enemies = [], particles = [], stars = [], powerups = [], enemyBullets = [];
let waveAnnounce = { text: '', timer: 0 };

function createPlayer() {
    return { x: W / 2, y: H - 70, w: 28, h: 28, hp: 5, maxHp: 5, invincible: 0, fireCooldown: 0 };
}

// ═══════════════════════════════════════════════════════════════
// STARS BACKGROUND
// ═══════════════════════════════════════════════════════════════
function initStars() {
    stars = [];
    for (let i = 0; i < 100; i++) {
        stars.push({
            x: Math.random() * W, y: Math.random() * H,
            size: Math.random() * 1.5 + 0.3,
            speed: Math.random() * 1.5 + 0.3,
            alpha: Math.random() * 0.5 + 0.15,
            twinkle: Math.random() * Math.PI * 2,
        });
    }
}

function updateStars() {
    for (const s of stars) {
        s.y += s.speed;
        s.twinkle += 0.02;
        if (s.y > H) { s.y = -2; s.x = Math.random() * W; }
    }
}

function drawStars() {
    for (const s of stars) {
        ctx.globalAlpha = s.alpha * (0.7 + 0.3 * Math.sin(s.twinkle));
        ctx.fillStyle = '#fff';
        ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
}

// ═══════════════════════════════════════════════════════════════
// PARTICLES
// ═══════════════════════════════════════════════════════════════
function spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = Math.random() * (speed || 4) + 1;
        particles.push({
            x, y,
            vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            life: 25 + Math.random() * 15, maxLife: 40,
            color: color || C.particle[Math.floor(Math.random() * C.particle.length)],
            size: Math.random() * 3 + 1,
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy;
        p.vx *= 0.96; p.vy *= 0.96;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 4;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
}

// ═══════════════════════════════════════════════════════════════
// PLAYER
// ═══════════════════════════════════════════════════════════════
function updatePlayer() {
    const p = player; if (!p) return;
    let dx = 0, dy = 0;
    const spd = 3.5 + stats.spd * 0.5;

    if (touch.active) {
        const tdx = touch.x - p.x;
        const tdy = touch.y - 40 - p.y;
        const dist = Math.sqrt(tdx * tdx + tdy * tdy);
        if (dist > 5) { dx = tdx / dist; dy = tdy / dist; }
    } else {
        if (keys['ArrowLeft'] || keys['KeyA']) dx = -1;
        if (keys['ArrowRight'] || keys['KeyD']) dx = 1;
        if (keys['ArrowUp'] || keys['KeyW']) dy = -1;
        if (keys['ArrowDown'] || keys['KeyS']) dy = 1;
        if (dx && dy) { dx *= 0.707; dy *= 0.707; }
    }

    p.x += dx * spd; p.y += dy * spd;
    p.x = Math.max(16, Math.min(W - 16, p.x));
    p.y = Math.max(16, Math.min(H - 16, p.y));

    if (p.fireCooldown > 0) p.fireCooldown--;
    if (p.fireCooldown <= 0) {
        firePlayerBullet();
        p.fireCooldown = stats.fireRate;
    }

    if (p.invincible > 0) p.invincible--;
}

function firePlayerBullet() {
    const p = player;
    const bspd = 9;
    const spread = stats.bulletCount;
    const totalAngle = (spread - 1) * 0.12;
    const startAngle = -Math.PI / 2 - totalAngle / 2;

    for (let i = 0; i < spread; i++) {
        const angle = startAngle + i * (spread > 1 ? totalAngle / (spread - 1) : 0);
        bullets.push({
            x: p.x, y: p.y - 14,
            vx: Math.cos(angle) * bspd, vy: Math.sin(angle) * bspd,
            dmg: stats.atk, pierce: stats.pierce, hit: 0,
        });
    }
    Sound.shoot();
}

function drawPlayer() {
    const p = player; if (!p) return;
    if (p.invincible > 0 && Math.floor(p.invincible / 3) % 2 === 0) ctx.globalAlpha = 0.3;

    ctx.save(); ctx.translate(p.x, p.y);

    // Shield visual
    if (stats.shield > 0) {
        ctx.strokeStyle = 'rgba(0,229,255,0.3)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.stroke();
        // Shield count pips
        for (let i = 0; i < stats.shield; i++) {
            const a = -Math.PI / 2 + (i / Math.max(stats.shield, 1)) * Math.PI * 2;
            ctx.fillStyle = '#00e5ff';
            ctx.beginPath();
            ctx.arc(Math.cos(a) * 22, Math.sin(a) * 22, 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // Ship body
    ctx.shadowColor = C.player; ctx.shadowBlur = 12;
    ctx.fillStyle = C.player;
    ctx.beginPath();
    ctx.moveTo(0, -14); ctx.lineTo(-14, 14); ctx.lineTo(-3, 8);
    ctx.lineTo(0, 12); ctx.lineTo(3, 8); ctx.lineTo(14, 14);
    ctx.closePath(); ctx.fill();

    // Cockpit
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(0, -1, 2.5, 0, Math.PI * 2); ctx.fill();

    // Engine glow
    const flk = Math.random() * 5 + 6;
    const flkW = 3 + Math.random() * 2;
    ctx.fillStyle = '#ffea00'; ctx.shadowColor = '#ffea00'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(-flkW, 10); ctx.lineTo(0, 10 + flk); ctx.lineTo(flkW, 10); ctx.closePath(); ctx.fill();
    // Side engines
    ctx.globalAlpha = 0.6;
    const flk2 = Math.random() * 3 + 3;
    ctx.beginPath(); ctx.moveTo(-10, 12); ctx.lineTo(-9, 12 + flk2); ctx.lineTo(-8, 12); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(8, 12); ctx.lineTo(9, 12 + flk2); ctx.lineTo(10, 12); ctx.closePath(); ctx.fill();

    ctx.restore(); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
}

// ═══════════════════════════════════════════════════════════════
// BULLETS
// ═══════════════════════════════════════════════════════════════
function updateBullets() {
    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx; b.y += b.vy;
        if (b.y < -20 || b.y > H + 20 || b.x < -20 || b.x > W + 20) bullets.splice(i, 1);
    }
}

function drawBullets() {
    ctx.shadowColor = C.bullet; ctx.shadowBlur = 6;
    for (const b of bullets) {
        ctx.fillStyle = b.pierce ? '#76ff03' : C.bullet;
        ctx.fillRect(b.x - 2, b.y - 5, 4, 10);
    }
    ctx.shadowBlur = 0;
}

// ═══════════════════════════════════════════════════════════════
// ENEMY BULLETS
// ═══════════════════════════════════════════════════════════════
function updateEnemyBullets() {
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const b = enemyBullets[i];
        b.x += b.vx; b.y += b.vy;
        if (b.rotSpeed) { // for spiral bullets
            const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
            const angle = Math.atan2(b.vy, b.vx) + b.rotSpeed;
            b.vx = Math.cos(angle) * speed;
            b.vy = Math.sin(angle) * speed;
        }
        if (b.y < -30 || b.y > H + 30 || b.x < -30 || b.x > W + 30) { enemyBullets.splice(i, 1); continue; }
        if (player && player.invincible <= 0) {
            const dx = b.x - player.x, dy = b.y - player.y;
            if (dx * dx + dy * dy < (8 + (b.size || 3)) * (8 + (b.size || 3))) {
                hitPlayer(); enemyBullets.splice(i, 1);
            }
        }
    }
}

function drawEnemyBullets() {
    for (const b of enemyBullets) {
        ctx.fillStyle = b.color || '#ff1744';
        ctx.shadowColor = b.color || '#ff1744'; ctx.shadowBlur = 5;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.size || 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;
}

// ═══════════════════════════════════════════════════════════════
// ENEMY TYPES
// ═══════════════════════════════════════════════════════════════
const ETYPES = {
    drone:    { w: 20, h: 20, hp: 2,  speed: 1.5, baseScore: 100, color: C.drone, fireRate: 0 },
    shooter:  { w: 24, h: 24, hp: 4,  speed: 1.0, baseScore: 200, color: C.shooter, fireRate: 120 },
    tank:     { w: 30, h: 30, hp: 12, speed: 0.6, baseScore: 500, color: C.tank, fireRate: 80 },
    miniBoss: { w: 40, h: 40, hp: 30, speed: 0.5, baseScore: 2000, color: C.miniBoss, fireRate: 60, isBoss: true },
    boss:     { w: 55, h: 55, hp: 80, speed: 0.4, baseScore: 5000, color: C.boss, fireRate: 40, isBoss: true },
};

function spawnEnemy(type, x, y) {
    const d = ETYPES[type];
    const hpMult = difficultyMult;
    const e = {
        ...d, type,
        x: x !== undefined ? x : Math.random() * (W - 80) + 40,
        y: y !== undefined ? y : -30,
        baseX: 0, timer: Math.random() * 100,
        fireCooldown: d.fireRate + Math.random() * 30,
        maxHp: Math.ceil(d.hp * hpMult), flash: 0,
        patternTimer: 0, patternPhase: 0,
        zigzag: false, zigzagAmp: 0,
    };
    e.hp = e.maxHp;
    e.baseX = e.x;
    enemies.push(e);
    return e;
}

// ═══════════════════════════════════════════════════════════════
// BOSS ATTACK PATTERNS
// ═══════════════════════════════════════════════════════════════
function bossPatternRing(e, count, speed) {
    count = count || 8;
    speed = speed || 2;
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        enemyBullets.push({
            x: e.x, y: e.y + e.h / 2,
            vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
            color: e.color, size: 4,
        });
    }
}

function bossPatternAimedBurst(e, count, speed) {
    if (!player) return;
    count = count || 3;
    speed = speed || 3;
    const baseAngle = Math.atan2(player.y - e.y, player.x - e.x);
    for (let i = 0; i < count; i++) {
        setTimeout(() => {
            if (gameState !== STATE.PLAYING) return;
            enemyBullets.push({
                x: e.x, y: e.y + e.h / 2,
                vx: Math.cos(baseAngle) * speed, vy: Math.sin(baseAngle) * speed,
                color: '#ff1744', size: 4,
            });
        }, i * 100);
    }
}

function bossPatternSpiral(e, bullets, speed, rotSpeed) {
    bullets = bullets || 20;
    speed = speed || 2;
    rotSpeed = rotSpeed || 0.008;
    const baseAngle = e.patternPhase * 0.3;
    for (let i = 0; i < bullets; i++) {
        setTimeout(() => {
            if (gameState !== STATE.PLAYING) return;
            const a = baseAngle + (i / bullets) * Math.PI * 4;
            enemyBullets.push({
                x: e.x, y: e.y + e.h / 2,
                vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
                color: '#e040fb', size: 3, rotSpeed: rotSpeed,
            });
        }, i * 50);
    }
}

function bossPatternCross(e, speed) {
    speed = speed || 2;
    const rot = e.timer * 0.01;
    for (let arm = 0; arm < 4; arm++) {
        const a = rot + (arm / 4) * Math.PI * 2;
        for (let j = 0; j < 3; j++) {
            const s = speed + j * 0.5;
            enemyBullets.push({
                x: e.x, y: e.y + e.h / 2,
                vx: Math.cos(a) * s, vy: Math.sin(a) * s,
                color: '#ff9100', size: 3,
            });
        }
    }
}

function bossPatternScatter(e, count, speed) {
    count = count || 6;
    speed = speed || 2.5;
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = speed * (0.7 + Math.random() * 0.6);
        enemyBullets.push({
            x: e.x, y: e.y + e.h / 2,
            vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            color: '#ff1744', size: 3 + Math.random() * 2,
        });
    }
}

// ═══════════════════════════════════════════════════════════════
// ENEMY UPDATE
// ═══════════════════════════════════════════════════════════════
function updateEnemies() {
    const spdMult = 1 + (difficultyMult - 1) * 0.15;

    for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.timer++;
        e.patternTimer++;
        if (e.flash > 0) e.flash--;
        const spd = e.speed * spdMult;

        // Movement by type
        if (e.type === 'boss' || e.type === 'miniBoss') {
            // Boss enters from top, then sways
            if (e.y < 80) {
                e.y += spd * 1.5;
            } else {
                e.x += Math.sin(e.timer * 0.015) * 1.5;
                e.y = 80 + Math.sin(e.timer * 0.01) * 15;
            }
            e.x = Math.max(e.w, Math.min(W - e.w, e.x));

            // Boss attack patterns
            updateBossAttacks(e);
        } else if (e.type === 'drone') {
            e.y += spd;
            if (e.zigzag) {
                e.x = e.baseX + Math.sin(e.timer * 0.04) * e.zigzagAmp;
            }
        } else if (e.type === 'tank') {
            e.y += spd * 0.6;
            e.x = e.baseX + Math.sin(e.timer * 0.025) * 35;
            // Tank fires aimed shots
            if (e.fireRate > 0 && player && e.y > 0) {
                e.fireCooldown--;
                if (e.fireCooldown <= 0) {
                    const angle = Math.atan2(player.y - e.y, player.x - e.x);
                    const bs = 2 + difficultyMult * 0.3;
                    enemyBullets.push({ x: e.x, y: e.y + e.h / 2, vx: Math.cos(angle) * bs, vy: Math.sin(angle) * bs, color: e.color, size: 4 });
                    e.fireCooldown = Math.max(40, e.fireRate - wave * 3);
                }
            }
        } else if (e.type === 'shooter') {
            e.y += spd;
            // Shooter fires at player
            if (e.fireRate > 0 && player && e.y > 0) {
                e.fireCooldown--;
                if (e.fireCooldown <= 0) {
                    const angle = Math.atan2(player.y - e.y, player.x - e.x);
                    const bs = 2 + (wave >= 3 ? 0.5 : 0);
                    enemyBullets.push({ x: e.x, y: e.y + e.h / 2, vx: Math.cos(angle) * bs, vy: Math.sin(angle) * bs, color: e.color, size: 3 });
                    e.fireCooldown = wave >= 3 ? Math.max(60, e.fireRate - wave * 5) : e.fireRate;
                }
            }
        }

        // Off-screen removal (non-boss)
        if (!e.isBoss && e.y > H + 40) { enemies.splice(i, 1); continue; }

        // Player collision
        if (player && player.invincible <= 0) {
            const colDist = (e.w + player.w) / 2 - 5;
            if (Math.abs(e.x - player.x) < colDist && Math.abs(e.y - player.y) < colDist) {
                hitPlayer();
                if (!e.isBoss) { e.hp -= 2; if (e.hp <= 0) destroyEnemy(i); }
            }
        }
    }
}

function updateBossAttacks(e) {
    if (e.y < 80) return; // still entering

    const hpRatio = e.hp / e.maxHp;

    if (e.type === 'miniBoss') {
        // Mini-boss: patterns 1 (ring) and 2 (aimed burst)
        const attackInterval = hpRatio > 0.5 ? 120 : 90;
        if (e.patternTimer % attackInterval === 0) {
            e.patternPhase++;
            if (e.patternPhase % 2 === 0) {
                bossPatternRing(e, 8, 1.5);
                screenShake = 3;
            } else {
                bossPatternAimedBurst(e, 3, 2.5);
            }
        }
    } else if (e.type === 'boss') {
        let attackInterval;
        if (hpRatio > 0.6) {
            // Phase 1: ring + aimed burst
            attackInterval = 150;
            if (e.patternTimer % attackInterval === 0) {
                e.patternPhase++;
                if (e.patternPhase % 3 === 0) {
                    bossPatternRing(e, 10, 1.8);
                    screenShake = 4;
                } else {
                    bossPatternAimedBurst(e, 3, 3);
                }
            }
        } else if (hpRatio > 0.3) {
            // Phase 2: add spiral, faster
            attackInterval = 120;
            if (e.patternTimer % attackInterval === 0) {
                e.patternPhase++;
                const pattern = e.patternPhase % 4;
                if (pattern === 0) { bossPatternRing(e, 12, 2); screenShake = 4; }
                else if (pattern === 1) { bossPatternAimedBurst(e, 4, 3.5); }
                else if (pattern === 2) { bossPatternSpiral(e, 16, 1.8, 0.006); screenShake = 3; }
                else { bossPatternAimedBurst(e, 3, 3); }
            }
        } else {
            // Phase 3: RAGE - all patterns, faster, spawn drones
            attackInterval = 90;
            if (e.patternTimer % attackInterval === 0) {
                e.patternPhase++;
                const pattern = e.patternPhase % 6;
                if (pattern === 0) { bossPatternRing(e, 12, 2.5); screenShake = 5; }
                else if (pattern === 1) { bossPatternAimedBurst(e, 5, 4); }
                else if (pattern === 2) { bossPatternSpiral(e, 20, 2, 0.008); screenShake = 4; }
                else if (pattern === 3) { bossPatternCross(e, 2.5); screenShake = 4; }
                else if (pattern === 4) { bossPatternScatter(e, 8, 3); screenShake = 3; }
                else {
                    // Spawn escort drones
                    spawnEnemy('drone', e.x - 40, e.y);
                    spawnEnemy('drone', e.x + 40, e.y);
                }
            }
        }
    }
}

// ═══════════════════════════════════════════════════════════════
// ENEMY DRAWING
// ═══════════════════════════════════════════════════════════════
function drawEnemies() {
    for (const e of enemies) {
        ctx.save(); ctx.translate(e.x, e.y);
        ctx.shadowColor = e.color; ctx.shadowBlur = e.flash > 0 ? 18 : 8;
        ctx.fillStyle = e.flash > 0 ? '#fff' : e.color;

        if (e.type === 'boss') {
            // Large menacing shape
            ctx.beginPath();
            ctx.moveTo(0, -e.h / 2);
            ctx.lineTo(e.w / 2, -e.h / 4);
            ctx.lineTo(e.w / 2 + 10, 0);
            ctx.lineTo(e.w / 2, e.h / 4);
            ctx.lineTo(e.w / 4, e.h / 2);
            ctx.lineTo(-e.w / 4, e.h / 2);
            ctx.lineTo(-e.w / 2, e.h / 4);
            ctx.lineTo(-e.w / 2 - 10, 0);
            ctx.lineTo(-e.w / 2, -e.h / 4);
            ctx.closePath(); ctx.fill();
            // Boss eyes
            ctx.fillStyle = '#fff'; ctx.shadowBlur = 0;
            ctx.beginPath(); ctx.arc(-10, -5, 4, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(10, -5, 4, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#000';
            ctx.beginPath(); ctx.arc(-10, -5, 2, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(10, -5, 2, 0, Math.PI * 2); ctx.fill();
            // HP bar
            drawBossHPBar(e);
        } else if (e.type === 'miniBoss') {
            // Smaller boss shape
            ctx.beginPath();
            ctx.moveTo(0, -e.h / 2);
            ctx.lineTo(e.w / 2, -e.h / 4);
            ctx.lineTo(e.w / 2 + 6, 0);
            ctx.lineTo(e.w / 2, e.h / 4);
            ctx.lineTo(0, e.h / 2);
            ctx.lineTo(-e.w / 2, e.h / 4);
            ctx.lineTo(-e.w / 2 - 6, 0);
            ctx.lineTo(-e.w / 2, -e.h / 4);
            ctx.closePath(); ctx.fill();
            // Eye
            ctx.fillStyle = '#fff'; ctx.shadowBlur = 0;
            ctx.beginPath(); ctx.arc(0, -3, 4, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#000';
            ctx.beginPath(); ctx.arc(0, -3, 2, 0, Math.PI * 2); ctx.fill();
            drawBossHPBar(e);
        } else if (e.type === 'tank') {
            // Octagon
            const s = e.w / 2;
            ctx.beginPath();
            for (let a = 0; a < 8; a++) {
                const ang = (a / 8) * Math.PI * 2 - Math.PI / 2;
                const px = Math.cos(ang) * s, py = Math.sin(ang) * s;
                a === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
            }
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#000'; ctx.shadowBlur = 0;
            ctx.beginPath(); ctx.arc(0, 0, s * 0.35, 0, Math.PI * 2); ctx.fill();
            // Armor lines
            ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(-s * 0.5, 0); ctx.lineTo(s * 0.5, 0); ctx.stroke();
        } else if (e.type === 'shooter') {
            // Diamond shape
            const s = e.w / 2;
            ctx.beginPath();
            ctx.moveTo(0, -s); ctx.lineTo(s, 0);
            ctx.lineTo(0, s); ctx.lineTo(-s, 0);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#000'; ctx.shadowBlur = 0;
            ctx.beginPath(); ctx.arc(0, 0, s * 0.25, 0, Math.PI * 2); ctx.fill();
        } else {
            // Drone: hexagon
            const s = e.w / 2;
            ctx.beginPath();
            for (let a = 0; a < 6; a++) {
                const ang = (a / 6) * Math.PI * 2 - Math.PI / 2;
                const px = Math.cos(ang) * s, py = Math.sin(ang) * s;
                a === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
            }
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#000'; ctx.shadowBlur = 0;
            ctx.beginPath(); ctx.arc(0, 0, s * 0.25, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
    }
    ctx.shadowBlur = 0;
}

function drawBossHPBar(e) {
    ctx.shadowBlur = 0;
    const bw = e.type === 'boss' ? 60 : 45;
    const hr = e.hp / e.maxHp;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-bw / 2, -e.h / 2 - 14, bw, 6);
    ctx.fillStyle = hr > 0.5 ? '#76ff03' : hr > 0.25 ? '#ffea00' : '#ff1744';
    ctx.fillRect(-bw / 2, -e.h / 2 - 14, bw * hr, 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1;
    ctx.strokeRect(-bw / 2, -e.h / 2 - 14, bw, 6);
}

// ═══════════════════════════════════════════════════════════════
// COLLISIONS
// ═══════════════════════════════════════════════════════════════
function checkCollisions() {
    for (let bi = bullets.length - 1; bi >= 0; bi--) {
        const b = bullets[bi];
        for (let ei = enemies.length - 1; ei >= 0; ei--) {
            const e = enemies[ei];
            if (Math.abs(b.x - e.x) < e.w / 2 + 3 && Math.abs(b.y - e.y) < e.h / 2 + 5) {
                e.hp -= b.dmg; e.flash = 4;
                Sound.hit();
                spawnParticles(b.x, b.y, C.bullet, 2, 2);
                if (!b.pierce) { bullets.splice(bi, 1); }
                else { b.hit++; if (b.hit > 3) bullets.splice(bi, 1); }
                if (e.hp <= 0) destroyEnemy(ei);
                break;
            }
        }
    }
}

// ═══════════════════════════════════════════════════════════════
// COMBO & SCORING
// ═══════════════════════════════════════════════════════════════
function addCombo() {
    combo++;
    comboTimer = 120; // 2 seconds at 60fps
    if (combo > maxCombo) maxCombo = combo;
}

function updateCombo() {
    if (comboTimer > 0) {
        comboTimer--;
        if (comboTimer <= 0) combo = 0;
    }
}

function getComboMultiplier() {
    return 1 + combo * 0.1; // x1.1, x1.2, x1.3...
}

function destroyEnemy(idx) {
    const e = enemies[idx];

    // Scoring: base_score * wave_multiplier * combo
    const waveMult = 1 + (wave - 1) * 0.2;
    const comboMult = getComboMultiplier();
    const pts = Math.floor(e.baseScore * waveMult * comboMult);
    score += pts;

    // XP
    const xpGain = e.isBoss ? 80 : e.baseScore / 5;
    xpBar += xpGain;

    // Combo
    addCombo();
    totalKills++;

    // Particles (color matches enemy type)
    spawnParticles(e.x, e.y, e.color, e.isBoss ? 40 : 12, e.isBoss ? 6 : 3);
    screenShake = e.isBoss ? 15 : 4;
    if (e.isBoss) Sound.bossExplode(); else Sound.explode();

    if (e.isBoss) {
        bossKills++;
        GameUI.screenFlash('#fff');
        bossActive = false;
        miniBossActive = false;
        // Boss kill bonus proportional to wave
        score += Math.floor(1000 * wave * 0.5);
    }

    // Item drop
    const dropChance = 0.08 + stats.luck * 0.04;
    if (Math.random() < (e.isBoss ? 1 : (wave >= 3 ? dropChance : 0))) {
        spawnPowerup(e.x, e.y);
    }

    enemies.splice(idx, 1);

    // Level up check
    if (xpBar >= xpMax) {
        xpBar -= xpMax;
        xpMax = Math.floor(xpMax * 1.35);
        triggerLevelUp();
    }
}

// ═══════════════════════════════════════════════════════════════
// POWERUPS
// ═══════════════════════════════════════════════════════════════
function spawnPowerup(x, y) {
    const types = ['heal', 'bomb', 'xp'];
    powerups.push({
        x, y,
        type: types[Math.floor(Math.random() * types.length)],
        vy: 1.2, timer: 0,
    });
}

function updatePowerups() {
    for (let i = powerups.length - 1; i >= 0; i--) {
        const pw = powerups[i];
        pw.y += pw.vy;
        pw.timer++;
        if (pw.y > H + 20) { powerups.splice(i, 1); continue; }
        if (player && Math.abs(pw.x - player.x) < 18 && Math.abs(pw.y - player.y) < 18) {
            if (pw.type === 'heal') {
                player.hp = Math.min(player.maxHp, player.hp + 1);
                GameUI.screenFlash('#00e5ff');
            } else if (pw.type === 'bomb') {
                for (const e of enemies) {
                    if (!e.isBoss) { score += e.baseScore; spawnParticles(e.x, e.y, e.color, 8, 3); }
                }
                enemies = enemies.filter(e => e.isBoss);
                screenShake = 10;
                GameUI.screenFlash('#ffea00');
            } else if (pw.type === 'xp') {
                xpBar += 50;
                if (xpBar >= xpMax) { xpBar -= xpMax; xpMax = Math.floor(xpMax * 1.35); triggerLevelUp(); }
            }
            Sound.pickup();
            spawnParticles(pw.x, pw.y, '#76ff03', 8, 3);
            powerups.splice(i, 1);
        }
    }
}

function drawPowerups() {
    for (const pw of powerups) {
        const pulse = Math.sin(pw.timer * 0.1) * 2;
        const colors = { heal: '#00e5ff', bomb: '#ff1744', xp: '#d500f9' };
        const syms = { heal: '+', bomb: '*', xp: 'XP' };
        ctx.save(); ctx.translate(pw.x, pw.y); ctx.rotate(pw.timer * 0.05);
        ctx.strokeStyle = colors[pw.type]; ctx.shadowColor = colors[pw.type]; ctx.shadowBlur = 10; ctx.lineWidth = 2;
        const s = 10 + pulse;
        ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0); ctx.closePath(); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = colors[pw.type]; ctx.font = pw.type === 'xp' ? '8px monospace' : '10px monospace';
        ctx.textAlign = 'center'; ctx.fillText(syms[pw.type], pw.x, pw.y + 4);
    }
    ctx.shadowBlur = 0;
}

// ═══════════════════════════════════════════════════════════════
// PLAYER DAMAGE
// ═══════════════════════════════════════════════════════════════
function hitPlayer() {
    if (!player || player.invincible > 0) return;
    if (stats.shield > 0) {
        stats.shield--;
        player.invincible = 30;
        spawnParticles(player.x, player.y, '#00e5ff', 10, 3);
        GameUI.screenFlash('#00e5ff');
        screenShake = 4;
        return;
    }
    player.hp--;
    Sound.playerHit();
    player.invincible = 60 + stats.def * 15;
    screenShake = 8;
    waveDamaged = true;
    spawnParticles(player.x, player.y, C.player, 12, 3);
    GameUI.screenFlash('#ff1744');
    if (player.hp <= 0) { Sound.death(); gameOver(); }
}

function gameOver() {
    gameState = STATE.GAMEOVER;
    spawnParticles(player.x, player.y, null, 50, 6);
    screenShake = 15;
    ArcadeSystem.submitScore('void-breaker', score);
}

// ═══════════════════════════════════════════════════════════════
// LEVEL UP (Vampire Survivors style)
// ═══════════════════════════════════════════════════════════════
function triggerLevelUp() {
    level++;
    Sound.levelUp();
    gameState = STATE.LEVELUP;
    const shuffled = [...UPGRADES].sort(() => Math.random() - 0.5);
    levelUpChoices = shuffled.slice(0, 3);
}

function pickUpgrade(idx) {
    if (idx >= 0 && idx < levelUpChoices.length) {
        levelUpChoices[idx].apply();
        gameState = STATE.PLAYING;
        GameUI.screenFlash('#76ff03');
    }
}

function drawLevelUp() {
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffea00'; ctx.shadowColor = '#ffea00'; ctx.shadowBlur = 15;
    ctx.font = 'bold 22px monospace';
    ctx.fillText('LEVEL ' + level + '!', W / 2, H / 2 - 70);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#aaa'; ctx.font = '10px monospace';
    ctx.fillText('CHOOSE AN UPGRADE', W / 2, H / 2 - 40);

    const bw = 110, bh = 80, gap = 12;
    const totalW = 3 * bw + 2 * gap;
    const startX = (W - totalW) / 2;
    const by = H / 2 + 20;
    const colors = ['#00e5ff', '#76ff03', '#d500f9'];

    for (let i = 0; i < 3; i++) {
        const bx = startX + i * (bw + gap);
        ctx.fillStyle = 'rgba(26,26,46,0.95)';
        ctx.strokeStyle = colors[i]; ctx.lineWidth = 2;
        ctx.shadowColor = colors[i]; ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 6); ctx.fill(); ctx.stroke();

        ctx.shadowBlur = 0;
        // Icon
        ctx.font = '16px serif'; ctx.fillStyle = '#fff';
        ctx.fillText(levelUpChoices[i].icon || '', bx + bw / 2, by + 20);
        // Name
        ctx.fillStyle = colors[i]; ctx.font = 'bold 9px monospace';
        ctx.fillText(levelUpChoices[i].name, bx + bw / 2, by + 38);
        // Desc
        ctx.fillStyle = '#aaa'; ctx.font = '8px monospace';
        ctx.fillText(levelUpChoices[i].desc, bx + bw / 2, by + 52);
        // Key hint
        ctx.fillStyle = '#555'; ctx.font = '9px monospace';
        ctx.fillText('[' + (i + 1) + ']', bx + bw / 2, by + 70);
    }
    ctx.shadowBlur = 0;
}

// ═══════════════════════════════════════════════════════════════
// FORMATIONS
// ═══════════════════════════════════════════════════════════════
function spawnFormation(type) {
    switch (type) {
        case 'single':
            spawnEnemy('drone');
            break;
        case 'single-shooter':
            spawnEnemy('shooter');
            break;
        case 'v-formation': {
            const cx = Math.random() * (W - 160) + 80;
            const count = 3 + Math.floor(Math.random() * 3); // 3-5
            for (let i = 0; i < count; i++) {
                const row = Math.floor(i / 2);
                const side = i % 2 === 0 ? -1 : 1;
                const ox = i === 0 ? 0 : side * row * 25;
                const oy = i === 0 ? 0 : -row * 20;
                const e = spawnEnemy('drone', cx + ox, -30 + oy);
                e.zigzag = false;
            }
            break;
        }
        case 'line': {
            const count = 4 + Math.floor(Math.random() * 3); // 4-6
            const spacing = (W - 80) / (count - 1);
            for (let i = 0; i < count; i++) {
                spawnEnemy('drone', 40 + i * spacing, -30 - Math.random() * 10);
            }
            break;
        }
        case 'escort': {
            const cx = Math.random() * (W - 120) + 60;
            spawnEnemy('shooter', cx, -30);
            spawnEnemy('drone', cx - 30, -15);
            spawnEnemy('drone', cx + 30, -15);
            break;
        }
        case 'heavy-escort': {
            const cx = Math.random() * (W - 140) + 70;
            spawnEnemy('tank', cx, -30);
            spawnEnemy('shooter', cx - 35, -10);
            spawnEnemy('shooter', cx + 35, -10);
            break;
        }
        case 'swarm': {
            const count = 6 + Math.floor(Math.random() * 5); // 6-10
            for (let i = 0; i < count; i++) {
                const e = spawnEnemy('drone', Math.random() * (W - 60) + 30, -30 - Math.random() * 60);
                e.zigzag = true;
                e.zigzagAmp = 20 + Math.random() * 30;
            }
            break;
        }
    }
}

// ═══════════════════════════════════════════════════════════════
// WAVE / DIFFICULTY SYSTEM
// ═══════════════════════════════════════════════════════════════
function getCurrentWave() {
    if (gameTime < 20) return 1;
    if (gameTime < 40) return 2;
    if (gameTime < 70) return 3;
    if (gameTime < 100) return 4;
    if (gameTime < 140) return 5;
    if (gameTime < 180) return 6;
    return 7;
}

function updateWaves() {
    // Update game time
    if (frameCount % 60 === 0) {
        gameTime++;
    }

    const newWave = getCurrentWave();
    if (newWave !== wave) {
        // No-damage bonus
        if (!waveDamaged) {
            score += 500;
            noDamageWaves++;
        }
        waveDamaged = false;
        wave = newWave;
        waveAnnounce = { text: 'WAVE ' + wave, timer: 120 };
        GameUI.screenFlash('#00e5ff');
    }

    // Don't spawn more if too many enemies
    if (enemies.length > 15) return;
    // Don't spawn during boss fights if boss is alive
    if (bossActive && wave < 7) return;

    spawnTimer++;

    switch (wave) {
        case 1: // Phase 1 (0~20sec): Only slow drones, single file, straight down
            if (spawnTimer % 120 === 0) { // every 2 sec
                const e = spawnEnemy('drone');
                e.zigzag = false;
            }
            break;

        case 2: // Phase 2 (20~40sec): Drones zigzag, introduce shooters
            if (spawnTimer % 90 === 0) {
                if (Math.random() < 0.65) {
                    const e = spawnEnemy('drone');
                    e.zigzag = true;
                    e.zigzagAmp = 30;
                } else {
                    spawnFormation('single-shooter');
                }
            }
            break;

        case 3: // Phase 3 (40~70sec): V-formations, faster shooters, first items
            if (spawnTimer % 80 === 0) {
                const r = Math.random();
                if (r < 0.4) {
                    spawnFormation('v-formation');
                } else if (r < 0.7) {
                    spawnFormation('escort');
                } else {
                    const e = spawnEnemy('drone');
                    e.zigzag = true;
                    e.zigzagAmp = 40;
                }
            }
            break;

        case 4: // Phase 4 (70~100sec): Tanks, mixed formations
            if (spawnTimer % 70 === 0) {
                const r = Math.random();
                if (r < 0.25) spawnFormation('v-formation');
                else if (r < 0.45) spawnFormation('escort');
                else if (r < 0.6) spawnEnemy('tank');
                else if (r < 0.75) spawnFormation('line');
                else {
                    const e = spawnEnemy('drone');
                    e.zigzag = true;
                    e.zigzagAmp = 50;
                }
            }
            break;

        case 5: // Phase 5 (100~140sec): MINI-BOSS (once only)
            if (!wave5BossSpawned && !miniBossActive && !bossActive) {
                if (enemies.filter(e => e.isBoss).length === 0) {
                    spawnEnemy('miniBoss', W / 2, -50);
                    miniBossActive = true;
                    wave5BossSpawned = true;
                    waveAnnounce = { text: 'MINI-BOSS!', timer: 120 };
                    GameUI.screenFlash('#e040fb');
                    screenShake = 8;
                }
            } else if (!miniBossActive) {
                // After mini-boss dies, regular spawning
                if (spawnTimer % 60 === 0) {
                    const r = Math.random();
                    if (r < 0.3) spawnFormation('swarm');
                    else if (r < 0.5) spawnFormation('escort');
                    else if (r < 0.7) spawnFormation('heavy-escort');
                    else spawnFormation('v-formation');
                }
            }
            break;

        case 6: // Phase 6 (140~180sec): Harder, mini-boss with 2 patterns (once only)
            if (!wave6BossSpawned && !miniBossActive && !bossActive && enemies.filter(e => e.isBoss).length === 0) {
                const mb = spawnEnemy('miniBoss', W / 2, -50);
                mb.maxHp = Math.ceil(40 * difficultyMult);
                mb.hp = mb.maxHp;
                miniBossActive = true;
                wave6BossSpawned = true;
                waveAnnounce = { text: 'MINI-BOSS!', timer: 120 };
                GameUI.screenFlash('#e040fb');
            }
            if (spawnTimer % 50 === 0 && enemies.length < 10) {
                const r = Math.random();
                if (r < 0.35) spawnFormation('swarm');
                else if (r < 0.55) spawnFormation('heavy-escort');
                else if (r < 0.75) spawnFormation('escort');
                else spawnFormation('line');
            }
            break;

        case 7: // Phase 7 (180sec+): FULL BOSS (once, then loops harder)
        default:
            if (!wave7BossSpawned && !bossActive && enemies.filter(e => e.type === 'boss').length === 0) {
                const boss = spawnEnemy('boss', W / 2, -60);
                boss.maxHp = Math.ceil(80 * difficultyMult);
                boss.hp = boss.maxHp;
                bossActive = true;
                wave7BossSpawned = true;
                waveAnnounce = { text: 'WARNING: BOSS!', timer: 150 };
                GameUI.screenFlash('#ff1744');
                screenShake = 12;
            }
            // Spawn support enemies during boss fight
            if (bossActive && spawnTimer % 120 === 0 && enemies.length < 8) {
                const r = Math.random();
                if (r < 0.5) spawnFormation('single');
                else spawnFormation('escort');
            }
            // After boss dies, loop with higher difficulty
            if (wave7BossSpawned && !bossActive && enemies.filter(e => e.type === 'boss').length === 0 && spawnTimer > 120) {
                difficultyMult += 0.3;
                gameTime = 0;
                wave = 0;
                spawnTimer = 0;
                wave5BossSpawned = false;
                wave6BossSpawned = false;
                wave7BossSpawned = false;
                waveAnnounce = { text: 'LOOP ' + Math.floor(difficultyMult * 10) / 10 + 'x!', timer: 150 };
                GameUI.screenFlash('#ffea00');
            }
            break;
    }
}

// ═══════════════════════════════════════════════════════════════
// UI DRAWING
// ═══════════════════════════════════════════════════════════════
function drawUI() {
    // Score HUD
    GameUI.drawScoreHUD(ctx, W, score, { x: 10, y: 24 });

    // Wave & Level info
    ctx.fillStyle = 'rgba(0,229,255,0.5)'; ctx.font = '9px monospace'; ctx.textAlign = 'left';
    ctx.fillText('LV' + level + ' WAVE' + wave, 10, 40);

    // HP Bar
    if (player) {
        GameUI.drawHPBar(ctx, W, player.hp, player.maxHp, { x: W - 120, y: 14, w: 110, h: 10 });
    }

    // Combo display
    GameUI.drawCombo(ctx, W, combo, { y: 75 });

    // XP bar at bottom
    const xpW = W - 20;
    ctx.fillStyle = '#1a1a2e';
    ctx.beginPath(); ctx.roundRect(10, H - 14, xpW, 6, 3); ctx.fill();
    ctx.fillStyle = '#d500f9';
    ctx.shadowColor = '#d500f9'; ctx.shadowBlur = 3;
    ctx.beginPath(); ctx.roundRect(10, H - 14, xpW * (xpBar / xpMax), 6, 3); ctx.fill();
    ctx.shadowBlur = 0;

    // Stats display
    ctx.textAlign = 'right'; ctx.font = '7px monospace'; ctx.fillStyle = '#555';
    ctx.fillText('ATK:' + stats.atk + ' SPD:' + stats.spd + ' DEF:' + stats.def + ' LCK:' + stats.luck, W - 10, 38);

    // Wave announcement
    if (waveAnnounce.timer > 0) {
        waveAnnounce.timer--;
        const alpha = Math.min(1, waveAnnounce.timer / 30);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#fff';
        ctx.shadowColor = '#fff'; ctx.shadowBlur = 15;
        ctx.font = 'bold 18px monospace'; ctx.textAlign = 'center';
        ctx.fillText(waveAnnounce.text, W / 2, H / 2 - 100);
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }

    ctx.textAlign = 'left';
}

// ═══════════════════════════════════════════════════════════════
// SCREEN SHAKE
// ═══════════════════════════════════════════════════════════════
function applyScreenShake() {
    if (screenShake > 0) {
        screenShakeX = (Math.random() - 0.5) * screenShake * 1.5;
        screenShakeY = (Math.random() - 0.5) * screenShake * 1.5;
        screenShake *= 0.85;
        if (screenShake < 0.5) screenShake = 0;
        ctx.save();
        ctx.translate(screenShakeX, screenShakeY);
    }
}

function restoreScreenShake() {
    if (screenShakeX !== 0 || screenShakeY !== 0) {
        ctx.restore();
        screenShakeX = 0;
        screenShakeY = 0;
    }
}

// ═══════════════════════════════════════════════════════════════
// GAME STATE MANAGEMENT
// ═══════════════════════════════════════════════════════════════
function startGame() {
    player = createPlayer();
    bullets = []; enemies = []; particles = []; enemyBullets = []; powerups = [];
    score = 0; wave = 1; gameTime = 0; spawnTimer = 0;
    screenShake = 0; xpBar = 0; xpMax = 180; level = 1;
    difficultyMult = 1; frameCount = 0;
    combo = 0; comboTimer = 0;
    totalKills = 0; maxCombo = 0; bossKills = 0;
    waveDamaged = false; noDamageWaves = 0;
    bossActive = false; miniBossActive = false;
    wave5BossSpawned = false; wave6BossSpawned = false; wave7BossSpawned = false;
    waveAnnounce = { text: 'WAVE 1', timer: 120 };
    stats = { atk: 1, spd: 1, def: 0, luck: 0, fireRate: 8, bulletCount: 1, pierce: false, shield: 0 };
    gameState = STATE.PLAYING;
    Sound.gameStart();
}

// ═══════════════════════════════════════════════════════════════
// GRADE
// ═══════════════════════════════════════════════════════════════
function getGrade() {
    const grades = GameUI.STANDARD_GRADES(50000, 30000, 18000, 10000, 5000);
    return GameUI.getGrade(score, grades);
}

// ═══════════════════════════════════════════════════════════════
// MAIN LOOP
// ═══════════════════════════════════════════════════════════════
initStars();

function gameLoop() {
    requestAnimationFrame(gameLoop);
    frameCount++;
    GameUI.tick();

    // Background
    ctx.fillStyle = '#0a0a1a';
    ctx.fillRect(0, 0, W, H);

    updateStars();
    drawStars();

    if (gameState === STATE.GUIDE) {
        GameGuide.drawGuide(ctx, canvas, 'void-breaker');
        return;
    }

    if (gameState === STATE.MENU) {
        GameUI.drawMenu(ctx, W, H, {
            title: 'VOID BREAKER',
            subtitle: 'SHOOTING ARCADE',
            color: '#00e5ff',
            icon: '\uD83D\uDE80',
            controlLines: [
                'WASD / ARROWS = MOVE',
                'AUTO-FIRE ENABLED',
                'LEVEL UP = CHOOSE UPGRADES',
            ],
        });
        return;
    }

    if (gameState === STATE.PLAYING || gameState === STATE.LEVELUP) {
        applyScreenShake();

        // Update
        if (gameState === STATE.PLAYING) {
            updatePlayer();
            updateBullets();
            updateEnemyBullets();
            updateEnemies();
            checkCollisions();
            updatePowerups();
            updateWaves();
            updateCombo();
        }
        updateParticles();

        // Draw
        drawBullets();
        drawEnemyBullets();
        drawEnemies();
        drawPowerups();
        drawPlayer();
        drawParticles();

        restoreScreenShake();

        drawUI();
        GameUI.drawFlash(ctx, W, H);

        if (gameState === STATE.LEVELUP) {
            drawLevelUp();
        }
        return;
    }

    if (gameState === STATE.GAMEOVER) {
        // Keep drawing the scene dimmed
        applyScreenShake();
        drawBullets();
        drawEnemyBullets();
        drawEnemies();
        drawPowerups();
        drawPlayer();
        updateParticles();
        drawParticles();
        restoreScreenShake();

        const g = getGrade();
        GameUI.drawGameOver(ctx, W, H, {
            score: score,
            stats: [
                'WAVE: ' + wave + '  LEVEL: ' + level,
                'KILLS: ' + totalKills + '  BOSSES: ' + bossKills,
                'MAX COMBO: ' + maxCombo + '  CLEAN WAVES: ' + noDamageWaves,
            ],
            grade: g.grade,
            gradeColor: g.color,
            color: '#00e5ff',
        });
        GameUI.drawFlash(ctx, W, H);
    }
}

gameLoop();

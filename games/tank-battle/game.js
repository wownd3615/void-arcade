// TANK BATTLE - Top-down tank shooter
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;
const W = canvas.width, H = canvas.height;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Game vars
let player, enemies, bullets, enemyBullets, particles, powerups;
let walls, crates;
let wave, waveTimer, enemiesRemaining, enemiesSpawned, enemiesPerWave;
let score, kills, survivalTime;
let aimAngle, lastTime = 0;
let shootTimer, playerShootInterval;
let speedBoost, rapidFire, ricochet, shield;
let speedTimer, rapidTimer, ricochetTimer, shieldTimer;
let bossActive, boss;
let touchJoystick, touchAim;

// Constants
const TILE = 40;
const PLAYER_SIZE = 14;
const BULLET_SPEED = 350;
const ENEMY_BULLET_SPEED = 200;

function startGame() {
    state = PLAYING;
    Sound.gameStart();
    player = { x: W / 2, y: H / 2, hp: 5, maxHp: 5, speed: 120, invTimer: 0 };
    enemies = []; bullets = []; enemyBullets = [];
    particles = []; powerups = [];
    wave = 0; kills = 0; score = 0; survivalTime = 0;
    aimAngle = -Math.PI / 2;
    shootTimer = 0; playerShootInterval = 0.3;
    speedBoost = false; rapidFire = false; ricochet = false; shield = false;
    speedTimer = 0; rapidTimer = 0; ricochetTimer = 0; shieldTimer = 0;
    bossActive = false; boss = null;
    touchJoystick = null; touchAim = null;
    generateLevel();
    nextWave();
}

function generateLevel() {
    walls = [];
    crates = [];
    // Border walls
    for (let x = 0; x < W; x += TILE) {
        walls.push({ x, y: 0, w: TILE, h: 6 });
        walls.push({ x, y: H - 6, w: TILE, h: 6 });
    }
    for (let y = 0; y < H; y += TILE) {
        walls.push({ x: 0, y, w: 6, h: TILE });
        walls.push({ x: W - 6, y, w: 6, h: TILE });
    }
    // Interior walls
    for (let i = 0; i < 6; i++) {
        const wx = 40 + Math.random() * (W - 80);
        const wy = 40 + Math.random() * (H - 80);
        const horizontal = Math.random() > 0.5;
        if (horizontal) {
            walls.push({ x: wx, y: wy, w: 50 + Math.random() * 40, h: 8 });
        } else {
            walls.push({ x: wx, y: wy, w: 8, h: 50 + Math.random() * 40 });
        }
    }
    // Crates
    for (let i = 0; i < 8; i++) {
        crates.push({
            x: 50 + Math.random() * (W - 100),
            y: 50 + Math.random() * (H - 100),
            w: 20, h: 20, hp: 2
        });
    }
}

function nextWave() {
    wave++;
    waveTimer = 2;
    enemiesPerWave = 3 + wave * 2;
    enemiesSpawned = 0;
    enemiesRemaining = enemiesPerWave;

    if (wave % 5 === 0) {
        bossActive = true;
        spawnBoss();
    }
}

function spawnBoss() {
    boss = {
        x: W / 2, y: 60, hp: 10 + wave * 3, maxHp: 10 + wave * 3,
        size: 28, speed: 40, shootTimer: 0, shootInterval: 1.2,
        phase: 0, phaseTimer: 0, angle: 0, isBoss: true
    };
    enemies.push(boss);
}

function spawnEnemy() {
    const side = Math.floor(Math.random() * 4);
    let x, y;
    if (side === 0) { x = Math.random() * W; y = 10; }
    else if (side === 1) { x = W - 10; y = Math.random() * H; }
    else if (side === 2) { x = Math.random() * W; y = H - 10; }
    else { x = 10; y = Math.random() * H; }

    // Enemy types introduced gradually per wave
    let type = 'light';
    const r = Math.random();
    if (wave >= 12 && r < 0.12) type = 'shotgun';       // W12+: shoots 3 bullets spread
    else if (wave >= 10 && r < 0.15) type = 'flanker';   // W10+: fast, circles around player
    else if (wave >= 8 && r < 0.18) type = 'sniper';     // W8+: long range, fast bullet
    else if (wave >= 7 && r < 0.25) type = 'turret';     // W7+: stationary, steady fire
    else if (wave >= 5 && r < 0.20) type = 'scatter';    // W5+: burst of 5 bullets in all directions on death
    else if (wave >= 4 && r < 0.35) type = 'heavy';      // W4+: slow, tanky

    const TYPES = {
        light:   { hp: 1, speed: 70 + wave*3, size: 12, shootInterval: 2.5, color: '#ff5252', points: 10, behavior: 'chase' },
        heavy:   { hp: 3+Math.floor(wave/3), speed: 35+wave, size: 16, shootInterval: 2.0, color: '#ff9100', points: 30, behavior: 'chase' },
        turret:  { hp: 2, speed: 0, size: 14, shootInterval: 1.5, color: '#d500f9', points: 50, behavior: 'stationary' },
        scatter: { hp: 1, speed: 60+wave*2, size: 12, shootInterval: 3.0, color: '#ffea00', points: 40, behavior: 'chase', deathBurst: true },
        sniper:  { hp: 1, speed: 40, size: 10, shootInterval: 2.5, color: '#00e5ff', points: 60, behavior: 'keepDistance', bulletSpeed: 400 },
        flanker: { hp: 2, speed: 120+wave*2, size: 11, shootInterval: 1.8, color: '#76ff03', points: 50, behavior: 'flank' },
        shotgun: { hp: 2, speed: 50+wave, size: 14, shootInterval: 2.2, color: '#e040fb', points: 70, behavior: 'chase', multiShot: 3 },
    };
    const def = TYPES[type];

    const e = {
        x, y, type,
        hp: def.hp,
        speed: def.speed,
        size: def.size,
        shootTimer: Math.random() * def.shootInterval, // stagger initial shots
        shootInterval: def.shootInterval,
        angle: 0,
        isBoss: false,
        behavior: def.behavior,
        color: def.color,
        points: def.points,
        deathBurst: def.deathBurst || false,
        bulletSpeed: def.bulletSpeed || ENEMY_BULLET_SPEED,
        multiShot: def.multiShot || 1,
        flankAngle: Math.random() * Math.PI * 2,
    };
    enemies.push(e);
    enemiesSpawned++;
}

function addParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 1 + Math.random() * 3;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color, size: 1 + Math.random() * 2 });
    }
}

function spawnPowerup(x, y) {
    const types = ['speed', 'rapid', 'ricochet', 'shield'];
    powerups.push({
        x, y, type: types[Math.floor(Math.random() * types.length)],
        life: 8
    });
}

function rectCollide(a, b) {
    return a.x < b.x + b.w && a.x + (a.w || 0) > b.x &&
           a.y < b.y + b.h && a.y + (a.h || 0) > b.y;
}

function pointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function circleRectCollide(cx, cy, cr, rx, ry, rw, rh) {
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX, dy = cy - closestY;
    return dx * dx + dy * dy < cr * cr;
}

// Input
let keys = {};
document.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); return; }
    if (state === GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startGame(); return; }
        if (e.code === 'Escape') { e.preventDefault(); window.location.href = '../../index.html'; return; }
        return;
    }
});
document.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

canvas.addEventListener('mousemove', e => {
    if (state !== PLAYING) return;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (W / rect.width);
    const my = (e.clientY - rect.top) * (H / rect.height);
    aimAngle = Math.atan2(my - player.y, mx - player.x);
});

canvas.addEventListener('click', e => {
    if (state === GUIDE) { state = MENU; return; }
    if (state === MENU) { startGame(); return; }
    if (state === GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const cx = (e.clientX - rect.left) * (W / rect.width);
        const cy = (e.clientY - rect.top) * (H / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
});

// Touch controls
canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (state === GUIDE) { state = MENU; return; }
    if (state === MENU) { startGame(); return; }
    if (state === GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const t0 = e.touches[0];
        const cx = (t0.clientX - rect.left) * (W / rect.width);
        const cy = (t0.clientY - rect.top) * (H / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }

    const rect = canvas.getBoundingClientRect();
    for (const t of e.changedTouches) {
        const tx = (t.clientX - rect.left) * (W / rect.width);
        const ty = (t.clientY - rect.top) * (H / rect.height);
        if (tx < W / 2) {
            touchJoystick = { id: t.identifier, sx: tx, sy: ty, cx: tx, cy: ty };
        } else {
            touchAim = { id: t.identifier, x: tx, y: ty };
            aimAngle = Math.atan2(ty - player.y, tx - player.x);
        }
    }
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    for (const t of e.changedTouches) {
        const tx = (t.clientX - rect.left) * (W / rect.width);
        const ty = (t.clientY - rect.top) * (H / rect.height);
        if (touchJoystick && t.identifier === touchJoystick.id) {
            touchJoystick.cx = tx;
            touchJoystick.cy = ty;
        }
        if (touchAim && t.identifier === touchAim.id) {
            touchAim.x = tx;
            touchAim.y = ty;
            aimAngle = Math.atan2(ty - player.y, tx - player.x);
        }
    }
}, { passive: false });

canvas.addEventListener('touchend', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
        if (touchJoystick && t.identifier === touchJoystick.id) touchJoystick = null;
        if (touchAim && t.identifier === touchAim.id) touchAim = null;
    }
}, { passive: false });

function update(dt) {
    if (state !== PLAYING) return;
    survivalTime += dt;

    // Player movement
    let dx = 0, dy = 0;
    if (keys['w'] || keys['arrowup']) dy -= 1;
    if (keys['s'] || keys['arrowdown']) dy += 1;
    if (keys['a'] || keys['arrowleft']) dx -= 1;
    if (keys['d'] || keys['arrowright']) dx += 1;

    if (touchJoystick) {
        const jdx = touchJoystick.cx - touchJoystick.sx;
        const jdy = touchJoystick.cy - touchJoystick.sy;
        const jdist = Math.sqrt(jdx * jdx + jdy * jdy);
        if (jdist > 10) {
            dx = jdx / jdist;
            dy = jdy / jdist;
        }
    }

    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 0) {
        dx /= len; dy /= len;
        const spd = (speedBoost ? player.speed * 1.6 : player.speed) * dt;
        const nx = player.x + dx * spd;
        const ny = player.y + dy * spd;

        // Wall collision
        let canMoveX = true, canMoveY = true;
        for (const w of walls) {
            if (circleRectCollide(nx, player.y, PLAYER_SIZE, w.x, w.y, w.w, w.h)) canMoveX = false;
            if (circleRectCollide(player.x, ny, PLAYER_SIZE, w.x, w.y, w.w, w.h)) canMoveY = false;
        }
        for (const c of crates) {
            if (circleRectCollide(nx, player.y, PLAYER_SIZE, c.x, c.y, c.w, c.h)) canMoveX = false;
            if (circleRectCollide(player.x, ny, PLAYER_SIZE, c.x, c.y, c.w, c.h)) canMoveY = false;
        }
        if (canMoveX) player.x = nx;
        if (canMoveY) player.y = ny;
    }

    player.x = Math.max(PLAYER_SIZE, Math.min(W - PLAYER_SIZE, player.x));
    player.y = Math.max(PLAYER_SIZE, Math.min(H - PLAYER_SIZE, player.y));
    if (player.invTimer > 0) player.invTimer -= dt;

    // Powerup timers
    if (speedTimer > 0) { speedTimer -= dt; if (speedTimer <= 0) speedBoost = false; }
    if (rapidTimer > 0) { rapidTimer -= dt; if (rapidTimer <= 0) rapidFire = false; }
    if (ricochetTimer > 0) { ricochetTimer -= dt; if (ricochetTimer <= 0) ricochet = false; }
    if (shieldTimer > 0) { shieldTimer -= dt; if (shieldTimer <= 0) shield = false; }

    // Auto-shoot
    const interval = rapidFire ? playerShootInterval * 0.4 : playerShootInterval;
    shootTimer -= dt;
    if (shootTimer <= 0) {
        shootTimer = interval;
        bullets.push({
            x: player.x + Math.cos(aimAngle) * PLAYER_SIZE,
            y: player.y + Math.sin(aimAngle) * PLAYER_SIZE,
            vx: Math.cos(aimAngle) * BULLET_SPEED,
            vy: Math.sin(aimAngle) * BULLET_SPEED,
            bounces: ricochet ? 3 : 0
        });
        Sound.shoot();
    }

    // Update bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        // Wall collision
        let hit = false;
        for (const w of walls) {
            if (pointInRect(b.x, b.y, w)) {
                if (b.bounces > 0) {
                    b.bounces--;
                    // Simple bounce
                    if (Math.abs(b.x - w.x) < 3 || Math.abs(b.x - (w.x + w.w)) < 3) b.vx *= -1;
                    else b.vy *= -1;
                    addParticles(b.x, b.y, '#00e5ff', 3);
                } else {
                    hit = true;
                }
                break;
            }
        }

        // Crate collision
        for (let j = crates.length - 1; j >= 0; j--) {
            const c = crates[j];
            if (pointInRect(b.x, b.y, c)) {
                c.hp--;
                hit = true;
                addParticles(b.x, b.y, '#ff9100', 5);
                if (c.hp <= 0) {
                    Sound.explode();
                    addParticles(c.x + c.w / 2, c.y + c.h / 2, '#ff9100', 12);
                    if (Math.random() < 0.3) spawnPowerup(c.x + c.w / 2, c.y + c.h / 2);
                    crates.splice(j, 1);
                }
                break;
            }
        }

        if (hit || b.x < 0 || b.x > W || b.y < 0 || b.y > H) {
            bullets.splice(i, 1);
            continue;
        }

        // Enemy collision
        for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            const edx = b.x - e.x, edy = b.y - e.y;
            if (edx * edx + edy * edy < e.size * e.size) {
                e.hp--;
                Sound.hit();
                addParticles(b.x, b.y, '#76ff03', 5);
                bullets.splice(i, 1);
                if (e.hp <= 0) {
                    kills++;
                    const waveMult = 1 + (wave - 1) * 0.2;
                    const pts = e.points || (e.isBoss ? 500 : 10);
                    score += Math.floor(pts * waveMult);
                    Sound.explode();
                    addParticles(e.x, e.y, e.color || '#76ff03', 15);
                    if (Math.random() < 0.15) spawnPowerup(e.x, e.y);
                    // Scatter enemy: death burst of bullets in all directions
                    if (e.deathBurst) {
                        for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
                            enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150 });
                        }
                        Sound.hit();
                    }
                    if (e === boss) { bossActive = false; boss = null; Sound.bossExplode(); }
                    enemies.splice(j, 1);
                    enemiesRemaining--;
                }
                break;
            }
        }
    }

    // Update enemy bullets
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const b = enemyBullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.x < 0 || b.x > W || b.y < 0 || b.y > H) { enemyBullets.splice(i, 1); continue; }

        // Wall collision
        let wallHit = false;
        for (const w of walls) { if (pointInRect(b.x, b.y, w)) { wallHit = true; break; } }
        if (wallHit) { enemyBullets.splice(i, 1); continue; }

        // Player collision
        const pdx = b.x - player.x, pdy = b.y - player.y;
        if (pdx * pdx + pdy * pdy < PLAYER_SIZE * PLAYER_SIZE && player.invTimer <= 0) {
            enemyBullets.splice(i, 1);
            if (shield) {
                shield = false; shieldTimer = 0;
                addParticles(player.x, player.y, '#00e5ff', 10);
            } else {
                player.hp--;
                player.invTimer = 1;
                Sound.playerHit();
                GameUI.screenFlash('#ff1744');
                if (player.hp <= 0) { endGame(); return; }
            }
        }
    }

    // Update enemies
    waveTimer -= dt;
    if (waveTimer <= 0 && enemiesSpawned < enemiesPerWave && !bossActive) {
        spawnEnemy();
        waveTimer = Math.max(0.5, 2 - wave * 0.1);
    }

    for (const e of enemies) {
        const ea = Math.atan2(player.y - e.y, player.x - e.x);
        const distToPlayer = Math.sqrt((player.x-e.x)**2 + (player.y-e.y)**2);
        e.angle = ea;

        // Movement based on behavior
        const behavior = e.behavior || 'chase';
        let nx = e.x, ny = e.y;

        if (behavior === 'chase' && e.speed > 0) {
            nx = e.x + Math.cos(ea) * e.speed * dt;
            ny = e.y + Math.sin(ea) * e.speed * dt;
        } else if (behavior === 'flank') {
            // Circle around player
            e.flankAngle += dt * 2;
            const orbitDist = 140;
            const targetX = player.x + Math.cos(e.flankAngle) * orbitDist;
            const targetY = player.y + Math.sin(e.flankAngle) * orbitDist;
            const fa = Math.atan2(targetY - e.y, targetX - e.x);
            nx = e.x + Math.cos(fa) * e.speed * dt;
            ny = e.y + Math.sin(fa) * e.speed * dt;
        } else if (behavior === 'keepDistance') {
            // Sniper: keep distance, strafe
            if (distToPlayer < 180) {
                nx = e.x - Math.cos(ea) * e.speed * dt;
                ny = e.y - Math.sin(ea) * e.speed * dt;
            } else if (distToPlayer > 250) {
                nx = e.x + Math.cos(ea) * e.speed * 0.5 * dt;
                ny = e.y + Math.sin(ea) * e.speed * 0.5 * dt;
            } else {
                // Strafe
                nx = e.x + Math.cos(ea + Math.PI/2) * e.speed * dt;
                ny = e.y + Math.sin(ea + Math.PI/2) * e.speed * dt;
            }
        }
        // stationary: no movement

        if (nx !== e.x || ny !== e.y) {
            let blocked = false;
            for (const w of walls) { if (circleRectCollide(nx, ny, e.size, w.x, w.y, w.w, w.h)) { blocked = true; break; } }
            // Stay in bounds
            if (nx < 10 || nx > W-10 || ny < 10 || ny > H-10) blocked = true;
            if (!blocked) { e.x = nx; e.y = ny; }
        }

        // Enemy shoots
        e.shootTimer -= dt;
        if (e.shootTimer <= 0) {
            e.shootTimer = e.shootInterval;
            const bspd = e.bulletSpeed || ENEMY_BULLET_SPEED;

            if (e.isBoss) {
                for (let i = -2; i <= 2; i++) {
                    const ba = ea + i * 0.3;
                    enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ba) * bspd, vy: Math.sin(ba) * bspd });
                }
            } else if (e.multiShot > 1) {
                // Shotgun: multiple bullets in spread
                for (let i = 0; i < e.multiShot; i++) {
                    const spread = (i - (e.multiShot-1)/2) * 0.25;
                    enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ea+spread) * bspd, vy: Math.sin(ea+spread) * bspd });
                }
                Sound.hit();
            } else {
                enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ea) * bspd, vy: Math.sin(ea) * bspd });
            }
        }

        // Contact damage
        const cdx = e.x - player.x, cdy = e.y - player.y;
        if (cdx * cdx + cdy * cdy < (PLAYER_SIZE + e.size) * (PLAYER_SIZE + e.size) * 0.5 && player.invTimer <= 0) {
            if (shield) {
                shield = false; shieldTimer = 0;
            } else {
                player.hp--;
                player.invTimer = 1;
                Sound.playerHit();
                GameUI.screenFlash('#ff1744');
                if (player.hp <= 0) { endGame(); return; }
            }
        }
    }

    // Check wave complete
    if (enemiesRemaining <= 0 && enemies.length === 0) {
        score += wave * 50; // survival bonus
        nextWave();
    }

    // Powerups
    for (let i = powerups.length - 1; i >= 0; i--) {
        const p = powerups[i];
        p.life -= dt;
        if (p.life <= 0) { powerups.splice(i, 1); continue; }
        const pdx = p.x - player.x, pdy = p.y - player.y;
        if (pdx * pdx + pdy * pdy < (PLAYER_SIZE + 10) * (PLAYER_SIZE + 10)) {
            Sound.pickup();
            if (p.type === 'speed') { speedBoost = true; speedTimer = 8; }
            else if (p.type === 'rapid') { rapidFire = true; rapidTimer = 8; }
            else if (p.type === 'ricochet') { ricochet = true; ricochetTimer = 10; }
            else if (p.type === 'shield') { shield = true; shieldTimer = 12; }
            powerups.splice(i, 1);
        }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy;
        p.life -= dt * 2.5;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function render() {
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, W, H);

    if (state === GUIDE) { GameGuide.drawGuide(ctx, canvas, 'tank-battle'); return; }
    if (state === MENU) {
        GameUI.drawMenu(ctx, W, H, {
            title: 'TANK BATTLE',
            subtitle: 'Destroy enemy tanks!',
            color: '#76ff03',
            icon: '🛡️',
            controlLines: ['WASD = Move', 'Mouse/Touch = Aim & Shoot', 'Survive waves of enemies', 'Collect powerups!']
        });
        return;
    }

    if (state === PLAYING || state === GAMEOVER) {
        // Grid lines
        ctx.strokeStyle = 'rgba(255,255,255,0.02)';
        ctx.lineWidth = 1;
        for (let x = 0; x < W; x += TILE) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += TILE) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        // Walls
        for (const w of walls) {
            ctx.fillStyle = '#2a2a4a';
            ctx.strokeStyle = '#4a4a6a';
            ctx.lineWidth = 1;
            ctx.fillRect(w.x, w.y, w.w, w.h);
            ctx.strokeRect(w.x, w.y, w.w, w.h);
        }

        // Crates
        for (const c of crates) {
            ctx.fillStyle = c.hp > 1 ? '#8d6e63' : '#6d4c41';
            ctx.strokeStyle = '#a1887f';
            ctx.lineWidth = 1;
            ctx.fillRect(c.x, c.y, c.w, c.h);
            ctx.strokeRect(c.x, c.y, c.w, c.h);
            // X pattern
            ctx.strokeStyle = 'rgba(255,255,255,0.15)';
            ctx.beginPath();
            ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + c.w, c.y + c.h);
            ctx.moveTo(c.x + c.w, c.y); ctx.lineTo(c.x, c.y + c.h);
            ctx.stroke();
        }

        // Powerups
        const t = performance.now() * 0.003;
        for (const p of powerups) {
            const colors = { speed: '#ffea00', rapid: '#ff1744', ricochet: '#00e5ff', shield: '#76ff03' };
            const col = colors[p.type];
            ctx.fillStyle = col;
            ctx.shadowColor = col;
            ctx.shadowBlur = 8 + Math.sin(t * 3) * 4;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#000';
            ctx.font = 'bold 8px monospace';
            ctx.textAlign = 'center';
            const labels = { speed: 'S', rapid: 'R', ricochet: 'B', shield: 'D' };
            ctx.fillText(labels[p.type], p.x, p.y + 3);
        }

        // Enemy bullets
        ctx.fillStyle = '#ff1744';
        ctx.shadowColor = '#ff1744';
        ctx.shadowBlur = 4;
        for (const b of enemyBullets) {
            ctx.beginPath();
            ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.shadowBlur = 0;

        // Player bullets
        ctx.fillStyle = ricochet ? '#00e5ff' : '#76ff03';
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 6;
        for (const b of bullets) {
            ctx.beginPath();
            ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.shadowBlur = 0;

        // Enemies
        for (const e of enemies) {
            const col = e.isBoss ? '#ff1744' : e.color || '#ff5252';
            ctx.save();
            ctx.translate(e.x, e.y);
            ctx.rotate(e.angle);

            // Body
            ctx.fillStyle = '#1a1a2e';
            ctx.strokeStyle = col;
            ctx.shadowColor = col;
            ctx.shadowBlur = 6;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.rect(-e.size, -e.size * 0.7, e.size * 2, e.size * 1.4);
            ctx.fill(); ctx.stroke();

            // Turret
            ctx.fillStyle = col;
            ctx.fillRect(e.size * 0.3, -2, e.size * 0.8, 4);

            // Boss HP bar
            if (e.isBoss) {
                ctx.rotate(-e.angle);
                ctx.fillStyle = '#1a1a2e';
                ctx.fillRect(-20, -e.size - 10, 40, 5);
                ctx.fillStyle = '#ff1744';
                ctx.fillRect(-20, -e.size - 10, 40 * (e.hp / e.maxHp), 5);
            }

            ctx.shadowBlur = 0;
            ctx.restore();
        }

        // Player
        if (player.invTimer <= 0 || Math.floor(player.invTimer * 10) % 2 === 0) {
            ctx.save();
            ctx.translate(player.x, player.y);
            ctx.rotate(aimAngle);

            ctx.fillStyle = '#1a1a2e';
            ctx.strokeStyle = '#76ff03';
            ctx.shadowColor = '#76ff03';
            ctx.shadowBlur = 8;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.rect(-PLAYER_SIZE, -PLAYER_SIZE * 0.7, PLAYER_SIZE * 2, PLAYER_SIZE * 1.4);
            ctx.fill(); ctx.stroke();

            // Turret barrel
            ctx.fillStyle = '#76ff03';
            ctx.fillRect(PLAYER_SIZE * 0.3, -2.5, PLAYER_SIZE, 5);
            ctx.shadowBlur = 0;

            // Shield visual
            if (shield) {
                ctx.strokeStyle = 'rgba(0,229,255,0.5)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(0, 0, PLAYER_SIZE + 6, 0, Math.PI * 2);
                ctx.stroke();
            }

            ctx.restore();
        }

        // Particles
        for (const p of particles) {
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Minimap
        const mmW = 70, mmH = 70 * (H / W);
        const mmX = W - mmW - 8, mmY = H - mmH - 8;
        ctx.fillStyle = 'rgba(10,10,15,0.7)';
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;
        ctx.fillRect(mmX, mmY, mmW, mmH);
        ctx.strokeRect(mmX, mmY, mmW, mmH);
        // Player dot
        ctx.fillStyle = '#76ff03';
        ctx.beginPath();
        ctx.arc(mmX + (player.x / W) * mmW, mmY + (player.y / H) * mmH, 2, 0, Math.PI * 2);
        ctx.fill();
        // Enemy dots
        ctx.fillStyle = '#ff1744';
        for (const e of enemies) {
            ctx.beginPath();
            ctx.arc(mmX + (e.x / W) * mmW, mmY + (e.y / H) * mmH, 1.5, 0, Math.PI * 2);
            ctx.fill();
        }

        // Touch joystick visual
        if (touchJoystick) {
            ctx.globalAlpha = 0.3;
            ctx.strokeStyle = '#76ff03';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(touchJoystick.sx, touchJoystick.sy, 35, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#76ff03';
            ctx.beginPath();
            const jdx = Math.max(-30, Math.min(30, touchJoystick.cx - touchJoystick.sx));
            const jdy = Math.max(-30, Math.min(30, touchJoystick.cy - touchJoystick.sy));
            ctx.arc(touchJoystick.sx + jdx, touchJoystick.sy + jdy, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
        }

        // HUD
        GameUI.drawScoreHUD(ctx, W, score);
        GameUI.drawHPBar(ctx, W, player.hp, player.maxHp);

        ctx.fillStyle = '#fff';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('WAVE ' + wave, W / 2, 24);

        // Active powerups indicator
        let pIdx = 0;
        const pNames = [];
        if (speedBoost) pNames.push('SPD ' + Math.ceil(speedTimer));
        if (rapidFire) pNames.push('RPD ' + Math.ceil(rapidTimer));
        if (ricochet) pNames.push('RIC ' + Math.ceil(ricochetTimer));
        if (shield) pNames.push('SHD ' + Math.ceil(shieldTimer));
        if (pNames.length > 0) {
            ctx.fillStyle = '#ffea00';
            ctx.font = '8px monospace';
            ctx.textAlign = 'left';
            ctx.fillText(pNames.join(' | '), 10, 42);
        }

        GameUI.drawFlash(ctx, W, H);
    }

    if (state === GAMEOVER) {
        const grades = GameUI.STANDARD_GRADES(20000, 14000, 8000, 4000, 1500);
        const g = GameUI.getGrade(score, grades);
        GameUI.drawGameOver(ctx, W, H, {
            score,
            stats: [
                `Kills: ${kills}  |  Wave: ${wave}`,
                `Survival: ${Math.floor(survivalTime)}s`,
            ],
            grade: g.grade,
            gradeColor: g.color,
            color: '#76ff03'
        });
    }
}

function endGame() {
    state = GAMEOVER;
    Sound.death();
    ArcadeSystem.submitScore('tank-battle', score);
}

function gameLoop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;
    GameUI.tick();
    update(dt);
    render();
    requestAnimationFrame(gameLoop);
}

lastTime = performance.now();
requestAnimationFrame(gameLoop);

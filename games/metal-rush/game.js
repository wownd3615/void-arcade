// METAL RUSH - Side-scrolling run & gun
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400; canvas.height = 650;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// World
const GROUND_Y = 520;
const GRAVITY = 0.55;
let scrollX = 0, scrollSpeed = 1.5;
let gameTime = 0, score = 0, combo = 0, comboTimer = 0;
let enemiesKilled = 0;

// Player
let player = {
    x: 80, y: GROUND_Y, vy: 0, w: 20, h: 32,
    hp: 5, maxHp: 5, grounded: true,
    weapon: 'pistol', weaponTimer: 0, shootTimer: 0,
    invincible: 0, facing: 1, frame: 0, frameTimer: 0
};

let bullets = [], enemies = [], pickups = [], particles = [];
let bgLayers = [];
let spawnTimer = 0, bossTimer = 0, bossActive = false;
let difficultyMult = 1;

// Weapons
const WEAPONS = {
    pistol: { rate: 350, speed: 7, damage: 1, spread: 0, count: 1, color: '#ffea00' },
    machinegun: { rate: 100, speed: 8, damage: 1, spread: 0.05, count: 1, color: '#00e5ff' },
    shotgun: { rate: 500, speed: 6, damage: 2, spread: 0.3, count: 5, color: '#ff9100' },
    rocket: { rate: 700, speed: 5, damage: 5, spread: 0, count: 1, color: '#ff1744', explosive: true },
};

// Background parallax
function initBg() {
    bgLayers = [];
    // Mountains
    for (let i = 0; i < 20; i++) {
        bgLayers.push({ x: i * 80, h: 60 + Math.random() * 80, layer: 0, color: 'rgba(20,20,40,1)' });
    }
    // Buildings
    for (let i = 0; i < 30; i++) {
        bgLayers.push({ x: i * 50, h: 40 + Math.random() * 100, w: 20 + Math.random() * 30, layer: 1, color: `rgba(30,30,50,${0.5 + Math.random() * 0.3})` });
    }
}

function startGame() {
    player = {
        x: 80, y: GROUND_Y, vy: 0, w: 20, h: 32,
        hp: 5, maxHp: 5, grounded: true,
        weapon: 'pistol', weaponTimer: 0, shootTimer: 0,
        invincible: 0, facing: 1, frame: 0, frameTimer: 0
    };
    bullets = []; enemies = []; pickups = []; particles = [];
    scrollX = 0; scrollSpeed = 1.5; gameTime = 0;
    score = 0; combo = 0; comboTimer = 0; enemiesKilled = 0;
    spawnTimer = 0; bossTimer = 0; bossActive = false;
    difficultyMult = 1;
    initBg();
    state = PLAYING;
    Sound.gameStart();
}

// Input
let keys = {}, touchLeft = false, touchRight = false, touchJump = false, autoShoot = false;
let mouseY = 400; // mouse/touch Y position for aiming
document.addEventListener('keydown', e => {
    keys[e.key] = true;
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); return; }
    if (state === GAMEOVER) {
        e.preventDefault();
        if (e.key === 'Enter' || e.key === ' ') { startGame(); return; }
        if (e.key === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (state === PLAYING) e.preventDefault();
});
document.addEventListener('keyup', e => { keys[e.key] = false; });

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (state === GUIDE) { state = MENU; return; }
    if (state === MENU) { startGame(); return; }
    if (state === GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const cx = (e.touches[0].clientX - rect.left) * (400 / rect.width);
        const cy = (e.touches[0].clientY - rect.top) * (650 / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    handleTouches(e.touches);
});
canvas.addEventListener('touchmove', e => { e.preventDefault(); handleTouches(e.touches); });
canvas.addEventListener('touchend', e => { e.preventDefault(); touchLeft = false; touchRight = false; touchJump = false; autoShoot = e.touches.length > 0; handleTouches(e.touches); });

// Mouse aiming
canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouseY = (e.clientY - rect.top) * (650 / rect.height);
});
canvas.addEventListener('mousedown', e => {
    if (state === GUIDE) { state = MENU; return; }
    if (state === MENU) { startGame(); return; }
    if (state === GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const cx = (e.clientX - rect.left) * (400 / rect.width);
        const cy = (e.clientY - rect.top) * (650 / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
});

function handleTouches(touches) {
    touchLeft = false; touchRight = false; touchJump = false; autoShoot = touches.length > 0;
    const rect = canvas.getBoundingClientRect();
    for (let i = 0; i < touches.length; i++) {
        const tx = (touches[i].clientX - rect.left) * (400 / rect.width);
        const ty = (touches[i].clientY - rect.top) * (650 / rect.height);
        mouseY = ty; // Update aim position from touch
        if (ty < 250) touchJump = true;
        else if (tx < 130) touchLeft = true;
        else if (tx > 270) touchRight = true;
    }
}

let _aimUp = false; // set from update

function shootWeapon() {
    const w = WEAPONS[player.weapon];
    Sound.shoot();

    // Calculate aim angle based on mouse Y position relative to player
    const playerScreenY = player.y - 16;
    const aimDy = mouseY - playerScreenY;
    let aimAngle = 0; // 0 = horizontal right

    if (aimDy < -30) {
        // Mouse is above player → aim upward (negative angle)
        const upAmount = Math.min(1, Math.abs(aimDy) / 200);
        aimAngle = -upAmount * Math.PI * 0.4; // up to ~72 degrees up
    }

    for (let i = 0; i < w.count; i++) {
        const spread = (Math.random() - 0.5) * w.spread;
        const finalAngle = aimAngle + spread;
        const vx = Math.cos(finalAngle) * w.speed * player.facing;
        const vy = Math.sin(finalAngle) * w.speed;
        bullets.push({
            x: player.x + player.facing * 16, y: player.y - 16,
            vx, vy, damage: w.damage, color: w.color, size: 3,
            explosive: w.explosive || false, owner: 'player'
        });
    }
}

function spawnEnemy(type) {
    const x = 420 + Math.random() * 100;
    const base = { x, frame: 0, frameTimer: 0, shootTimer: 0 };
    switch (type) {
        case 'soldier':
            return { ...base, y: GROUND_Y, vy: 0, w: 16, h: 28, hp: 1, speed: 0.8 + difficultyMult * 0.3, type, points: 100, color: '#76ff03', grounded: true };
        case 'turret':
            return { ...base, y: GROUND_Y - 10, w: 20, h: 20, hp: 2, speed: 0, type, points: 200, color: '#ff9100', shootRate: 2000 - Math.min(difficultyMult * 200, 1500), grounded: true };
        case 'helicopter':
            return { ...base, y: 340 + Math.random() * 100, w: 28, h: 18, hp: 2, speed: 1 + difficultyMult * 0.2, type, points: 300, color: '#2979ff', grounded: false, vy: 0, sinOffset: Math.random() * Math.PI * 2 };
        case 'tank':
            return { ...base, y: GROUND_Y + 4, w: 32, h: 24, hp: 5 + Math.floor(difficultyMult), speed: 0.4, type, points: 500, color: '#ff1744', shootRate: 1500, grounded: true };
        case 'boss':
            return { ...base, x: 420, y: 250, w: 50, h: 50, hp: 20 + wave10() * 10, maxHp: 20 + wave10() * 10, speed: 0.3, type, points: 2000, color: '#d500f9', shootRate: 800, phase: 0, phaseTimer: 0, grounded: false };
    }
}

function wave10() { return Math.floor(gameTime / 30000); }

function spawnPickup(x, y) {
    if (Math.random() > 0.25) return;
    const types = ['health', 'machinegun', 'shotgun', 'rocket'];
    const weights = [0.4, 0.25, 0.2, 0.15];
    let r = Math.random(), acc = 0;
    let type = 'health';
    for (let i = 0; i < types.length; i++) { acc += weights[i]; if (r < acc) { type = types[i]; break; } }
    const colors = { health: '#76ff03', machinegun: '#00e5ff', shotgun: '#ff9100', rocket: '#ff1744' };
    pickups.push({ x, y, type, color: colors[type], vy: -2, life: 1 });
}

function spawnExplosion(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 3;
        particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 1, life: 1, color, size: 2 + Math.random() * 2 });
    }
}

function damagePlayer() {
    if (player.invincible > 0) return;
    player.hp--;
    player.invincible = 1500;
    Sound.playerHit();
    GameUI.screenFlash('#ff1744');
    if (player.hp <= 0) {
        state = GAMEOVER;
        Sound.death();
        spawnExplosion(player.x, player.y, '#ff1744', 20);
        ArcadeSystem.submitScore('metal-rush', score);
    }
}

function update(dt) {
    if (state !== PLAYING) return;
    gameTime += dt;
    difficultyMult = 1 + gameTime / 30000;
    scrollX += scrollSpeed * difficultyMult * 0.7;

    // Player movement
    const moveLeft = keys['ArrowLeft'] || keys['a'] || keys['A'] || touchLeft;
    const moveRight = keys['ArrowRight'] || keys['d'] || keys['D'] || touchRight;
    const upKey = keys['ArrowUp'] || keys['w'] || keys['W'] || touchJump;
    const shoot = keys[' '] || keys['x'] || keys['X'] || keys['z'] || keys['Z'] || autoShoot;
    // Up key jumps ONLY when grounded; aimUp only activates when shooting
    const aimUp = upKey && shoot;

    if (moveLeft) player.x -= 3;
    if (moveRight) player.x += 3;
    player.x = Math.max(20, Math.min(380, player.x));

    if (upKey && player.grounded) {
        player.vy = -11;
        player.grounded = false;
        Sound.dash();
    }

    player.vy += GRAVITY;
    player.y += player.vy;
    if (player.y >= GROUND_Y) {
        player.y = GROUND_Y;
        if (!player.grounded) {
            player.grounded = true;
            // Landing dust
            for (let i = 0; i < 4; i++) {
                particles.push({ x: player.x + (Math.random()-0.5)*10, y: GROUND_Y, vx: (Math.random()-0.5)*2, vy: -Math.random()*1.5, life: 0.6, color: '#666', size: 2 });
            }
        }
    }

    if (player.invincible > 0) player.invincible -= dt;

    // Shooting
    _aimUp = aimUp;
    player.shootTimer += dt;
    const w = WEAPONS[player.weapon];
    if (shoot && player.shootTimer >= w.rate) {
        player.shootTimer = 0;
        shootWeapon();
    }

    // Weapon timer
    if (player.weapon !== 'pistol') {
        player.weaponTimer -= dt;
        if (player.weaponTimer <= 0) player.weapon = 'pistol';
    }

    // Animation
    player.frameTimer += dt;
    if (player.frameTimer > 120) { player.frameTimer = 0; player.frame = (player.frame + 1) % 4; }

    // Spawn enemies
    spawnTimer += dt;
    let spawnRate = Math.max(800, 2500 - difficultyMult * 300);
    if (spawnTimer > spawnRate) {
        spawnTimer = 0;
        const r = Math.random();
        if (gameTime > 60000 && r < 0.1) enemies.push(spawnEnemy('tank'));
        else if (gameTime > 40000 && r < 0.25) enemies.push(spawnEnemy('helicopter'));
        else if (gameTime > 20000 && r < 0.4) enemies.push(spawnEnemy('turret'));
        else enemies.push(spawnEnemy('soldier'));
    }

    // Boss spawn every 30s
    bossTimer += dt;
    if (bossTimer > 30000 && !bossActive) {
        bossTimer = 0;
        bossActive = true;
        enemies.push(spawnEnemy('boss'));
    }

    // Combo timer
    if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) combo = 0;
    }

    // Update enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        // Move
        if (e.type === 'soldier') {
            e.x -= e.speed + scrollSpeed * 0.5;
        } else if (e.type === 'turret') {
            e.x -= scrollSpeed * 0.5;
        } else if (e.type === 'helicopter') {
            e.x -= e.speed;
            e.y += Math.sin(gameTime * 0.003 + e.sinOffset) * 0.8;
        } else if (e.type === 'tank') {
            e.x -= e.speed;
        } else if (e.type === 'boss') {
            // Boss AI
            e.phaseTimer += dt;
            const tx = 300, ty = 200 + Math.sin(gameTime * 0.001) * 80;
            e.x += (tx - e.x) * 0.01;
            e.y += (ty - e.y) * 0.01;
        }

        // Enemy shooting
        if (e.shootRate) {
            e.shootTimer += dt;
            if (e.shootTimer > e.shootRate) {
                e.shootTimer = 0;
                const angle = Math.atan2(player.y - 12 - e.y, player.x - e.x);
                const bSpd = 3 + difficultyMult * 0.3;
                bullets.push({
                    x: e.x, y: e.y, vx: Math.cos(angle) * bSpd, vy: Math.sin(angle) * bSpd,
                    damage: 1, color: '#ff1744', size: 3, owner: 'enemy'
                });
                if (e.type === 'boss') {
                    bullets.push({ x: e.x, y: e.y, vx: Math.cos(angle - 0.3) * bSpd, vy: Math.sin(angle - 0.3) * bSpd, damage: 1, color: '#ff1744', size: 3, owner: 'enemy' });
                    bullets.push({ x: e.x, y: e.y, vx: Math.cos(angle + 0.3) * bSpd, vy: Math.sin(angle + 0.3) * bSpd, damage: 1, color: '#ff1744', size: 3, owner: 'enemy' });
                }
            }
        }

        // Remove off-screen
        if (e.x < -60) {
            if (e.type === 'boss') bossActive = false;
            enemies.splice(i, 1);
        }
    }

    // Update bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        // Auto-aim: player bullets curve slightly toward nearest air enemy
        if (b.owner === 'player') {
            let nearestAir = null, nearestDist = 180;
            for (const e of enemies) {
                if (!e.grounded && e.type !== 'boss') {
                    const dx = e.x - b.x, dy = e.y - b.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist < nearestDist) { nearestDist = dist; nearestAir = e; }
                }
            }
            if (nearestAir) {
                const dx = nearestAir.x - b.x, dy = nearestAir.y - b.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const curve = 0.15;
                b.vx += (dx / dist) * curve;
                b.vy += (dy / dist) * curve;
            }
        }
        b.x += b.vx; b.y += b.vy;
        if (b.x < -10 || b.x > 420 || b.y < -10 || b.y > 660) { bullets.splice(i, 1); continue; }

        if (b.owner === 'player') {
            // Hit enemies
            for (let j = enemies.length - 1; j >= 0; j--) {
                const e = enemies[j];
                if (Math.abs(b.x - e.x) < e.w && Math.abs(b.y - e.y) < e.h) {
                    e.hp -= b.damage;
                    if (b.explosive) {
                        spawnExplosion(b.x, b.y, '#ff9100', 15);
                        // Area damage
                        enemies.forEach(e2 => {
                            if (e2 !== e && Math.abs(e2.x - b.x) < 50 && Math.abs(e2.y - b.y) < 50) e2.hp -= 2;
                        });
                    }
                    bullets.splice(i, 1);
                    if (e.hp <= 0) {
                        combo++; comboTimer = 2000;
                        const mult = 1 + Math.floor(combo / 5) * 0.5;
                        score += Math.floor(e.points * mult);
                        enemiesKilled++;
                        spawnExplosion(e.x, e.y, e.color, e.type === 'boss' ? 30 : 10);
                        spawnPickup(e.x, e.y);
                        if (e.type === 'boss') { bossActive = false; Sound.bossExplode(); }
                        else Sound.explode();
                        enemies.splice(j, 1);
                    } else {
                        Sound.hit();
                        spawnExplosion(b.x, b.y, '#fff', 3);
                    }
                    break;
                }
            }
        } else {
            // Hit player
            if (Math.abs(b.x - player.x) < 14 && Math.abs(b.y - (player.y - 12)) < 16) {
                bullets.splice(i, 1);
                damagePlayer();
            }
        }
    }

    // Enemy-player collision
    enemies.forEach(e => {
        if (Math.abs(e.x - player.x) < (e.w + 8) && Math.abs(e.y - (player.y - 12)) < (e.h + 8)) {
            damagePlayer();
        }
    });

    // Pickups
    for (let i = pickups.length - 1; i >= 0; i--) {
        const p = pickups[i];
        p.vy += 0.15;
        p.y += p.vy;
        if (p.y >= GROUND_Y - 5) { p.y = GROUND_Y - 5; p.vy = 0; }
        p.life -= 0.0005;
        if (p.life <= 0 || p.x < -20) { pickups.splice(i, 1); continue; }
        p.x -= scrollSpeed * 0.3;

        if (Math.abs(p.x - player.x) < 20 && Math.abs(p.y - (player.y - 12)) < 24) {
            if (p.type === 'health') {
                player.hp = Math.min(player.maxHp, player.hp + 1);
            } else {
                player.weapon = p.type;
                player.weaponTimer = 8000;
            }
            Sound.pickup();
            pickups.splice(i, 1);
        }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= 0.02;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawPlayer() {
    if (player.invincible > 0 && Math.floor(player.invincible / 80) % 2 === 0) return;
    const px = player.x, py = player.y;
    ctx.save();

    // Body
    ctx.fillStyle = '#00e5ff';
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 8;
    ctx.fillRect(px - 8, py - 30, 16, 22);
    // Head
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(px, py - 34, 7, 0, Math.PI * 2);
    ctx.fill();
    // Helmet
    ctx.fillStyle = '#00e5ff';
    ctx.fillRect(px - 7, py - 40, 14, 4);
    // Legs
    ctx.fillStyle = '#2979ff';
    const legOffset = player.grounded ? Math.sin(player.frame * 1.5) * 4 : 3;
    ctx.fillRect(px - 6, py - 8, 5, 8 + legOffset);
    ctx.fillRect(px + 1, py - 8, 5, 8 - legOffset);
    // Gun
    ctx.fillStyle = WEAPONS[player.weapon].color;
    ctx.shadowColor = WEAPONS[player.weapon].color;
    ctx.shadowBlur = 4;
    ctx.fillRect(px + 8 * player.facing, py - 22, 10 * player.facing, 3);

    ctx.shadowBlur = 0;
    ctx.restore();
}

function drawEnemySprite(e) {
    ctx.save();
    ctx.fillStyle = e.color;
    ctx.shadowColor = e.color;
    ctx.shadowBlur = 6;

    if (e.type === 'soldier') {
        ctx.fillRect(e.x - 6, e.y - 24, 12, 20);
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(e.x, e.y - 28, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#333';
        ctx.fillRect(e.x - 5, e.y - 4, 4, 4);
        ctx.fillRect(e.x + 1, e.y - 4, 4, 4);
    } else if (e.type === 'turret') {
        ctx.fillRect(e.x - 10, e.y - 8, 20, 16);
        ctx.fillStyle = '#fff';
        const angle = Math.atan2(player.y - 12 - e.y, player.x - e.x);
        ctx.save(); ctx.translate(e.x, e.y - 2);
        ctx.rotate(angle);
        ctx.fillRect(0, -2, 18, 4);
        ctx.restore();
    } else if (e.type === 'helicopter') {
        ctx.fillRect(e.x - 14, e.y - 6, 28, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        const bladeX = Math.sin(performance.now() * 0.03) * 16;
        ctx.fillRect(e.x - 18 + bladeX, e.y - 10, 36, 3);
        ctx.fillStyle = e.color;
        ctx.fillRect(e.x + 10, e.y - 2, 8, 4);
    } else if (e.type === 'tank') {
        ctx.fillRect(e.x - 16, e.y - 12, 32, 16);
        ctx.fillStyle = '#fff';
        ctx.fillRect(e.x - 4, e.y - 18, 12, 8);
        ctx.fillRect(e.x + 6, e.y - 16, 14, 4);
        ctx.fillStyle = '#333';
        ctx.fillRect(e.x - 16, e.y + 2, 32, 6);
    } else if (e.type === 'boss') {
        ctx.beginPath();
        ctx.moveTo(e.x, e.y - 25);
        ctx.lineTo(e.x - 25, e.y + 5);
        ctx.lineTo(e.x - 20, e.y + 25);
        ctx.lineTo(e.x + 20, e.y + 25);
        ctx.lineTo(e.x + 25, e.y + 5);
        ctx.closePath();
        ctx.fill();
        // HP bar
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#333';
        ctx.fillRect(e.x - 25, e.y - 32, 50, 4);
        ctx.fillStyle = '#ff1744';
        ctx.fillRect(e.x - 25, e.y - 32, 50 * (e.hp / e.maxHp), 4);
        // Eyes
        ctx.fillStyle = '#fff';
        ctx.fillRect(e.x - 10, e.y - 5, 6, 6);
        ctx.fillRect(e.x + 4, e.y - 5, 6, 6);
    }
    ctx.shadowBlur = 0;
    ctx.restore();
}

function draw() {
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, 400, 650);

    if (state === GUIDE) { GameGuide.drawGuide(ctx, canvas, 'metal-rush'); return; }
    if (state === MENU) {
        GameUI.drawMenu(ctx, 400, 650, {
            title: 'METAL RUSH', subtitle: 'RUN AND GUN',
            color: '#ff9100', icon: '🔫',
            controlLines: ['←→ = MOVE   ↑ = JUMP', 'SPACE/X = SHOOT', 'SURVIVE & DESTROY!']
        });
        return;
    }

    // Parallax background
    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    skyGrad.addColorStop(0, '#0a0a1a');
    skyGrad.addColorStop(1, '#1a1a2e');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 400, GROUND_Y);

    // Mountains
    ctx.fillStyle = 'rgba(20,20,45,1)';
    bgLayers.filter(b => b.layer === 0).forEach(m => {
        const bx = ((m.x - scrollX * 0.1) % 1600 + 1600) % 1600 - 400;
        ctx.beginPath();
        ctx.moveTo(bx, GROUND_Y);
        ctx.lineTo(bx + 40, GROUND_Y - m.h);
        ctx.lineTo(bx + 80, GROUND_Y);
        ctx.fill();
    });

    // Buildings
    bgLayers.filter(b => b.layer === 1).forEach(b => {
        const bx = ((b.x - scrollX * 0.3) % 1500 + 1500) % 1500 - 200;
        ctx.fillStyle = b.color;
        ctx.fillRect(bx, GROUND_Y - b.h, b.w || 25, b.h);
        // Windows
        ctx.fillStyle = 'rgba(0,229,255,0.1)';
        for (let wy = GROUND_Y - b.h + 5; wy < GROUND_Y - 5; wy += 12) {
            for (let wx = bx + 3; wx < bx + (b.w || 25) - 3; wx += 8) {
                ctx.fillRect(wx, wy, 4, 6);
            }
        }
    });

    // Ground
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, GROUND_Y, 400, 130);
    ctx.strokeStyle = '#ff9100';
    ctx.shadowColor = '#ff9100';
    ctx.shadowBlur = 4;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, GROUND_Y); ctx.lineTo(400, GROUND_Y); ctx.stroke();
    ctx.shadowBlur = 0;

    // Ground detail
    ctx.strokeStyle = 'rgba(255,145,0,0.1)';
    ctx.lineWidth = 1;
    for (let gx = -(scrollX * 0.8) % 30; gx < 420; gx += 30) {
        ctx.beginPath(); ctx.moveTo(gx, GROUND_Y + 10); ctx.lineTo(gx + 15, GROUND_Y + 10); ctx.stroke();
    }

    if (state === PLAYING || state === GAMEOVER) {
        // Pickups
        pickups.forEach(p => {
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 6;
            ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.font = 'bold 8px monospace'; ctx.textAlign = 'center';
            const icons = { health: '+', machinegun: 'M', shotgun: 'S', rocket: 'R' };
            ctx.fillText(icons[p.type], p.x, p.y + 3);
            ctx.shadowBlur = 0;
        });

        // Enemies
        enemies.forEach(e => drawEnemySprite(e));

        // Player
        if (state === PLAYING) drawPlayer();

        // Bullets
        bullets.forEach(b => {
            ctx.fillStyle = b.color;
            ctx.shadowColor = b.color;
            ctx.shadowBlur = 4;
            ctx.fillRect(b.x - b.size / 2, b.y - 1, b.size + 2, 2);
        });
        ctx.shadowBlur = 0;

        // Particles
        particles.forEach(p => {
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        });
        ctx.globalAlpha = 1;

        // HUD
        GameUI.drawScoreHUD(ctx, 400, score, { x: 10, y: 24 });
        GameUI.drawHPBar(ctx, 400, player.hp, player.maxHp, { x: 280, y: 10, w: 110, h: 10 });

        ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.font = '9px monospace'; ctx.textAlign = 'left';
        ctx.fillText(`WEAPON: ${player.weapon.toUpperCase()}`, 10, 44);
        if (player.weapon !== 'pistol') {
            ctx.fillText(`${Math.ceil(player.weaponTimer / 1000)}s`, 130, 44);
        }

        if (combo > 2) {
            GameUI.drawCombo(ctx, 400, combo, { y: 65 });
        }

        GameUI.drawFlash(ctx, 400, 650);
    }

    if (state === GAMEOVER) {
        const grades = GameUI.STANDARD_GRADES(25000, 18000, 12000, 7000, 3000);
        const { grade, color: gc } = GameUI.getGrade(score, grades);
        GameUI.drawGameOver(ctx, 400, 650, {
            score, stats: [`KILLS ${enemiesKilled}`, `BEST COMBO ${combo}`, `TIME ${Math.floor(gameTime / 1000)}s`],
            grade, gradeColor: gc, color: '#ff9100'
        });
    }
}

let lastTime = 0;
function gameLoop(ts) {
    const dt = Math.min(ts - lastTime, 50); lastTime = ts;
    GameUI.tick();
    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
}
requestAnimationFrame(ts => { lastTime = ts; gameLoop(ts); });

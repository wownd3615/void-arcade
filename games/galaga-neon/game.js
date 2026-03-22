// GALAGA NEON - Fixed-position space shooter
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400; canvas.height = 650;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Player
let player = { x: 200, y: 600, w: 24, h: 24, speed: 4, shooting: false, shootTimer: 0, shootRate: 180 };
let playerBullets = [], shield = 0, doubleShot = false, tripleShot = false, speedBoost = 0;

// Enemies & waves
let enemies = [], enemyBullets = [], explosions = [], particles = [], powerups = [];
let wave = 0, waveTimer = 0, waveDelay = 2000, spawning = false, waveEnemies = [];
let killStreak = 0, killStreakTimer = 0, score = 0, enemiesKilled = 0;
let bonusWave = false;
let floatingTexts = [];

// Formation patterns
function getFormation(type, count, wave) {
    const positions = [];
    const cx = 200, cy = 120;
    switch (type) {
        case 'v':
            for (let i = 0; i < count; i++) {
                const row = Math.floor(i / 2);
                const side = i % 2 === 0 ? -1 : 1;
                positions.push({ x: cx + side * (row + 1) * 35, y: cy - row * 30, delay: i * 100 });
            }
            break;
        case 'diamond':
            const half = Math.floor(count / 2);
            for (let i = 0; i < count; i++) {
                const angle = (i / count) * Math.PI * 2;
                positions.push({ x: cx + Math.cos(angle) * 80, y: cy + Math.sin(angle) * 50, delay: i * 80 });
            }
            break;
        case 'line':
            for (let i = 0; i < count; i++) {
                positions.push({ x: 60 + (i % 8) * 35, y: 60 + Math.floor(i / 8) * 35, delay: i * 60 });
            }
            break;
        case 'zigzag':
            for (let i = 0; i < count; i++) {
                positions.push({ x: 60 + (i % 7) * 45, y: 50 + Math.floor(i / 7) * 40 + (i % 2) * 20, delay: i * 70 });
            }
            break;
        case 'spiral':
            for (let i = 0; i < count; i++) {
                const angle = (i / count) * Math.PI * 4;
                const r = 30 + i * 5;
                positions.push({ x: cx + Math.cos(angle) * Math.min(r, 140), y: 100 + Math.sin(angle) * Math.min(r * 0.4, 60), delay: i * 90 });
            }
            break;
    }
    return positions;
}

function createEnemy(x, y, type, delay) {
    const hp = type === 'basic' ? 1 : type === 'armored' ? 2 : type === 'dive' ? 1 : 10 + wave * 2;
    const pts = type === 'basic' ? 100 : type === 'armored' ? 200 : type === 'dive' ? 150 : 1000;
    const size = type === 'boss' ? 36 : 20;
    return {
        x, y: -40, targetX: x, targetY: y, type, hp, maxHp: hp, size, points: pts,
        delay: delay || 0, active: false, timer: 0, phase: 0,
        shootTimer: 0, diving: false, diveTimer: 0, entered: false,
        moveTimer: Math.random() * Math.PI * 2
    };
}

function spawnWave() {
    wave++;
    bonusWave = wave % 5 === 0;
    const formations = ['v', 'diamond', 'line', 'zigzag', 'spiral'];
    const formation = formations[(wave - 1) % formations.length];
    let count = Math.min(6 + wave * 2, 28);
    let type = 'basic';
    if (wave >= 3) type = Math.random() < 0.4 ? 'armored' : 'basic';
    if (wave >= 5) type = Math.random() < 0.35 ? 'dive' : type;

    const positions = getFormation(formation, count, wave);
    waveEnemies = [];
    positions.forEach((p, i) => {
        let eType = type;
        if (wave >= 3 && i % 3 === 0) eType = 'armored';
        if (wave >= 5 && i % 5 === 0) eType = 'dive';
        waveEnemies.push(createEnemy(p.x, p.y, eType, p.delay));
    });

    // Boss on wave 8+ every 3 waves
    if (wave >= 8 && wave % 3 === 0) {
        waveEnemies.push(createEnemy(200, 80, 'boss', count * 100));
    }

    spawning = true; waveTimer = 0;
}

function startGame() {
    player = { x: 200, y: 600, w: 24, h: 24, speed: 4, shooting: false, shootTimer: 0, shootRate: 180 };
    playerBullets = []; enemyBullets = []; enemies = []; explosions = []; particles = []; powerups = [];
    score = 0; wave = 0; enemiesKilled = 0;
    shield = 0; doubleShot = false; tripleShot = false; speedBoost = 0;
    killStreak = 0; killStreakTimer = 0;
    bonusWave = false; spawning = false; waveEnemies = [];
    waveTimer = 0; waveDelay = 2000; floatingTexts = [];
    state = PLAYING;
    Sound.gameStart();
    spawnWave();
}

// Input
let keys = {}, autoFire = false, touchX = null;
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
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const sx = (t.clientX - rect.left) * (400 / rect.width);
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
    touchX = sx; autoFire = true;
});
canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    touchX = (t.clientX - rect.left) * (400 / rect.width);
});
canvas.addEventListener('touchend', e => { e.preventDefault(); touchX = null; autoFire = false; });

function shootBullet() {
    Sound.shoot();
    playerBullets.push({ x: player.x, y: player.y - 14, vx: 0, vy: -8, size: 3 });
    if (doubleShot) {
        playerBullets.push({ x: player.x - 8, y: player.y - 10, vx: 0, vy: -8, size: 3 });
        playerBullets.push({ x: player.x + 8, y: player.y - 10, vx: 0, vy: -8, size: 3 });
    }
    if (tripleShot) {
        playerBullets.push({ x: player.x, y: player.y - 14, vx: -2, vy: -7, size: 3 });
        playerBullets.push({ x: player.x, y: player.y - 14, vx: 2, vy: -7, size: 3 });
    }
}

function spawnExplosion(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 3;
        particles.push({
            x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
            life: 1, color: color || '#ff9100', size: 2 + Math.random() * 2
        });
    }
}

function spawnPowerup(x, y) {
    if (Math.random() > 0.15) return;
    const types = ['double', 'triple', 'shield', 'speed'];
    const type = types[Math.floor(Math.random() * types.length)];
    const colors = { double: '#00e5ff', triple: '#ff1744', shield: '#76ff03', speed: '#ffea00' };
    powerups.push({ x, y, type, color: colors[type], vy: 1.5, life: 1 });
}

function update(dt) {
    if (state !== PLAYING) return;
    const spd = player.speed + (speedBoost > 0 ? 2 : 0);

    // Player movement
    if (keys['ArrowLeft'] || keys['a'] || keys['A']) player.x -= spd;
    if (keys['ArrowRight'] || keys['d'] || keys['D']) player.x += spd;
    if (touchX !== null) {
        const diff = touchX - player.x;
        player.x += Math.sign(diff) * Math.min(Math.abs(diff), spd + 1);
    }
    player.x = Math.max(14, Math.min(386, player.x));

    // Shooting
    player.shootTimer += dt;
    const firing = keys[' '] || keys['ArrowUp'] || autoFire;
    if (firing && player.shootTimer >= player.shootRate) {
        player.shootTimer = 0;
        shootBullet();
    }

    // Powerup timers
    if (shield > 0) shield -= dt;
    if (speedBoost > 0) speedBoost -= dt;

    // Spawn wave enemies
    if (spawning && waveEnemies.length > 0) {
        waveTimer += dt;
        for (let i = waveEnemies.length - 1; i >= 0; i--) {
            if (waveTimer >= waveEnemies[i].delay) {
                enemies.push(waveEnemies[i]);
                waveEnemies.splice(i, 1);
            }
        }
        if (waveEnemies.length === 0) spawning = false;
    }

    // Update enemies
    const enemySpeed = 0.7 + wave * 0.12;
    enemies.forEach(e => {
        e.timer += dt;
        e.moveTimer += dt * 0.002;
        // Enter animation
        if (e.y < e.targetY) {
            e.y += 2;
            if (e.y >= e.targetY) { e.y = e.targetY; e.entered = true; }
        }
        // Sway
        if (e.entered) {
            e.x = e.targetX + Math.sin(e.moveTimer) * 20;
            e.y = e.targetY + Math.cos(e.moveTimer * 0.7) * 8;
        }
        // Dive behavior
        if (e.type === 'dive' && e.entered && !e.diving && Math.random() < 0.001 * wave) {
            e.diving = true; e.diveTimer = 0;
        }
        if (e.diving) {
            e.diveTimer += dt;
            e.y += 3 + wave * 0.2;
            e.x += Math.sin(e.diveTimer * 0.005) * 3;
            if (e.y > 670) {
                e.y = -30; e.diving = false; e.entered = false;
                e.targetY = 60 + Math.random() * 80;
            }
        }
        // Enemy shooting (not in bonus waves)
        if (!bonusWave && e.entered && wave >= 2) {
            e.shootTimer += dt;
            const rate = e.type === 'boss' ? 600 : 2200 - wave * 120;
            if (e.shootTimer > Math.max(rate, 400)) {
                e.shootTimer = 0;
                const angle = Math.atan2(player.y - e.y, player.x - e.x);
                const bSpd = 2.5 + wave * 0.2;
                enemyBullets.push({ x: e.x, y: e.y + e.size / 2, vx: Math.cos(angle) * bSpd, vy: Math.sin(angle) * bSpd, size: 3 });
                if (e.type === 'boss') {
                    enemyBullets.push({ x: e.x, y: e.y + e.size / 2, vx: Math.cos(angle - 0.2) * bSpd, vy: Math.sin(angle - 0.2) * bSpd, size: 3 });
                    enemyBullets.push({ x: e.x, y: e.y + e.size / 2, vx: Math.cos(angle + 0.2) * bSpd, vy: Math.sin(angle + 0.2) * bSpd, size: 3 });
                }
            }
        }
    });

    // Update bullets
    playerBullets.forEach(b => { b.x += b.vx; b.y += b.vy; });
    playerBullets = playerBullets.filter(b => b.y > -10 && b.y < 660 && b.x > -10 && b.x < 410);
    enemyBullets.forEach(b => { b.x += b.vx; b.y += b.vy; });
    enemyBullets = enemyBullets.filter(b => b.y > -10 && b.y < 660 && b.x > -10 && b.x < 410);

    // Bullet-enemy collisions
    for (let i = playerBullets.length - 1; i >= 0; i--) {
        const b = playerBullets[i];
        for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            if (Math.abs(b.x - e.x) < e.size && Math.abs(b.y - e.y) < e.size) {
                playerBullets.splice(i, 1);
                e.hp--;
                if (e.hp <= 0) {
                    score += e.points;
                    enemiesKilled++;
                    killStreak++; killStreakTimer = 1000;
                    if (killStreak >= 5) {
                        score += killStreak * 50;
                        Sound.levelUp();
                    }
                    spawnExplosion(e.x, e.y, e.type === 'boss' ? '#ffea00' : e.type === 'armored' ? '#2979ff' : '#ff9100', e.type === 'boss' ? 30 : 12);
                    spawnPowerup(e.x, e.y);
                    enemies.splice(j, 1);
                    if (e.type === 'boss') Sound.bossExplode(); else Sound.explode();
                } else {
                    Sound.hit();
                    spawnExplosion(b.x, b.y, '#fff', 3);
                }
                break;
            }
        }
    }

    // Kill streak timer
    if (killStreakTimer > 0) {
        killStreakTimer -= dt;
        if (killStreakTimer <= 0) killStreak = 0;
    }

    // Enemy bullet-player collisions
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const b = enemyBullets[i];
        if (Math.abs(b.x - player.x) < 12 && Math.abs(b.y - player.y) < 12) {
            enemyBullets.splice(i, 1);
            if (shield > 0) {
                shield = 0;
                Sound.hit();
                spawnExplosion(player.x, player.y, '#76ff03', 8);
            } else {
                state = GAMEOVER;
                Sound.death();
                spawnExplosion(player.x, player.y, '#ff1744', 25);
                ArcadeSystem.submitScore('galaga-neon', score);
                return;
            }
        }
    }

    // Enemy-player collision
    enemies.forEach(e => {
        if (Math.abs(e.x - player.x) < (e.size + 10) && Math.abs(e.y - player.y) < (e.size + 10)) {
            if (shield > 0) {
                shield = 0; e.hp = 0;
                spawnExplosion(e.x, e.y, '#76ff03', 10);
                Sound.explode();
            } else {
                state = GAMEOVER;
                Sound.death();
                spawnExplosion(player.x, player.y, '#ff1744', 25);
                ArcadeSystem.submitScore('galaga-neon', score);
            }
        }
    });
    enemies = enemies.filter(e => e.hp > 0);

    // Powerups
    powerups.forEach(p => { p.y += p.vy; });
    for (let i = powerups.length - 1; i >= 0; i--) {
        const p = powerups[i];
        if (p.y > 660) { powerups.splice(i, 1); continue; }
        if (Math.abs(p.x - player.x) < 20 && Math.abs(p.y - player.y) < 20) {
            let label = '';
            if (p.type === 'double') { doubleShot = true; tripleShot = false; label = 'DOUBLE SHOT!'; }
            else if (p.type === 'triple') { tripleShot = true; doubleShot = false; label = 'TRIPLE SHOT!'; }
            else if (p.type === 'shield') { shield = 10000; label = 'SHIELD!'; }
            else if (p.type === 'speed') { speedBoost = 8000; label = 'SPEED BOOST!'; }
            floatingTexts.push({ x: p.x, y: p.y, text: label, color: p.color, life: 1.0 });
            Sound.pickup();
            powerups.splice(i, 1);
        }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy; p.life -= 0.025;
        p.vx *= 0.98; p.vy *= 0.98;
        if (p.life <= 0) particles.splice(i, 1);
    }

    // Floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i];
        ft.y -= 1.2;
        ft.life -= 0.018;
        if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    // Next wave
    if (!spawning && enemies.length === 0 && waveEnemies.length === 0) {
        waveTimer += dt;
        if (waveTimer > waveDelay) { waveTimer = 0; spawnWave(); }
    }
}

function drawPlayer() {
    const px = player.x, py = player.y;
    ctx.save();
    // Ship body
    ctx.fillStyle = '#00e5ff';
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(px, py - 14);
    ctx.lineTo(px - 12, py + 10);
    ctx.lineTo(px - 4, py + 6);
    ctx.lineTo(px, py + 12);
    ctx.lineTo(px + 4, py + 6);
    ctx.lineTo(px + 12, py + 10);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    // Cockpit
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(px, py - 2, 3, 0, Math.PI * 2);
    ctx.fill();
    // Engine glow
    ctx.fillStyle = '#ff9100';
    ctx.shadowColor = '#ff9100';
    ctx.shadowBlur = 8;
    const flicker = 3 + Math.sin(performance.now() * 0.02) * 2;
    ctx.beginPath();
    ctx.moveTo(px - 3, py + 12);
    ctx.lineTo(px, py + 12 + flicker);
    ctx.lineTo(px + 3, py + 12);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    // Shield
    if (shield > 0) {
        ctx.strokeStyle = '#76ff03';
        ctx.globalAlpha = 0.4 + Math.sin(performance.now() * 0.005) * 0.2;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
    ctx.restore();
}

function drawEnemy(e) {
    ctx.save();
    const colors = { basic: '#76ff03', armored: '#2979ff', dive: '#ff9100', boss: '#ff1744' };
    const c = colors[e.type] || '#76ff03';
    ctx.fillStyle = c;
    ctx.shadowColor = c;
    ctx.shadowBlur = 8;
    if (e.type === 'boss') {
        // Boss
        ctx.beginPath();
        ctx.moveTo(e.x, e.y - 18);
        ctx.lineTo(e.x - 20, e.y);
        ctx.lineTo(e.x - 16, e.y + 14);
        ctx.lineTo(e.x + 16, e.y + 14);
        ctx.lineTo(e.x + 20, e.y);
        ctx.closePath();
        ctx.fill();
        // HP bar
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#333';
        ctx.fillRect(e.x - 20, e.y - 24, 40, 4);
        ctx.fillStyle = '#ff1744';
        ctx.fillRect(e.x - 20, e.y - 24, 40 * (e.hp / e.maxHp), 4);
    } else if (e.type === 'armored') {
        ctx.fillRect(e.x - 10, e.y - 10, 20, 20);
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(e.x - 8, e.y - 8, 16, 4);
    } else if (e.type === 'dive') {
        ctx.beginPath();
        ctx.moveTo(e.x, e.y - 12);
        ctx.lineTo(e.x - 14, e.y + 8);
        ctx.lineTo(e.x + 14, e.y + 8);
        ctx.closePath();
        ctx.fill();
    } else {
        // Basic - pixel invader
        ctx.beginPath();
        ctx.arc(e.x, e.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#000';
        ctx.fillRect(e.x - 4, e.y - 3, 3, 3);
        ctx.fillRect(e.x + 1, e.y - 3, 3, 3);
    }
    ctx.shadowBlur = 0;
    ctx.restore();
}

function draw() {
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, 400, 650);

    if (state === GUIDE) { GameGuide.drawGuide(ctx, canvas, 'galaga-neon'); return; }
    if (state === MENU) {
        GameUI.drawMenu(ctx, 400, 650, {
            title: 'GALAGA NEON', subtitle: 'SPACE SHOOTER',
            color: '#76ff03', icon: '👾',
            controlLines: ['←→ = MOVE   SPACE = SHOOT', 'DESTROY ENEMY FORMATIONS', 'COLLECT POWERUPS']
        });
        return;
    }

    // Stars background
    const t = performance.now() * 0.001;
    for (let i = 0; i < 40; i++) {
        const sx = ((i * 137.5 + t * 10) % 400);
        const sy = ((i * 97.3 + t * (20 + i % 3 * 15)) % 650);
        ctx.fillStyle = `rgba(255,255,255,${0.2 + Math.sin(i + t) * 0.15})`;
        ctx.fillRect(sx, sy, 1.5, 1.5);
    }

    if (state === PLAYING || state === GAMEOVER) {
        // Powerups
        powerups.forEach(p => {
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 8px monospace';
            ctx.textAlign = 'center';
            const icons = { double: 'D', triple: 'T', shield: 'S', speed: 'F' };
            ctx.fillText(icons[p.type], p.x, p.y + 3);
            ctx.shadowBlur = 0;
        });

        // Enemies
        enemies.forEach(e => drawEnemy(e));

        // Player bullets
        ctx.fillStyle = '#00e5ff';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 6;
        playerBullets.forEach(b => {
            ctx.fillRect(b.x - 1.5, b.y - 4, 3, 8);
        });

        // Enemy bullets
        ctx.fillStyle = '#ff1744';
        ctx.shadowColor = '#ff1744';
        enemyBullets.forEach(b => {
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.shadowBlur = 0;

        // Player
        if (state === PLAYING) drawPlayer();

        // Particles
        particles.forEach(p => {
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        });
        ctx.globalAlpha = 1;

        // Floating texts
        floatingTexts.forEach(ft => {
            ctx.globalAlpha = ft.life;
            ctx.fillStyle = ft.color;
            ctx.shadowColor = ft.color;
            ctx.shadowBlur = 6;
            ctx.font = 'bold 12px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(ft.text, ft.x, ft.y);
            ctx.shadowBlur = 0;
        });
        ctx.globalAlpha = 1;

        // HUD
        GameUI.drawScoreHUD(ctx, 400, score, { x: 10, y: 24 });
        ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.font = '10px monospace'; ctx.textAlign = 'left';
        ctx.fillText(`WAVE ${wave}`, 10, 42);

        if (killStreak >= 5) {
            ctx.fillStyle = '#ffea00'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
            ctx.fillText(`STREAK x${killStreak}!`, 200, 580);
        }

        if (bonusWave && state === PLAYING) {
            const pulse = 0.6 + Math.sin(t * 4) * 0.4;
            ctx.globalAlpha = pulse;
            ctx.fillStyle = '#ffea00'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
            ctx.fillText('BONUS WAVE!', 200, 560);
            ctx.globalAlpha = 1;
        }

        // Wave announcement
        if (enemies.length === 0 && !spawning && state === PLAYING) {
            ctx.fillStyle = '#76ff03'; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center';
            ctx.fillText(`WAVE ${wave + 1} INCOMING`, 200, 300);
        }
    }

    if (state === GAMEOVER) {
        const grades = GameUI.STANDARD_GRADES(30000, 20000, 12000, 7000, 3000);
        const { grade, color: gc } = GameUI.getGrade(score, grades);
        GameUI.drawGameOver(ctx, 400, 650, {
            score, stats: [`WAVE ${wave}`, `ENEMIES ${enemiesKilled}`],
            grade, gradeColor: gc, color: '#76ff03'
        });
    }
}

let lastTime = 0;
function gameLoop(ts) {
    const dt = ts - lastTime; lastTime = ts;
    GameUI.tick();
    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
}
requestAnimationFrame(ts => { lastTime = ts; gameLoop(ts); });

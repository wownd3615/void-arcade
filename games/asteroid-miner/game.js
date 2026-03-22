const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;

// Game states
const MENU = 0, PLAYING = 1, GAMEOVER = 2, GUIDE = 3;
let state = GUIDE;

// Game variables
let score = 0;
let timer = 90;
let timerAccum = 0;
let asteroidsDestroyed = 0;
let comboTimer = 0;
let comboActive = false;
let screenShake = 0;
let screenShakeX = 0;
let screenShakeY = 0;

// Upgrades
let tapDamage = 2;
let autoMine = 0;
let critChance = 0;
let hasExplosion = false;
let multiTap = 1;
let magnetBonus = 0;

// Collections
let asteroids = [];
let particles = [];
let floatingTexts = [];
let drops = [];
let stars = [];

// Asteroid type definitions
const ASTEROID_TYPES = {
    stone:   { name: 'Stone',   hp: 10, radius: 40, points: 10,  color: '#888', color2: '#666', color3: '#555' },
    iron:    { name: 'Iron',    hp: 25, radius: 45, points: 30,  color: '#8899bb', color2: '#6677aa', color3: '#556699' },
    crystal: { name: 'Crystal', hp: 15, radius: 30, points: 50,  color: '#00ddff', color2: '#00aacc', color3: '#008899' },
    golden:  { name: 'Golden',  hp: 40, radius: 55, points: 100, color: '#ffcc00', color2: '#dd9900', color3: '#bb7700' },
    diamond: { name: 'Diamond', hp: 80, radius: 50, points: 300, color: '#eeeeff', color2: '#ccccff', color3: '#aaaaee' }
};

// Upgrade definitions
const UPGRADE_TYPES = [
    { name: 'TAP DMG+', icon: '⛏', color: '#ff6644' },
    { name: 'AUTO MINE', icon: '⚙', color: '#44ff66' },
    { name: 'CRITICAL', icon: '💥', color: '#ffff44' },
    { name: 'EXPLOSION', icon: '💣', color: '#ff4444' },
    { name: 'MULTI TAP', icon: '✦', color: '#ff44ff' },
    { name: 'MAGNET', icon: '🧲', color: '#4488ff' }
];

// Generate stars
function initStars() {
    stars = [];
    for (let i = 0; i < 120; i++) {
        stars.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            size: Math.random() * 2 + 0.5,
            brightness: Math.random(),
            twinkleSpeed: Math.random() * 0.03 + 0.01
        });
    }
}
initStars();

// Get asteroid type based on elapsed time
function getRandomType() {
    let elapsed = 90 - timer;
    let r = Math.random() * 100;
    if (elapsed < 20) {
        // 0-20s: Only Stone
        return 'stone';
    } else if (elapsed < 40) {
        // 20-40s: Stone + Iron
        if (r < 55) return 'stone';
        return 'iron';
    } else if (elapsed < 55) {
        // 40-55s: + Crystal (small but valuable)
        if (r < 35) return 'stone';
        if (r < 65) return 'iron';
        return 'crystal';
    } else if (elapsed < 70) {
        // 55-70s: + Golden (high value)
        if (r < 25) return 'stone';
        if (r < 45) return 'iron';
        if (r < 65) return 'crystal';
        return 'golden';
    } else {
        // 70-90s: + Diamond (rare, highest value), all types
        if (r < 15) return 'stone';
        if (r < 30) return 'iron';
        if (r < 50) return 'crystal';
        if (r < 75) return 'golden';
        return 'diamond';
    }
}

function createAsteroid() {
    let type = getRandomType();
    let def = ASTEROID_TYPES[type];
    let r = def.radius;
    let x = r + Math.random() * (canvas.width - r * 2);
    let y = 80 + Math.random() * (canvas.height - 280);

    // Avoid overlapping with existing asteroids
    let attempts = 0;
    while (attempts < 20) {
        let overlap = false;
        for (let a of asteroids) {
            let dx = x - a.x, dy = y - a.y;
            if (Math.sqrt(dx * dx + dy * dy) < a.radius + r + 20) {
                overlap = true;
                break;
            }
        }
        if (!overlap) break;
        x = r + Math.random() * (canvas.width - r * 2);
        y = 80 + Math.random() * (canvas.height - 280);
        attempts++;
    }

    // Generate shape vertices
    let verts = [];
    let numVerts = 8 + Math.floor(Math.random() * 5);
    for (let i = 0; i < numVerts; i++) {
        let angle = (i / numVerts) * Math.PI * 2;
        let dist = r * (0.8 + Math.random() * 0.4);
        verts.push({ angle, dist });
    }

    return {
        type, x, y,
        hp: def.hp, maxHp: def.hp,
        radius: r,
        points: def.points,
        verts,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.02,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        hitFlash: 0,
        scale: 0,
        spawnTime: performance.now()
    };
}

function spawnParticles(x, y, color, count, speed, size) {
    for (let i = 0; i < count; i++) {
        let angle = Math.random() * Math.PI * 2;
        let spd = Math.random() * speed + speed * 0.3;
        particles.push({
            x, y,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            life: 1,
            decay: Math.random() * 0.03 + 0.015,
            size: Math.random() * size + size * 0.5,
            color,
            gravity: 0.05
        });
    }
}

function spawnExplosion(x, y, type) {
    let def = ASTEROID_TYPES[type];
    let c = def.color;
    spawnParticles(x, y, c, 20, 4, 4);
    spawnParticles(x, y, '#fff', 8, 3, 2);
    spawnParticles(x, y, def.color2, 12, 5, 3);

    // Ring effect particles
    for (let i = 0; i < 16; i++) {
        let angle = (i / 16) * Math.PI * 2;
        particles.push({
            x, y,
            vx: Math.cos(angle) * 6,
            vy: Math.sin(angle) * 6,
            life: 1,
            decay: 0.04,
            size: 3,
            color: '#fff',
            gravity: 0
        });
    }

    screenShake = 8;
}

function addFloatingText(x, y, text, color, size) {
    floatingTexts.push({ x, y, text, color, size: size || 16, life: 1, vy: -2 });
}

function spawnDrop(x, y) {
    if (Math.random() > 0.30) return;
    let idx = Math.floor(Math.random() * UPGRADE_TYPES.length);
    let upg = UPGRADE_TYPES[idx];
    drops.push({
        x, y, idx,
        name: upg.name,
        icon: upg.icon,
        color: upg.color,
        life: 1.5, // auto collect after ~1 sec (decrements by dt)
        vy: -1,
        collected: false,
        scale: 0
    });
}

function collectDrop(drop) {
    if (drop.collected) return;
    Sound.pickup();
    drop.collected = true;
    let idx = drop.idx;
    switch (idx) {
        case 0: tapDamage += 1; addFloatingText(drop.x, drop.y, 'TAP DMG +1!', '#ff6644', 18); break;
        case 1: autoMine += 1; addFloatingText(drop.x, drop.y, 'AUTO MINE!', '#44ff66', 18); break;
        case 2: critChance = Math.min(critChance + 5, 50); addFloatingText(drop.x, drop.y, 'CRIT +5%!', '#ffff44', 18); break;
        case 3: hasExplosion = true; addFloatingText(drop.x, drop.y, 'EXPLOSION!', '#ff4444', 18); break;
        case 4: multiTap = Math.min(multiTap + 1, 3); addFloatingText(drop.x, drop.y, 'MULTI TAP!', '#ff44ff', 18); break;
        case 5: magnetBonus += 20; addFloatingText(drop.x, drop.y, 'MAGNET +20!', '#4488ff', 18); break;
    }
    spawnParticles(drop.x, drop.y, drop.color, 10, 3, 3);
}

function hitAsteroid(asteroid, dmg, clickX, clickY) {
    let isCrit = Math.random() * 100 < critChance;
    let totalDmg = isCrit ? dmg * 3 : dmg;
    asteroid.hp -= totalDmg;
    asteroid.hitFlash = 0.3;

    // Floating damage number
    let tx = clickX + (Math.random() - 0.5) * 20;
    let ty = clickY - 10;
    if (isCrit) {
        Sound.mineCrit();
        addFloatingText(tx, ty, totalDmg.toString(), '#ffff00', 28);
        spawnParticles(clickX, clickY, '#ffff00', 6, 3, 3);
    } else {
        Sound.mine();
        addFloatingText(tx, ty, totalDmg.toString(), '#ffffff', 16);
    }

    // Hit sparks
    spawnParticles(clickX, clickY, '#fff', 3, 2, 2);
    screenShake = Math.max(screenShake, isCrit ? 5 : 2);

    if (asteroid.hp <= 0) {
        destroyAsteroid(asteroid);
    }
}

function destroyAsteroid(asteroid) {
    Sound.mineBreak();
    spawnExplosion(asteroid.x, asteroid.y, asteroid.type);

    let mult = comboActive ? 1.5 : 1;
    let pts = Math.floor(asteroid.points * mult);
    score += pts;
    asteroidsDestroyed++;

    addFloatingText(asteroid.x, asteroid.y - asteroid.radius - 10, '+' + pts, '#00ff88', 22);
    if (comboActive) {
        addFloatingText(asteroid.x, asteroid.y - asteroid.radius - 30, 'COMBO x1.5!', '#ff8800', 16);
    }

    comboTimer = 2;
    comboActive = true;

    spawnDrop(asteroid.x, asteroid.y);

    // Explosion splash damage
    if (hasExplosion) {
        const splashKills = [];
        for (let a of asteroids) {
            if (a === asteroid || a.hp <= 0) continue;
            let dx = a.x - asteroid.x, dy = a.y - asteroid.y;
            let dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 150) {
                let splashDmg = Math.floor(asteroid.maxHp * 0.3);
                a.hp -= splashDmg;
                a.hitFlash = 0.2;
                addFloatingText(a.x, a.y - 10, splashDmg.toString(), '#ff8844', 14);
                if (a.hp <= 0) {
                    splashKills.push(a);
                }
            }
        }
        for (let a of splashKills) {
            destroyAsteroid(a);
        }
    }

    asteroid.hp = 0; // mark for removal
}

function handleClick(mx, my) {
    if (state === GUIDE) {
        state = MENU;
        return;
    }
    if (state === MENU) {
        startGame();
        return;
    }
    if (state === GAMEOVER) {
        const btn = GameUI.checkGameOverClick(mx, my);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }

    // Check drops first
    for (let d of drops) {
        if (d.collected) continue;
        let dx = mx - d.x, dy = my - d.y;
        if (Math.sqrt(dx * dx + dy * dy) < 30) {
            collectDrop(d);
            return;
        }
    }

    // Check asteroids
    let hitAny = false;
    for (let a of asteroids) {
        if (a.hp <= 0) continue;
        let dx = mx - a.x, dy = my - a.y;
        let hitRadius = a.radius + magnetBonus;
        if (Math.sqrt(dx * dx + dy * dy) < hitRadius) {
            for (let t = 0; t < multiTap; t++) {
                if (a.hp > 0) {
                    hitAsteroid(a, tapDamage, mx + (Math.random() - 0.5) * 10, my + (Math.random() - 0.5) * 10);
                }
            }
            hitAny = true;
            break;
        }
    }

    if (!hitAny) {
        // Miss spark
        spawnParticles(mx, my, '#555', 3, 1, 1);
    }
}

function startGame() {
    state = PLAYING;
    score = 0;
    timer = 90;
    timerAccum = 0;
    asteroidsDestroyed = 0;
    comboTimer = 0;
    comboActive = false;
    tapDamage = 2;
    autoMine = 0;
    critChance = 0;
    hasExplosion = false;
    multiTap = 1;
    magnetBonus = 0;
    asteroids = [];
    particles = [];
    floatingTexts = [];
    drops = [];
    screenShake = 0;

    for (let i = 0; i < 3; i++) {
        asteroids.push(createAsteroid());
    }
    Sound.gameStart();
}

// Input
document.addEventListener('keydown', e => {
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); return; }
    if (state === GAMEOVER) {
        e.preventDefault();
        if (e.key === 'Enter' || e.key === ' ') { startGame(); return; }
        if (e.key === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
});

canvas.addEventListener('click', (e) => {
    let rect = canvas.getBoundingClientRect();
    let scaleX = canvas.width / rect.width;
    let scaleY = canvas.height / rect.height;
    let mx = (e.clientX - rect.left) * scaleX;
    let my = (e.clientY - rect.top) * scaleY;
    handleClick(mx, my);
});

canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    let rect = canvas.getBoundingClientRect();
    let scaleX = canvas.width / rect.width;
    let scaleY = canvas.height / rect.height;
    for (let touch of e.changedTouches) {
        let mx = (touch.clientX - rect.left) * scaleX;
        let my = (touch.clientY - rect.top) * scaleY;
        handleClick(mx, my);
    }
}, { passive: false });

// Auto mine timer
let autoMineAccum = 0;

// Update
let lastTime = performance.now();

function update(now) {
    let dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (state === PLAYING) {
        // Timer
        timer -= dt;
        if (timer <= 0) {
            timer = 0;
            Sound.death();
            state = GAMEOVER;
            if (typeof ArcadeSystem !== 'undefined') {
                ArcadeSystem.submitScore('asteroid-miner', score);
            }
        }

        // Combo timer
        if (comboTimer > 0) {
            comboTimer -= dt;
            if (comboTimer <= 0) comboActive = false;
        }

        // Auto mine
        if (autoMine > 0) {
            autoMineAccum += dt;
            if (autoMineAccum >= 1) {
                autoMineAccum -= 1;
                // Find nearest asteroid
                let nearest = null, nearDist = Infinity;
                for (let a of asteroids) {
                    if (a.hp <= 0) continue;
                    let d = Math.sqrt((a.x - 200) ** 2 + (a.y - 400) ** 2);
                    if (d < nearDist) { nearDist = d; nearest = a; }
                }
                if (nearest) {
                    hitAsteroid(nearest, autoMine, nearest.x + (Math.random() - 0.5) * 20, nearest.y + (Math.random() - 0.5) * 20);
                }
            }
        }

        // Update asteroids
        for (let a of asteroids) {
            // Spawn animation
            let age = (now - a.spawnTime) / 300;
            a.scale = Math.min(age, 1);
            if (a.scale < 1) {
                a.scale = easeOutBack(a.scale);
            }

            a.rotation += a.rotSpeed;
            a.x += a.vx;
            a.y += a.vy;

            // Bounce off walls
            if (a.x < a.radius + 10) { a.x = a.radius + 10; a.vx *= -1; }
            if (a.x > canvas.width - a.radius - 10) { a.x = canvas.width - a.radius - 10; a.vx *= -1; }
            if (a.y < 70 + a.radius) { a.y = 70 + a.radius; a.vy *= -1; }
            if (a.y > canvas.height - 130 - a.radius) { a.y = canvas.height - 130 - a.radius; a.vy *= -1; }

            if (a.hitFlash > 0) a.hitFlash -= dt;
        }

        // Remove dead asteroids, spawn new
        asteroids = asteroids.filter(a => a.hp > 0);
        let targetCount = Math.min(2 + Math.floor((90 - timer) / 30), 4);
        while (asteroids.length < targetCount) {
            asteroids.push(createAsteroid());
        }

        // Update drops
        for (let d of drops) {
            d.vy *= 0.95;
            d.y += d.vy;
            let age = 1.5 - d.life;
            d.scale = Math.min(age * 5, 1);
            if (!d.collected) {
                d.life -= dt;
                if (d.life <= 0) collectDrop(d);
            }
        }
        drops = drops.filter(d => !d.collected);
    }

    // Update particles
    for (let p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.life -= p.decay;
    }
    particles = particles.filter(p => p.life > 0);

    // Update floating texts
    for (let t of floatingTexts) {
        t.y += t.vy;
        t.vy *= 0.97;
        t.life -= 0.025;
    }
    floatingTexts = floatingTexts.filter(t => t.life > 0);

    // Screen shake
    if (screenShake > 0) {
        screenShakeX = (Math.random() - 0.5) * screenShake;
        screenShakeY = (Math.random() - 0.5) * screenShake;
        screenShake *= 0.85;
        if (screenShake < 0.5) screenShake = 0;
    } else {
        screenShakeX = 0;
        screenShakeY = 0;
    }
}

function easeOutBack(t) {
    let c = 1.70158;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}

// Draw
function drawStars() {
    let t = performance.now() * 0.001;
    for (let s of stars) {
        let b = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * s.twinkleSpeed * 60 + s.x));
        ctx.globalAlpha = b * 0.8;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

function drawAsteroid(a) {
    let def = ASTEROID_TYPES[a.type];
    let s = a.scale || 1;

    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rotation);
    ctx.scale(s, s);

    // Glow for special types
    if (a.type === 'golden' || a.type === 'diamond' || a.type === 'crystal') {
        let glowSize = a.radius * 1.5;
        let grad = ctx.createRadialGradient(0, 0, a.radius * 0.3, 0, 0, glowSize);
        grad.addColorStop(0, def.color + '44');
        grad.addColorStop(1, def.color + '00');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, glowSize, 0, Math.PI * 2);
        ctx.fill();
    }

    // Main body
    ctx.beginPath();
    for (let i = 0; i < a.verts.length; i++) {
        let v = a.verts[i];
        let px = Math.cos(v.angle) * v.dist;
        let py = Math.sin(v.angle) * v.dist;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();

    // Gradient fill
    let grad = ctx.createRadialGradient(-a.radius * 0.3, -a.radius * 0.3, 0, 0, 0, a.radius);
    grad.addColorStop(0, def.color);
    grad.addColorStop(0.7, def.color2);
    grad.addColorStop(1, def.color3);
    ctx.fillStyle = grad;
    ctx.fill();

    // Outline
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Damage cracks
    let dmgPct = 1 - a.hp / a.maxHp;
    if (dmgPct > 0.2) {
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 1.5;
        let numCracks = Math.floor(dmgPct * 5);
        for (let c = 0; c < numCracks; c++) {
            ctx.beginPath();
            let sx = (Math.random() - 0.5) * a.radius * 0.5;
            let sy = (Math.random() - 0.5) * a.radius * 0.5;
            ctx.moveTo(sx, sy);
            for (let seg = 0; seg < 3; seg++) {
                sx += (Math.random() - 0.5) * a.radius * 0.6;
                sy += (Math.random() - 0.5) * a.radius * 0.6;
                ctx.lineTo(sx, sy);
            }
            ctx.stroke();
        }
    }

    // Hit flash
    if (a.hitFlash > 0) {
        ctx.globalAlpha = a.hitFlash * 2;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        for (let i = 0; i < a.verts.length; i++) {
            let v = a.verts[i];
            let px = Math.cos(v.angle) * v.dist;
            let py = Math.sin(v.angle) * v.dist;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    // Crystal/Diamond sparkle
    if (a.type === 'crystal' || a.type === 'diamond') {
        let t = performance.now() * 0.003;
        for (let i = 0; i < 3; i++) {
            let ang = t + i * 2.1;
            let sr = a.radius * 0.6;
            let sx = Math.cos(ang) * sr;
            let sy = Math.sin(ang) * sr;
            ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + i);
            ctx.fillStyle = '#fff';
            drawStar4(ctx, sx, sy, 3);
            ctx.globalAlpha = 1;
        }
    }

    ctx.restore();

    // HP bar (above asteroid, not rotated)
    if (a.hp < a.maxHp) {
        let barW = a.radius * 1.6;
        let barH = 6;
        let bx = a.x - barW / 2;
        let by = a.y - a.radius * s - 14;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        let hpPct = a.hp / a.maxHp;
        let hpColor = hpPct > 0.5 ? '#44ff44' : hpPct > 0.25 ? '#ffaa00' : '#ff3333';
        ctx.fillStyle = hpColor;
        ctx.fillRect(bx, by, barW * hpPct, barH);
    }
}

function drawStar4(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
        let ang = (i / 8) * Math.PI * 2 - Math.PI / 2;
        let dist = i % 2 === 0 ? r : r * 0.3;
        let px = x + Math.cos(ang) * dist;
        let py = y + Math.sin(ang) * dist;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
}

function drawParticles() {
    for (let p of particles) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

function drawFloatingTexts() {
    for (let t of floatingTexts) {
        ctx.globalAlpha = Math.max(0, t.life);
        ctx.fillStyle = t.color;
        ctx.font = `bold ${t.size}px monospace`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.lineWidth = 3;
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
}

function drawDrops() {
    for (let d of drops) {
        if (d.collected) continue;
        let s = d.scale;
        let bob = Math.sin(performance.now() * 0.005) * 3;
        ctx.save();
        ctx.translate(d.x, d.y + bob);
        ctx.scale(s, s);

        // Glow
        let grad = ctx.createRadialGradient(0, 0, 5, 0, 0, 25);
        grad.addColorStop(0, d.color + '88');
        grad.addColorStop(1, d.color + '00');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 25, 0, Math.PI * 2);
        ctx.fill();

        // Box
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 2;
        roundRect(ctx, -22, -14, 44, 28, 6);
        ctx.fill();
        ctx.stroke();

        // Icon + text
        ctx.font = '14px monospace';
        ctx.fillStyle = d.color;
        ctx.textAlign = 'center';
        ctx.fillText(d.icon + ' ' + d.name, 0, 5);

        ctx.restore();
    }
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
}

function drawHUD() {
    // Top bar background
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, canvas.width, 60);

    // Score
    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = '#00ff88';
    ctx.textAlign = 'left';
    ctx.fillText('SCORE: ' + score, 10, 25);

    // Timer
    let timerColor = timer <= 10 ? '#ff3333' : timer <= 30 ? '#ffaa00' : '#ffffff';
    ctx.fillStyle = timerColor;
    ctx.textAlign = 'right';
    ctx.fillText(Math.ceil(timer) + 's', canvas.width - 10, 25);

    // Asteroids destroyed
    ctx.font = '13px monospace';
    ctx.fillStyle = '#aaa';
    ctx.textAlign = 'left';
    ctx.fillText('MINED: ' + asteroidsDestroyed, 10, 48);

    // Combo indicator
    if (comboActive) {
        ctx.fillStyle = '#ff8800';
        ctx.textAlign = 'right';
        ctx.font = 'bold 14px monospace';
        let comboAlpha = Math.min(comboTimer, 1);
        ctx.globalAlpha = comboAlpha;
        ctx.fillText('COMBO x1.5!', canvas.width - 10, 48);
        ctx.globalAlpha = 1;
    }

    // Timer bar
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 58, canvas.width, 4);
    let timerPct = timer / 90;
    ctx.fillStyle = timerColor;
    ctx.fillRect(0, 58, canvas.width * timerPct, 4);

    // Bottom stats panel
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, canvas.height - 90, canvas.width, 90);

    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    let sy = canvas.height - 72;
    let col1x = 15, col2x = 210;

    ctx.fillStyle = '#ff6644';
    ctx.fillText('⛏ DMG: ' + tapDamage, col1x, sy);
    ctx.fillStyle = '#44ff66';
    ctx.fillText('⚙ AUTO: ' + autoMine + '/s', col2x, sy);

    sy += 20;
    ctx.fillStyle = '#ffff44';
    ctx.fillText('💥 CRIT: ' + critChance + '%', col1x, sy);
    ctx.fillStyle = '#ff4444';
    ctx.fillText('💣 SPLASH: ' + (hasExplosion ? 'ON' : 'OFF'), col2x, sy);

    sy += 20;
    ctx.fillStyle = '#ff44ff';
    ctx.fillText('✦ MULTI: x' + multiTap, col1x, sy);
    ctx.fillStyle = '#4488ff';
    ctx.fillText('🧲 RANGE: +' + magnetBonus, col2x, sy);
}

function drawMenu() {
    ctx.fillStyle = '#0a0a1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawStars();
    GameUI.drawMenu(ctx, canvas.width, canvas.height, {
        title: 'ASTEROID MINER',
        subtitle: 'TAP TO MINE',
        color: '#ff9100',
        icon: '⛏️',
        controlLines: ['Tap/Click = Mine!', '90 seconds time limit', 'Collect upgrades!']
    });
}

function getGrade(s) {
    if (s >= 5000) return { grade: 'S+', color: '#ff00ff' };
    if (s >= 3000) return { grade: 'S', color: '#ffaa00' };
    if (s >= 2000) return { grade: 'A', color: '#ff4444' };
    if (s >= 1000) return { grade: 'B', color: '#4488ff' };
    if (s >= 500) return { grade: 'C', color: '#44ff44' };
    return { grade: 'D', color: '#888888' };
}

function drawGameOver() {
    const thresholds = GameUI.STANDARD_GRADES(5000, 3000, 2000, 1000, 500);
    const g = GameUI.getGrade(score, thresholds);
    const upgradesCollected = (tapDamage - 2) + autoMine + Math.floor(critChance / 5) + (hasExplosion ? 1 : 0) + (multiTap - 1) + Math.floor(magnetBonus / 20);
    GameUI.drawGameOver(ctx, canvas.width, canvas.height, {
        score: score,
        color: '#ff9100',
        grade: g.grade,
        gradeColor: g.color,
        stats: [
            `ASTEROIDS DESTROYED: ${asteroidsDestroyed}`,
            `UPGRADES COLLECTED: ${upgradesCollected}`
        ]
    });
}

function draw() {
    ctx.save();
    ctx.translate(screenShakeX, screenShakeY);

    if (state === GUIDE) {
        GameGuide.drawGuide(ctx, canvas, 'asteroid-miner');
    } else if (state === MENU) {
        drawMenu();
    } else if (state === PLAYING) {
        // Background
        ctx.fillStyle = '#0a0a1a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawStars();

        // Asteroids
        for (let a of asteroids) {
            if (a.hp > 0) drawAsteroid(a);
        }

        drawDrops();
        drawParticles();
        drawFloatingTexts();
        drawHUD();
    } else if (state === GAMEOVER) {
        drawGameOver();
    }

    ctx.restore();
}

// Game loop
function loop(now) {
    GameUI.tick();
    update(now);
    draw();
    requestAnimationFrame(loop);
}

requestAnimationFrame(loop);

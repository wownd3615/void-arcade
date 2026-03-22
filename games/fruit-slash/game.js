// FRUIT SLASH - Fruit Ninja style slashing game
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;
const W = canvas.width, H = canvas.height;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Fruits
const FRUIT_TYPES = [
    { name: 'apple', color: '#ff1744', innerColor: '#ffcdd2', pts: 10, radius: 22, emoji: '🍎' },
    { name: 'orange', color: '#ff9100', innerColor: '#ffe0b2', pts: 15, radius: 20, emoji: '🍊' },
    { name: 'watermelon', color: '#76ff03', innerColor: '#f44336', pts: 20, radius: 28, emoji: '🍉' },
    { name: 'golden', color: '#ffea00', innerColor: '#fff9c4', pts: 50, radius: 24, emoji: '⭐' }
];
const BOMB = { name: 'bomb', color: '#333', innerColor: '#ff1744', radius: 22, emoji: '💣' };

let fruits = [];
let fruitPieces = []; // slashed fruit halves
let splatters = [];   // juice splatters
let slashTrail = [];   // mouse/touch trail for slash line
let particles = [];

// Game state
let score = 0;
let hp = 5;
let maxHp = 5;
let combo = 0;
let maxCombo = 0;
let totalSlashed = 0;
let criticals = 0;
let spawnTimer = 0;
let spawnInterval = 60;
let batchSize = 2;
let phase = 0;
let phaseTimer = 0;

// Slash detection
let isSlashing = false;
let slashPoints = [];
let lastSlashTime = 0;
let slashCombo = 0; // fruits hit in current swipe

const GRADES = GameUI.STANDARD_GRADES(8000, 5500, 3500, 2000, 800);

// --- Input ---
document.addEventListener('keydown', e => {
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); return; }
    if (state === GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
        if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
});

function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    if (e.touches) {
        return { x: (e.touches[0].clientX - rect.left) * scaleX, y: (e.touches[0].clientY - rect.top) * scaleY };
    }
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
}

function getCanvasPosChanged(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    return { x: (e.changedTouches[0].clientX - rect.left) * scaleX, y: (e.changedTouches[0].clientY - rect.top) * scaleY };
}

canvas.addEventListener('mousedown', e => {
    if (state === GUIDE) { state = MENU; return; }
    if (state === MENU) { startGame(); return; }
    if (state === GAMEOVER) {
        const pos = getCanvasPos(e);
        const btn = GameUI.checkGameOverClick(pos.x, pos.y);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (state === PLAYING) {
        isSlashing = true;
        slashPoints = [getCanvasPos(e)];
        slashCombo = 0;
    }
});

canvas.addEventListener('mousemove', e => {
    if (!isSlashing || state !== PLAYING) return;
    const pos = getCanvasPos(e);
    slashPoints.push(pos);
    slashTrail.push({ x: pos.x, y: pos.y, life: 15, maxLife: 15 });
    checkSlashHits(pos);
});

canvas.addEventListener('mouseup', () => {
    if (isSlashing) {
        finishSlash();
    }
});

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (state === GUIDE) { state = MENU; return; }
    if (state === MENU) { startGame(); return; }
    if (state === GAMEOVER) {
        const pos = getCanvasPos(e);
        const btn = GameUI.checkGameOverClick(pos.x, pos.y);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (state === PLAYING) {
        isSlashing = true;
        slashPoints = [getCanvasPos(e)];
        slashCombo = 0;
    }
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    if (!isSlashing || state !== PLAYING) return;
    const pos = getCanvasPos(e);
    slashPoints.push(pos);
    slashTrail.push({ x: pos.x, y: pos.y, life: 15, maxLife: 15 });
    checkSlashHits(pos);
}, { passive: false });

canvas.addEventListener('touchend', e => {
    e.preventDefault();
    if (isSlashing) finishSlash();
}, { passive: false });

function finishSlash() {
    isSlashing = false;
    if (slashCombo > 1) {
        combo += slashCombo;
    }
    slashPoints = [];
}

function checkSlashHits(pos) {
    for (let i = fruits.length - 1; i >= 0; i--) {
        const f = fruits[i];
        if (f.slashed) continue;
        const dx = pos.x - f.x;
        const dy = pos.y - f.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < f.radius + 10) {
            f.slashed = true;

            if (f.isBomb) {
                // Game over on bomb
                Sound.explode();
                spawnExplosion(f.x, f.y);
                gameOver();
                return;
            }

            // Critical: slash through center
            const isCritical = dist < f.radius * 0.3;
            const basePts = f.pts;
            let pts = basePts;
            if (isCritical) {
                pts = Math.floor(pts * 1.5);
                criticals++;
            }

            // Combo multiplier
            slashCombo++;
            const mult = slashCombo > 1 ? 1 + (slashCombo - 1) * 0.5 : 1;
            pts = Math.floor(pts * mult);

            score += pts;
            totalSlashed++;
            Sound.hit();

            // Spawn fruit pieces
            spawnFruitPieces(f);
            // Juice splatter
            spawnSplatter(f.x, f.y, f.color);
            // Score popup particles
            spawnScorePopup(f.x, f.y, pts, isCritical);

            fruits.splice(i, 1);
        }
    }
}

function spawnFruitPieces(f) {
    // Two halves
    for (let side = -1; side <= 1; side += 2) {
        fruitPieces.push({
            x: f.x, y: f.y,
            vx: side * (2 + Math.random() * 3),
            vy: -3 - Math.random() * 2,
            rotation: Math.random() * Math.PI * 2,
            rotSpeed: (Math.random() - 0.5) * 0.2,
            radius: f.radius * 0.8,
            color: f.color,
            innerColor: f.innerColor,
            life: 60, side
        });
    }
}

function spawnSplatter(x, y, color) {
    for (let i = 0; i < 8; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + Math.random() * 5;
        particles.push({
            x, y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 2,
            life: 20 + Math.random() * 10,
            maxLife: 30,
            radius: 3 + Math.random() * 4,
            color
        });
    }
    // Splatter on background
    splatters.push({ x, y, radius: 15 + Math.random() * 20, color, alpha: 0.4 });
}

function spawnScorePopup(x, y, pts, isCritical) {
    particles.push({
        x, y, vx: 0, vy: -2,
        life: 40, maxLife: 40,
        radius: 0,
        color: isCritical ? '#ffea00' : '#fff',
        text: (isCritical ? 'CRIT! ' : '') + '+' + pts,
        isText: true
    });
}

function spawnExplosion(x, y) {
    for (let i = 0; i < 30; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * 6;
        particles.push({
            x, y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 30 + Math.random() * 20,
            maxLife: 50,
            radius: 3 + Math.random() * 5,
            color: Math.random() > 0.5 ? '#ff1744' : '#ff9100'
        });
    }
}

function startGame() {
    state = PLAYING;
    Sound.gameStart();
    fruits = [];
    fruitPieces = [];
    splatters = [];
    slashTrail = [];
    particles = [];
    score = 0;
    hp = 5;
    combo = 0;
    maxCombo = 0;
    totalSlashed = 0;
    criticals = 0;
    spawnTimer = 0;
    spawnInterval = 60;
    batchSize = 2;
    phase = 0;
    phaseTimer = 0;
    slashCombo = 0;
}

function gameOver() {
    state = GAMEOVER;
    Sound.death();
    maxCombo = Math.max(maxCombo, combo);
    ArcadeSystem.submitScore('fruit-slash', score);
}

function spawnFruitBatch() {
    const count = batchSize + Math.floor(Math.random() * 2);
    const hasBomb = Math.random() < 0.15 + phase * 0.03;
    const bombIndex = hasBomb ? Math.floor(Math.random() * count) : -1;

    for (let i = 0; i < count; i++) {
        const x = 50 + Math.random() * (W - 100);
        const launchVy = -12 - Math.random() * 5 - phase * 0.5;
        // Constrain horizontal velocity so fruits stay within canvas
        // Bias toward center: if fruit is on left side, push right and vice versa
        const centerBias = (W / 2 - x) * 0.01;
        const launchVx = centerBias + (Math.random() - 0.5) * 3;

        if (i === bombIndex) {
            fruits.push({
                x, y: H + 30,
                vx: launchVx, vy: launchVy,
                radius: BOMB.radius,
                color: BOMB.color,
                innerColor: BOMB.innerColor,
                pts: 0,
                isBomb: true,
                slashed: false,
                rotation: 0
            });
        } else {
            // Pick fruit type
            let type;
            const r = Math.random();
            if (r < 0.05) type = FRUIT_TYPES[3]; // golden (rare)
            else if (r < 0.30) type = FRUIT_TYPES[2]; // watermelon
            else if (r < 0.60) type = FRUIT_TYPES[1]; // orange
            else type = FRUIT_TYPES[0]; // apple

            fruits.push({
                x, y: H + 30,
                vx: launchVx, vy: launchVy,
                radius: type.radius,
                color: type.color,
                innerColor: type.innerColor,
                pts: type.pts,
                isBomb: false,
                slashed: false,
                rotation: 0
            });
        }
    }
}

function update() {
    if (state !== PLAYING) return;

    // Phase progression
    phaseTimer++;
    if (phaseTimer >= 600) { // every ~10 seconds
        phaseTimer = 0;
        phase++;
        batchSize = Math.min(6, 2 + Math.floor(phase / 2));
        spawnInterval = Math.max(30, 60 - phase * 3);
    }

    // Spawn fruits
    spawnTimer++;
    if (spawnTimer >= spawnInterval) {
        spawnTimer = 0;
        spawnFruitBatch();
    }

    // Update fruits
    const GRAVITY = 0.25;
    for (let i = fruits.length - 1; i >= 0; i--) {
        const f = fruits[i];
        f.x += f.vx;
        f.y += f.vy;
        f.vy += GRAVITY;
        f.rotation += 0.03;

        // Clamp fruit x position to stay within canvas bounds
        if (f.x < 20) { f.x = 20; f.vx = Math.abs(f.vx) * 0.5; }
        if (f.x > W - 20) { f.x = W - 20; f.vx = -Math.abs(f.vx) * 0.5; }

        // Missed fruit (fell off screen without being slashed)
        if (f.y > H + 60 && !f.slashed) {
            if (!f.isBomb) {
                hp--;
                Sound.playerHit();
                if (hp <= 0) {
                    gameOver();
                    return;
                }
                combo = 0;
            }
            fruits.splice(i, 1);
        } else if (f.y > H + 60) {
            fruits.splice(i, 1);
        }
    }

    // Update fruit pieces
    for (let i = fruitPieces.length - 1; i >= 0; i--) {
        const fp = fruitPieces[i];
        fp.x += fp.vx;
        fp.y += fp.vy;
        fp.vy += 0.3;
        fp.rotation += fp.rotSpeed;
        fp.life--;
        if (fp.life <= 0 || fp.y > H + 40) fruitPieces.splice(i, 1);
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (!p.isText) p.vy += 0.1;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }

    // Update slash trail
    for (let i = slashTrail.length - 1; i >= 0; i--) {
        slashTrail[i].life--;
        if (slashTrail[i].life <= 0) slashTrail.splice(i, 1);
    }

    // Fade splatters
    for (let i = splatters.length - 1; i >= 0; i--) {
        splatters[i].alpha -= 0.002;
        if (splatters[i].alpha <= 0) splatters.splice(i, 1);
    }
}

function draw() {
    // Background
    ctx.fillStyle = '#0a0a14';
    ctx.fillRect(0, 0, W, H);

    if (state === GUIDE) {
        GameGuide.drawGuide(ctx, canvas, 'fruit-slash');
        return;
    }

    if (state === MENU) {
        GameUI.drawMenu(ctx, W, H, {
            title: 'FRUIT SLASH',
            subtitle: 'Slice the fruit, avoid bombs!',
            color: '#ff1744',
            icon: '🍉',
            controlLines: ['Swipe / Drag = Slash fruit', 'Avoid bombs!', 'Missing fruit = HP loss']
        });
        return;
    }

    // Draw splatters (background juice)
    for (const s of splatters) {
        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Draw slash trail
    if (slashTrail.length > 1) {
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < slashTrail.length; i++) {
            const prev = slashTrail[i - 1];
            const curr = slashTrail[i];
            const alpha = curr.life / curr.maxLife;
            ctx.globalAlpha = alpha * 0.8;
            ctx.strokeStyle = '#fff';
            ctx.shadowColor = '#00e5ff';
            ctx.shadowBlur = 15;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(curr.x, curr.y);
            ctx.stroke();
        }
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    }

    // Draw fruits
    for (const f of fruits) {
        if (f.slashed) continue;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rotation);

        if (f.isBomb) {
            // Bomb
            ctx.fillStyle = '#333';
            ctx.shadowColor = '#ff1744';
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
            // Fuse
            ctx.strokeStyle = '#ff9100';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -f.radius);
            ctx.quadraticCurveTo(8, -f.radius - 10, 4, -f.radius - 15);
            ctx.stroke();
            // Spark
            ctx.fillStyle = '#ffea00';
            ctx.beginPath();
            ctx.arc(4, -f.radius - 15, 3 + Math.sin(performance.now() * 0.01) * 2, 0, Math.PI * 2);
            ctx.fill();
            // Skull
            ctx.fillStyle = '#ff1744';
            ctx.font = 'bold 16px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('X', 0, 5);
        } else {
            // Fruit
            ctx.fillStyle = f.color;
            ctx.shadowColor = f.color;
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;

            // Inner color
            ctx.fillStyle = f.innerColor;
            ctx.globalAlpha = 0.4;
            ctx.beginPath();
            ctx.arc(2, -2, f.radius * 0.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;

            // Highlight
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.beginPath();
            ctx.arc(-f.radius * 0.3, -f.radius * 0.3, f.radius * 0.3, 0, Math.PI * 2);
            ctx.fill();

            // Golden glow
            if (f.pts === 50) {
                ctx.strokeStyle = '#ffea00';
                ctx.lineWidth = 2;
                ctx.globalAlpha = 0.5 + Math.sin(performance.now() * 0.005) * 0.3;
                ctx.beginPath();
                ctx.arc(0, 0, f.radius + 5, 0, Math.PI * 2);
                ctx.stroke();
                ctx.globalAlpha = 1;
            }
        }
        ctx.restore();
    }

    // Draw fruit pieces
    for (const fp of fruitPieces) {
        const alpha = fp.life / 60;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(fp.x, fp.y);
        ctx.rotate(fp.rotation);

        // Half circle
        ctx.fillStyle = fp.color;
        ctx.beginPath();
        ctx.arc(0, 0, fp.radius, fp.side > 0 ? -Math.PI / 2 : Math.PI / 2, fp.side > 0 ? Math.PI / 2 : Math.PI * 1.5);
        ctx.closePath();
        ctx.fill();

        // Flat cut face
        ctx.fillStyle = fp.innerColor;
        ctx.fillRect(fp.side > 0 ? -2 : -fp.radius * 0.3, -fp.radius, 4, fp.radius * 2);

        ctx.restore();
    }
    ctx.globalAlpha = 1;

    // Draw particles
    for (const p of particles) {
        const alpha = p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        if (p.isText) {
            ctx.fillStyle = p.color;
            ctx.font = 'bold 14px monospace';
            ctx.textAlign = 'center';
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 5;
            ctx.fillText(p.text, p.x, p.y);
            ctx.shadowBlur = 0;
        } else {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius * alpha, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.globalAlpha = 1;

    // HUD
    if (state === PLAYING) {
        GameUI.drawScoreHUD(ctx, W, score, {});
        GameUI.drawHPBar(ctx, W, hp, maxHp, {});
        GameUI.drawCombo(ctx, W, combo, {});

        // Phase indicator
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.font = '8px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`PHASE ${phase + 1}`, W - 10, H - 10);
    }

    if (state === GAMEOVER) {
        const g = GameUI.getGrade(score, GRADES);
        GameUI.drawGameOver(ctx, W, H, {
            score,
            stats: [
                `FRUITS SLASHED: ${totalSlashed}`,
                `MAX COMBO: ${maxCombo}`,
                `CRITICALS: ${criticals}`
            ],
            grade: g.grade,
            gradeColor: g.color,
            color: '#ff1744'
        });
    }

    GameUI.drawFlash(ctx, W, H);
    GameUI.drawRipples(ctx);
}

function gameLoop() {
    GameUI.tick();
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

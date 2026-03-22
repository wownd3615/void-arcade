// ═══════════════════════════════════════════════════════════════
// ARCHER HERO - Archery Target Shooting
// Drag back to aim, release to shoot!
// ═══════════════════════════════════════════════════════════════

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;

const STATE = { GUIDE: -1, MENU: 0, PLAYING: 1, GAMEOVER: 2 };
let gameState = STATE.GUIDE;

// ─── Config ───
const GRAVITY = 0.18;
const BOW_X = 60;
const BOW_Y = 500;
const MAX_DRAG = 120;
const ARROW_COUNT = 20;

// ─── Game State ───
let score, arrowsLeft, currentArrow, target, wind;
let particles, frameCount, combo, maxCombo, phase;
let dragging, dragStart, dragCurrent;
let arrowTrail;
let shotsFired;

// ─── Input ───
const touch = { active: false, x: 0, y: 0 };

function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    const t = e.touches ? e.touches[0] || e.changedTouches[0] : e;
    return {
        x: (t.clientX - rect.left) * (canvas.width / rect.width),
        y: (t.clientY - rect.top) * (canvas.height / rect.height)
    };
}

canvas.addEventListener('mousedown', handleDown);
canvas.addEventListener('mousemove', handleMove);
canvas.addEventListener('mouseup', handleUp);
canvas.addEventListener('touchstart', e => { e.preventDefault(); handleDown(e); }, { passive: false });
canvas.addEventListener('touchmove', e => { e.preventDefault(); handleMove(e); }, { passive: false });
canvas.addEventListener('touchend', e => { e.preventDefault(); handleUp(e); }, { passive: false });

window.addEventListener('keydown', e => {
    e.preventDefault();
    if (e.repeat) return;
    if ((e.code === 'Enter' || e.code === 'Space') && gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    if ((e.code === 'Enter' || e.code === 'Space') && gameState === STATE.MENU) { startGame(); return; }
    if (gameState === STATE.GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
        if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
});

function handleDown(e) {
    const pos = getCanvasPos(e);
    if (gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    if (gameState === STATE.MENU) { startGame(); return; }
    if (gameState === STATE.GAMEOVER) {
        const btn = GameUI.checkGameOverClick(pos.x, pos.y);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (gameState === STATE.PLAYING && !currentArrow && arrowsLeft > 0) {
        dragging = true;
        dragStart = { x: BOW_X, y: BOW_Y };
        dragCurrent = { x: pos.x, y: pos.y };
    }
}

function handleMove(e) {
    if (!dragging) return;
    const pos = getCanvasPos(e);
    dragCurrent = { x: pos.x, y: pos.y };
}

function handleUp(e) {
    if (!dragging) return;
    dragging = false;
    shootArrow();
}

// ─── Target ───
function createTarget() {
    const p = getPhase();
    let tx, ty, size, moving, speed;

    // Base position
    tx = 200 + Math.random() * 160;
    ty = 100 + Math.random() * 250;
    size = p.targetSize;
    moving = p.moving;
    speed = p.moveSpeed;

    return {
        x: tx, y: ty, size,
        moving, speed,
        moveBase: ty,
        moveRange: 40 + Math.random() * 30,
        moveTimer: 0,
        rings: [
            { radius: size, points: 50, color: '#ffffff33' },
            { radius: size * 0.7, points: 100, color: '#00e5ff44' },
            { radius: size * 0.45, points: 200, color: '#76ff0355' },
            { radius: size * 0.2, points: 300, color: '#ff174466' }
        ],
        hit: false
    };
}

function getPhase() {
    const s = shotsFired || 0;
    if (s < 5) return { targetSize: 45, moving: false, moveSpeed: 0, windStr: 0 };
    if (s < 10) return { targetSize: 40, moving: true, moveSpeed: 0.02, windStr: 0 };
    if (s < 15) return { targetSize: 30, moving: false, moveSpeed: 0, windStr: 0.04 };
    return { targetSize: 25, moving: true, moveSpeed: 0.03 + (s - 15) * 0.002, windStr: 0.03 + (s - 15) * 0.003 };
}

function generateWind() {
    const p = getPhase();
    wind = (Math.random() - 0.5) * 2 * p.windStr;
}

// ─── Arrow ───
function shootArrow() {
    if (arrowsLeft <= 0) return;

    const dx = dragStart.x - dragCurrent.x;
    const dy = dragStart.y - dragCurrent.y;
    const dist = Math.min(Math.sqrt(dx * dx + dy * dy), MAX_DRAG);

    if (dist < 15) return; // Too short

    const angle = Math.atan2(dy, dx);
    const power = dist / MAX_DRAG;
    const speed = 6 + power * 10;

    currentArrow = {
        x: BOW_X, y: BOW_Y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        angle: angle,
        active: true,
        trail: []
    };

    arrowsLeft--;
    shotsFired++;
    Sound.step();
}

function updateArrow() {
    if (!currentArrow || !currentArrow.active) return;

    const a = currentArrow;
    a.trail.push({ x: a.x, y: a.y, life: 15 });
    if (a.trail.length > 20) a.trail.shift();

    a.vy += GRAVITY;
    a.vx += wind;
    a.x += a.vx;
    a.y += a.vy;
    a.angle = Math.atan2(a.vy, a.vx);

    // Update trail
    for (let i = a.trail.length - 1; i >= 0; i--) {
        a.trail[i].life--;
        if (a.trail[i].life <= 0) a.trail.splice(i, 1);
    }

    // Check target hit
    if (target && !target.hit) {
        const dx = a.x - target.x;
        const dy = a.y - target.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < target.size) {
            // Determine ring hit
            let points = 50;
            let ringName = 'OUTER';
            if (dist < target.size * 0.2) { points = 300; ringName = 'BULLSEYE'; }
            else if (dist < target.size * 0.45) { points = 200; ringName = 'INNER'; }
            else if (dist < target.size * 0.7) { points = 100; ringName = 'MIDDLE'; }

            // Combo bonus for bullseye
            if (ringName === 'BULLSEYE') {
                combo++;
                if (combo > maxCombo) maxCombo = combo;
                points += combo * 50;
            } else {
                combo = 0;
            }

            score += points;
            target.hit = true;
            a.active = false;
            Sound.stepBonus();

            // Particles
            const col = ringName === 'BULLSEYE' ? '#ff1744' : ringName === 'INNER' ? '#76ff03' : '#00e5ff';
            spawnParticles(a.x, a.y, col, 15, 4);

            // Show points
            particles.push({
                x: target.x, y: target.y - target.size - 10,
                vx: 0, vy: -1, life: 40, maxLife: 40,
                color: col, size: 0, text: '+' + points + ' ' + ringName
            });

            // Next target after delay
            setTimeout(() => {
                target = createTarget();
                generateWind();
            }, 500);

            return;
        }
    }

    // Off screen
    if (a.x < -50 || a.x > canvas.width + 50 || a.y > canvas.height + 50 || a.y < -100) {
        a.active = false;
        combo = 0;
        // Miss
        setTimeout(() => {
            if (arrowsLeft <= 0 && gameState === STATE.PLAYING) {
                gameOver();
            } else {
                target = createTarget();
                generateWind();
            }
        }, 300);
    }
}

function finalizeArrow() {
    if (currentArrow && !currentArrow.active) {
        currentArrow = null;
        if (arrowsLeft <= 0 && gameState === STATE.PLAYING) {
            setTimeout(() => gameOver(), 500);
        }
    }
}

// ─── Particles ───
function spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = Math.random() * speed + 1;
        particles.push({
            x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            life: 25, maxLife: 25, color, size: Math.random() * 3 + 1
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy;
        if (!p.text) p.vy += 0.1;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = p.life / p.maxLife;
        if (p.text) {
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 8;
            ctx.font = 'bold 14px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(p.text, p.x, p.y);
        } else {
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 4;
            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        }
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
}

// ─── Draw ───
function drawTarget() {
    if (!target || target.hit) return;

    const t = target;

    // Update movement
    if (t.moving) {
        t.moveTimer += t.speed;
        t.y = t.moveBase + Math.sin(t.moveTimer) * t.moveRange;
    }

    // Draw rings
    for (let i = 0; i < t.rings.length; i++) {
        const ring = t.rings[i];
        ctx.beginPath();
        ctx.arc(t.x, t.y, ring.radius, 0, Math.PI * 2);
        ctx.fillStyle = ring.color;
        ctx.fill();
        ctx.strokeStyle = i === t.rings.length - 1 ? '#ff1744' : '#ffffff44';
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    // Bullseye dot
    ctx.beginPath();
    ctx.arc(t.x, t.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ff1744';
    ctx.shadowColor = '#ff1744';
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Crosshair lines
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(t.x - t.size, t.y); ctx.lineTo(t.x + t.size, t.y);
    ctx.moveTo(t.x, t.y - t.size); ctx.lineTo(t.x, t.y + t.size);
    ctx.stroke();
}

function drawBow() {
    // Bow body
    ctx.save();
    ctx.translate(BOW_X, BOW_Y);

    ctx.strokeStyle = '#8B4513';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 25, -Math.PI * 0.6, Math.PI * 0.6);
    ctx.stroke();

    // Bowstring
    if (dragging) {
        const dx = dragCurrent.x - BOW_X;
        const dy = dragCurrent.y - BOW_Y;
        const dist = Math.min(Math.sqrt(dx * dx + dy * dy), MAX_DRAG);
        const angle = Math.atan2(dy, dx);
        const pullX = -Math.cos(angle) * Math.min(dist, 40);
        const pullY = -Math.sin(angle) * Math.min(dist, 40);

        ctx.strokeStyle = '#aaa';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(pullX, pullY);
        ctx.lineTo(0, 22);
        ctx.stroke();

        // Arrow preview on string
        const aimAngle = Math.atan2(dragStart.y - dragCurrent.y, dragStart.x - dragCurrent.x);
        ctx.save();
        ctx.translate(pullX, pullY);
        ctx.rotate(aimAngle);
        ctx.fillStyle = '#ffea00';
        ctx.fillRect(-2, -1.5, 30, 3);
        // Arrowhead
        ctx.beginPath();
        ctx.moveTo(30, -5); ctx.lineTo(38, 0); ctx.lineTo(30, 5);
        ctx.fillStyle = '#ccc';
        ctx.fill();
        ctx.restore();

        // Power indicator
        const power = dist / MAX_DRAG;
        ctx.fillStyle = power > 0.7 ? '#ff1744' : power > 0.4 ? '#ffea00' : '#76ff03';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(Math.floor(power * 100) + '%', 0, 45);

        // Trajectory preview dots
        ctx.restore();
        const speed = 6 + power * 10;
        const pvx = Math.cos(aimAngle) * speed;
        const pvy = Math.sin(aimAngle) * speed;
        let px = BOW_X, py = BOW_Y, tvx = pvx, tvy = pvy;
        ctx.fillStyle = '#ffffff33';
        for (let i = 0; i < 20; i++) {
            tvy += GRAVITY;
            tvx += wind;
            px += tvx; py += tvy;
            if (py > canvas.height || px > canvas.width + 50) break;
            ctx.beginPath();
            ctx.arc(px, py, 1.5, 0, Math.PI * 2);
            ctx.fill();
        }
        return;
    } else {
        // Rest string
        ctx.strokeStyle = '#aaa';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(0, 22);
        ctx.stroke();
    }

    ctx.restore();
}

function drawArrow() {
    if (!currentArrow || !currentArrow.active) return;
    const a = currentArrow;

    // Trail
    for (let i = 0; i < a.trail.length; i++) {
        const t = a.trail[i];
        ctx.globalAlpha = t.life / 15 * 0.5;
        ctx.fillStyle = '#ffea00';
        ctx.beginPath();
        ctx.arc(t.x, t.y, 2, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Arrow body
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.angle);

    // Shaft
    ctx.fillStyle = '#ffea00';
    ctx.shadowColor = '#ffea00';
    ctx.shadowBlur = 6;
    ctx.fillRect(-15, -1.5, 30, 3);

    // Head
    ctx.beginPath();
    ctx.moveTo(15, -4); ctx.lineTo(22, 0); ctx.lineTo(15, 4);
    ctx.fillStyle = '#fff';
    ctx.fill();

    // Fletching
    ctx.fillStyle = '#ff174488';
    ctx.beginPath();
    ctx.moveTo(-15, -4); ctx.lineTo(-10, 0); ctx.lineTo(-15, 4);
    ctx.fill();

    ctx.restore();
    ctx.shadowBlur = 0;
}

function drawWind() {
    if (Math.abs(wind) < 0.001) return;
    const wx = canvas.width / 2;
    const wy = 25;
    const strength = wind * 500;

    ctx.fillStyle = '#888';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('WIND', wx, wy - 8);

    // Wind bar
    ctx.fillStyle = '#222';
    ctx.fillRect(wx - 50, wy, 100, 6);

    const barColor = Math.abs(strength) > 30 ? '#ff1744' : '#76ff03';
    ctx.fillStyle = barColor;
    ctx.shadowColor = barColor;
    ctx.shadowBlur = 4;
    if (strength > 0) {
        ctx.fillRect(wx, wy, Math.min(strength, 50), 6);
    } else {
        ctx.fillRect(wx + Math.max(strength, -50), wy, Math.min(-strength, 50), 6);
    }
    ctx.shadowBlur = 0;

    // Arrow indicator
    ctx.fillStyle = '#fff';
    ctx.font = '10px monospace';
    ctx.fillText(wind > 0 ? '>>>' : '<<<', wx + strength, wy + 18);
}

function drawHUD() {
    // Score
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(score.toString(), 15, 60);
    ctx.fillStyle = '#666';
    ctx.font = '9px monospace';
    ctx.fillText('SCORE', 15, 45);

    // Arrows left
    ctx.fillStyle = '#ffea00';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(arrowsLeft.toString(), canvas.width - 15, 60);
    ctx.fillStyle = '#666';
    ctx.font = '9px monospace';
    ctx.fillText('ARROWS', canvas.width - 15, 45);

    // Combo
    if (combo >= 2) {
        const pulse = 1 + Math.sin(frameCount * 0.15) * 0.05;
        ctx.save();
        ctx.translate(canvas.width / 2, 80);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = combo >= 5 ? '#ff1744' : '#ffea00';
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 8;
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(combo + 'x BULLSEYE!', 0, 0);
        ctx.restore();
        ctx.shadowBlur = 0;
    }

    // Ground line
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height - 50);
    ctx.lineTo(canvas.width, canvas.height - 50);
    ctx.stroke();
}

function drawMenu() {
    GameUI.drawMenu(ctx, canvas.width, canvas.height, {
        title: 'ARCHER HERO',
        subtitle: 'TARGET SHOOTING',
        color: '#ffea00',
        icon: '\u{1F3F9}',
        controlLines: ['Drag back to aim', 'Release to shoot', 'Hit the bullseye!']
    });
}

function drawGameOverScreen() {
    const thresholds = GameUI.STANDARD_GRADES(10000, 7000, 4500, 2500, 1000);
    const { grade, color: gc } = GameUI.getGrade(score, thresholds);
    GameUI.drawGameOver(ctx, canvas.width, canvas.height, {
        score: score,
        stats: ['COMBO: ' + maxCombo + 'x BULLSEYE', 'SHOTS: ' + shotsFired],
        grade: grade,
        gradeColor: gc,
        color: '#ffea00'
    });
}

// ─── Game Flow ───
function startGame() {
    score = 0;
    arrowsLeft = ARROW_COUNT;
    currentArrow = null;
    combo = 0;
    maxCombo = 0;
    shotsFired = 0;
    particles = [];
    dragging = false;
    frameCount = 0;
    wind = 0;
    target = createTarget();
    generateWind();
    gameState = STATE.PLAYING;
    Sound.gameStart();
}

function gameOver() {
    if (gameState === STATE.GAMEOVER) return;
    gameState = STATE.GAMEOVER;
    Sound.death();
    ArcadeSystem.submitScore('archer-hero', score);
}

// ─── Main Loop ───
function gameLoop() {
    GameUI.tick();
    frameCount++;

    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    switch (gameState) {
        case STATE.GUIDE:
            GameGuide.drawGuide(ctx, canvas, 'archer-hero');
            break;
        case STATE.MENU:
            drawMenu();
            break;
        case STATE.PLAYING:
            updateArrow();
            finalizeArrow();
            updateParticles();

            drawTarget();
            drawBow();
            drawArrow();
            drawWind();
            drawHUD();
            drawParticles();
            break;
        case STATE.GAMEOVER:
            updateParticles();
            drawTarget();
            drawParticles();
            drawGameOverScreen();
            break;
    }

    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

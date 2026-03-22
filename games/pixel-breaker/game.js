// PIXEL BREAKER - Classic Breakout with neon style
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;

// Game states
const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Paddle
const PADDLE_BASE_W = 85;
let paddle = { x: 200, y: 610, w: PADDLE_BASE_W, h: 12, speed: 7 };

// Ball
const BALL_BASE_SPEED = 3.5;
let balls = [];
let ballLaunched = false;

// Bricks
const BRICK_W = 48;
const BRICK_H = 18;
const BRICK_PAD = 4;
const BRICK_OFFSET_X = 12;
const BRICK_OFFSET_Y = 50;
const BRICK_COLS = 7;
let bricks = [];

// Brick types
const NORMAL = 0, HARD = 1, METAL = 2, EXPLOSIVE = 3, GOLD = 4;
const BRICK_COLORS = {
    [NORMAL]:    { fill: '#00e5ff', glow: '#00e5ff', hp: 1, pts: 10 },
    [HARD]:      { fill: '#ff6f00', glow: '#ff9100', hp: 2, pts: 30 },
    [METAL]:     { fill: '#b0bec5', glow: '#cfd8dc', hp: 3, pts: 50 },
    [EXPLOSIVE]: { fill: '#ff1744', glow: '#ff5252', hp: 1, pts: 20 },
    [GOLD]:      { fill: '#ffd600', glow: '#ffff00', hp: 1, pts: 100 },
};

// Powerups
const PW_WIDE = 0, PW_NARROW = 1, PW_MULTI = 2, PW_FIRE = 3, PW_SLOW = 4, PW_FAST = 5, PW_LIFE = 6;
const PW_COLORS = ['#00e676','#ff1744','#e040fb','#ff9100','#29b6f6','#ff1744','#f50057'];
const PW_LABELS = ['W','N','M','F','S','F','+'];
let powerups = [];
let fireMode = false;
let fireTimer = 0;

// Game vars
let score = 0, lives = 3, stage = 1, combo = 0, maxCombo = 0;
let particles = [];
let keys = {};
let touchX = null;
let lastTime = 0;

// Input
document.addEventListener('keydown', e => {
    keys[e.key] = true;
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); }
    if (state === GAMEOVER) {
        e.preventDefault();
        if (e.key === 'Enter' || e.key === ' ') { startGame(); return; }
        if (e.key === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (state === PLAYING && !ballLaunched && (e.key === ' ')) { e.preventDefault(); launchBall(); }
});
document.addEventListener('keyup', e => { keys[e.key] = false; });

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    touchX = (t.clientX - rect.left) * sx;
    if (state === GUIDE) { state = MENU; return; }
    else if (state === MENU) startGame();
    else if (state === GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const sx = canvas.width / rect.width;
        const sy = canvas.height / rect.height;
        const cx = (t.clientX - rect.left) * sx;
        const cy = (t.clientY - rect.top) * sy;
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
    }
    else if (state === PLAYING && !ballLaunched) launchBall();
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    touchX = (t.clientX - rect.left) * sx;
}, { passive: false });

canvas.addEventListener('touchend', e => { e.preventDefault(); touchX = null; }, { passive: false });

// Mouse support
canvas.addEventListener('mousemove', e => {
    if (state === PLAYING) {
        const rect = canvas.getBoundingClientRect();
        const sx = canvas.width / rect.width;
        paddle.x = (e.clientX - rect.left) * sx;
        paddle.x = Math.max(paddle.w / 2, Math.min(canvas.width - paddle.w / 2, paddle.x));
    }
});

function startGame() {
    state = PLAYING;
    score = 0; lives = 3; stage = 1; combo = 0; maxCombo = 0;
    fireMode = false; fireTimer = 0;
    paddle.w = PADDLE_BASE_W;
    generateStage();
    Sound.gameStart();
}

function createBall(x, y, dx, dy) {
    // Slower ball for early stages, ramps up from stage 3
    const speed = stage <= 2 ? BALL_BASE_SPEED * 0.85 : BALL_BASE_SPEED + (stage - 3) * 0.25;
    return { x, y, dx: dx || 0, dy: dy || -speed, r: 6, speed };
}

function launchBall() {
    if (balls.length === 0) return;
    ballLaunched = true;
    const b = balls[0];
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.6;
    b.dx = Math.cos(angle) * b.speed;
    b.dy = Math.sin(angle) * b.speed;
}

function generateStage() {
    bricks = [];
    ballLaunched = false;
    powerups = [];
    fireMode = false; fireTimer = 0;
    paddle.w = PADDLE_BASE_W;
    paddle.x = canvas.width / 2;

    const rows = Math.min(4 + Math.floor(stage * 0.7), 10);

    // Difficulty: adjust paddle width and ball speed by stage
    if (stage <= 2) {
        paddle.w = PADDLE_BASE_W + 20; // wider paddle for early stages
    } else {
        paddle.w = PADDLE_BASE_W;
    }

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < BRICK_COLS; c++) {
            let type = NORMAL;
            const rand = Math.random();
            // Gradual difficulty: stage 1-2 Normal only, 3+ Hard, 5+ Explosive, 7+ Metal
            if (stage <= 2) {
                type = NORMAL;
            } else if (stage <= 4) {
                // Stage 3-4: introduce Hard bricks
                if (rand < 0.05 + stage * 0.01) type = GOLD;
                else if (rand < 0.25) type = HARD;
            } else if (stage <= 6) {
                // Stage 5-6: introduce Explosive
                if (rand < 0.05 + stage * 0.01) type = GOLD;
                else if (rand < 0.12) type = EXPLOSIVE;
                else if (rand < 0.30) type = HARD;
            } else if (stage <= 9) {
                // Stage 7-9: introduce Metal
                if (rand < 0.05 + stage * 0.01) type = GOLD;
                else if (rand < 0.10) type = EXPLOSIVE;
                else if (rand < 0.20) type = METAL;
                else if (rand < 0.35) type = HARD;
            } else {
                // Stage 10+: all types mixed, higher chance
                if (rand < 0.06 + stage * 0.01) type = GOLD;
                else if (rand < 0.15) type = EXPLOSIVE;
                else if (rand < 0.28) type = METAL;
                else if (rand < 0.45) type = HARD;
            }

            // some empty spaces for variety
            if (Math.random() < 0.08 && stage > 2) continue;

            const info = BRICK_COLORS[type];
            bricks.push({
                x: BRICK_OFFSET_X + c * (BRICK_W + BRICK_PAD),
                y: BRICK_OFFSET_Y + r * (BRICK_H + BRICK_PAD),
                w: BRICK_W, h: BRICK_H,
                type, hp: info.hp, maxHp: info.hp,
                fill: info.fill, glow: info.glow, pts: info.pts
            });
        }
    }

    balls = [createBall(paddle.x, paddle.y - 14)];
}

function spawnPowerup(x, y, forced) {
    if (!forced && Math.random() > 0.15) return;
    let type;
    const r = Math.random();
    if (r < 0.20) type = PW_WIDE;
    else if (r < 0.32) type = PW_NARROW;
    else if (r < 0.50) type = PW_MULTI;
    else if (r < 0.65) type = PW_FIRE;
    else if (r < 0.78) type = PW_SLOW;
    else if (r < 0.88) type = PW_FAST;
    else type = PW_LIFE;
    powerups.push({ x, y, type, dy: 2, w: 22, h: 12 });
}

function applyPowerup(type) {
    switch (type) {
        case PW_WIDE:
            paddle.w = Math.min(PADDLE_BASE_W * 1.5, 130);
            break;
        case PW_NARROW:
            paddle.w = Math.max(PADDLE_BASE_W * 0.7, 40);
            break;
        case PW_MULTI:
            const origBalls = balls.slice();
            origBalls.forEach(b => {
                if (balls.length < 12) {
                    const angle1 = Math.atan2(b.dy, b.dx) + 0.4;
                    const angle2 = Math.atan2(b.dy, b.dx) - 0.4;
                    const nb1 = createBall(b.x, b.y);
                    nb1.dx = Math.cos(angle1) * b.speed; nb1.dy = Math.sin(angle1) * b.speed;
                    const nb2 = createBall(b.x, b.y);
                    nb2.dx = Math.cos(angle2) * b.speed; nb2.dy = Math.sin(angle2) * b.speed;
                    balls.push(nb1, nb2);
                }
            });
            break;
        case PW_FIRE:
            fireMode = true;
            fireTimer = 600; // ~10 seconds at 60fps
            break;
        case PW_SLOW:
            balls.forEach(b => {
                b.speed *= 0.7;
                const mag = Math.sqrt(b.dx * b.dx + b.dy * b.dy);
                if (mag > 0) { b.dx = (b.dx / mag) * b.speed; b.dy = (b.dy / mag) * b.speed; }
            });
            break;
        case PW_FAST:
            balls.forEach(b => {
                b.speed *= 1.5;
                const mag = Math.sqrt(b.dx * b.dx + b.dy * b.dy);
                if (mag > 0) { b.dx = (b.dx / mag) * b.speed; b.dy = (b.dy / mag) * b.speed; }
            });
            break;
        case PW_LIFE:
            lives = Math.min(lives + 1, 5);
            break;
    }
}

function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 3;
        particles.push({
            x, y,
            dx: Math.cos(angle) * speed,
            dy: Math.sin(angle) * speed,
            life: 30 + Math.random() * 20,
            maxLife: 50,
            color,
            size: 2 + Math.random() * 3
        });
    }
}

function explodeBrick(brick) {
    // find neighbors
    bricks.forEach(b => {
        if (b === brick || b.hp <= 0) return;
        const cx1 = brick.x + brick.w / 2, cy1 = brick.y + brick.h / 2;
        const cx2 = b.x + b.w / 2, cy2 = b.y + b.h / 2;
        if (Math.abs(cx1 - cx2) < BRICK_W + BRICK_PAD + 5 && Math.abs(cy1 - cy2) < BRICK_H + BRICK_PAD + 5) {
            b.hp = 0;
            const stageMult = 1 + 0.15 * stage;
            const comboMult = 1 + combo * 0.25;
            score += Math.floor(b.pts * stageMult * comboMult);
            combo++;
            spawnParticles(b.x + b.w / 2, b.y + b.h / 2, b.fill, 8);
            spawnPowerup(b.x + b.w / 2, b.y + b.h / 2, b.type === GOLD);
        }
    });
    spawnParticles(brick.x + brick.w / 2, brick.y + brick.h / 2, '#ff1744', 15);
}

function update() {
    if (state !== PLAYING) return;

    // Paddle movement
    if (keys['ArrowLeft'] || keys['a'] || keys['A']) paddle.x -= paddle.speed;
    if (keys['ArrowRight'] || keys['d'] || keys['D']) paddle.x += paddle.speed;
    if (touchX !== null) {
        const diff = touchX - paddle.x;
        if (Math.abs(diff) > 2) paddle.x += diff * 0.3;
    }
    paddle.x = Math.max(paddle.w / 2, Math.min(canvas.width - paddle.w / 2, paddle.x));

    // Fire timer
    if (fireMode) {
        fireTimer--;
        if (fireTimer <= 0) fireMode = false;
    }

    // Ball not launched - stick to paddle
    if (!ballLaunched) {
        if (balls.length > 0) {
            balls[0].x = paddle.x;
            balls[0].y = paddle.y - 14;
        }
        return;
    }

    // Update balls
    for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        b.x += b.dx;
        b.y += b.dy;

        // Wall collisions
        if (b.x - b.r <= 0) { b.x = b.r; b.dx = Math.abs(b.dx); }
        if (b.x + b.r >= canvas.width) { b.x = canvas.width - b.r; b.dx = -Math.abs(b.dx); }
        if (b.y - b.r <= 0) { b.y = b.r; b.dy = Math.abs(b.dy); }

        // Bottom - lose ball
        if (b.y > canvas.height + 20) {
            balls.splice(i, 1);
            continue;
        }

        // Paddle collision
        const px1 = paddle.x - paddle.w / 2, px2 = paddle.x + paddle.w / 2;
        if (b.dy > 0 && b.y + b.r >= paddle.y && b.y + b.r <= paddle.y + paddle.h + 4 &&
            b.x >= px1 - b.r && b.x <= px2 + b.r) {
            const hitPos = (b.x - paddle.x) / (paddle.w / 2); // -1 to 1
            const angle = hitPos * (Math.PI / 3) - Math.PI / 2; // -150 to -30 degrees
            b.dx = Math.cos(angle) * b.speed;
            b.dy = Math.sin(angle) * b.speed;
            b.y = paddle.y - b.r;
            combo = 0; // reset combo on paddle hit
            Sound.click();
            spawnParticles(b.x, b.y, '#00e5ff', 3);
        }

        // Brick collision
        for (let j = bricks.length - 1; j >= 0; j--) {
            const br = bricks[j];
            if (br.hp <= 0) continue;

            if (b.x + b.r > br.x && b.x - b.r < br.x + br.w &&
                b.y + b.r > br.y && b.y - b.r < br.y + br.h) {

                br.hp--;
                if (br.hp <= 0) {
                    const stageMult = 1 + 0.15 * stage;
                    combo++;
                    const comboMult = 1 + combo * 0.25;
                    score += Math.floor(br.pts * stageMult * comboMult);
                    if (combo > maxCombo) maxCombo = combo;
                    Sound.explode();
                    spawnParticles(br.x + br.w / 2, br.y + br.h / 2, br.fill, 10);
                    if (br.type === EXPLOSIVE) explodeBrick(br);
                    spawnPowerup(br.x + br.w / 2, br.y + br.h / 2, br.type === GOLD);
                } else {
                    Sound.hit();
                    spawnParticles(b.x, b.y, br.fill, 4);
                }

                if (!fireMode) {
                    // Determine collision side
                    const overlapL = (b.x + b.r) - br.x;
                    const overlapR = (br.x + br.w) - (b.x - b.r);
                    const overlapT = (b.y + b.r) - br.y;
                    const overlapB = (br.y + br.h) - (b.y - b.r);
                    const minOverlap = Math.min(overlapL, overlapR, overlapT, overlapB);
                    if (minOverlap === overlapL || minOverlap === overlapR) b.dx = -b.dx;
                    else b.dy = -b.dy;
                }
                break; // one brick per frame per ball
            }
        }
    }

    // Remove dead bricks
    bricks = bricks.filter(b => b.hp > 0);

    // All balls lost
    if (balls.length === 0) {
        lives--;
        combo = 0;
        Sound.playerHit();
        if (lives <= 0) {
            Sound.death();
            state = GAMEOVER;
            if (typeof ArcadeSystem !== 'undefined') ArcadeSystem.submitScore('pixel-breaker', score);
            return;
        }
        ballLaunched = false;
        paddle.w = PADDLE_BASE_W;
        fireMode = false;
        balls = [createBall(paddle.x, paddle.y - 14)];
    }

    // Stage clear
    if (bricks.length === 0) {
        Sound.levelUp();
        const bonus = stage * 500 + lives * 200;
        score += bonus;
        stage++;
        generateStage();
    }

    // Update powerups
    for (let i = powerups.length - 1; i >= 0; i--) {
        const p = powerups[i];
        p.y += p.dy;
        if (p.y > canvas.height + 20) { powerups.splice(i, 1); continue; }
        // Catch with paddle
        const px1 = paddle.x - paddle.w / 2, px2 = paddle.x + paddle.w / 2;
        if (p.y + p.h >= paddle.y && p.y <= paddle.y + paddle.h &&
            p.x + p.w / 2 >= px1 && p.x - p.w / 2 <= px2) {
            applyPowerup(p.type);
            Sound.pickup();
            spawnParticles(p.x, p.y, PW_COLORS[p.type], 8);
            powerups.splice(i, 1);
        }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.dx;
        p.y += p.dy;
        p.dy += 0.05;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawGlow(x, y, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha || 0.4;
    ctx.shadowColor = color;
    ctx.shadowBlur = r;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function draw() {
    // Background
    ctx.fillStyle = '#0a0a1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle grid
    ctx.strokeStyle = 'rgba(0,229,255,0.03)';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 40) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }

    if (state === GUIDE) {
        GameGuide.drawGuide(ctx, canvas, 'pixel-breaker');
        return;
    }
    if (state === MENU) {
        drawMenu();
        return;
    }
    if (state === GAMEOVER) {
        drawGameOver();
        return;
    }

    // HUD
    ctx.fillStyle = '#00e5ff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`SCORE: ${score}`, 10, 22);
    ctx.textAlign = 'center';
    ctx.fillText(`STAGE ${stage}`, canvas.width / 2, 22);
    ctx.textAlign = 'right';
    // Lives as hearts
    for (let i = 0; i < lives; i++) {
        ctx.fillStyle = '#f50057';
        ctx.fillText('♥', canvas.width - 10 - i * 20, 22);
    }

    // Combo display
    if (combo > 1) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffff00';
        ctx.font = 'bold 16px monospace';
        ctx.shadowColor = '#ffff00';
        ctx.shadowBlur = 10;
        ctx.fillText(`COMBO x${combo}`, canvas.width / 2, 42);
        ctx.shadowBlur = 0;
    }

    // Fire mode indicator
    if (fireMode) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ff9100';
        ctx.font = 'bold 12px monospace';
        ctx.shadowColor = '#ff9100';
        ctx.shadowBlur = 8;
        ctx.fillText(`FIRE! ${Math.ceil(fireTimer / 60)}s`, 10, 42);
        ctx.shadowBlur = 0;
    }

    // Draw bricks
    bricks.forEach(b => {
        if (b.hp <= 0) return;
        ctx.save();
        ctx.shadowColor = b.glow;
        ctx.shadowBlur = 8;
        ctx.fillStyle = b.fill;
        // darken if damaged
        if (b.hp < b.maxHp) {
            const ratio = b.hp / b.maxHp;
            ctx.globalAlpha = 0.5 + ratio * 0.5;
        }
        ctx.fillRect(b.x, b.y, b.w, b.h);
        // inner highlight
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h / 3);
        ctx.restore();

        // HP indicator for multi-hp bricks
        if (b.maxHp > 1) {
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(b.hp.toString(), b.x + b.w / 2, b.y + b.h / 2 + 3);
        }
        // Star for gold
        if (b.type === GOLD) {
            ctx.fillStyle = '#fff';
            ctx.font = '10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('★', b.x + b.w / 2, b.y + b.h / 2 + 4);
        }
    });

    // Draw powerups
    powerups.forEach(p => {
        ctx.save();
        ctx.shadowColor = PW_COLORS[p.type];
        ctx.shadowBlur = 10;
        ctx.fillStyle = PW_COLORS[p.type];
        ctx.fillRect(p.x - p.w / 2, p.y, p.w, p.h);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(PW_LABELS[p.type], p.x, p.y + 9);
        ctx.restore();
    });

    // Draw paddle
    ctx.save();
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 15;
    const grad = ctx.createLinearGradient(paddle.x - paddle.w / 2, paddle.y, paddle.x + paddle.w / 2, paddle.y);
    grad.addColorStop(0, '#0077ff');
    grad.addColorStop(0.5, '#00e5ff');
    grad.addColorStop(1, '#0077ff');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(paddle.x - paddle.w / 2, paddle.y, paddle.w, paddle.h, 6);
    ctx.fill();
    ctx.restore();

    // Draw balls
    balls.forEach(b => {
        ctx.save();
        ctx.shadowColor = fireMode ? '#ff9100' : '#fff';
        ctx.shadowBlur = 15;
        ctx.fillStyle = fireMode ? '#ff9100' : '#fff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        // inner glow
        ctx.fillStyle = fireMode ? '#ffff00' : '#00e5ff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });

    // Draw particles
    particles.forEach(p => {
        ctx.save();
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.restore();
    });

    // Launch hint
    if (!ballLaunched) {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.font = '12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SPACE / TAP to launch', canvas.width / 2, canvas.height - 20);
    }
}

function drawMenu() {
    GameUI.drawMenu(ctx, canvas.width, canvas.height, {
        title: 'PIXEL BREAKER',
        subtitle: 'BREAKOUT ARCADE',
        color: '#ff9100',
        icon: '\u{1F9F1}',
        controlLines: ['\u2190\u2192 / A,D = Move Paddle', 'SPACE = Launch Ball', 'Break all bricks!']
    });
}

function drawGameOver() {
    const thresholds = GameUI.STANDARD_GRADES(20000, 15000, 10000, 7000, 4000);
    const {grade, color: gc} = GameUI.getGrade(score, thresholds);
    GameUI.drawGameOver(ctx, canvas.width, canvas.height, {
        score: score,
        stats: ['STAGE ' + stage, 'LIVES LEFT: ' + lives, 'MAX COMBO: ' + maxCombo],
        grade: grade,
        gradeColor: gc,
        color: '#ff9100'
    });
}

function gameLoop(time) {
    GameUI.tick();
    const dt = time - lastTime;
    lastTime = time;
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

// FLAP NEON - Flappy Bird with neon glow
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;
const W = canvas.width, H = canvas.height;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Bird
let bird = { x: 80, y: H / 2, vy: 0, radius: 12 };
const GRAVITY = 0.45;
const FLAP_FORCE = -7.5;

// Pipes
let pipes = [];
let pipeTimer = 0;
let pipeInterval = 90; // frames
let pipeSpeed = 2.5;
let gapSize = 150;
const MIN_GAP = 80;
const PIPE_WIDTH = 50;

// Score & combo
let score = 0;
let combo = 0;
let maxCombo = 0;
let totalPipes = 0;
let goldenPassed = 0;

// Particles & effects
let particles = [];
let trailParticles = [];
let screenShake = 0;
let dayNightCycle = 0; // 0-1

// Grade thresholds
const GRADES = GameUI.STANDARD_GRADES(120, 80, 50, 30, 15);

// --- Input ---
document.addEventListener('keydown', e => {
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); return; }
    if (state === GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
        if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (state === PLAYING && (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W')) {
        e.preventDefault();
        flap();
    }
});

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (state === GUIDE) { state = MENU; return; }
    if (state === MENU) { startGame(); return; }
    if (state === GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const cx = (e.touches[0].clientX - rect.left) * (canvas.width / rect.width);
        const cy = (e.touches[0].clientY - rect.top) * (canvas.height / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (state === PLAYING) flap();
}, { passive: false });

canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

function flap() {
    bird.vy = FLAP_FORCE;
    Sound.shoot();
    // Flap particles
    for (let i = 0; i < 5; i++) {
        particles.push({
            x: bird.x, y: bird.y + 5,
            vx: -Math.random() * 2 - 1, vy: Math.random() * 2 - 1,
            life: 20 + Math.random() * 10,
            maxLife: 30, radius: 2 + Math.random() * 2,
            color: '#ffea00'
        });
    }
}

function startGame() {
    state = PLAYING;
    Sound.gameStart();
    bird = { x: 80, y: H / 2, vy: 0, radius: 12 };
    pipes = [];
    particles = [];
    trailParticles = [];
    score = 0;
    combo = 0;
    maxCombo = 0;
    totalPipes = 0;
    goldenPassed = 0;
    pipeTimer = 0;
    pipeSpeed = 2.5;
    gapSize = 150;
    screenShake = 0;
    dayNightCycle = 0;
}

function gameOver() {
    state = GAMEOVER;
    Sound.death();
    screenShake = 3;
    // Death particles
    for (let i = 0; i < 30; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + Math.random() * 4;
        particles.push({
            x: bird.x, y: bird.y,
            vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
            life: 30 + Math.random() * 20, maxLife: 50,
            radius: 2 + Math.random() * 4,
            color: Math.random() > 0.5 ? '#ff1744' : '#ffea00'
        });
    }
    maxCombo = Math.max(maxCombo, combo);
    combo = 0;
    ArcadeSystem.submitScore('flap-neon', score);
}

function spawnPipe() {
    const minTop = 60;
    const maxTop = H - gapSize - 60;
    const topH = minTop + Math.random() * (maxTop - minTop);
    const isGolden = Math.random() < 0.08;
    pipes.push({
        x: W + PIPE_WIDTH,
        topH: topH,
        gapSize: gapSize,
        scored: false,
        golden: isGolden,
        glow: 0
    });
}

function update(dt) {
    if (state !== PLAYING) return;

    dayNightCycle = (dayNightCycle + 0.0003 * dt) % 1;

    // Bird physics
    bird.vy += GRAVITY * dt;
    bird.y += bird.vy * dt;

    // Trail
    trailParticles.push({
        x: bird.x, y: bird.y,
        life: 15, maxLife: 15,
        radius: bird.radius * 0.7
    });
    if (trailParticles.length > 20) trailParticles.shift();

    // Pipe spawning
    pipeTimer += dt;
    if (pipeTimer >= pipeInterval) {
        pipeTimer = 0;
        spawnPipe();
    }

    // Difficulty scaling
    pipeSpeed = 2.5 + score * 0.03;
    if (pipeSpeed > 6) pipeSpeed = 6;
    gapSize = 150 - score * 0.7;
    if (gapSize < MIN_GAP) gapSize = MIN_GAP;
    pipeInterval = Math.max(50, 90 - score * 0.3);

    // Move pipes
    for (let i = pipes.length - 1; i >= 0; i--) {
        const p = pipes[i];
        p.x -= pipeSpeed * dt;
        p.glow = (p.glow + 0.05) % (Math.PI * 2);

        // Score
        if (!p.scored && p.x + PIPE_WIDTH < bird.x) {
            p.scored = true;
            const pts = p.golden ? 5 : 1;
            score += pts;
            combo++;
            totalPipes++;
            if (p.golden) goldenPassed++;
            maxCombo = Math.max(maxCombo, combo);
            Sound.coin();
            // Score particles
            for (let j = 0; j < 4; j++) {
                particles.push({
                    x: p.x + PIPE_WIDTH, y: bird.y,
                    vx: Math.random() * 2, vy: -Math.random() * 3 - 1,
                    life: 20, maxLife: 20, radius: 3,
                    color: p.golden ? '#ffea00' : '#00e5ff'
                });
            }
        }

        // Remove offscreen
        if (p.x + PIPE_WIDTH < -10) {
            pipes.splice(i, 1);
        }
    }

    // Collision detection
    // Ceiling/floor
    if (bird.y - bird.radius < 0 || bird.y + bird.radius > H) {
        gameOver();
        return;
    }

    // Pipes
    for (const p of pipes) {
        if (bird.x + bird.radius > p.x && bird.x - bird.radius < p.x + PIPE_WIDTH) {
            // Top pipe
            if (bird.y - bird.radius < p.topH) {
                gameOver();
                return;
            }
            // Bottom pipe
            if (bird.y + bird.radius > p.topH + p.gapSize) {
                gameOver();
                return;
            }
        }
    }

    // Update particles
    updateParticles();

    // Screen shake decay
    if (screenShake > 0) screenShake *= 0.9;
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = trailParticles.length - 1; i >= 0; i--) {
        trailParticles[i].life--;
        if (trailParticles[i].life <= 0) trailParticles.splice(i, 1);
    }
}

function draw() {
    ctx.save();

    // Screen shake
    if (screenShake > 0.5) {
        ctx.translate(
            (Math.random() - 0.5) * screenShake,
            (Math.random() - 0.5) * screenShake
        );
    }

    // Background - day/night cycle
    const nightAmount = Math.sin(dayNightCycle * Math.PI * 2) * 0.5 + 0.5;
    const bgR = Math.floor(10 + nightAmount * 5);
    const bgG = Math.floor(10 + nightAmount * 8);
    const bgB = Math.floor(25 + nightAmount * 15);
    ctx.fillStyle = `rgb(${bgR},${bgG},${bgB})`;
    ctx.fillRect(0, 0, W, H);

    // Background stars (night)
    if (nightAmount > 0.3) {
        ctx.fillStyle = `rgba(255,255,255,${nightAmount * 0.4})`;
        for (let i = 0; i < 30; i++) {
            const sx = (i * 137.5 + dayNightCycle * 50) % W;
            const sy = (i * 97.3) % (H * 0.7);
            ctx.fillRect(sx, sy, 1.5, 1.5);
        }
    }

    // Sun/Moon indicator
    const sunY = H * 0.1 + nightAmount * 30;
    ctx.fillStyle = nightAmount > 0.5 ? '#aaccff' : '#ffea00';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(W * 0.85, sunY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (state === GUIDE) {
        GameGuide.drawGuide(ctx, canvas, 'flap-neon');
        ctx.restore();
        return;
    }

    if (state === MENU) {
        GameUI.drawMenu(ctx, W, H, {
            title: 'FLAP NEON',
            subtitle: 'Fly through neon pipes!',
            color: '#ffea00',
            icon: '🐦',
            controlLines: ['TAP / SPACE = Flap', 'Avoid the pipes!', 'Golden pipes = 5 points']
        });
        ctx.restore();
        return;
    }

    // Draw pipes
    for (const p of pipes) {
        const pipeColor = p.golden ? '#ffea00' : `hsl(${160 + Math.sin(p.glow) * 30}, 100%, 50%)`;
        const glowAlpha = 0.3 + Math.sin(p.glow) * 0.15;

        ctx.shadowColor = pipeColor;
        ctx.shadowBlur = p.golden ? 20 : 10;

        // Top pipe
        ctx.fillStyle = pipeColor;
        ctx.globalAlpha = 0.9;
        ctx.fillRect(p.x, 0, PIPE_WIDTH, p.topH);
        // Pipe cap
        ctx.fillRect(p.x - 5, p.topH - 20, PIPE_WIDTH + 10, 20);

        // Bottom pipe
        const bottomY = p.topH + p.gapSize;
        ctx.fillRect(p.x, bottomY, PIPE_WIDTH, H - bottomY);
        ctx.fillRect(p.x - 5, bottomY, PIPE_WIDTH + 10, 20);

        // Inner glow lines
        ctx.globalAlpha = glowAlpha;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x + 8, 0);
        ctx.lineTo(p.x + 8, p.topH - 20);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(p.x + 8, bottomY + 20);
        ctx.lineTo(p.x + 8, H);
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
    }

    // Draw trail
    for (const tp of trailParticles) {
        const alpha = tp.life / tp.maxLife * 0.4;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffea00';
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, tp.radius * (tp.life / tp.maxLife), 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Draw bird (neon glowing circle)
    if (state === PLAYING || state === GAMEOVER) {
        const birdColor = '#ffea00';
        // Outer glow
        ctx.shadowColor = birdColor;
        ctx.shadowBlur = 25;
        ctx.fillStyle = birdColor;
        ctx.beginPath();
        ctx.arc(bird.x, bird.y, bird.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Inner highlight
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.arc(bird.x - 2, bird.y - 3, bird.radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Eye
        ctx.fillStyle = '#1a1a2e';
        ctx.beginPath();
        ctx.arc(bird.x + 4, bird.y - 3, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(bird.x + 5, bird.y - 4, 1, 0, Math.PI * 2);
        ctx.fill();
    }

    // Draw particles
    for (const p of particles) {
        const alpha = p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * alpha, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;

    // HUD
    if (state === PLAYING) {
        GameUI.drawScoreHUD(ctx, W, score, {});
        GameUI.drawCombo(ctx, W, combo, {});
    }

    // Game over overlay
    if (state === GAMEOVER) {
        const g = GameUI.getGrade(score, GRADES);
        GameUI.drawGameOver(ctx, W, H, {
            score: score,
            stats: [
                `PIPES: ${totalPipes}`,
                `MAX COMBO: ${maxCombo}`,
                `GOLDEN: ${goldenPassed}`
            ],
            grade: g.grade,
            gradeColor: g.color,
            color: '#ffea00'
        });
    }

    GameUI.drawFlash(ctx, W, H);
    GameUI.drawRipples(ctx);

    ctx.restore();
}

let lastTime = 0;
function gameLoop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 16.67, 3);
    lastTime = timestamp;

    GameUI.tick();
    update(dt);
    draw();

    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

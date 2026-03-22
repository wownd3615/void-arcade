// SPACE PONG - Pong vs AI with power shots and special balls
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;
const W = canvas.width, H = canvas.height;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Paddles
const PADDLE_W = 12, PADDLE_H = 80;
let player = { x: 20, y: H / 2 - PADDLE_H / 2, w: PADDLE_W, h: PADDLE_H, score: 0 };
let ai = { x: W - 20 - PADDLE_W, y: H / 2 - PADDLE_H / 2, w: PADDLE_W, h: PADDLE_H, score: 0, speed: 3, reaction: 0.6 };

// Ball(s)
let balls = [];
let rallyCount = 0;

// Game state
let score = 0; // player - ai
let totalRallies = 0;
let maxRally = 0;
let powerShots = 0;
let specialTimer = 0;
let fireBallActive = false;
let particles = [];
let trailParticles = [];
let screenShake = 0;

// Respawn delay
let respawnDelay = 0;
let respawnWho = ''; // 'player' or 'ai' - who just scored
let scoreAnimTimer = 0;

// Touch
let touchY = null;

// Grades
const GRADES = GameUI.STANDARD_GRADES(10000, 7000, 4500, 2500, 1000);

function createBall(opts) {
    const o = opts || {};
    const angle = (Math.random() > 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.8;
    return {
        x: o.x || W / 2,
        y: o.y || H / 2,
        vx: o.vx || Math.cos(angle) * 4,
        vy: o.vy || Math.sin(angle) * 4,
        radius: o.radius || 8,
        speed: o.speed || 4,
        isPower: o.isPower || false,
        isFire: o.isFire || false,
        color: o.color || '#00e5ff'
    };
}

// --- Input ---
document.addEventListener('keydown', e => {
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); return; }
    if (state === GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
        if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = true;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = true;
    e.preventDefault();
});
document.addEventListener('keyup', e => {
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = false;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
});
let keys = { up: false, down: false };

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const ty = (e.touches[0].clientY - rect.top) * (H / rect.height);
    touchY = ty;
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
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    touchY = (e.touches[0].clientY - rect.top) * (H / rect.height);
}, { passive: false });

canvas.addEventListener('touchend', e => {
    e.preventDefault();
    touchY = null;
}, { passive: false });

function startGame() {
    state = PLAYING;
    Sound.gameStart();
    player.y = H / 2 - PADDLE_H / 2;
    player.score = 0;
    ai.y = H / 2 - PADDLE_H / 2;
    ai.score = 0;
    ai.speed = 3;
    ai.reaction = 0.6;
    balls = [createBall()];
    score = 0;
    totalRallies = 0;
    maxRally = 0;
    rallyCount = 0;
    powerShots = 0;
    specialTimer = 0;
    fireBallActive = false;
    particles = [];
    trailParticles = [];
    screenShake = 0;
    respawnDelay = 0;
    respawnWho = '';
    scoreAnimTimer = 0;
}

function playerScored() {
    player.score++;
    score = player.score * 100 + Math.max(0, (player.score - ai.score) * 50) + totalRallies * 5;
    rallyCount = 0;
    Sound.coin();
    GameUI.screenFlash('#00e5ff');
    screenShake = 8;
    spawnScoreParticles(W - 40, H / 2, '#00e5ff');

    // Check AI difficulty increase
    updateAIDifficulty();

    // Check game end
    if (player.score >= 21 || (player.score >= 15 && player.score - ai.score >= 10)) {
        endGame(); return;
    }

    // Start respawn delay
    balls = [];
    respawnDelay = 90; // 1.5 seconds at 60fps
    respawnWho = 'player';
    scoreAnimTimer = 90;

    // Check special balls for after delay
    specialTimer++;
}

function aiScored() {
    ai.score++;
    score = player.score * 100 + Math.max(0, (player.score - ai.score) * 50) + totalRallies * 5;
    rallyCount = 0;
    Sound.playerHit();
    GameUI.screenFlash('#ff1744');
    screenShake = 8;
    spawnScoreParticles(40, H / 2, '#ff1744');

    // Game over: first to 21, or 10+ point lead after 15
    if (ai.score >= 21 || player.score >= 21 ||
        (ai.score >= 15 && ai.score - player.score >= 10) ||
        (player.score >= 15 && player.score - ai.score >= 10)) {
        endGame();
        return;
    }

    // Start respawn delay
    balls = [];
    respawnDelay = 90; // 1.5 seconds at 60fps
    respawnWho = 'ai';
    scoreAnimTimer = 90;
}

function endGame() {
    state = GAMEOVER;
    Sound.death();
    score = player.score * 100 + Math.max(0, (player.score - ai.score) * 50) + totalRallies * 5 + powerShots * 20;
    if (score < 0) score = 0;
    ArcadeSystem.submitScore('space-pong', score);
}

function resetBall() {
    fireBallActive = false;
    balls = [createBall()];
}

function updateAIDifficulty() {
    const total = player.score + ai.score;
    ai.speed = 3 + Math.floor(total / 5) * 0.5;
    if (ai.speed > 8) ai.speed = 8;
    ai.reaction = 0.6 + Math.floor(total / 5) * 0.06;
    if (ai.reaction > 0.95) ai.reaction = 0.95;
}

function spawnScoreParticles(x, y, color) {
    for (let i = 0; i < 20; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + Math.random() * 4;
        particles.push({
            x, y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 25 + Math.random() * 15,
            maxLife: 40, radius: 2 + Math.random() * 3,
            color
        });
    }
}

function doRespawn() {
    fireBallActive = false;
    if (specialTimer >= 10) {
        specialTimer = 0;
        if (Math.random() > 0.5) {
            const b = createBall();
            const b2 = createBall({ vx: -b.vx, vy: -b.vy });
            const b3 = createBall({ vy: -b.vy });
            balls = [b, b2, b3];
        } else {
            const fb = createBall({ color: '#ff1744' });
            fb.isFire = true;
            fb.speed = 6;
            const sp = fb.speed;
            const a = (Math.random() > 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.8;
            fb.vx = Math.cos(a) * sp;
            fb.vy = Math.sin(a) * sp;
            balls = [fb];
            fireBallActive = true;
        }
    } else {
        balls = [createBall()];
    }
}

function update() {
    if (state !== PLAYING) return;

    // Handle respawn delay
    if (respawnDelay > 0) {
        respawnDelay--;
        if (respawnDelay <= 0) {
            doRespawn();
        }
        // Still update particles during delay
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx; p.y += p.vy; p.vx *= 0.97; p.vy *= 0.97; p.life--;
            if (p.life <= 0) particles.splice(i, 1);
        }
        if (screenShake > 0) screenShake *= 0.9;
        if (scoreAnimTimer > 0) scoreAnimTimer--;
        return;
    }

    // Player movement
    const PLAYER_SPEED = 6;
    if (keys.up) player.y -= PLAYER_SPEED;
    if (keys.down) player.y += PLAYER_SPEED;
    if (touchY !== null) {
        const target = touchY - player.h / 2;
        const diff = target - player.y;
        player.y += diff * 0.15;
    }
    player.y = Math.max(0, Math.min(H - player.h, player.y));

    // AI movement
    if (balls.length > 0) {
        // Track the ball closest to AI
        let targetBall = balls[0];
        let minDist = W;
        for (const b of balls) {
            const d = ai.x - b.x;
            if (d > 0 && d < minDist) { minDist = d; targetBall = b; }
        }
        const targetY = targetBall.y - ai.h / 2;
        const aiDiff = targetY - ai.y;
        // Add some imperfection
        if (Math.random() < ai.reaction) {
            if (Math.abs(aiDiff) > 5) {
                ai.y += Math.sign(aiDiff) * Math.min(ai.speed, Math.abs(aiDiff));
            }
        }
    }
    ai.y = Math.max(0, Math.min(H - ai.h, ai.y));

    // Ball physics
    for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];

        b.x += b.vx;
        b.y += b.vy;

        // Trail
        trailParticles.push({
            x: b.x, y: b.y, life: 10, maxLife: 10,
            radius: b.radius * 0.6,
            color: b.isFire ? '#ff1744' : (b.isPower ? '#ffea00' : '#00e5ff')
        });

        // Top/bottom walls
        if (b.y - b.radius <= 0) { b.y = b.radius; b.vy = Math.abs(b.vy); Sound.hit(); }
        if (b.y + b.radius >= H) { b.y = H - b.radius; b.vy = -Math.abs(b.vy); Sound.hit(); }

        // Player paddle collision
        if (b.vx < 0 && b.x - b.radius <= player.x + player.w && b.x + b.radius >= player.x &&
            b.y >= player.y && b.y <= player.y + player.h) {

            if (b.isFire) {
                // Fire ball goes through - player must dodge
                // Player gets hit
                aiScored();
                continue;
            }

            b.x = player.x + player.w + b.radius;
            // Calculate hit position (0 = center, 1 = edge)
            const hitPos = (b.y - (player.y + player.h / 2)) / (player.h / 2);
            const isPowerShot = Math.abs(hitPos) < 0.15;

            rallyCount++;
            totalRallies++;
            maxRally = Math.max(maxRally, rallyCount);
            Sound.hit();

            // Speed up with each rally
            const speedMult = isPowerShot ? 1.5 : 1.05;
            b.speed = Math.min(12, b.speed * speedMult);

            const angle = hitPos * Math.PI * 0.35;
            b.vx = Math.cos(angle) * b.speed;
            b.vy = Math.sin(angle) * b.speed;

            if (isPowerShot) {
                b.isPower = true;
                b.color = '#ffea00';
                powerShots++;
                Sound.pickup();
                spawnScoreParticles(b.x, b.y, '#ffea00');
            } else {
                b.isPower = false;
                b.color = '#00e5ff';
            }
        }

        // AI paddle collision
        if (b.vx > 0 && b.x + b.radius >= ai.x && b.x - b.radius <= ai.x + ai.w &&
            b.y >= ai.y && b.y <= ai.y + ai.h) {

            if (b.isFire) {
                playerScored();
                continue;
            }

            b.x = ai.x - b.radius;
            const hitPos = (b.y - (ai.y + ai.h / 2)) / (ai.h / 2);
            b.speed = Math.min(12, b.speed * 1.05);
            const angle = Math.PI - hitPos * Math.PI * 0.35;
            b.vx = Math.cos(angle) * b.speed;
            b.vy = Math.sin(angle) * b.speed;
            b.isPower = false;
            b.color = '#00e5ff';
            rallyCount++;
            totalRallies++;
            maxRally = Math.max(maxRally, rallyCount);
            Sound.hit();
        }

        // Scoring
        if (b.x + b.radius < 0) {
            balls.splice(i, 1);
            if (balls.length === 0) aiScored();
        } else if (b.x - b.radius > W) {
            balls.splice(i, 1);
            if (balls.length === 0) playerScored();
        }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.97;
        p.vy *= 0.97;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = trailParticles.length - 1; i >= 0; i--) {
        trailParticles[i].life--;
        if (trailParticles[i].life <= 0) trailParticles.splice(i, 1);
    }
    if (trailParticles.length > 100) trailParticles.splice(0, trailParticles.length - 100);

    if (screenShake > 0) screenShake *= 0.9;
    if (scoreAnimTimer > 0) scoreAnimTimer--;
}

function draw() {
    ctx.save();
    if (screenShake > 0.5) {
        ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
    }

    // Background
    ctx.fillStyle = '#0a0a14';
    ctx.fillRect(0, 0, W, H);

    if (state === GUIDE) {
        GameGuide.drawGuide(ctx, canvas, 'space-pong');
        ctx.restore();
        return;
    }

    if (state === MENU) {
        GameUI.drawMenu(ctx, W, H, {
            title: 'SPACE PONG',
            subtitle: 'Beat the AI in neon pong!',
            color: '#00e5ff',
            icon: '🏓',
            controlLines: ['↑↓ / W,S / Touch = Move paddle', 'Center hit = Power shot (1.5x speed)', 'Special balls every 10 points!']
        });
        ctx.restore();
        return;
    }

    // Center line
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw trail particles
    for (const tp of trailParticles) {
        const alpha = tp.life / tp.maxLife * 0.4;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = tp.color;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, tp.radius * (tp.life / tp.maxLife), 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Draw paddles
    function drawPaddle(p, color) {
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 15;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.shadowBlur = 0;
        // Highlight
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(p.x + 2, p.y + 4, p.w - 4, p.h - 8);
    }
    drawPaddle(player, '#00e5ff');
    drawPaddle(ai, '#ff1744');

    // Draw balls
    for (const b of balls) {
        ctx.fillStyle = b.color;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = b.isPower ? 25 : 15;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Inner highlight
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc(b.x - 2, b.y - 2, b.radius * 0.3, 0, Math.PI * 2);
        ctx.fill();

        // Fire indicator
        if (b.isFire) {
            ctx.strokeStyle = '#ff1744';
            ctx.lineWidth = 2;
            ctx.globalAlpha = 0.5 + Math.sin(performance.now() * 0.01) * 0.3;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius + 5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
        }
    }

    // Particles
    for (const p of particles) {
        const alpha = p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * alpha, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;

    // HUD - scores
    if (state === PLAYING) {
        ctx.textAlign = 'center';

        // Clear score header bar
        ctx.fillStyle = 'rgba(10,10,20,0.7)';
        ctx.fillRect(0, 0, W, 50);

        // Player label and score
        ctx.font = 'bold 11px monospace';
        ctx.fillStyle = '#00e5ff';
        ctx.textAlign = 'left';
        ctx.fillText('PLAYER', 15, 18);
        ctx.font = 'bold 28px monospace';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 6;
        ctx.fillText(player.score.toString(), 15, 44);
        ctx.shadowBlur = 0;

        // Divider and VS
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.font = 'bold 12px monospace';
        ctx.fillText('VS', W / 2, 34);

        // AI label and score
        ctx.font = 'bold 11px monospace';
        ctx.fillStyle = '#ff1744';
        ctx.textAlign = 'right';
        ctx.fillText('AI', W - 15, 18);
        ctx.font = 'bold 28px monospace';
        ctx.shadowColor = '#ff1744';
        ctx.shadowBlur = 6;
        ctx.fillText(ai.score.toString(), W - 15, 44);
        ctx.shadowBlur = 0;

        // Rally counter
        ctx.textAlign = 'center';
        if (rallyCount > 2) {
            ctx.fillStyle = '#ffea00';
            ctx.font = 'bold 12px monospace';
            ctx.fillText(`RALLY: ${rallyCount}`, W / 2, 18);
        }

        // Score animation during respawn delay
        if (scoreAnimTimer > 0) {
            const animAlpha = scoreAnimTimer / 90;
            const animScale = 1 + (1 - animAlpha) * 0.5;
            ctx.save();
            ctx.globalAlpha = animAlpha;
            ctx.textAlign = 'center';
            ctx.font = `bold ${Math.floor(24 * animScale)}px monospace`;
            if (respawnWho === 'player') {
                ctx.fillStyle = '#00e5ff';
                ctx.fillText('PLAYER SCORES!', W / 2, H / 2 - 10);
            } else {
                ctx.fillStyle = '#ff1744';
                ctx.fillText('AI SCORES!', W / 2, H / 2 - 10);
            }
            ctx.font = 'bold 16px monospace';
            ctx.fillStyle = 'rgba(255,255,255,0.7)';
            ctx.fillText(`${player.score} - ${ai.score}`, W / 2, H / 2 + 20);
            ctx.restore();
        }

        // Fire ball warning
        if (fireBallActive) {
            ctx.fillStyle = '#ff1744';
            ctx.font = 'bold 14px monospace';
            ctx.textAlign = 'center';
            ctx.globalAlpha = 0.5 + Math.sin(performance.now() * 0.005) * 0.5;
            ctx.fillText('FIRE BALL', W / 2, H - 30);
            ctx.globalAlpha = 1;
        }

        // Calculated score display
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`SCORE: ${score}`, W / 2, H - 10);
    }

    if (state === GAMEOVER) {
        const g = GameUI.getGrade(score, GRADES);
        const won = player.score > ai.score;
        const pointsFromWins = player.score * 100;
        const pointsFromLead = Math.max(0, (player.score - ai.score) * 50);
        const pointsFromRallies = totalRallies * 5;
        const pointsFromPower = powerShots * 20;
        GameUI.drawGameOver(ctx, W, H, {
            score,
            stats: [
                won ? 'YOU WIN!' : 'AI WINS',
                `FINAL: YOU ${player.score} - ${ai.score} AI`,
                `WINS: ${pointsFromWins} + LEAD: ${pointsFromLead}`,
                `RALLIES: ${pointsFromRallies} + POWER: ${pointsFromPower}`,
                `MAX RALLY: ${maxRally}`
            ],
            grade: g.grade,
            gradeColor: g.color,
            color: '#00e5ff'
        });
    }

    GameUI.drawFlash(ctx, W, H);
    GameUI.drawRipples(ctx);
    ctx.restore();
}

function gameLoop(timestamp) {
    GameUI.tick();
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

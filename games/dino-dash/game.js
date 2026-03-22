// DINO DASH - Chrome Dino endless runner with neon style
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400; canvas.height = 650;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

const GROUND_Y = 480;
const GRAVITY = 0.6;

// Player (dino)
let dino = { x: 60, y: GROUND_Y, vy: 0, w: 32, h: 38, ducking: false, grounded: true, frame: 0, frameTimer: 0 };
let score = 0, hiScore = 0, gameTime = 0, speed = 4;
let obstacles = [], stars = [], particles = [], groundTiles = [];
let nightMode = false, nightTimer = 0;
let jumpHeld = false, jumpHoldTime = 0;
let obstacleTimer = 0;
let lastObstacleX = 500; // track rightmost obstacle edge for gap enforcement

function startGame() {
    dino = { x: 60, y: GROUND_Y, vy: 0, w: 32, h: 38, ducking: false, grounded: true, frame: 0, frameTimer: 0 };
    score = 0; gameTime = 0; speed = 4;
    obstacles = []; particles = [];
    nightMode = false; nightTimer = 0;
    jumpHeld = false; jumpHoldTime = 0;
    obstacleTimer = 0; lastObstacleX = 500;
    // Init stars
    stars = [];
    for (let i = 0; i < 50; i++) {
        stars.push({ x: Math.random() * 400, y: Math.random() * 350, size: 0.5 + Math.random() * 1.5, twinkle: Math.random() * Math.PI * 2 });
    }
    // Init ground
    groundTiles = [];
    for (let i = 0; i < 25; i++) {
        groundTiles.push({ x: i * 20, type: Math.random() > 0.7 ? 'bump' : 'flat' });
    }
    state = PLAYING;
    Sound.gameStart();
}

// Input
let keys = {};
document.addEventListener('keydown', e => {
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); return; }
    if (state === GAMEOVER) {
        e.preventDefault();
        if (e.key === 'Enter' || e.key === ' ') { startGame(); return; }
        if (e.key === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (state !== PLAYING) return;
    e.preventDefault();
    keys[e.key] = true;
    if ((e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && dino.grounded && !dino.ducking) {
        dino.vy = -11;
        dino.grounded = false;
        jumpHeld = true;
        jumpHoldTime = 0;
        Sound.dash();
        // Jump particles
        for (let i = 0; i < 6; i++) {
            particles.push({
                x: dino.x + Math.random() * 20, y: GROUND_Y + 4,
                vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2 - 1,
                life: 0.8, color: '#ffea00', size: 2 + Math.random() * 2, type: 'star'
            });
        }
    }
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        dino.ducking = true;
        if (!dino.grounded) dino.vy = Math.max(dino.vy, 8); // Fast fall
    }
});
document.addEventListener('keyup', e => {
    keys[e.key] = false;
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') jumpHeld = false;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dino.ducking = false;
});

let touchDown = false;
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
    if (state !== PLAYING) return;
    const rect = canvas.getBoundingClientRect();
    const ty = (e.touches[0].clientY - rect.top) * (650 / rect.height);
    touchDown = true;

    if (ty > 400) {
        // Bottom area = duck
        dino.ducking = true;
        if (!dino.grounded) dino.vy = Math.max(dino.vy, 8);
    } else if (dino.grounded && !dino.ducking) {
        dino.vy = -11;
        dino.grounded = false;
        jumpHeld = true;
        jumpHoldTime = 0;
        Sound.dash();
        for (let i = 0; i < 6; i++) {
            particles.push({ x: dino.x + Math.random() * 20, y: GROUND_Y + 4, vx: (Math.random()-0.5)*3, vy: -Math.random()*2-1, life: 0.8, color: '#ffea00', size: 2 + Math.random() * 2, type: 'star' });
        }
    }
});
canvas.addEventListener('touchmove', e => { e.preventDefault(); });
canvas.addEventListener('touchend', e => {
    e.preventDefault();
    touchDown = false; jumpHeld = false; dino.ducking = false;
});

function getPhase() {
    const t = gameTime / 1000;
    if (t < 20) return 1;
    if (t < 40) return 2;
    if (t < 60) return 3;
    if (t < 80) return 4;
    return 5;
}

function spawnObstacle() {
    const phase = getPhase();
    const r = Math.random();
    let obs = null;

    if (phase === 1) {
        // Small cacti only
        obs = { type: 'cactus', x: 420, y: GROUND_Y, w: 14, h: 28 + Math.random() * 8, variant: 0 };
    } else if (phase === 2) {
        // Tall cacti
        if (r < 0.4) obs = { type: 'cactus', x: 420, y: GROUND_Y, w: 14, h: 28 + Math.random() * 8, variant: 0 };
        else obs = { type: 'cactus', x: 420, y: GROUND_Y, w: 18, h: 40 + Math.random() * 12, variant: 1 };
    } else if (phase === 3) {
        if (r < 0.3) obs = { type: 'cactus', x: 420, y: GROUND_Y, w: 14, h: 30, variant: 0 };
        else if (r < 0.6) obs = { type: 'cactus', x: 420, y: GROUND_Y, w: 18, h: 44, variant: 1 };
        else obs = { type: 'ptero', x: 420, y: GROUND_Y - 50 - Math.random() * 40, w: 30, h: 20, frame: 0, wingUp: true };
    } else if (phase === 4) {
        if (r < 0.25) {
            // Double cactus
            obs = { type: 'cactus', x: 420, y: GROUND_Y, w: 30, h: 32, variant: 2 };
        } else if (r < 0.55) obs = { type: 'cactus', x: 420, y: GROUND_Y, w: 18, h: 44, variant: 1 };
        else obs = { type: 'ptero', x: 420, y: GROUND_Y - 30 - Math.random() * 60, w: 30, h: 20, frame: 0, wingUp: true };
    } else {
        // Phase 5: everything
        if (r < 0.2) obs = { type: 'cactus', x: 420, y: GROUND_Y, w: 40, h: 36, variant: 3 }; // Triple
        else if (r < 0.4) obs = { type: 'cactus', x: 420, y: GROUND_Y, w: 18, h: 50, variant: 1 };
        else if (r < 0.6) obs = { type: 'ptero', x: 420, y: GROUND_Y - 60, w: 30, h: 20, frame: 0, wingUp: true }; // High
        else obs = { type: 'ptero', x: 420, y: GROUND_Y - 20, w: 30, h: 20, frame: 0, wingUp: true }; // Low (must duck)
    }
    obstacles.push(obs);
}

function update(dt) {
    if (state !== PLAYING) return;
    gameTime += dt;
    score = Math.floor(gameTime * speed / 400);

    // Speed increase
    const phase = getPhase();
    const targetSpeed = Math.min(4 + phase * 1.2 + gameTime * 0.00005, 14);
    speed += (targetSpeed - speed) * 0.01;

    // Night/day cycle
    nightTimer += dt;
    if (nightTimer > 30000) {
        nightTimer = 0;
        nightMode = !nightMode;
    }

    // Dino physics
    if (jumpHeld && !dino.grounded && dino.vy < 0) {
        jumpHoldTime += dt;
        if (jumpHoldTime < 180) dino.vy -= 0.25; // Hold for higher jump
    }

    dino.vy += GRAVITY;
    dino.y += dino.vy;
    if (dino.y >= GROUND_Y) {
        if (!dino.grounded) {
            // Landing dust
            for (let i = 0; i < 5; i++) {
                particles.push({ x: dino.x + 10 + Math.random() * 14, y: GROUND_Y + 4, vx: (Math.random()-0.5)*3, vy: -Math.random()*2, life: 0.6, color: '#888', size: 2, type: 'dust' });
            }
        }
        dino.y = GROUND_Y;
        dino.vy = 0;
        dino.grounded = true;
    }

    // Dino animation
    dino.frameTimer += dt;
    if (dino.frameTimer > 100) { dino.frameTimer = 0; dino.frame = (dino.frame + 1) % 4; }

    // Hitbox adjustment for ducking
    const dinoH = dino.ducking ? 22 : 38;
    const dinoY = dino.ducking ? dino.y - 2 : dino.y - dinoH;
    const dinoHitbox = { x: dino.x + 4, y: dinoY + 4, w: dino.w - 8, h: dinoH - 8 };

    // Spawn obstacles with minimum pixel gap enforcement
    // Determine minimum gap in pixels based on phase
    let minPixelGap;
    if (phase === 1) minPixelGap = 400;
    else if (phase <= 3) minPixelGap = 300;
    else minPixelGap = 200;

    // Ensure minimum reaction time at current speed (speed is px/frame at ~60fps)
    // 0.5s at low speed, scales down at high speed but capped by minPixelGap
    const reactionGap = speed * 18; // roughly 0.3s worth of frames
    minPixelGap = Math.max(minPixelGap, Math.min(reactionGap, 350));

    // Track rightmost obstacle position (update as obstacles move)
    lastObstacleX = -Infinity;
    for (const o of obstacles) {
        const rightEdge = o.x + o.w;
        if (rightEdge > lastObstacleX) lastObstacleX = rightEdge;
    }

    // Only spawn if the rightmost obstacle's right edge has enough gap from the spawn point (420)
    const currentGap = 420 - lastObstacleX;
    obstacleTimer += dt * speed;
    const timerThreshold = 400 + Math.random() * 200;
    if (obstacleTimer > timerThreshold && currentGap >= minPixelGap) {
        obstacleTimer = 0;
        spawnObstacle();
    }

    // Update obstacles
    for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];
        o.x -= speed;

        if (o.type === 'ptero') {
            o.frame += dt * 0.008;
            o.wingUp = Math.sin(o.frame) > 0;
        }

        // Collision
        const ox = o.x, oy = o.type === 'ptero' ? o.y : o.y - o.h;
        const ow = o.w, oh = o.h;
        if (dinoHitbox.x + dinoHitbox.w > ox && dinoHitbox.x < ox + ow &&
            dinoHitbox.y + dinoHitbox.h > oy && dinoHitbox.y < oy + oh) {
            state = GAMEOVER;
            Sound.death();
            // Death explosion
            for (let j = 0; j < 20; j++) {
                const angle = Math.random() * Math.PI * 2;
                const spd = 2 + Math.random() * 4;
                particles.push({ x: dino.x + 16, y: dino.y - 20, vx: Math.cos(angle)*spd, vy: Math.sin(angle)*spd, life: 1, color: '#76ff03', size: 3, type: 'star' });
            }
            ArcadeSystem.submitScore('dino-dash', score);
            return;
        }

        if (o.x + o.w < -20) obstacles.splice(i, 1);
    }

    // Update ground tiles
    groundTiles.forEach(g => {
        g.x -= speed * 0.5;
        if (g.x < -20) { g.x += 500; g.type = Math.random() > 0.7 ? 'bump' : 'flat'; }
    });

    // Update stars (slight parallax)
    stars.forEach(s => {
        s.x -= speed * 0.05;
        if (s.x < -5) s.x += 410;
        s.twinkle += dt * 0.003;
    });

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy;
        if (p.type === 'dust') p.vy += 0.05;
        else p.vy += 0.03;
        p.life -= 0.02;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawDino() {
    const px = dino.x, py = dino.y;
    ctx.save();

    const mainColor = '#76ff03';
    ctx.fillStyle = mainColor;
    ctx.shadowColor = mainColor;
    ctx.shadowBlur = 10;

    if (dino.ducking) {
        // Ducking dino - wider, shorter
        // Body
        ctx.beginPath();
        ctx.ellipse(px + 16, py - 10, 18, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        // Head
        ctx.beginPath();
        ctx.ellipse(px + 34, py - 12, 8, 7, -0.2, 0, Math.PI * 2);
        ctx.fill();
        // Eye
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(px + 37, py - 15, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.arc(px + 38, py - 15, 1.5, 0, Math.PI * 2); ctx.fill();
        // Legs
        ctx.fillStyle = mainColor;
        const legAnim = Math.sin(dino.frame * 1.5) * 3;
        ctx.fillRect(px + 8, py - 2, 4, 4 + legAnim);
        ctx.fillRect(px + 20, py - 2, 4, 4 - legAnim);
        // Tail
        ctx.beginPath();
        ctx.moveTo(px, py - 8);
        ctx.lineTo(px - 8, py - 16);
        ctx.lineTo(px + 2, py - 12);
        ctx.fill();
    } else {
        // Standing dino - cute upright
        // Body
        ctx.beginPath();
        ctx.ellipse(px + 16, py - 18, 12, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        // Head
        ctx.beginPath();
        ctx.ellipse(px + 20, py - 35, 10, 9, 0.1, 0, Math.PI * 2);
        ctx.fill();
        // Snout
        ctx.beginPath();
        ctx.ellipse(px + 30, py - 34, 6, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        // Eye (cute big eye)
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(px + 25, py - 37, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.arc(px + 26, py - 37, 2, 0, Math.PI * 2); ctx.fill();
        // Eye shine
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(px + 27, py - 38.5, 1, 0, Math.PI * 2); ctx.fill();
        // Mouth/smile
        ctx.strokeStyle = '#4a8f00';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px + 30, py - 32, 3, 0.2, Math.PI - 0.2);
        ctx.stroke();
        // Small arms
        ctx.fillStyle = mainColor;
        ctx.shadowBlur = 4;
        const armWave = Math.sin(dino.frame * 1.2) * 5;
        ctx.fillRect(px + 24, py - 22 + armWave, 8, 3);
        ctx.fillRect(px + 24, py - 18 - armWave, 8, 3);
        // Legs (running animation)
        const legAnim = dino.grounded ? Math.sin(dino.frame * 1.5) * 5 : 3;
        ctx.fillRect(px + 10, py - 4, 5, 6 + legAnim);
        ctx.fillRect(px + 19, py - 4, 5, 6 - legAnim);
        // Feet
        ctx.fillRect(px + 8, py + 1 + Math.max(legAnim, 0), 8, 3);
        ctx.fillRect(px + 17, py + 1 + Math.max(-legAnim, 0), 8, 3);
        // Tail
        ctx.beginPath();
        ctx.moveTo(px + 4, py - 14);
        ctx.quadraticCurveTo(px - 8, py - 24, px - 4, py - 30);
        ctx.lineTo(px + 6, py - 20);
        ctx.fill();
        // Back spikes
        ctx.fillStyle = '#4a8f00';
        for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.moveTo(px + 12 + i * 5, py - 32 + i * 2);
            ctx.lineTo(px + 14 + i * 5, py - 38 + i);
            ctx.lineTo(px + 16 + i * 5, py - 32 + i * 2);
            ctx.fill();
        }
    }
    ctx.shadowBlur = 0;
    ctx.restore();
}

function drawCactus(o) {
    ctx.save();
    ctx.fillStyle = '#76ff03';
    ctx.shadowColor = '#76ff03';
    ctx.shadowBlur = 6;

    if (o.variant === 0) {
        // Small single cactus
        ctx.fillRect(o.x + 2, o.y - o.h, 10, o.h);
        ctx.fillRect(o.x - 2, o.y - o.h * 0.6, 6, 4);
        ctx.fillRect(o.x - 2, o.y - o.h * 0.6, 4, 10);
        ctx.fillRect(o.x + 10, o.y - o.h * 0.4, 6, 4);
        ctx.fillRect(o.x + 12, o.y - o.h * 0.4, 4, 12);
    } else if (o.variant === 1) {
        // Tall cactus with arms
        ctx.fillRect(o.x + 4, o.y - o.h, 10, o.h);
        ctx.fillRect(o.x - 4, o.y - o.h * 0.7, 8, 4);
        ctx.fillRect(o.x - 4, o.y - o.h * 0.7, 4, 14);
        ctx.fillRect(o.x + 14, o.y - o.h * 0.5, 8, 4);
        ctx.fillRect(o.x + 18, o.y - o.h * 0.5, 4, 14);
    } else if (o.variant === 2) {
        // Double cactus
        ctx.fillRect(o.x + 2, o.y - 28, 8, 28);
        ctx.fillRect(o.x + 16, o.y - 24, 8, 24);
        ctx.fillRect(o.x - 2, o.y - 20, 6, 4);
        ctx.fillRect(o.x + 22, o.y - 16, 6, 4);
    } else {
        // Triple cactus
        ctx.fillRect(o.x + 2, o.y - 30, 8, 30);
        ctx.fillRect(o.x + 14, o.y - 26, 8, 26);
        ctx.fillRect(o.x + 26, o.y - 32, 8, 32);
        ctx.fillRect(o.x - 2, o.y - 22, 6, 4);
        ctx.fillRect(o.x + 32, o.y - 24, 6, 4);
    }
    ctx.shadowBlur = 0;
    ctx.restore();
}

function drawPtero(o) {
    ctx.save();
    ctx.fillStyle = '#ff9100';
    ctx.shadowColor = '#ff9100';
    ctx.shadowBlur = 6;

    // Body
    ctx.beginPath();
    ctx.ellipse(o.x + 15, o.y, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head
    ctx.beginPath();
    ctx.ellipse(o.x + 28, o.y - 2, 5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Beak
    ctx.beginPath();
    ctx.moveTo(o.x + 32, o.y - 3);
    ctx.lineTo(o.x + 40, o.y - 1);
    ctx.lineTo(o.x + 32, o.y + 1);
    ctx.fill();
    // Eye
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(o.x + 30, o.y - 3, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(o.x + 31, o.y - 3, 1, 0, Math.PI * 2); ctx.fill();
    // Wings
    ctx.fillStyle = '#ff9100';
    const wingAngle = o.wingUp ? -0.6 : 0.4;
    ctx.save();
    ctx.translate(o.x + 15, o.y);
    ctx.rotate(wingAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-12, -14);
    ctx.lineTo(8, -8);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(o.x + 15, o.y);
    ctx.rotate(-wingAngle * 0.7);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, 12);
    ctx.lineTo(6, 6);
    ctx.fill();
    ctx.restore();

    ctx.shadowBlur = 0;
    ctx.restore();
}

function draw() {
    // Background
    const bgColor = nightMode ? '#05050a' : '#0a0a0f';
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 400, 650);

    if (state === GUIDE) { GameGuide.drawGuide(ctx, canvas, 'dino-dash'); return; }
    if (state === MENU) {
        GameUI.drawMenu(ctx, 400, 650, {
            title: 'DINO DASH', subtitle: 'ENDLESS RUNNER',
            color: '#76ff03', icon: '🦖',
            controlLines: ['SPACE/↑/TAP = JUMP', '↓/SWIPE DOWN = DUCK', 'HOLD JUMP FOR HEIGHT']
        });
        return;
    }

    // Stars
    stars.forEach(s => {
        const alpha = nightMode ? (0.4 + Math.sin(s.twinkle) * 0.3) : (0.1 + Math.sin(s.twinkle) * 0.05);
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.fillRect(s.x, s.y, s.size, s.size);
    });

    // Moon (night mode)
    if (nightMode) {
        ctx.fillStyle = 'rgba(255,234,0,0.15)';
        ctx.shadowColor = '#ffea00';
        ctx.shadowBlur = 30;
        ctx.beginPath(); ctx.arc(330, 80, 25, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,234,0,0.4)';
        ctx.beginPath(); ctx.arc(330, 80, 20, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
    }

    if (state === PLAYING || state === GAMEOVER) {
        // Ground
        const groundColor = nightMode ? '#1a1a2e' : '#111122';
        ctx.fillStyle = groundColor;
        ctx.fillRect(0, GROUND_Y + 4, 400, 170);

        // Ground line with glow
        ctx.strokeStyle = '#76ff03';
        ctx.shadowColor = '#76ff03';
        ctx.shadowBlur = 6;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, GROUND_Y + 4); ctx.lineTo(400, GROUND_Y + 4); ctx.stroke();
        ctx.shadowBlur = 0;

        // Ground details
        ctx.strokeStyle = 'rgba(118,255,3,0.1)';
        ctx.lineWidth = 1;
        groundTiles.forEach(g => {
            if (g.type === 'bump') {
                ctx.beginPath(); ctx.moveTo(g.x, GROUND_Y + 12); ctx.lineTo(g.x + 6, GROUND_Y + 8); ctx.lineTo(g.x + 12, GROUND_Y + 12); ctx.stroke();
            } else {
                ctx.beginPath(); ctx.moveTo(g.x, GROUND_Y + 15); ctx.lineTo(g.x + 10, GROUND_Y + 15); ctx.stroke();
            }
        });

        // Obstacles
        obstacles.forEach(o => {
            if (o.type === 'cactus') drawCactus(o);
            else drawPtero(o);
        });

        // Dino
        if (state === PLAYING) drawDino();

        // Particles
        particles.forEach(p => {
            ctx.globalAlpha = p.life;
            if (p.type === 'star') {
                ctx.fillStyle = p.color;
                ctx.shadowColor = p.color;
                ctx.shadowBlur = 4;
                // Star shape
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.life * 3);
                ctx.beginPath();
                for (let i = 0; i < 5; i++) {
                    const angle = (i * 4 * Math.PI) / 5 - Math.PI / 2;
                    const r = p.size;
                    if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
                    else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
                }
                ctx.fill();
                ctx.restore();
                ctx.shadowBlur = 0;
            } else {
                ctx.fillStyle = p.color;
                ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
            }
        });
        ctx.globalAlpha = 1;

        // Score HUD
        ctx.fillStyle = '#76ff03';
        ctx.shadowColor = '#76ff03';
        ctx.shadowBlur = 4;
        ctx.font = 'bold 18px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(score.toString().padStart(5, '0'), 390, 30);
        ctx.shadowBlur = 0;

        // Speed indicator
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.font = '9px monospace';
        ctx.fillText(`SPEED ${speed.toFixed(1)}`, 390, 48);

        // Phase indicator
        const phase = getPhase();
        if (phase > 1) {
            ctx.fillStyle = '#ffea00';
            ctx.font = '9px monospace';
            ctx.fillText(`PHASE ${phase}`, 390, 62);
        }

        // Night mode indicator
        if (nightMode) {
            ctx.fillStyle = '#d500f9';
            ctx.font = '9px monospace';
            ctx.textAlign = 'left';
            ctx.fillText('NIGHT', 10, 30);
        }

        ctx.textAlign = 'left';
    }

    if (state === GAMEOVER) {
        const grades = GameUI.STANDARD_GRADES(200, 150, 100, 60, 30);
        const { grade, color: gc } = GameUI.getGrade(score, grades);
        GameUI.drawGameOver(ctx, 400, 650, {
            score, stats: [`DISTANCE ${score * 10}m`, `SPEED ${speed.toFixed(1)}`, `PHASE ${getPhase()}`],
            grade, gradeColor: gc, color: '#76ff03'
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

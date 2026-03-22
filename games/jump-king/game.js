// JUMP KING - Precision platformer, climb upward
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;
const W = canvas.width, H = canvas.height;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Physics
const GRAVITY = 900;
const MAX_CHARGE = 1.0;
const MIN_JUMP = -200;
const MAX_JUMP = -550;
const MOVE_SPEED = 140;
const AIR_CONTROL = 120;

// Game
let player, platforms, camera, particles;
let score, maxHeight, maxPlatIndex, checkpointY;
let lastTime = 0;
let gameTimer, platformCount;
let screenShake = 0;
let floatingTexts = [];

// Platform types
const NORMAL = 0, ICE = 1, CRUMBLE = 2, BOUNCE = 3, MOVING = 4;
const PLAT_COLORS = ['#4a4a6a', '#88ccff', '#ff9100', '#76ff03', '#d500f9'];

function generatePlatforms() {
    platforms = [];
    // Starting platform
    platforms.push({ x: W / 2 - 50, y: 0, w: 100, h: 10, type: NORMAL, idx: 0 });

    let curY = 0;
    let prevX = W / 2;
    for (let i = 1; i <= 200; i++) {
        // Gap increases gradually but stays jumpable (max ~70)
        const baseGap = 40 + Math.min(i * 0.12, 15);
        const gap = baseGap + Math.random() * 20;
        curY -= gap;

        // Width decreases gradually (wider early, narrower late, but never too small)
        const minW = Math.max(35, 60 - Math.min(i * 0.12, 25));
        const maxW = Math.max(50, 90 - Math.min(i * 0.15, 35));
        const pw = minW + Math.random() * (maxW - minW);

        // Position: not too far from previous platform (always reachable)
        const maxHorizontalJump = 120; // max horizontal distance player can jump
        let px = prevX + (Math.random() - 0.5) * maxHorizontalJump;
        px = Math.max(15, Math.min(W - 15 - pw, px));
        prevX = px + pw / 2;

        let type = NORMAL;
        if (i > 20) {
            const r = Math.random();
            if (r < 0.12 && i > 30) type = MOVING;
            else if (r < 0.22 && i > 25) type = CRUMBLE;
            else if (r < 0.32) type = BOUNCE;
            else if (r < 0.42 && i > 22) type = ICE;
        }

        const plat = {
            x: px, y: curY, w: Math.max(35, pw), h: 10, type, idx: i,
            origX: px,
            moveDir: Math.random() > 0.5 ? 1 : -1,
            moveSpeed: (30 + Math.random() * 40) * 0.4,
            moveRange: 40 + Math.random() * 50,
            crumbling: false, crumbleTimer: 0,
            hasSpike: false, // removed - spikes blocked progress
            isCheckpoint: i % 10 === 0
        };
        platforms.push(plat);
    }
    platformCount = platforms.length;
}

function startGame() {
    state = PLAYING;
    Sound.gameStart();
    generatePlatforms();

    player = {
        x: W / 2, y: -20,
        vx: 0, vy: 0,
        w: 16, h: 20,
        onGround: false, grounded: false,
        charging: false, chargeTime: 0,
        facing: 1,
        expression: 'normal', exprTimer: 0,
        lastPlatIdx: 0
    };

    camera = { y: 0, targetY: 0 };
    particles = [];
    score = 0; maxHeight = 0; maxPlatIndex = 0;
    checkpointY = 0;
    gameTimer = 0;
}

function addParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 1 + Math.random() * 2;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, life: 1, color, size: 1 + Math.random() * 2 });
    }
}

// Input
let keys = {};
document.addEventListener('keydown', e => {
    if (keys[e.key]) return;
    keys[e.key] = true;
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); return; }
    if (state === GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startGame(); return; }
        if (e.code === 'Escape') { e.preventDefault(); window.location.href = '../../index.html'; return; }
        return;
    }
    if (state === PLAYING && e.key === ' ') {
        e.preventDefault();
        if (player.onGround && !player.charging) {
            player.charging = true;
            player.chargeTime = 0;
        }
    }
});

document.addEventListener('keyup', e => {
    keys[e.key] = false;
    if (state === PLAYING && e.key === ' ' && player.charging) {
        releaseJump();
    }
});

let touchActive = false;
canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (state === GUIDE) { state = MENU; return; }
    if (state === MENU) { startGame(); return; }
    if (state === GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const cx = (e.touches[0].clientX - rect.left) * (W / rect.width);
        const cy = (e.touches[0].clientY - rect.top) * (H / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (state === PLAYING) {
        const rect = canvas.getBoundingClientRect();
        const tx = (e.touches[0].clientX - rect.left) * (W / rect.width);
        // Left/right halves for movement
        if (e.touches.length === 1) {
            touchActive = true;
            if (player.onGround && !player.charging) {
                player.charging = true;
                player.chargeTime = 0;
            }
        }
    }
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    if (state === PLAYING && touchActive) {
        const rect = canvas.getBoundingClientRect();
        const tx = (e.touches[0].clientX - rect.left) * (W / rect.width);
        if (tx < W * 0.35) { keys['ArrowLeft'] = true; keys['ArrowRight'] = false; }
        else if (tx > W * 0.65) { keys['ArrowRight'] = true; keys['ArrowLeft'] = false; }
        else { keys['ArrowLeft'] = false; keys['ArrowRight'] = false; }
    }
}, { passive: false });

canvas.addEventListener('touchend', e => {
    e.preventDefault();
    if (state === PLAYING && player.charging) {
        releaseJump();
    }
    if (e.touches.length === 0) {
        touchActive = false;
        keys['ArrowLeft'] = false;
        keys['ArrowRight'] = false;
    }
}, { passive: false });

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

function releaseJump() {
    if (!player.charging) return;
    player.charging = false;
    const power = Math.min(player.chargeTime, MAX_CHARGE);
    player.vy = MIN_JUMP + (MAX_JUMP - MIN_JUMP) * power;
    player.onGround = false;
    player.grounded = false;

    // Horizontal from facing
    let hdir = 0;
    if (keys['ArrowLeft'] || keys['a'] || keys['A']) hdir = -1;
    if (keys['ArrowRight'] || keys['d'] || keys['D']) hdir = 1;
    player.vx = hdir * (80 + power * 100);

    player.expression = 'jump';
    player.exprTimer = 0.5;
    Sound.step();
    addParticles(player.x, player.y + player.h / 2, '#fff', 5);
}

function update(dt) {
    if (state !== PLAYING) return;
    gameTimer += dt;

    // Moving platforms
    for (const p of platforms) {
        if (p.type === MOVING) {
            p.x = p.origX + Math.sin(gameTimer * p.moveSpeed * 0.05 * p.moveDir) * p.moveRange;
        }
        if (p.crumbling) {
            p.crumbleTimer -= dt;
            if (p.crumbleTimer <= 0) {
                p.crumbling = false;
                p.y = -99999; // remove it
            }
        }
    }

    // Charge
    if (player.charging) {
        player.chargeTime = Math.min(MAX_CHARGE, player.chargeTime + dt);
    }

    // Movement
    const moveSpd = player.onGround ? MOVE_SPEED : AIR_CONTROL;
    if (keys['ArrowLeft'] || keys['a'] || keys['A']) { player.vx -= moveSpd * dt * (player.onGround ? 8 : 4); player.facing = -1; }
    if (keys['ArrowRight'] || keys['d'] || keys['D']) { player.vx += moveSpd * dt * (player.onGround ? 8 : 4); player.facing = 1; }

    // Friction
    if (player.onGround) {
        const friction = player.grounded && platforms[player.lastPlatIdx] && platforms[player.lastPlatIdx].type === ICE ? 0.92 : 0.85;
        player.vx *= friction;
    } else {
        player.vx *= 0.99;
    }

    // Gravity
    if (!player.onGround) {
        player.vy += GRAVITY * dt;
    }

    // Move Y
    player.y += player.vy * dt;
    player.x += player.vx * dt;

    // Wrap X
    if (player.x < -player.w) player.x = W + player.w;
    if (player.x > W + player.w) player.x = -player.w;

    // Platform collision (only when falling)
    player.onGround = false;
    if (player.vy >= 0) {
        for (const p of platforms) {
            if (p.crumbling && p.crumbleTimer < 0.2) continue;
            if (p.y < -99990) continue;

            const playerBottom = player.y + player.h / 2;
            const playerTop = player.y - player.h / 2;
            const prevBottom = playerBottom - player.vy * dt;

            if (player.x + player.w / 2 > p.x && player.x - player.w / 2 < p.x + p.w &&
                prevBottom <= p.y && playerBottom >= p.y) {
                player.y = p.y - player.h / 2;
                player.vy = 0;
                player.onGround = true;
                player.grounded = true;
                player.lastPlatIdx = platforms.indexOf(p);

                // Spike check
                if (p.hasSpike) {
                    player.vy = -200;
                    player.onGround = false;
                    player.expression = 'hurt';
                    player.exprTimer = 0.5;
                    Sound.playerHit();
                    GameUI.screenFlash('#ff1744');
                    addParticles(player.x, player.y, '#ff1744', 8);
                    continue;
                }

                // Platform type effects
                if (p.type === BOUNCE) {
                    player.vy = MAX_JUMP * 0.8;
                    player.onGround = false;
                    player.expression = 'jump';
                    player.exprTimer = 0.4;
                    Sound.stepBonus();
                    addParticles(player.x, p.y, '#76ff03', 8);
                } else if (p.type === CRUMBLE && !p.crumbling) {
                    p.crumbling = true;
                    p.crumbleTimer = 0.5;
                    Sound.stackFall();
                }

                // Track highest platform
                if (p.idx > maxPlatIndex) {
                    maxPlatIndex = p.idx;
                    score = maxPlatIndex;
                    if (p.isCheckpoint) {
                        checkpointY = p.y;
                        Sound.roundClear();
                        addParticles(player.x, player.y, '#ffea00', 15);
                        player.expression = 'happy';
                        player.exprTimer = 1;
                        GameUI.screenFlash('#ffea00');
                        floatingTexts.push({ text: 'CHECKPOINT!', x: W / 2, y: H * 0.35, life: 2.5, color: '#ffea00' });
                    }
                }

                break;
            }
        }
    }

    // Track height
    const height = -player.y;
    if (height > maxHeight) maxHeight = height;

    // Expression timer
    if (player.exprTimer > 0) {
        player.exprTimer -= dt;
        if (player.exprTimer <= 0) player.expression = 'normal';
    }

    // Falling detection - if fallen way below checkpoint, reset to checkpoint
    if (player.y > checkpointY + H * 1.2) {
        if (maxPlatIndex <= 5) {
            // Still near the start, just reset to first platform
            player.x = platforms[0] ? platforms[0].x + platforms[0].w / 2 : W / 2;
            player.y = platforms[0] ? platforms[0].y - player.h : 0;
            player.vy = 0;
            player.vx = 0;
            player.onGround = true;
            player.grounded = true;
            Sound.playerHit();
            GameUI.screenFlash('#ff1744');
            screenShake = 10;
            floatingTexts.push({ text: 'FELL!', x: W / 2, y: H * 0.4, life: 2.0, color: '#ff1744' });
        } else {
            // Find checkpoint platform and reset there
            const cpPlat = platforms.reduce((best, p) => (!best || Math.abs(p.y - checkpointY) < Math.abs(best.y - checkpointY)) ? p : best, null) || platforms[0];
            if (cpPlat) {
                player.x = cpPlat.x + cpPlat.w / 2;
                player.y = cpPlat.y - player.h;
                player.vy = 0;
                player.vx = 0;
                player.onGround = true;
                player.grounded = true;
                player.expression = 'sad';
                player.exprTimer = 1.5;
                Sound.playerHit();
                GameUI.screenFlash('#ff1744');
                screenShake = 10;
                floatingTexts.push({ text: 'FELL!', x: W / 2, y: H * 0.4, life: 2.0, color: '#ff1744' });
                // Snap camera immediately
                camera.y = cpPlat.y - H * 0.4;
                camera.targetY = camera.y;
            }
        }
    }

    // Absolute failsafe - if somehow falling infinitely
    if (player.y > 50000) {
        endGame();
    }

    // Camera
    camera.targetY = player.y - H * 0.4;
    camera.y += (camera.targetY - camera.y) * 0.08;

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.05;
        p.life -= dt * 2;
        if (p.life <= 0) particles.splice(i, 1);
    }

    // Floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
        floatingTexts[i].life -= dt;
        if (floatingTexts[i].life <= 0) floatingTexts.splice(i, 1);
    }
}

function drawPlayer(py) {
    const px = player.x;
    const screenY = py;
    const t = performance.now() * 0.005;

    ctx.save();
    ctx.translate(px, screenY);

    // Squash/stretch
    let sx = 1, sy = 1;
    if (player.charging) {
        const c = player.chargeTime / MAX_CHARGE;
        sx = 1 + c * 0.2;
        sy = 1 - c * 0.15;
    }
    if (!player.onGround && player.vy < -100) { sx = 0.85; sy = 1.15; }
    if (!player.onGround && player.vy > 100) { sx = 1.1; sy = 0.9; }
    ctx.scale(sx * player.facing, sy);

    // Body
    ctx.fillStyle = '#ffea00';
    ctx.shadowColor = '#ffea00';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.roundRect(-player.w / 2, -player.h / 2, player.w, player.h, 4);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Face direction (always face right in local space, flip handles facing)
    const eyeX1 = 1, eyeX2 = 6;
    const eyeY = -3;
    const eyeSize = 3;

    // Eyes
    ctx.fillStyle = '#000';
    if (player.expression === 'happy') {
        // Happy ^_^
        ctx.beginPath();
        ctx.arc(eyeX1, eyeY, eyeSize, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(eyeX2, eyeY, eyeSize, Math.PI, 0);
        ctx.stroke();
    } else if (player.expression === 'hurt' || player.expression === 'sad') {
        // X_X or T_T
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('x', eyeX1, eyeY + 2);
        ctx.fillText('x', eyeX2, eyeY + 2);
    } else if (player.expression === 'jump') {
        // O_O
        ctx.beginPath(); ctx.arc(eyeX1, eyeY, eyeSize, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(eyeX2, eyeY, eyeSize, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(eyeX1 + 1, eyeY - 1, 1, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(eyeX2 + 1, eyeY - 1, 1, 0, Math.PI * 2); ctx.fill();
    } else {
        // Normal dots
        ctx.beginPath(); ctx.arc(eyeX1, eyeY, 2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(eyeX2, eyeY, 2, 0, Math.PI * 2); ctx.fill();
    }

    // Mouth
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    if (player.expression === 'happy') {
        ctx.beginPath(); ctx.arc(3.5, 2, 3, 0, Math.PI); ctx.stroke();
    } else if (player.expression === 'sad' || player.expression === 'hurt') {
        ctx.beginPath(); ctx.arc(3.5, 6, 3, Math.PI, 0); ctx.stroke();
    } else {
        ctx.beginPath(); ctx.moveTo(1, 3); ctx.lineTo(6, 3); ctx.stroke();
    }

    // Charge indicator
    if (player.charging) {
        const c = player.chargeTime / MAX_CHARGE;
        ctx.fillStyle = `rgba(255,${Math.floor(255 * (1 - c))},0,${0.3 + c * 0.5})`;
        ctx.fillRect(-player.w / 2 - 2, player.h / 2 + 3, player.w * c + 4, 3);
    }

    ctx.restore();
}

function render() {
    ctx.fillStyle = '#0a0a14';
    ctx.fillRect(0, 0, W, H);

    if (state === GUIDE) { GameGuide.drawGuide(ctx, canvas, 'jump-king'); return; }
    if (state === MENU) {
        GameUI.drawMenu(ctx, W, H, {
            title: 'JUMP KING',
            subtitle: 'Climb to the top!',
            color: '#ffea00',
            icon: '👑',
            controlLines: ['Hold SPACE = Charge jump', '←→ = Move / Air control', 'Touch left/right = Move', 'Touch & hold = Charge jump']
        });
        return;
    }

    if (state === PLAYING || state === GAMEOVER) {
        ctx.save();
        ctx.translate(0, -camera.y);

        // Background stars parallax
        const t = performance.now() * 0.001;
        for (let i = 0; i < 30; i++) {
            const sx = ((i * 73.7) % W);
            const sy = ((i * 127.3 + camera.y * 0.1) % (H * 3)) - H;
            const brightness = 0.1 + Math.sin(t + i) * 0.05;
            ctx.fillStyle = `rgba(255,255,255,${brightness})`;
            ctx.beginPath();
            ctx.arc(sx, sy + camera.y, 1, 0, Math.PI * 2);
            ctx.fill();
        }

        // Height markers
        for (let h = 0; h > -20000; h -= 200) {
            const sy = h;
            if (sy > camera.y + H || sy < camera.y - 50) continue;
            ctx.fillStyle = 'rgba(255,255,255,0.05)';
            ctx.fillRect(0, sy, W, 1);
            ctx.fillStyle = 'rgba(255,255,255,0.1)';
            ctx.font = '7px monospace';
            ctx.textAlign = 'left';
            ctx.fillText(Math.abs(Math.floor(h / 10)) + 'm', 5, sy - 3);
        }

        // Platforms
        for (const p of platforms) {
            if (p.y < -99990) continue;
            const sy = p.y;
            if (sy > camera.y + H + 20 || sy < camera.y - 20) continue;

            const col = PLAT_COLORS[p.type];
            ctx.fillStyle = col;
            ctx.shadowColor = col;
            ctx.shadowBlur = p.isCheckpoint ? 12 : 4;

            if (p.crumbling) {
                ctx.globalAlpha = p.crumbleTimer / 0.5;
                // Shake
                ctx.fillRect(p.x + (Math.random() - 0.5) * 4, sy, p.w, p.h);
                ctx.globalAlpha = 1;
            } else {
                ctx.beginPath();
                ctx.roundRect(p.x, sy, p.w, p.h, 3);
                ctx.fill();
            }
            ctx.shadowBlur = 0;

            // Checkpoint flag
            if (p.isCheckpoint) {
                ctx.fillStyle = '#ffea00';
                ctx.font = '10px serif';
                ctx.textAlign = 'center';
                ctx.fillText('🚩', p.x + p.w / 2, sy - 5);
            }

            // Spikes
            if (p.hasSpike) {
                ctx.fillStyle = '#ff1744';
                const spikes = Math.floor(p.w / 10);
                for (let i = 0; i < spikes; i++) {
                    const sx = p.x + 5 + i * (p.w / spikes);
                    ctx.beginPath();
                    ctx.moveTo(sx - 3, sy);
                    ctx.lineTo(sx, sy - 6);
                    ctx.lineTo(sx + 3, sy);
                    ctx.fill();
                }
            }

            // Moving platform arrows
            if (p.type === MOVING) {
                ctx.fillStyle = 'rgba(255,255,255,0.3)';
                ctx.font = '8px monospace';
                ctx.textAlign = 'center';
                ctx.fillText('◄►', p.x + p.w / 2, sy + 8);
            }

            // Bounce indicator
            if (p.type === BOUNCE) {
                ctx.strokeStyle = '#76ff03';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(p.x + 5, sy + 8);
                ctx.lineTo(p.x + p.w / 2, sy + 3);
                ctx.lineTo(p.x + p.w - 5, sy + 8);
                ctx.stroke();
            }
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

        // Player
        drawPlayer(player.y);

        ctx.restore();

        // HUD (fixed position)
        GameUI.drawScoreHUD(ctx, W, score, { label: 'FLOOR' });

        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('FLOOR ' + score, W / 2, 24);

        // Height meter
        ctx.fillStyle = '#ffea00';
        ctx.font = '9px monospace';
        ctx.textAlign = 'right';
        ctx.fillText('MAX: ' + maxPlatIndex, W - 10, 24);
        ctx.fillText(Math.floor(maxHeight / 10) + 'm', W - 10, 38);

        // Charge bar
        if (player.charging) {
            const barW = 80, barH = 6;
            const barX = W / 2 - barW / 2, barY = H - 30;
            ctx.fillStyle = '#1a1a2e';
            ctx.fillRect(barX, barY, barW, barH);
            const c = player.chargeTime / MAX_CHARGE;
            const cColor = c > 0.8 ? '#ff1744' : c > 0.5 ? '#ffea00' : '#76ff03';
            ctx.fillStyle = cColor;
            ctx.shadowColor = cColor;
            ctx.shadowBlur = 6;
            ctx.fillRect(barX, barY, barW * c, barH);
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#fff';
            ctx.font = '8px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('POWER', W / 2, barY - 4);
        }

        // Floating texts
        for (const ft of floatingTexts) {
            const alpha = Math.min(1, ft.life);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = ft.color;
            ctx.shadowColor = ft.color;
            ctx.shadowBlur = 15;
            ctx.font = 'bold 22px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(ft.text, ft.x, ft.y - (2.5 - ft.life) * 15);
            ctx.shadowBlur = 0;
        }
        ctx.globalAlpha = 1;

        GameUI.drawFlash(ctx, W, H);
    }

    if (state === GAMEOVER) {
        const grades = GameUI.STANDARD_GRADES(150, 100, 65, 35, 15);
        const g = GameUI.getGrade(score, grades);
        GameUI.drawGameOver(ctx, W, H, {
            score,
            stats: [
                `Max Height: ${Math.floor(maxHeight / 10)}m`,
                `Time: ${Math.floor(gameTimer)}s`,
            ],
            grade: g.grade,
            gradeColor: g.color,
            color: '#ffea00'
        });
    }
}

// No traditional game over - the game is endless climbing
// But we need a way to end. Let's say after reaching platform 200 or giving up
// Actually per spec: GAMEOVER state exists, let's add a give-up or time limit isn't specified
// We'll make it so reaching the top (plat 200) triggers game over with high score
// Or falling below the starting platform after having climbed

function checkGameEnd() {
    if (maxPlatIndex >= 200) {
        endGame();
    }
}

function endGame() {
    state = GAMEOVER;
    Sound.death();
    ArcadeSystem.submitScore('jump-king', score);
}

function gameLoop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;
    GameUI.tick();
    update(dt);
    if (state === PLAYING) checkGameEnd();
    render();
    requestAnimationFrame(gameLoop);
}

lastTime = performance.now();
requestAnimationFrame(gameLoop);

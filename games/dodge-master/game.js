// ═══════════════════════════════════════════════════════════════
// DODGE MASTER - Survival Arcade
// Gradual pattern introduction | Graze system | Deadline | Items
// ═══════════════════════════════════════════════════════════════

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;

const STATE = { GUIDE: -1, MENU: 0, PLAYING: 1, GAMEOVER: 2 };
let gameState = STATE.GUIDE;

// ─── Game State ───
let score, survivalTime, frameCount, player;
let obstacles, particles, warnings, powerups, dashTrail;
let screenShake, slowMo, slowMoTimer, dashCooldown;
let grazeCombo, totalGrazes;
let deadline; // rising death line
let patternIntro; // tracks which patterns have been introduced
let itemTimer;
let lastTime;

// ─── Phase System ───
function getPhase(elapsed) {
    // elapsed in seconds
    if (elapsed < 8)   return { phase: 1, spawnRate: 90, speedMult: 0.6, patterns: ['ball_slow'] };
    if (elapsed < 18)  return { phase: 2, spawnRate: 65, speedMult: 0.75, patterns: ['ball', 'ball_warned'] };
    if (elapsed < 30)  return { phase: 3, spawnRate: 55, speedMult: 0.85, patterns: ['ball', 'beam_h'] };
    if (elapsed < 45)  return { phase: 4, spawnRate: 45, speedMult: 0.95, patterns: ['ball', 'beam_h', 'beam_v'] };
    if (elapsed < 65)  return { phase: 5, spawnRate: 40, speedMult: 1.0, patterns: ['ball', 'beam_h', 'beam_v', 'ring'] };
    if (elapsed < 85)  return { phase: 6, spawnRate: 32, speedMult: 1.15, patterns: ['ball', 'beam_h', 'beam_v', 'ring', 'rain'] };
    if (elapsed < 110) return { phase: 7, spawnRate: 26, speedMult: 1.3, patterns: ['ball', 'beam_h', 'beam_v', 'ring', 'rain', 'laser_wall'] };
    return { phase: 8, spawnRate: Math.max(12, 22 - Math.floor((elapsed - 110) / 20)), speedMult: 1.4 + (elapsed - 110) * 0.005, patterns: ['ball', 'beam_h', 'beam_v', 'ring', 'rain', 'laser_wall'] };
}

// ─── Input ───
const keys = {};
const touch = { active: false, x: 0, y: 0 };

window.addEventListener('keydown', e => {
    keys[e.code] = true;
    e.preventDefault();
    if ((e.code === 'Enter' || e.code === 'Space') && gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    if ((e.code === 'Enter' || e.code === 'Space') && gameState === STATE.MENU) { startGame(); return; }
    if (gameState === STATE.GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
        if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && gameState === STATE.PLAYING) tryDash();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    if (gameState === STATE.MENU) { startGame(); return; }
    if (gameState === STATE.GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const t = e.touches[0];
        const cx = (t.clientX - rect.left) * (canvas.width / rect.width);
        const cy = (t.clientY - rect.top) * (canvas.height / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    const rect = canvas.getBoundingClientRect();
    const t = e.touches[0];
    touch.active = true;
    touch.x = (t.clientX - rect.left) * (canvas.width / rect.width);
    touch.y = (t.clientY - rect.top) * (canvas.height / rect.height);
    if (e.touches.length >= 2) tryDash();
}, { passive: false });
canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const t = e.touches[0];
    touch.x = (t.clientX - rect.left) * (canvas.width / rect.width);
    touch.y = (t.clientY - rect.top) * (canvas.height / rect.height);
}, { passive: false });
canvas.addEventListener('touchend', e => { if (e.touches.length === 0) touch.active = false; });

// ─── Player ───
function createPlayer() {
    return { x: canvas.width / 2, y: canvas.height - 120, invincible: 0, dashing: 0, size: 10, speed: 4, lives: 1 };
}

function tryDash() {
    if (dashCooldown > 0 || !player || gameState !== STATE.PLAYING) return;
    player.dashing = 8;
    player.invincible = 8;
    dashCooldown = 50;

    let dx = 0, dy = 0;
    if (keys['ArrowLeft'] || keys['KeyA']) dx = -1;
    if (keys['ArrowRight'] || keys['KeyD']) dx = 1;
    if (keys['ArrowUp'] || keys['KeyW']) dy = -1;
    if (keys['ArrowDown'] || keys['KeyS']) dy = 1;
    if (dx === 0 && dy === 0) dy = -1;

    const len = Math.sqrt(dx*dx + dy*dy) || 1;
    // Store afterimage before moving
    for (let j = 0; j < 3; j++) {
        dashTrail.push({ x: player.x + (dx/len)*50*(j/3), y: player.y + (dy/len)*50*(j/3), alpha: 0.5 - j*0.15, timer: 12 });
    }
    player.x += (dx/len) * 50;
    player.y += (dy/len) * 50;
    player.x = Math.max(player.size, Math.min(canvas.width - player.size, player.x));
    player.y = Math.max(player.size, Math.min(deadline - player.size - 5, player.y));

    Sound.dash();
    spawnParticles(player.x, player.y, '#00e5ff', 10, 4);
}

function updatePlayer() {
    if (!player) return;
    const spd = player.speed * (slowMo ? 1.3 : 1) * (player.dashing > 0 ? 0.3 : 1);

    if (touch.active) {
        const dx = touch.x - player.x;
        const dy = (touch.y - 30) - player.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist > 3) { player.x += (dx/dist) * spd * 1.3; player.y += (dy/dist) * spd * 1.3; }
    } else {
        let dx = 0, dy = 0;
        if (keys['ArrowLeft'] || keys['KeyA']) dx = -1;
        if (keys['ArrowRight'] || keys['KeyD']) dx = 1;
        if (keys['ArrowUp'] || keys['KeyW']) dy = -1;
        if (keys['ArrowDown'] || keys['KeyS']) dy = 1;
        if (dx && dy) { dx *= 0.707; dy *= 0.707; }
        player.x += dx * spd; player.y += dy * spd;
    }

    player.x = Math.max(player.size, Math.min(canvas.width - player.size, player.x));
    player.y = Math.max(player.size, Math.min(canvas.height - player.size, player.y));

    if (player.invincible > 0) player.invincible--;
    if (player.dashing > 0) player.dashing--;
    if (dashCooldown > 0) dashCooldown--;

    // Trail
    if (frameCount % 2 === 0) {
        dashTrail.push({ x: player.x, y: player.y, alpha: 0.4, timer: 10 });
        if (dashTrail.length > 12) dashTrail.shift();
    }

    // Slow mo
    if (slowMo) {
        slowMoTimer--;
        if (slowMoTimer <= 0) slowMo = false;
    }

    // Deadline collision
    if (player.y + player.size >= deadline) {
        hitPlayer();
    }
}

function drawPlayer() {
    if (!player) return;

    // Trail
    for (let i = dashTrail.length - 1; i >= 0; i--) {
        const t = dashTrail[i];
        t.timer--;
        if (t.timer <= 0) { dashTrail.splice(i, 1); continue; }
        ctx.globalAlpha = (t.timer / 12) * 0.2;
        ctx.fillStyle = '#00e5ff';
        ctx.beginPath(); ctx.arc(t.x, t.y, player.size * 0.7, 0, Math.PI*2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (player.invincible > 0 && Math.floor(player.invincible/2) % 2 === 0) ctx.globalAlpha = 0.3;

    // Body
    ctx.fillStyle = player.dashing > 0 ? '#fff' : '#00e5ff';
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.size, 0, Math.PI*2);
    ctx.fill();

    // Inner
    ctx.fillStyle = '#fff';
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.size * 0.4, 0, Math.PI*2);
    ctx.fill();

    ctx.globalAlpha = 1; ctx.shadowBlur = 0;

    // Graze aura when combo active
    if (grazeCombo > 0) {
        ctx.strokeStyle = '#00e5ff';
        ctx.globalAlpha = 0.2 + Math.sin(frameCount * 0.2) * 0.1;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.size + 15, 0, Math.PI*2);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
}

// ─── Obstacle Spawning ───
function spawnObstacle(type, phaseInfo) {
    const sm = phaseInfo.speedMult;

    switch (type) {
        case 'ball_slow': {
            const o = { type: 'ball', x: Math.random() * (canvas.width - 40) + 20, y: -15, vx: (Math.random()-0.5)*1, vy: 1.2 + Math.random()*0.8, size: 7 + Math.random()*4, color: '#ff1744', grazed: false };
            obstacles.push(o);
            break;
        }
        case 'ball_warned':
        case 'ball': {
            const o = { type: 'ball', x: Math.random() * canvas.width, y: -15, vx: (Math.random()-0.5)*2, vy: (1.5 + Math.random()*1.5) * sm, size: 7 + Math.random()*7, color: '#ff1744', grazed: false };
            obstacles.push(o);
            break;
        }
        case 'beam_h': {
            const y = 50 + Math.random() * (canvas.height * 0.5);
            const dir = Math.random() > 0.5 ? 1 : -1;
            const w = 160 + Math.random()*60;
            // Warning
            warnings.push({ x: dir > 0 ? 25 : canvas.width - 25, y, timer: 90, maxTimer: 90, color: '#d500f9', text: '!' });
            // Delayed spawn
            obstacles.push({ type: 'beam', x: dir > 0 ? -w : canvas.width + w, y, vx: dir * (3 + sm), vy: 0, w, h: 8, color: '#d500f9', grazed: false, delay: 90 });
            break;
        }
        case 'beam_v': {
            const x = 30 + Math.random() * (canvas.width - 60);
            const h = 160 + Math.random()*60;
            warnings.push({ x, y: 25, timer: 90, maxTimer: 90, color: '#ff9100', text: '!' });
            obstacles.push({ type: 'beam', x, y: -h, vx: 0, vy: (3 + sm), w: 8, h, color: '#ff9100', grazed: false, delay: 90 });
            break;
        }
        case 'ring': {
            const cx = 40 + Math.random() * (canvas.width - 80);
            const cy = 80 + Math.random() * (canvas.height * 0.45);
            obstacles.push({ type: 'ring', x: cx, y: cy, radius: 0, maxRadius: 50 + sm * 10, growSpeed: 0.8 + sm * 0.3, color: '#ff1744', phase: 'grow', holdTimer: 25, grazed: false });
            break;
        }
        case 'rain': {
            const count = 4 + Math.floor(sm * 2);
            for (let i = 0; i < count; i++) {
                obstacles.push({ type: 'ball', x: Math.random() * canvas.width, y: -15 - i * 25, vx: 0, vy: (3.5 + sm * 0.5), size: 4, color: '#ffea00', grazed: false });
            }
            break;
        }
        case 'laser_wall': {
            // Horizontal line sweeping across screen with a gap
            const gapX = 40 + Math.random() * (canvas.width - 120);
            const gapW = 55 + Math.random() * 25;
            const dir = Math.random() > 0.5 ? 1 : -1;
            const y = dir > 0 ? -10 : canvas.height + 10;
            obstacles.push({ type: 'laser_wall', x: 0, y, vy: dir > 0 ? (2 + sm) : -(2 + sm), gapX, gapW, color: '#ff1744', grazed: false, w: canvas.width, h: 6 });
            // Warning
            warnings.push({ x: canvas.width/2, y: dir > 0 ? 30 : canvas.height - 30, timer: 60, maxTimer: 60, color: '#ff1744', text: 'LASER!' });
            break;
        }
    }
}

// ─── Pattern intro tracking ───
const PATTERN_NAMES = {
    'beam_h': 'HORIZONTAL BEAM',
    'beam_v': 'VERTICAL BEAM',
    'ring': 'EXPANDING RING',
    'rain': 'RAIN',
    'laser_wall': 'LASER WALL',
};

function checkNewPattern(type) {
    if (PATTERN_NAMES[type] && !patternIntro[type]) {
        patternIntro[type] = { timer: 60, name: PATTERN_NAMES[type] };
        return true;
    }
    return false;
}

// ─── Obstacle Update ───
function updateObstacles() {
    const speedMult = slowMo ? 0.4 : 1;

    for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];

        // Delayed obstacles
        if (o.delay && o.delay > 0) {
            o.delay -= speedMult;
            continue;
        }

        if (o.type === 'ball' || o.type === 'beam') {
            o.x += o.vx * speedMult;
            o.y += o.vy * speedMult;
            if (o.y > canvas.height + 60 || o.y < -260 || o.x > canvas.width + 260 || o.x < -260) {
                obstacles.splice(i, 1); continue;
            }
        } else if (o.type === 'ring') {
            if (o.phase === 'grow') {
                o.radius += o.growSpeed * speedMult;
                if (o.radius >= o.maxRadius) { o.phase = 'hold'; }
            } else if (o.phase === 'hold') {
                o.holdTimer -= speedMult;
                if (o.holdTimer <= 0) o.phase = 'shrink';
            } else {
                o.radius -= o.growSpeed * 2 * speedMult;
                if (o.radius <= 0) { obstacles.splice(i, 1); continue; }
            }
        } else if (o.type === 'laser_wall') {
            o.y += o.vy * speedMult;
            if (o.y > canvas.height + 20 || o.y < -20) {
                obstacles.splice(i, 1); continue;
            }
        }

        // Collision
        if (player && player.invincible <= 0) {
            let hit = false;
            let grazeDist = Infinity;

            if (o.type === 'ball') {
                const dx = o.x - player.x, dy = o.y - player.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                hit = dist < o.size + player.size - 2;
                grazeDist = dist - o.size - player.size;
            } else if (o.type === 'beam') {
                const px = player.x, py = player.y, ps = player.size;
                hit = px + ps > o.x - o.w/2 && px - ps < o.x + o.w/2 &&
                      py + ps > o.y - o.h/2 && py - ps < o.y + o.h/2;
                // Graze distance for beams
                if (!hit) {
                    const cx = Math.max(o.x - o.w/2, Math.min(o.x + o.w/2, px));
                    const cy = Math.max(o.y - o.h/2, Math.min(o.y + o.h/2, py));
                    grazeDist = Math.sqrt((px-cx)*(px-cx) + (py-cy)*(py-cy)) - ps;
                }
            } else if (o.type === 'ring') {
                const dx = o.x - player.x, dy = o.y - player.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                const ringInner = o.radius - 5, ringOuter = o.radius + 5;
                hit = dist > ringInner - player.size && dist < ringOuter + player.size;
                if (!hit) {
                    grazeDist = Math.min(Math.abs(dist - ringInner), Math.abs(dist - ringOuter)) - player.size;
                }
            } else if (o.type === 'laser_wall') {
                const py = player.y, ps = player.size, px = player.x;
                const inYRange = py + ps > o.y - o.h/2 && py - ps < o.y + o.h/2;
                const inGap = px > o.gapX && px < o.gapX + o.gapW;
                hit = inYRange && !inGap;
                if (!hit && inYRange) {
                    grazeDist = Math.min(Math.abs(px - o.gapX), Math.abs(px - o.gapX - o.gapW)) - ps;
                } else if (!hit) {
                    grazeDist = Math.abs(py - o.y) - o.h/2 - ps;
                }
            }

            // Graze detection (within 15px but not hitting)
            if (!hit && grazeDist > 0 && grazeDist < 15 && !o.grazed) {
                o.grazed = true;
                grazeCombo++;
                totalGrazes++;
                Sound.graze();
                // Graze spark particles
                const angle = Math.atan2(player.y - (o.y || 0), player.x - (o.x || 0));
                for (let j = 0; j < 4; j++) {
                    const a = angle + (Math.random() - 0.5) * 1.5;
                    particles.push({ x: player.x, y: player.y, vx: Math.cos(a)*3, vy: Math.sin(a)*3, life: 15, maxLife: 15, color: '#00e5ff', size: 2 });
                }
            }

            if (hit) {
                hitPlayer();
            }
        }
    }

    // Update warnings
    for (let i = warnings.length - 1; i >= 0; i--) {
        warnings[i].timer--;
        if (warnings[i].timer <= 0) warnings.splice(i, 1);
    }

    // Update pattern intro timers
    for (const key in patternIntro) {
        if (patternIntro[key] && patternIntro[key].timer > 0) {
            patternIntro[key].timer--;
        }
    }
}

function drawObstacles() {
    for (const o of obstacles) {
        if (o.delay && o.delay > 0) continue;

        if (o.type === 'ball') {
            ctx.fillStyle = o.color;
            ctx.shadowColor = o.color;
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.arc(o.x, o.y, o.size, 0, Math.PI*2);
            ctx.fill();
        } else if (o.type === 'beam') {
            ctx.fillStyle = o.color;
            ctx.shadowColor = o.color;
            ctx.shadowBlur = 10;
            ctx.fillRect(o.x - o.w/2, o.y - o.h/2, o.w, o.h);
        } else if (o.type === 'ring') {
            ctx.strokeStyle = o.color;
            ctx.shadowColor = o.color;
            ctx.shadowBlur = 8;
            ctx.lineWidth = 6;
            ctx.globalAlpha = o.phase === 'grow' ? 0.4 + (o.radius / o.maxRadius) * 0.6 : 1;
            ctx.beginPath();
            ctx.arc(o.x, o.y, Math.max(1, o.radius), 0, Math.PI*2);
            ctx.stroke();
            ctx.globalAlpha = 1;
        } else if (o.type === 'laser_wall') {
            // Draw the laser wall with a gap
            ctx.fillStyle = o.color;
            ctx.shadowColor = o.color;
            ctx.shadowBlur = 12;
            // Left segment
            if (o.gapX > 0) {
                ctx.fillRect(0, o.y - o.h/2, o.gapX, o.h);
            }
            // Right segment
            if (o.gapX + o.gapW < canvas.width) {
                ctx.fillRect(o.gapX + o.gapW, o.y - o.h/2, canvas.width - o.gapX - o.gapW, o.h);
            }
            // Gap indicator
            ctx.strokeStyle = '#76ff03';
            ctx.shadowColor = '#76ff03';
            ctx.shadowBlur = 6;
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(o.gapX, o.y - o.h/2 - 3); ctx.lineTo(o.gapX, o.y + o.h/2 + 3);
            ctx.moveTo(o.gapX + o.gapW, o.y - o.h/2 - 3); ctx.lineTo(o.gapX + o.gapW, o.y + o.h/2 + 3);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    }
    ctx.shadowBlur = 0;

    // Warnings
    for (const w of warnings) {
        const flash = Math.sin(w.timer * 0.3) > 0 ? 0.9 : 0.4;
        ctx.globalAlpha = flash;
        ctx.fillStyle = w.color;
        ctx.font = 'bold 16px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(w.text, w.x, w.y + 6);
        ctx.globalAlpha = 1;
    }

    // Pattern intro "NEW!" indicators
    for (const key in patternIntro) {
        const pi = patternIntro[key];
        if (pi && pi.timer > 0) {
            ctx.globalAlpha = pi.timer / 60;
            ctx.fillStyle = '#76ff03';
            ctx.shadowColor = '#76ff03';
            ctx.shadowBlur = 10;
            ctx.font = 'bold 16px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`NEW: ${pi.name}!`, canvas.width/2, canvas.height/2 - 50);
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 1;
        }
    }
}

// ─── Deadline ───
function updateDeadline() {
    const elapsed = survivalTime / 60;
    // Starts slow, accelerates
    deadline -= (0.1 + elapsed * 0.002) * (slowMo ? 0.4 : 1) / 60; // per frame
    // Actually rises from bottom, so deadline starts at canvas.height and decreases
    // Wait, deadline should go UP (decrease in y), making play area smaller
}

function drawDeadline() {
    if (deadline >= canvas.height) return;

    // Danger zone below deadline
    const grad = ctx.createLinearGradient(0, deadline, 0, canvas.height);
    grad.addColorStop(0, 'rgba(255,23,68,0.3)');
    grad.addColorStop(1, 'rgba(255,23,68,0.05)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, deadline, canvas.width, canvas.height - deadline);

    // Line
    ctx.strokeStyle = '#ff1744';
    ctx.shadowColor = '#ff1744';
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(0, deadline);
    ctx.lineTo(canvas.width, deadline);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;

    // Label
    ctx.fillStyle = '#ff1744';
    ctx.font = '8px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('DANGER', 5, deadline - 4);
}

// ─── Powerups ───
function spawnPowerup() {
    const types = ['shrink', 'slow', 'life', 'speed', 'dash_reset'];
    const type = types[Math.floor(Math.random() * types.length)];
    const colors = { shrink: '#76ff03', slow: '#d500f9', life: '#ff1744', speed: '#ffea00', dash_reset: '#00e5ff' };
    powerups.push({ x: 30 + Math.random() * (canvas.width - 60), y: -15, vy: 1.5, type, color: colors[type], timer: 0 });
}

function updatePowerups() {
    for (let i = powerups.length - 1; i >= 0; i--) {
        const pw = powerups[i];
        pw.y += pw.vy * (slowMo ? 0.4 : 1);
        pw.timer++;
        if (pw.y > canvas.height + 20) { powerups.splice(i, 1); continue; }
        if (player && Math.abs(pw.x - player.x) < 18 && Math.abs(pw.y - player.y) < 18) {
            switch (pw.type) {
                case 'shrink':
                    player.size = Math.max(5, player.size - 3);
                    setTimeout(() => { if (player) player.size = Math.min(10, player.size + 3); }, 8000);
                    break;
                case 'slow':
                    slowMo = true;
                    slowMoTimer = 180; // 3 seconds
                    break;
                case 'life':
                    player.lives++;
                    break;
                case 'speed':
                    player.speed = Math.min(7, player.speed + 0.5);
                    break;
                case 'dash_reset':
                    dashCooldown = 0;
                    break;
            }
            Sound.pickup();
            spawnParticles(pw.x, pw.y, pw.color, 10, 3);
            powerups.splice(i, 1);
        }
    }
}

function drawPowerups() {
    for (const pw of powerups) {
        const pulse = Math.sin(pw.timer * 0.1) * 2;
        ctx.save();
        ctx.translate(pw.x, pw.y);
        ctx.rotate(pw.timer * 0.05);
        ctx.strokeStyle = pw.color;
        ctx.shadowColor = pw.color;
        ctx.shadowBlur = 8;
        ctx.lineWidth = 2;
        const s = 8 + pulse;
        ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0); ctx.closePath(); ctx.stroke();
        ctx.restore();
        const syms = { shrink: '↓', slow: '◎', life: '♥', speed: '↑', dash_reset: '»' };
        ctx.fillStyle = pw.color;
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(syms[pw.type], pw.x, pw.y + 4);
    }
    ctx.shadowBlur = 0;
}

// ─── Particles ───
function spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, s = Math.random() * speed + 1;
        particles.push({ x, y, vx: Math.cos(a)*s, vy: Math.sin(a)*s, life: 20 + Math.random()*10, maxLife: 30, color: color || '#fff', size: Math.random()*3+1 });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy; p.vx *= 0.96; p.vy *= 0.96; p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size/2, p.y - p.size/2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
}

// ─── Damage ───
function hitPlayer() {
    if (!player || player.invincible > 0) return;
    player.lives--;
    grazeCombo = 0;
    Sound.playerHit();
    spawnParticles(player.x, player.y, '#ff1744', 15, 4);
    screenShake = 12;

    if (player.lives <= 0) {
        gameOver();
    } else {
        player.invincible = 60;
    }
}

function gameOver() {
    gameState = STATE.GAMEOVER;
    Sound.death();
    spawnParticles(player.x, player.y, '#ff1744', 25, 5);
    screenShake = 15;
    const seconds = survivalTime / 60;
    const grazeMult = 1 + grazeCombo * 0.15;
    score = Math.floor(seconds * 10 * Math.min(5, grazeMult)) + totalGrazes * 3;
    ArcadeSystem.submitScore('dodge-master', score);
}

// ─── UI ───
function drawUI() {
    const seconds = (survivalTime / 60).toFixed(1);
    const elapsed = survivalTime / 60;

    // Time
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${seconds}s`, canvas.width/2, 28);

    // Score
    const grazeMult = Math.min(5, 1 + grazeCombo * 0.15);
    const currentScore = Math.floor(elapsed * 10 * grazeMult) + totalGrazes * 3;
    ctx.fillStyle = '#00e5ff';
    ctx.font = '12px monospace';
    ctx.fillText(`${currentScore} PTS`, canvas.width/2, 48);

    // Graze combo
    if (grazeCombo > 0) {
        ctx.fillStyle = '#00e5ff';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 6;
        ctx.font = '10px monospace';
        ctx.fillText(`GRAZE x${grazeCombo} (x${grazeMult.toFixed(1)})`, canvas.width/2, 66);
        ctx.shadowBlur = 0;
    }

    // Lives
    ctx.fillStyle = '#ff1744';
    ctx.font = '14px monospace';
    ctx.textAlign = 'left';
    if (player) ctx.fillText('\u2665'.repeat(player.lives), 10, 25);

    // Dash cooldown
    ctx.textAlign = 'right';
    ctx.fillStyle = dashCooldown > 0 ? '#555' : '#00e5ff';
    ctx.font = '9px monospace';
    ctx.fillText(dashCooldown > 0 ? `DASH ${Math.ceil(dashCooldown/60*10)/10}s` : 'DASH READY', canvas.width - 10, 25);

    // Phase
    const phaseInfo = getPhase(elapsed);
    ctx.fillStyle = '#555';
    ctx.font = '8px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`PHASE ${phaseInfo.phase}`, canvas.width - 10, canvas.height - 10);

    // Slow mo overlay
    if (slowMo) {
        ctx.fillStyle = 'rgba(128,0,255,0.08)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#d500f9';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`SLOW MO ${(slowMoTimer / 60).toFixed(1)}s`, canvas.width/2, canvas.height - 15);
    }
}

// ─── Screens ───
function drawMenuScreen() {
    GameUI.tick();
    const controlLines = [
        'WASD / ARROWS = MOVE',
        'SHIFT / 2-FINGER = DASH',
        'TOUCH TO MOVE ON MOBILE',
        'GRAZE ENEMIES FOR BONUS!',
    ];
    GameUI.drawMenu(ctx, 400, 650, {
        title: 'DODGE MASTER',
        subtitle: 'SURVIVAL ARCADE',
        color: '#d500f9',
        icon: '\uD83D\uDC80',
        controlLines,
    });
}

function drawGameOverScreen() {
    GameUI.tick();
    const seconds = (survivalTime / 60).toFixed(1);

    let grade, gradeColor;
    if (score >= 200) { grade = 'S+'; gradeColor = '#ffea00'; }
    else if (score >= 150) { grade = 'S'; gradeColor = '#ffea00'; }
    else if (score >= 100) { grade = 'A'; gradeColor = '#76ff03'; }
    else if (score >= 60) { grade = 'B'; gradeColor = '#00e5ff'; }
    else if (score >= 30) { grade = 'C'; gradeColor = '#ff9100'; }
    else { grade = 'D'; gradeColor = '#ff1744'; }

    const phaseInfo = getPhase(survivalTime / 60);
    const stats = [
        `SURVIVED: ${seconds} SEC`,
        `PHASE ${phaseInfo.phase} REACHED`,
        `TOTAL GRAZES: ${totalGrazes}`,
        `MAX GRAZE COMBO: ${grazeCombo}`,
    ];

    GameUI.drawGameOver(ctx, 400, 650, {
        score,
        stats,
        grade,
        gradeColor,
        color: '#d500f9',
    });
}

// ─── Game Flow ───
function startGame() {
    player = createPlayer();
    obstacles = []; particles = []; warnings = []; powerups = []; dashTrail = [];
    score = 0; survivalTime = 0; frameCount = 0;
    screenShake = 0; slowMo = false; slowMoTimer = 0; dashCooldown = 0;
    grazeCombo = 0; totalGrazes = 0;
    deadline = canvas.height + 50; // starts below screen
    patternIntro = {};
    itemTimer = 0;
    lastTime = performance.now();
    gameState = STATE.PLAYING;
    Sound.gameStart();
}

// ─── Main Loop ───
let _loopLastTime = performance.now();

function gameLoop() {
    GameUI.tick();
    const now = performance.now();
    const dt = Math.min((now - _loopLastTime) / 1000, 0.05);
    _loopLastTime = now;
    frameCount++;

    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Grid background
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    const gridSize = 40;
    const scrollY = (frameCount * 0.5) % gridSize;
    for (let y = -gridSize + scrollY; y < canvas.height; y += gridSize) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }
    for (let x = 0; x < canvas.width; x += gridSize) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }

    ctx.save();
    if (screenShake > 0) {
        ctx.translate((Math.random()-0.5)*screenShake, (Math.random()-0.5)*screenShake);
        screenShake *= 0.85;
        if (screenShake < 0.5) screenShake = 0;
    }

    switch (gameState) {
        case STATE.GUIDE:
            GameGuide.drawGuide(ctx, canvas, 'dodge-master');
            break;
        case STATE.MENU:
            drawMenuScreen();
            break;
        case STATE.PLAYING: {
            survivalTime++;
            const elapsed = survivalTime / 60;
            const phaseInfo = getPhase(elapsed);

            // Spawn obstacles based on phase
            if (frameCount % phaseInfo.spawnRate === 0) {
                const availablePatterns = phaseInfo.patterns;
                const pattern = availablePatterns[Math.floor(Math.random() * availablePatterns.length)];
                checkNewPattern(pattern);
                spawnObstacle(pattern, phaseInfo);
            }

            // Spawn items every 10 seconds
            itemTimer++;
            if (itemTimer >= 600) {
                itemTimer = 0;
                spawnPowerup();
            }

            // Update deadline
            deadline -= (0.1 + elapsed * 0.003);
            if (deadline < 100) deadline = 100; // minimum play area

            updatePlayer();
            updateObstacles();
            updateParticles();
            updatePowerups();

            drawDeadline();
            drawObstacles();
            drawPowerups();
            drawPlayer();
            drawParticles();
            drawUI();
            break;
        }
        case STATE.GAMEOVER:
            updateParticles();
            drawDeadline();
            drawParticles();
            drawGameOverScreen();
            break;
    }

    ctx.restore();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

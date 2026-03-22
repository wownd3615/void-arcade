// ═══════════════════════════════════════════════════════════════
// INFINITE STAIRS - Endless Stair Climber
// Tap left/right to climb! Don't fall!
// ═══════════════════════════════════════════════════════════════

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;

const STATE = { GUIDE: -1, MENU: 0, PLAYING: 1, GAMEOVER: 2 };
let gameState = STATE.GUIDE;

// ─── Game Config ───
const STAIR_W = 70;
const STAIR_H = 20;
const PLAYER_W = 24;
const PLAYER_H = 32;
const GRAVITY = 0.5;
const STEP_UP = 50;

// ─── Colors ───
const COLORS = {
    stair: '#00e5ff',
    stairPerfect: '#ffea00',
    player: '#76ff03',
    deadline: '#ff1744',
    bg: '#0a0a0f',
};

// ─── Game State ───
let score = 0;
let highFloor = 0;
let player = null;
let stairs = [];
let particles = [];
let trailParticles = [];
let camera = { y: 0, targetY: 0 };
let gameSpeed = 1;
let frameCount = 0;
let combo = 0;
let maxCombo = 0;
let perfectCount = 0;
let screenShake = 0;
let deadlineY = 0;
let deadlineSpeed = 0.15;
let lastDirection = 0;
let stepCount = 0;
let patternMode = 'random';
let patternStep = 0;
let patternDir = 1;

// ─── New features state ───
let elapsedTime = 0;
let lastMoveTime = 0;
let inactivityDead = false;
let scoreMultiplier = 1;
let scoreMultTimer = 0;
let hasShield = false;
let slowTimeActive = false;
let slowTimeTimer = 0;
let powerups = [];
let floatingTexts = [];
let lavaParticles = [];
let gameOverMessage = '';

// ─── Input ───
let inputQueue = [];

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
    if (gameState === STATE.PLAYING) {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputQueue.push('left');
        if (e.code === 'ArrowRight' || e.code === 'KeyD') inputQueue.push('right');
    }
});

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    if (gameState === STATE.MENU) { startGame(); return; }
    if (gameState === STATE.GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const cx = (e.touches[0].clientX - rect.left) * (canvas.width / rect.width);
        const cy = (e.touches[0].clientY - rect.top) * (canvas.height / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (gameState === STATE.PLAYING) {
        const rect = canvas.getBoundingClientRect();
        const tx = (e.touches[0].clientX - rect.left) * (canvas.width / rect.width);
        inputQueue.push(tx < canvas.width / 2 ? 'left' : 'right');
    }
}, { passive: false });

// ─── Stair Patterns ───
function pickPattern() {
    const r = Math.random();
    if (stepCount < 15) return 'random';
    if (r < 0.15) return 'zigzag';
    if (r < 0.25) return 'spiral';
    if (r < 0.35) return 'scurve';
    if (r < 0.45) return 'doubleback';
    return 'random';
}

function getPatternDirection(curX) {
    switch (patternMode) {
        case 'zigzag':
            patternStep++;
            if (patternStep >= 3) { patternStep = 0; patternDir *= -1; }
            return patternDir;
        case 'spiral':
            patternStep++;
            if (patternStep >= 5) { patternStep = 0; patternDir *= -1; }
            return patternDir;
        case 'scurve':
            patternStep++;
            const phase = Math.sin(patternStep * 0.5);
            return phase > 0 ? 1 : -1;
        case 'doubleback':
            patternStep++;
            if (patternStep <= 2) return 1;
            if (patternStep <= 4) return -1;
            if (patternStep <= 6) return 1;
            patternStep = 0;
            patternMode = 'random';
            return Math.random() > 0.5 ? 1 : -1;
        default:
            return Math.random() > 0.5 ? 1 : -1;
    }
}

function getStairType(idx) {
    let type = 'normal';
    let w = STAIR_W;
    const r = Math.random();

    if (idx < 10) {
        type = 'normal';
    } else if (idx < 20) {
        if (r < 0.15) type = 'moving';
        else if (r < 0.22) type = 'bonus';
    } else if (idx < 30) {
        if (r < 0.10) { type = 'narrow'; w = STAIR_W * 0.5; }
        else if (r < 0.25) type = 'moving';
        else if (r < 0.32) type = 'bonus';
    } else if (idx < 40) {
        if (r < 0.08) type = 'crumble';
        else if (r < 0.18) { type = 'narrow'; w = STAIR_W * 0.5; }
        else if (r < 0.32) type = 'moving';
        else if (r < 0.38) type = 'bonus';
    } else {
        if (r < 0.10) type = 'crumble';
        else if (r < 0.22) { type = 'narrow'; w = STAIR_W * 0.45; }
        else if (r < 0.38) type = 'moving';
        else if (r < 0.45) type = 'bonus';
    }

    // Fork stairs every 10 steps
    if (idx > 0 && idx % 10 === 0) {
        type = 'fork';
    }

    return { type, w };
}

function getStairColor(type) {
    switch (type) {
        case 'bonus': return '#ffea00';
        case 'narrow': return '#ff9100';
        case 'crumble': return '#d500f9';
        case 'moving': return '#00e5ff';
        case 'fork': return '#76ff03';
        default: return COLORS.stair;
    }
}

function createStair(x, y, idx) {
    const { type, w } = getStairType(idx);

    const stair = {
        x: x - w / 2, y, w, type,
        color: getStairColor(type),
        hit: false,
        moveDir: type === 'moving' ? (Math.random() > 0.5 ? 1 : -1) : 0,
        moveRange: 40 + Math.min(idx * 0.3, 30),
        moveBase: x - w / 2,
        moveTimer: Math.random() * 100,
        crumbleTimer: 0,
        forkSibling: null,
        isBonusFork: false,
    };

    return stair;
}

// ─── Powerup System ───
function spawnPowerup(x, y) {
    // 20% chance to spawn a powerup on a stair
    if (Math.random() > 0.20) return;
    if (stepCount < 8) return;

    const types = ['speed', 'shield', 'slowtime', 'scorex2'];
    const weights = [0.3, 0.25, 0.2, 0.25];
    let r = Math.random();
    let type = types[0];
    let cum = 0;
    for (let i = 0; i < types.length; i++) {
        cum += weights[i];
        if (r < cum) { type = types[i]; break; }
    }

    const colors = { speed: '#00bfff', shield: '#76ff03', slowtime: '#d500f9', scorex2: '#ffea00' };
    const labels = { speed: 'SPD', shield: 'SHD', slowtime: 'SLO', scorex2: 'x2' };

    powerups.push({
        x: x, y: y - 25,
        type, color: colors[type], label: labels[type],
        life: 1, bobPhase: Math.random() * Math.PI * 2,
        collected: false,
    });
}

function collectPowerup(pu) {
    pu.collected = true;
    Sound.stepBonus();

    switch (pu.type) {
        case 'speed': {
            // Fly up 5 stairs instantly
            let jumpsLeft = 5;
            const doFlyStep = () => {
                if (jumpsLeft <= 0 || !player || player.dead) return;
                const nextIdx = player.currentStair + 1;
                if (nextIdx >= stairs.length) addMoreStairs();
                const nextStair = stairs[nextIdx];
                if (!nextStair) return;
                player.x = nextStair.x + nextStair.w / 2 - PLAYER_W / 2;
                player.y = nextStair.y - PLAYER_H;
                player.currentStair = nextIdx;
                nextStair.hit = true;
                stepCount++;
                score += 1 * scoreMultiplier;
                spawnParticles(player.x + PLAYER_W / 2, player.y + PLAYER_H, '#00bfff', 4, 2);
                camera.targetY = player.y - canvas.height * 0.6;
                jumpsLeft--;
                if (jumpsLeft > 0) setTimeout(doFlyStep, 60);
            };
            doFlyStep();
            floatingTexts.push({ text: 'SPEED BOOST!', x: canvas.width / 2, y: canvas.height * 0.4, life: 1.5, color: '#00bfff' });
            break;
        }
        case 'shield':
            hasShield = true;
            floatingTexts.push({ text: 'SHIELD!', x: canvas.width / 2, y: canvas.height * 0.4, life: 1.5, color: '#76ff03' });
            break;
        case 'slowtime':
            slowTimeActive = true;
            slowTimeTimer = 300; // ~5 seconds at 60fps
            floatingTexts.push({ text: 'SLOW TIME!', x: canvas.width / 2, y: canvas.height * 0.4, life: 1.5, color: '#d500f9' });
            break;
        case 'scorex2':
            scoreMultiplier = 2;
            scoreMultTimer = 600; // ~10 seconds at 60fps
            floatingTexts.push({ text: 'SCORE x2!', x: canvas.width / 2, y: canvas.height * 0.4, life: 1.5, color: '#ffea00' });
            break;
    }
}

// ─── Stair Generation ───
function generateStairs() {
    stairs = [];
    powerups = [];
    const startY = canvas.height - 100;

    stairs.push({
        x: canvas.width / 2 - STAIR_W, y: startY, w: STAIR_W * 2,
        type: 'start', color: COLORS.stair, hit: false,
        moveDir: 0, moveRange: 0, moveBase: 0, moveTimer: 0, crumbleTimer: 0,
        forkSibling: null, isBonusFork: false
    });

    let curX = canvas.width / 2;
    let curY = startY;
    patternMode = 'random';
    patternStep = 0;
    patternDir = 1;

    for (let i = 0; i < 50; i++) {
        if (patternStep === 0 && Math.random() < 0.3) {
            patternMode = pickPattern();
            patternStep = 0;
        }
        const dir = getPatternDirection(curX);
        curX += dir * (STAIR_W * 0.8 + Math.random() * 20);
        curY -= STEP_UP;
        curX = Math.max(STAIR_W / 2 + 10, Math.min(canvas.width - STAIR_W / 2 - 10, curX));

        const stair = createStair(curX, curY, i);

        // Fork: create a second sibling stair on the other side
        if (stair.type === 'fork') {
            const otherX = canvas.width - curX;
            const clampedOtherX = Math.max(STAIR_W / 2 + 10, Math.min(canvas.width - STAIR_W / 2 - 10, otherX));
            const sibling = {
                x: clampedOtherX - STAIR_W / 2, y: curY, w: STAIR_W, type: 'fork',
                color: '#ffea00', hit: false,
                moveDir: 0, moveRange: 0, moveBase: clampedOtherX - STAIR_W / 2, moveTimer: 0, crumbleTimer: 0,
                forkSibling: stair, isBonusFork: true,
            };
            stair.forkSibling = sibling;
            stair.isBonusFork = false;
            stairs.push(stair);
            stairs.push(sibling);
        } else {
            stairs.push(stair);
            spawnPowerup(curX, curY);
        }
    }
}

function addMoreStairs() {
    const lastStair = stairs[stairs.length - 1];
    let curX = lastStair.x + lastStair.w / 2;
    let curY = lastStair.y;

    for (let i = 0; i < 20; i++) {
        if (patternStep === 0 && Math.random() < 0.35) {
            patternMode = pickPattern();
            patternStep = 0;
        }
        const dir = getPatternDirection(curX);
        curX += dir * (STAIR_W * 0.7 + Math.random() * 25);
        curY -= STEP_UP;
        curX = Math.max(STAIR_W / 2 + 10, Math.min(canvas.width - STAIR_W / 2 - 10, curX));

        const stair = createStair(curX, curY, stepCount + i);

        if (stair.type === 'fork') {
            const otherX = canvas.width - curX;
            const clampedOtherX = Math.max(STAIR_W / 2 + 10, Math.min(canvas.width - STAIR_W / 2 - 10, otherX));
            const sibling = {
                x: clampedOtherX - STAIR_W / 2, y: curY, w: STAIR_W, type: 'fork',
                color: '#ffea00', hit: false,
                moveDir: 0, moveRange: 0, moveBase: clampedOtherX - STAIR_W / 2, moveTimer: 0, crumbleTimer: 0,
                forkSibling: stair, isBonusFork: true,
            };
            stair.forkSibling = sibling;
            stair.isBonusFork = false;
            stairs.push(stair);
            stairs.push(sibling);
        } else {
            stairs.push(stair);
            spawnPowerup(curX, curY);
        }
    }
}

// ─── Player ───
function createPlayer() {
    const startStair = stairs[0];
    return {
        x: startStair.x + startStair.w / 2 - PLAYER_W / 2,
        y: startStair.y - PLAYER_H,
        vy: 0,
        onGround: true,
        currentStair: 0,
        targetX: 0, targetY: 0,
        startX: 0, startY: 0,
        jumping: false,
        jumpPhase: 0,
        dead: false,
        facing: 1,
        legAnim: 0,
        landSquash: 0,
        blinkTimer: 0,
        eyeOpen: true,
    };
}

// ─── Character Drawing ───
function drawCharacter(px, py, facing, jumping, legAnim, dead, landSquash) {
    ctx.save();
    ctx.translate(px + PLAYER_W / 2, py + PLAYER_H);

    const squashX = 1 + landSquash * 0.3;
    const squashY = 1 - landSquash * 0.2;
    ctx.scale(facing * squashX, squashY);

    // Trail glow under character
    if (!dead) {
        ctx.shadowColor = COLORS.player;
        ctx.shadowBlur = 12;
        ctx.fillStyle = COLORS.player + '22';
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    const bodyColor = dead ? '#ff1744' : COLORS.player;
    const darkBody = dead ? '#cc1133' : '#55cc00';
    const skinColor = '#ffe0bd';
    const shoeColor = '#333';

    // Legs
    const legAngle = jumping ? Math.sin(legAnim * 0.3) * 0.4 : Math.sin(legAnim) * 0.5;

    ctx.save();
    ctx.translate(-4, -4);
    ctx.rotate(legAngle);
    ctx.fillStyle = darkBody;
    ctx.fillRect(-2.5, 0, 5, 10);
    ctx.fillStyle = shoeColor;
    ctx.beginPath();
    ctx.roundRect(-3, 8, 7, 4, 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(4, -4);
    ctx.rotate(-legAngle);
    ctx.fillStyle = darkBody;
    ctx.fillRect(-2.5, 0, 5, 10);
    ctx.fillStyle = shoeColor;
    ctx.beginPath();
    ctx.roundRect(-3, 8, 7, 4, 2);
    ctx.fill();
    ctx.restore();

    // Body
    ctx.fillStyle = bodyColor;
    ctx.shadowColor = bodyColor;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.roundRect(-8, -22, 16, 20, 4);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Body stripe
    ctx.fillStyle = dead ? '#ff4466' : '#88ff22';
    ctx.fillRect(-3, -18, 6, 2);
    ctx.fillRect(-3, -14, 6, 2);

    // Shield indicator
    if (hasShield && !dead) {
        ctx.strokeStyle = '#76ff03';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#76ff03';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(0, -10, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
    }

    // Arms
    const armSwing = jumping ? Math.sin(legAnim * 0.3) * 0.6 : Math.sin(legAnim) * 0.4;

    ctx.save();
    ctx.translate(-8, -18);
    ctx.rotate(-armSwing - 0.3);
    ctx.fillStyle = bodyColor;
    ctx.fillRect(-2, 0, 4, 10);
    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.arc(0, 11, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(8, -18);
    ctx.rotate(armSwing + 0.3);
    ctx.fillStyle = bodyColor;
    ctx.fillRect(-2, 0, 4, 10);
    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.arc(0, 11, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Head
    const headBob = jumping ? Math.sin(legAnim * 0.2) * 1 : 0;

    ctx.save();
    ctx.translate(0, -22 + headBob);

    ctx.fillStyle = skinColor;
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 3;
    ctx.beginPath();
    ctx.arc(0, -8, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Hair
    ctx.fillStyle = dead ? '#882222' : '#225500';
    ctx.beginPath();
    ctx.moveTo(-6, -16);
    ctx.quadraticCurveTo(-2, -22, 2, -16);
    ctx.quadraticCurveTo(5, -20, 7, -14);
    ctx.quadraticCurveTo(3, -15, 0, -15);
    ctx.quadraticCurveTo(-3, -15, -6, -16);
    ctx.fill();

    // Eyes
    const eyeY = -9;
    const blinking = player && !player.eyeOpen;

    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(-3.5, eyeY, 3, blinking ? 0.5 : 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(3.5, eyeY, 3, blinking ? 0.5 : 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!blinking) {
        const pupilOffset = jumping ? 0 : 1;
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(-3.5 + pupilOffset, eyeY + 0.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(3.5 + pupilOffset, eyeY + 0.5, 1.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-4 + pupilOffset, eyeY - 0.5, 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(3 + pupilOffset, eyeY - 0.5, 0.7, 0, Math.PI * 2);
        ctx.fill();
    }

    // Mouth
    if (dead) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-1, -3); ctx.lineTo(1, -3);
        ctx.moveTo(0, -4); ctx.lineTo(0, -2);
        ctx.stroke();
    } else if (jumping) {
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.ellipse(0, -3, 2, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
    } else {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, -5, 3, 0.2, Math.PI - 0.2);
        ctx.stroke();
    }

    // Cheeks
    if (!dead) {
        ctx.fillStyle = '#ff8a8a44';
        ctx.beginPath();
        ctx.ellipse(-6, -6, 2.5, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(6, -6, 2.5, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore(); // head
    ctx.restore(); // main transform
}

function drawPlayer() {
    if (!player) return;
    const px = player.x;
    const py = player.y - camera.y;

    if (py < -60 || py > canvas.height + 60) return;

    // Blink timer
    player.blinkTimer++;
    if (player.blinkTimer > 150 + Math.random() * 60) {
        player.eyeOpen = !player.eyeOpen;
        if (!player.eyeOpen) player.blinkTimer = 145;
        else player.blinkTimer = 0;
    }

    if (player.jumping) {
        player.legAnim += 0.3;
    } else if (!player.dead) {
        player.legAnim += 0.05;
    }

    if (player.landSquash > 0) player.landSquash *= 0.85;

    drawCharacter(px, py, player.facing, player.jumping, player.legAnim, player.dead, player.landSquash);
}

// ─── Stair Drawing ───
function drawStairs() {
    for (const s of stairs) {
        const sy = s.y - camera.y;
        if (sy < -30 || sy > canvas.height + 30) continue;
        const sx = s.x;

        if (s.type === 'crumble' && s.hit && s.crumbleTimer > 0) {
            ctx.globalAlpha = s.crumbleTimer / 20;
            const shake = (Math.random() - 0.5) * 4;
            drawStair3D(sx + shake, sy + shake, s.w, s.color, s.type, true, s.isBonusFork);
            ctx.globalAlpha = 1;
            continue;
        }
        if (s.type === 'crumble' && s.hit && s.crumbleTimer <= 0) continue;

        drawStair3D(sx, sy, s.w, s.color, s.type, s.hit, s.isBonusFork);
    }
}

function drawStair3D(sx, sy, w, color, type, hit, isBonusFork) {
    const depth = 8;
    const dimColor = hit ? '#ffffff11' : color + '66';
    const topColor = hit ? '#ffffff22' : color;

    ctx.fillStyle = dimColor;
    ctx.beginPath();
    ctx.moveTo(sx, sy + STAIR_H);
    ctx.lineTo(sx + 4, sy + STAIR_H + depth);
    ctx.lineTo(sx + w + 4, sy + STAIR_H + depth);
    ctx.lineTo(sx + w, sy + STAIR_H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = dimColor;
    ctx.beginPath();
    ctx.moveTo(sx + w, sy);
    ctx.lineTo(sx + w + 4, sy + depth);
    ctx.lineTo(sx + w + 4, sy + STAIR_H + depth);
    ctx.lineTo(sx + w, sy + STAIR_H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = topColor;
    ctx.shadowColor = color;
    ctx.shadowBlur = hit ? 4 : 10;
    ctx.fillRect(sx, sy, w, STAIR_H);

    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(sx, sy, w, 3);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(sx, sy + STAIR_H - 2, w, 2);

    ctx.shadowBlur = 0;

    // Type decorations
    if (type === 'moving' && !hit) {
        ctx.fillStyle = '#ffea00';
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('\u25C4\u25BA', sx + w / 2, sy - 4);
        for (let i = 0; i < 3; i++) {
            ctx.fillStyle = '#ffea0066';
            ctx.beginPath();
            ctx.arc(sx + w * 0.25 + i * w * 0.25, sy + STAIR_H / 2, 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    if (type === 'bonus' && !hit) {
        const pulse = Math.sin(frameCount * 0.1) * 3;
        ctx.fillStyle = '#ffea00';
        ctx.shadowColor = '#ffea00';
        ctx.shadowBlur = 12 + pulse;
        ctx.font = '12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('\u2605', sx + w / 2, sy - 5);
        ctx.shadowBlur = 0;

        for (let i = 0; i < 2; i++) {
            const sx2 = sx + Math.random() * w;
            const sy2 = sy - 2 + Math.random() * (STAIR_H + 4);
            ctx.fillStyle = '#ffea00';
            ctx.globalAlpha = Math.random() * 0.5 + 0.3;
            ctx.beginPath();
            ctx.arc(sx2, sy2, 1, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
        }
    }
    if (type === 'narrow' && !hit) {
        ctx.fillStyle = '#ff910044';
        for (let i = 0; i < w; i += 8) {
            ctx.fillRect(sx + i, sy + 5, 4, STAIR_H - 10);
        }
    }
    if (type === 'crumble' && !hit) {
        ctx.strokeStyle = '#d500f944';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx + w * 0.3, sy + 3);
        ctx.lineTo(sx + w * 0.5, sy + STAIR_H - 3);
        ctx.moveTo(sx + w * 0.6, sy + 5);
        ctx.lineTo(sx + w * 0.8, sy + STAIR_H - 5);
        ctx.stroke();
    }
    if (type === 'fork' && !hit) {
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        if (isBonusFork) {
            ctx.fillStyle = '#ffea00';
            ctx.shadowColor = '#ffea00';
            ctx.shadowBlur = 8;
            ctx.fillText('BONUS', sx + w / 2, sy - 4);
        } else {
            ctx.fillStyle = '#76ff03';
            ctx.fillText('FORK', sx + w / 2, sy - 4);
        }
        ctx.shadowBlur = 0;
    }
}

// ─── Powerup Drawing ───
function drawPowerups() {
    for (const pu of powerups) {
        if (pu.collected) continue;
        const sy = pu.y - camera.y;
        if (sy < -30 || sy > canvas.height + 30) continue;

        pu.bobPhase += 0.06;
        const bob = Math.sin(pu.bobPhase) * 3;

        ctx.save();
        ctx.translate(pu.x, sy + bob);

        // Glow
        ctx.shadowColor = pu.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = pu.color;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();

        // Inner
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#0a0a0f';
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();

        // Label
        ctx.fillStyle = pu.color;
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pu.label, 0, 1);

        ctx.restore();
    }
}

// ─── Processing ───
function processInput() {
    if (inputQueue.length === 0 || !player || player.jumping) return;

    const dir = inputQueue.shift();
    inputQueue = [];
    lastMoveTime = frameCount;

    const nextIdx = player.currentStair + 1;
    if (nextIdx >= stairs.length) addMoreStairs();

    // For fork stairs, find both options at the next Y level
    const nextStair = stairs[nextIdx];
    if (!nextStair) return;

    // Check if this is a fork - look for sibling
    let targetStair = nextStair;
    if (nextStair.type === 'fork' && nextStair.forkSibling) {
        const sib = nextStair.forkSibling;
        const playerCX = player.x + PLAYER_W / 2;
        const mainCX = nextStair.x + nextStair.w / 2;
        const sibCX = sib.x + sib.w / 2;
        const mainDir = mainCX < playerCX ? 'left' : 'right';
        const sibDir = sibCX < playerCX ? 'left' : 'right';

        if (dir === sibDir && sibDir !== mainDir) {
            targetStair = sib;
        }
    }

    const playerCenterX = player.x + PLAYER_W / 2;
    const stairCenterX = targetStair.x + targetStair.w / 2;
    const needDir = stairCenterX < playerCenterX ? 'left' : 'right';

    if (dir === needDir) {
        player.jumping = true;
        player.jumpPhase = 0;
        player.targetX = stairCenterX - PLAYER_W / 2;
        player.targetY = targetStair.y - PLAYER_H;
        player.startX = player.x;
        player.startY = player.y;
        player.facing = dir === 'right' ? 1 : -1;
        player.legAnim = 0;
        stepCount++;

        const pts = 1 * scoreMultiplier;
        score += pts;

        combo++;
        if (combo > maxCombo) maxCombo = combo;

        const dist = Math.abs(playerCenterX - stairCenterX);
        if (dist < 5 || targetStair.type === 'bonus') {
            perfectCount++;
            if (targetStair.type === 'bonus') { score += 5 * scoreMultiplier; Sound.stepBonus(); }
            else Sound.step();
        } else {
            Sound.step();
        }

        // Fork bonus points
        if (targetStair.type === 'fork' && targetStair.isBonusFork) {
            score += 3 * scoreMultiplier;
            floatingTexts.push({ text: '+3 BONUS!', x: canvas.width / 2, y: canvas.height * 0.45, life: 1.0, color: '#ffea00' });
            Sound.stepBonus();
        }

        if (targetStair.type === 'crumble') {
            targetStair.crumbleTimer = 30;
        }
        targetStair.hit = true;

        // Check for powerup collection
        for (const pu of powerups) {
            if (pu.collected) continue;
            const dx = Math.abs((targetStair.x + targetStair.w / 2) - pu.x);
            const dy = Math.abs(targetStair.y - pu.y - 25);
            if (dx < 40 && dy < 40) {
                collectPowerup(pu);
            }
        }

        if (stepCount <= 20) deadlineSpeed = 0.1;
        else if (stepCount <= 30) deadlineSpeed = 0.15;
        else if (stepCount <= 40) deadlineSpeed = 0.2;
        else {
            deadlineSpeed = 0.2 + (stepCount - 40) * 0.01;
            if (deadlineSpeed > 2.5) deadlineSpeed = 2.5;
        }
    } else {
        // Wrong direction - shield check
        if (hasShield) {
            hasShield = false;
            screenShake = 5;
            floatingTexts.push({ text: 'SHIELD USED!', x: canvas.width / 2, y: canvas.height * 0.4, life: 1.2, color: '#76ff03' });
            Sound.playerHit();
            spawnParticles(player.x + PLAYER_W / 2, player.y + PLAYER_H / 2, '#76ff03', 10, 3);
            // Don't die, just lose the turn
        } else {
            player.dead = true;
            player.vy = -5;
            combo = 0;
            screenShake = 10;
            Sound.death();
            spawnParticles(player.x + PLAYER_W / 2, player.y + PLAYER_H / 2, '#ff1744', 15, 4);
        }
    }
}

function updatePlayer() {
    if (!player) return;

    if (player.dead) {
        player.vy += GRAVITY;
        player.y += player.vy;
        if (player.y > camera.y + canvas.height + 100) gameOver();
        return;
    }

    if (player.jumping) {
        player.jumpPhase += 0.08;
        if (player.jumpPhase >= 1) {
            player.jumpPhase = 1;
            player.jumping = false;
            player.x = player.targetX;
            player.y = player.targetY;
            player.currentStair++;
            player.landSquash = 1;

            spawnParticles(player.x + PLAYER_W / 2, player.y + PLAYER_H, '#ffffff', 6, 2);

            const stair = stairs[player.currentStair];
            if (stair && stair.type === 'crumble') stair.crumbleTimer = 20;

            camera.targetY = player.y - canvas.height * 0.6;
        } else {
            const t = player.jumpPhase;
            const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
            player.x = player.startX + (player.targetX - player.startX) * ease;
            const linearY = player.startY + (player.targetY - player.startY) * ease;
            const arcHeight = -40 - stepCount * 0.1;
            const arc = Math.sin(t * Math.PI) * arcHeight;
            player.y = linearY + arc;

            if (frameCount % 2 === 0) {
                trailParticles.push({
                    x: player.x + PLAYER_W / 2,
                    y: player.y + PLAYER_H,
                    life: 12, maxLife: 12,
                    size: Math.random() * 3 + 1,
                    color: COLORS.player + '88'
                });
            }
        }
    } else {
        // Check if standing on a moving platform that moved off edge
        const stair = stairs[player.currentStair];
        if (stair && stair.type === 'moving' && !player.jumping) {
            const playerCX = player.x + PLAYER_W / 2;
            if (playerCX < stair.x || playerCX > stair.x + stair.w) {
                // Fell off the moving platform!
                if (hasShield) {
                    hasShield = false;
                    // Snap back to center of stair
                    player.x = stair.x + stair.w / 2 - PLAYER_W / 2;
                    floatingTexts.push({ text: 'SHIELD SAVED!', x: canvas.width / 2, y: canvas.height * 0.4, life: 1.2, color: '#76ff03' });
                    Sound.playerHit();
                } else {
                    player.dead = true;
                    player.vy = -3;
                    combo = 0;
                    screenShake = 8;
                    Sound.death();
                    spawnParticles(player.x + PLAYER_W / 2, player.y + PLAYER_H / 2, '#ff1744', 12, 3);
                }
            }
        }

        if (stair && stair.type === 'crumble' && stair.crumbleTimer <= 0 && stair.hit) {
            player.dead = true;
            player.vy = -3;
            spawnParticles(stair.x + stair.w / 2, stair.y, '#d500f9', 10, 3);
        }

        // Keep player on moving platform
        if (stair && stair.type === 'moving' && !player.dead) {
            player.x = stair.x + stair.w / 2 - PLAYER_W / 2;
        }
    }

    camera.y += (camera.targetY - camera.y) * 0.1;

    // Deadline movement (slowed if slowtime active)
    const dlSpeedMul = slowTimeActive ? 0.3 : 1.0;
    if (stepCount >= 10) deadlineY -= deadlineSpeed * dlSpeedMul;

    if (!player.dead && player.y + PLAYER_H > deadlineY + 20) {
        player.dead = true;
        player.vy = -5;
        screenShake = 10;
        spawnParticles(player.x + PLAYER_W / 2, player.y, '#ff1744', 12, 3);
    }

    // Inactivity check: 3 seconds = 180 frames
    if (!player.dead && !player.jumping && frameCount - lastMoveTime > 180 && stepCount > 0) {
        player.dead = true;
        player.vy = -5;
        screenShake = 12;
        inactivityDead = true;
        gameOverMessage = 'TOO SLOW!';
        Sound.death();
        spawnParticles(player.x + PLAYER_W / 2, player.y + PLAYER_H / 2, '#ff1744', 15, 4);
    }

    const topStair = stairs[stairs.length - 1];
    if (topStair && player.y - topStair.y < canvas.height * 2) addMoreStairs();

    while (stairs.length > 0 && stairs[0].y > deadlineY + canvas.height) {
        stairs.shift();
        player.currentStair--;
        if (player.currentStair < 0) player.currentStair = 0;
    }

    // Clean up offscreen powerups
    for (let i = powerups.length - 1; i >= 0; i--) {
        if (powerups[i].y > deadlineY + canvas.height) powerups.splice(i, 1);
    }
}

function updateStairs() {
    for (const s of stairs) {
        if (s.type === 'moving') {
            const moveSpeed = stepCount < 20 ? 0.012 : 0.015 + Math.min(stepCount - 20, 40) * 0.0008;
            s.moveTimer += moveSpeed;
            s.x = s.moveBase + Math.sin(s.moveTimer) * s.moveRange;
        }
        if (s.type === 'crumble' && s.crumbleTimer > 0) s.crumbleTimer--;
    }
}

// ─── Timers update ───
function updateTimers() {
    elapsedTime += 1 / 60;

    if (scoreMultTimer > 0) {
        scoreMultTimer--;
        if (scoreMultTimer <= 0) { scoreMultiplier = 1; }
    }
    if (slowTimeTimer > 0) {
        slowTimeTimer--;
        if (slowTimeTimer <= 0) { slowTimeActive = false; }
    }

    // Floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
        floatingTexts[i].life -= 1 / 60;
        if (floatingTexts[i].life <= 0) floatingTexts.splice(i, 1);
    }
}

// ─── Lava Particles ───
function updateLavaParticles() {
    // Spawn lava particles near the deadline
    const dy = deadlineY - camera.y;
    if (dy < canvas.height + 50 && dy > -50) {
        if (frameCount % 3 === 0) {
            lavaParticles.push({
                x: Math.random() * canvas.width,
                y: dy + Math.random() * 30,
                vx: (Math.random() - 0.5) * 1.5,
                vy: -Math.random() * 2 - 0.5,
                life: 30 + Math.random() * 20,
                maxLife: 50,
                size: 2 + Math.random() * 4,
            });
        }
    }
    for (let i = lavaParticles.length - 1; i >= 0; i--) {
        const p = lavaParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.life <= 0) lavaParticles.splice(i, 1);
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
        p.x += p.vx; p.y += p.vy; p.vy += 0.15; p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = trailParticles.length - 1; i >= 0; i--) {
        const p = trailParticles[i];
        p.life--;
        p.size *= 0.92;
        if (p.life <= 0) trailParticles.splice(i, 1);
    }
}

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - camera.y - p.size / 2, p.size, p.size);
    }
    for (const p of trailParticles) {
        ctx.globalAlpha = p.life / p.maxLife * 0.6;
        ctx.fillStyle = p.color;
        ctx.shadowColor = COLORS.player;
        ctx.shadowBlur = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y - camera.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
}

// ─── Deadline (Lava Monster) ───
function drawDeadline() {
    const dy = deadlineY - camera.y;
    if (dy < canvas.height + 80) {
        // Scary lava/monster mass below the line
        const grad = ctx.createLinearGradient(0, dy - 20, 0, dy + 120);
        grad.addColorStop(0, 'rgba(255,23,68,0)');
        grad.addColorStop(0.15, 'rgba(255,23,68,0.4)');
        grad.addColorStop(0.3, 'rgba(255,80,20,0.7)');
        grad.addColorStop(0.6, 'rgba(200,20,10,0.9)');
        grad.addColorStop(1, 'rgba(100,0,0,1)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, dy, canvas.width, canvas.height - dy + 120);

        // Glowing top edge
        ctx.shadowColor = '#ff1744';
        ctx.shadowBlur = 25;
        ctx.strokeStyle = '#ff4444';
        ctx.lineWidth = 3;
        ctx.beginPath();
        // Wavy line
        for (let x = 0; x <= canvas.width; x += 5) {
            const wave = Math.sin((x + frameCount * 2) * 0.03) * 5 + Math.sin((x + frameCount) * 0.07) * 3;
            if (x === 0) ctx.moveTo(x, dy + wave);
            else ctx.lineTo(x, dy + wave);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Inner glow pulses
        const pulse = Math.sin(frameCount * 0.08) * 0.15 + 0.3;
        ctx.fillStyle = `rgba(255,100,30,${pulse})`;
        ctx.fillRect(0, dy + 10, canvas.width, 40);

        // Lava particles
        for (const lp of lavaParticles) {
            const alpha = lp.life / lp.maxLife;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = Math.random() > 0.5 ? '#ff4444' : '#ff8800';
            ctx.shadowColor = '#ff1744';
            ctx.shadowBlur = 6;
            ctx.beginPath();
            ctx.arc(lp.x, lp.y, lp.size * alpha, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;

        // DANGER text
        if (dy > -20 && dy < canvas.height) {
            const dangerPulse = Math.sin(frameCount * 0.12) * 0.3 + 0.7;
            ctx.globalAlpha = dangerPulse;
            ctx.fillStyle = '#ff1744';
            ctx.shadowColor = '#ff0000';
            ctx.shadowBlur = 15;
            ctx.font = 'bold 14px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('\u25B2 DANGER \u25B2', canvas.width / 2, dy - 8);
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 1;
        }
    }
}

// ─── UI ───
function drawUI() {
    // Score
    ctx.fillStyle = '#fff';
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 4;
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(score.toString(), canvas.width / 2, 40);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#555';
    ctx.font = '9px monospace';
    ctx.fillText('FLOORS', canvas.width / 2, 55);

    // Timer (top right)
    const mins = Math.floor(elapsedTime / 60);
    const secs = Math.floor(elapsedTime % 60);
    ctx.fillStyle = '#aaa';
    ctx.font = '11px monospace';
    ctx.textAlign = 'right';
    ctx.fillText((mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs, canvas.width - 10, 20);

    // Active powerup indicators (top left)
    let indicatorY = 18;
    ctx.textAlign = 'left';
    ctx.font = 'bold 9px monospace';
    if (hasShield) {
        ctx.fillStyle = '#76ff03';
        ctx.fillText('SHIELD', 10, indicatorY);
        indicatorY += 14;
    }
    if (slowTimeActive) {
        ctx.fillStyle = '#d500f9';
        ctx.fillText('SLOW ' + Math.ceil(slowTimeTimer / 60) + 's', 10, indicatorY);
        indicatorY += 14;
    }
    if (scoreMultiplier > 1) {
        ctx.fillStyle = '#ffea00';
        ctx.fillText('x2 ' + Math.ceil(scoreMultTimer / 60) + 's', 10, indicatorY);
        indicatorY += 14;
    }

    // Slow time visual overlay
    if (slowTimeActive) {
        ctx.fillStyle = 'rgba(128,0,255,0.06)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Combo
    if (combo >= 5) {
        const pulse = 1 + Math.sin(frameCount * 0.15) * 0.08;
        ctx.save();
        ctx.translate(canvas.width / 2, 80);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = combo >= 30 ? '#ffea00' : combo >= 15 ? '#76ff03' : '#00e5ff';
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 6;
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(combo + ' COMBO', 0, 0);
        ctx.restore();
        ctx.shadowBlur = 0;
    }

    // Direction hints
    ctx.globalAlpha = 0.15;
    ctx.fillStyle = '#fff';
    ctx.font = '24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('\u25C4', 50, canvas.height / 2);
    ctx.fillText('\u25BA', canvas.width - 50, canvas.height / 2);
    ctx.globalAlpha = 1;

    // Speed level
    ctx.fillStyle = '#555';
    ctx.font = '8px monospace';
    ctx.textAlign = 'right';
    const speedLv = Math.min(10, Math.floor(deadlineSpeed / 0.25));
    ctx.fillText('SPD LV' + speedLv, canvas.width - 10, canvas.height - 10);

    // Inactivity warning
    if (!player.dead && !player.jumping && stepCount > 0) {
        const idleFrames = frameCount - lastMoveTime;
        if (idleFrames > 90) { // after 1.5s start warning
            const urgency = Math.min(1, (idleFrames - 90) / 90);
            const blink = Math.sin(frameCount * 0.3) > 0;
            if (blink || urgency > 0.7) {
                ctx.fillStyle = `rgba(255,23,68,${0.4 + urgency * 0.6})`;
                ctx.shadowColor = '#ff1744';
                ctx.shadowBlur = 10;
                ctx.font = 'bold 16px monospace';
                ctx.textAlign = 'center';
                ctx.fillText('MOVE!', canvas.width / 2, canvas.height * 0.75);
                ctx.shadowBlur = 0;
            }
        }
    }

    // Floating texts
    for (const ft of floatingTexts) {
        const alpha = Math.min(1, ft.life * 2);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = ft.color;
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 10;
        ctx.font = 'bold 18px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(ft.text, ft.x, ft.y - (1.5 - ft.life) * 20);
        ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
}

function drawMenu() {
    GameUI.drawMenu(ctx, canvas.width, canvas.height, {
        title: 'INFINITE STAIRS',
        subtitle: 'ENDLESS CLIMBER',
        color: '#76ff03',
        icon: '\u{1FA9C}',
        controlLines: ['\u2190 LEFT / \u2192 RIGHT', 'Tap left or right side', 'Collect powerups!', 'Don\'t stop moving!']
    });
}

function drawGameOver() {
    const speedLv = Math.min(10, Math.floor(deadlineSpeed / 0.25));
    const thresholds = GameUI.STANDARD_GRADES(200, 150, 100, 60, 30);
    const { grade, color: gc } = GameUI.getGrade(score, thresholds);

    const mins = Math.floor(elapsedTime / 60);
    const secs = Math.floor(elapsedTime % 60);
    const timeStr = (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;

    GameUI.drawGameOver(ctx, canvas.width, canvas.height, {
        score: score,
        stats: ['MAX COMBO: ' + maxCombo, 'SPEED LEVEL: ' + speedLv, 'TIME: ' + timeStr],
        grade: grade,
        gradeColor: gc,
        color: '#76ff03'
    });

    // Custom game over message (e.g. "TOO SLOW!")
    if (gameOverMessage) {
        ctx.fillStyle = '#ff1744';
        ctx.shadowColor = '#ff0000';
        ctx.shadowBlur = 15;
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(gameOverMessage, canvas.width / 2, canvas.height * 0.28);
        ctx.shadowBlur = 0;
    }
}

// ─── Game Flow ───
function startGame() {
    score = 0;
    combo = 0;
    maxCombo = 0;
    perfectCount = 0;
    stepCount = 0;
    particles = [];
    trailParticles = [];
    lavaParticles = [];
    powerups = [];
    floatingTexts = [];
    screenShake = 0;
    inputQueue = [];
    deadlineSpeed = 0.1;
    frameCount = 0;
    patternMode = 'random';
    patternStep = 0;
    patternDir = 1;
    elapsedTime = 0;
    lastMoveTime = 0;
    inactivityDead = false;
    scoreMultiplier = 1;
    scoreMultTimer = 0;
    hasShield = false;
    slowTimeActive = false;
    slowTimeTimer = 0;
    gameOverMessage = '';

    generateStairs();
    player = createPlayer();
    camera.y = player.y - canvas.height * 0.6;
    camera.targetY = camera.y;
    deadlineY = stairs[0].y + canvas.height * 0.5;

    gameState = STATE.PLAYING;
    Sound.gameStart();
}

function gameOver() {
    gameState = STATE.GAMEOVER;
    Sound.death();
    ArcadeSystem.submitScore('infinite-stairs', score);
}

// ─── Main Loop ───
function gameLoop() {
    GameUI.tick();
    frameCount++;
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    if (screenShake > 0) {
        ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
        screenShake *= 0.85;
        if (screenShake < 0.5) screenShake = 0;
    }

    switch (gameState) {
        case STATE.GUIDE:
            GameGuide.drawGuide(ctx, canvas, 'infinite-stairs');
            break;
        case STATE.MENU:
            drawMenu();
            break;
        case STATE.PLAYING:
            processInput();
            updatePlayer();
            updateStairs();
            updateParticles();
            updateLavaParticles();
            updateTimers();
            drawStairs();
            drawDeadline();
            drawPowerups();
            drawPlayer();
            drawParticles();
            drawUI();
            break;
        case STATE.GAMEOVER:
            updateParticles();
            updateLavaParticles();
            drawStairs();
            drawDeadline();
            drawPlayer();
            drawParticles();
            drawGameOver();
            break;
    }

    ctx.restore();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

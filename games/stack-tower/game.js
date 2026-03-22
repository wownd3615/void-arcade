// ═══════════════════════════════════════════════════════════════
// STACK TOWER - Block Stacking Arcade
// Stack blocks perfectly! Score = judgment × floor number
// ═══════════════════════════════════════════════════════════════

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;

const STATE = { GUIDE: -1, MENU: 0, PLAYING: 1, GAMEOVER: 2 };
let gameState = STATE.GUIDE;

// ─── Game State ───
let score = 0;
let floor = 0;
let perfectStreak = 0;
let frameCount = 0;
let screenShake = 0;
let cameraY = 0;
let targetCameraY = 0;

// ─── Stack ───
const BLOCK_HEIGHT = 28;
const BASE_WIDTH = 180;
const BASE_X = (canvas.width - BASE_WIDTH) / 2;
let stack = [];        // placed blocks: { x, width, color }
let currentBlock = null; // moving block: { x, width, dir, color }
let fallingPieces = []; // cut-off pieces with gravity
let particles = [];
let judgmentText = null; // { text, color, timer, y }

// ─── Input ───
window.addEventListener('keydown', e => {
    e.preventDefault();
    if (gameState === STATE.GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
        if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (e.code === 'Enter' || e.code === 'Space') {
        if (gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
        else if (gameState === STATE.MENU) startGame();
        else if (gameState === STATE.PLAYING) placeBlock();
    }
});

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    else if (gameState === STATE.MENU) startGame();
    else if (gameState === STATE.PLAYING) placeBlock();
    else if (gameState === STATE.GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const cx = (e.touches[0].clientX - rect.left) * (canvas.width / rect.width);
        const cy = (e.touches[0].clientY - rect.top) * (canvas.height / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
    }
}, { passive: false });

canvas.addEventListener('mousedown', e => {
    if (gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    else if (gameState === STATE.MENU) startGame();
    else if (gameState === STATE.PLAYING) placeBlock();
    else if (gameState === STATE.GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
        const cy = (e.clientY - rect.top) * (canvas.height / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
    }
});

// ─── Colors ───
function getBlockColor(floorNum) {
    const hue = (floorNum * 25) % 360;
    return `hsl(${hue}, 100%, 55%)`;
}

function getBlockGlow(floorNum) {
    const hue = (floorNum * 25) % 360;
    return `hsl(${hue}, 100%, 65%)`;
}

// ─── Speed ───
function getSpeed() {
    if (floor <= 5) return 1.2;
    if (floor <= 10) return 2;
    if (floor <= 20) return 3;
    if (floor <= 30) return 4;
    return 5;
}

// ─── Start Game ───
function startGame() {
    score = 0;
    floor = 0;
    perfectStreak = 0;
    frameCount = 0;
    screenShake = 0;
    cameraY = 0;
    targetCameraY = 0;
    stack = [];
    fallingPieces = [];
    particles = [];
    judgmentText = null;

    // Place base block
    stack.push({ x: BASE_X, width: BASE_WIDTH, color: getBlockColor(0) });
    floor = 1;

    spawnBlock();
    gameState = STATE.PLAYING;
    Sound.gameStart();
}

// ─── Spawn New Block ───
function spawnBlock() {
    const prev = stack[stack.length - 1];
    const dir = Math.random() < 0.5 ? 1 : -1;
    const startX = dir === 1 ? -prev.width : canvas.width;
    currentBlock = {
        x: startX,
        width: prev.width,
        dir: dir,
        color: getBlockColor(floor)
    };
}

// ─── Place Block ───
function placeBlock() {
    if (!currentBlock) return;

    const prev = stack[stack.length - 1];
    const block = currentBlock;

    // Calculate overlap
    const blockLeft = block.x;
    const blockRight = block.x + block.width;
    const prevLeft = prev.x;
    const prevRight = prev.x + prev.width;

    const overlapLeft = Math.max(blockLeft, prevLeft);
    const overlapRight = Math.min(blockRight, prevRight);
    const overlapWidth = overlapRight - overlapLeft;

    if (overlapWidth <= 0) {
        // Complete miss - game over
        fallingPieces.push({
            x: block.x,
            width: block.width,
            y: getBlockY(floor),
            vy: 0,
            color: block.color
        });
        currentBlock = null;
        screenShake = 12;
        Sound.death();
        gameOver();
        return;
    }

    // Calculate offset
    const offset = Math.abs((block.x + block.width / 2) - (prev.x + prev.width / 2));

    let judgment, judgColor, placedWidth, placedX;
    let scoreAdd = 0;

    // Gradual PERFECT tolerance: generous early, tight later
    const perfectTolerance = floor <= 5 ? 8 : floor <= 10 ? 5 : 3;
    if (offset <= perfectTolerance) {
        // PERFECT
        judgment = 'PERFECT!';
        judgColor = '#ffea00';
        perfectStreak++;

        // Perfect placement keeps same width as previous, plus bonus
        placedWidth = prev.width;
        if (perfectStreak >= 10) {
            placedWidth = BASE_WIDTH; // full restore at 10 streak
        } else if (perfectStreak >= 5) {
            placedWidth = Math.min(BASE_WIDTH, prev.width + 10); // +10 at 5+ streak
        } else if (perfectStreak >= 1) {
            placedWidth = Math.min(BASE_WIDTH, prev.width + 5); // +5 per streak
        }
        placedX = prev.x + prev.width / 2 - placedWidth / 2;

        // Clamp to canvas
        if (placedX < 0) { placedX = 0; }
        if (placedX + placedWidth > canvas.width) { placedX = canvas.width - placedWidth; }

        scoreAdd = 100 * floor;
        Sound.stackPerfect();

        // Perfect particles
        const blockY = getBlockY(floor);
        spawnParticles(prev.x + prev.width / 2, blockY - cameraY, '#ffea00', 20, 5);
        spawnParticles(prev.x + prev.width / 2, blockY - cameraY, '#fff', 10, 3);

    } else if (offset <= 10) {
        // GREAT
        judgment = 'GREAT';
        judgColor = '#76ff03';
        perfectStreak = 0;
        placedWidth = overlapWidth;
        placedX = overlapLeft;
        scoreAdd = 50 * floor;

    } else if (offset <= 20) {
        // GOOD
        judgment = 'GOOD';
        judgColor = '#00e5ff';
        perfectStreak = 0;
        placedWidth = overlapWidth;
        placedX = overlapLeft;
        scoreAdd = 20 * floor;

    } else {
        // Normal - just overlap
        judgment = '';
        judgColor = '#fff';
        perfectStreak = 0;
        placedWidth = overlapWidth;
        placedX = overlapLeft;
        scoreAdd = 10 * floor;
    }

    score += scoreAdd;

    // Show judgment text
    if (judgment) {
        const blockY = getBlockY(floor);
        judgmentText = {
            text: judgment + (perfectStreak > 1 ? ` x${perfectStreak}` : ''),
            color: judgColor,
            timer: 60,
            y: blockY
        };
    }

    // Add falling piece (the cut-off part)
    if (offset > perfectTolerance) {
        Sound.stackPlace();
        const cutWidth = block.width - overlapWidth;
        if (cutWidth > 0.5) {
            const cutX = block.x < prev.x ? block.x : overlapRight;
            Sound.stackFall();
            fallingPieces.push({
                x: cutX,
                width: cutWidth,
                y: getBlockY(floor),
                vy: 0,
                color: block.color
            });
        }
    }

    // Place the block
    stack.push({ x: placedX, width: placedWidth, color: block.color });

    // Screen shake
    screenShake = offset <= 3 ? 8 : 5;

    // Next floor
    floor++;
    spawnBlock();

    // Update camera target
    updateCamera();

    // Check if block too small
    if (placedWidth < 5) {
        currentBlock = null;
        gameOver();
    }
}

// ─── Block Y Position ───
function getBlockY(floorNum) {
    return canvas.height - 40 - floorNum * BLOCK_HEIGHT;
}

// ─── Camera ───
function updateCamera() {
    const blockY = getBlockY(floor);
    // Start scrolling when block goes above middle of screen
    if (blockY - cameraY < canvas.height / 3) {
        targetCameraY = blockY - canvas.height / 3;
    }
}

// ─── Particles ───
function spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = Math.random() * speed + 1;
        particles.push({
            x, y,
            vx: Math.cos(a) * s,
            vy: Math.sin(a) * s - 2,
            life: 25 + Math.random() * 15,
            maxLife: 40,
            color,
            size: Math.random() * 4 + 1
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.1;
        p.vx *= 0.97;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
}

// ─── Falling Pieces ───
function updateFallingPieces() {
    for (let i = fallingPieces.length - 1; i >= 0; i--) {
        const p = fallingPieces[i];
        p.vy += 0.5;
        p.y += p.vy;
        if (p.y - cameraY > canvas.height + 100) {
            fallingPieces.splice(i, 1);
        }
    }
}

function drawFallingPieces() {
    for (const p of fallingPieces) {
        const drawY = p.y - cameraY;
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.7;
        ctx.fillRect(p.x, drawY, p.width, BLOCK_HEIGHT);
        ctx.globalAlpha = 1;
    }
}

// ─── Game Over ───
function gameOver() {
    gameState = STATE.GAMEOVER;
    ArcadeSystem.submitScore('stack-tower', score);
}

// ─── Drawing ───
function drawBlock(x, y, width, color, glow) {
    // Main block
    ctx.fillStyle = color;
    if (glow) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
    }
    ctx.fillRect(x, y, width, BLOCK_HEIGHT - 2);
    ctx.shadowBlur = 0;

    // Highlight on top
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x, y, width, 4);

    // Dark edge on bottom
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x, y + BLOCK_HEIGHT - 4, width, 2);
}

function drawStack() {
    // Draw all placed blocks
    for (let i = 0; i < stack.length; i++) {
        const b = stack[i];
        const y = getBlockY(i) - cameraY;
        // Only draw if visible
        if (y > -BLOCK_HEIGHT && y < canvas.height + BLOCK_HEIGHT) {
            drawBlock(b.x, y, b.width, b.color, i === stack.length - 1);
        }
    }
}

function drawCurrentBlock() {
    if (!currentBlock) return;
    const y = getBlockY(floor) - cameraY;
    drawBlock(currentBlock.x, y, currentBlock.width, currentBlock.color, true);
}

function drawUI() {
    // Score
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`SCORE: ${score}`, 15, 30);

    // Floor
    ctx.fillStyle = '#00e5ff';
    ctx.font = '12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`FLOOR ${floor}`, canvas.width - 15, 30);

    // Perfect streak
    if (perfectStreak > 0) {
        ctx.fillStyle = '#ffea00';
        ctx.shadowColor = '#ffea00';
        ctx.shadowBlur = 8;
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`PERFECT STREAK: ${perfectStreak}`, canvas.width / 2, 50);
        ctx.shadowBlur = 0;
    }

    // Judgment text
    if (judgmentText && judgmentText.timer > 0) {
        const jt = judgmentText;
        const alpha = Math.min(1, jt.timer / 20);
        const scale = 1 + (60 - jt.timer) * 0.005;
        const drawY = jt.y - cameraY - 20 - (60 - jt.timer) * 0.5;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = jt.color;
        ctx.shadowColor = jt.color;
        ctx.shadowBlur = 15;
        ctx.font = `bold ${Math.floor(18 * scale)}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(jt.text, canvas.width / 2, drawY);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;

        jt.timer--;
    }
}

// ─── Menu ───
function drawMenu() {
    GameUI.drawMenu(ctx, canvas.width, canvas.height, {
        title: 'STACK TOWER',
        subtitle: 'PRECISION STACKING',
        color: '#ffea00',
        icon: '\u{1F3D7}\uFE0F',
        controlLines: ['SPACE / TAP = Place Block', 'Perfect timing = no shrink!', 'How high can you go?']
    });
}

// ─── Game Over ───
function drawGameOver() {
    const thresholds = GameUI.STANDARD_GRADES(8000, 5000, 3000, 2000, 1000);
    const {grade, color: gc} = GameUI.getGrade(score, thresholds);
    GameUI.drawGameOver(ctx, canvas.width, canvas.height, {
        score: score,
        stats: ['MAX HEIGHT: ' + (floor - 1) + ' FLOORS', 'PERFECT STREAK: ' + perfectStreak],
        grade: grade,
        gradeColor: gc,
        color: '#ffea00'
    });
}

// ─── Background ───
function drawBackground() {
    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    const gridSize = 40;
    const offsetY = (-cameraY) % gridSize;
    for (let y = offsetY; y < canvas.height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }
    for (let x = 0; x < canvas.width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }

    // Ground line
    const groundY = canvas.height - 38 - cameraY;
    if (groundY < canvas.height) {
        ctx.strokeStyle = 'rgba(255,255,255,0.15)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, groundY);
        ctx.lineTo(canvas.width, groundY);
        ctx.stroke();
    }
}

// ─── Update ───
function update() {
    if (!currentBlock) return;

    // Move current block
    const speed = getSpeed();
    currentBlock.x += speed * currentBlock.dir;

    // Bounce off walls
    if (currentBlock.x + currentBlock.width > canvas.width) {
        currentBlock.dir = -1;
    }
    if (currentBlock.x < 0) {
        currentBlock.dir = 1;
    }
}

// ─── Main Loop ───
function gameLoop() {
    GameUI.tick();
    frameCount++;

    // Clear
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Smooth camera
    cameraY += (targetCameraY - cameraY) * 0.08;

    ctx.save();
    if (screenShake > 0) {
        ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
        screenShake *= 0.85;
        if (screenShake < 0.5) screenShake = 0;
    }

    switch (gameState) {
        case STATE.GUIDE:
            GameGuide.drawGuide(ctx, canvas, 'stack-tower');
            break;

        case STATE.MENU:
            drawMenu();
            break;

        case STATE.PLAYING:
            update();
            updateFallingPieces();
            updateParticles();
            drawBackground();
            drawStack();
            drawCurrentBlock();
            drawFallingPieces();
            drawParticles();
            drawUI();
            break;

        case STATE.GAMEOVER:
            updateFallingPieces();
            updateParticles();
            drawBackground();
            drawStack();
            drawFallingPieces();
            drawParticles();
            drawGameOver();
            break;
    }

    ctx.restore();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

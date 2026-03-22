// NEON TETRIS - Classic Tetris with neon glow
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400; canvas.height = 650;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Grid
const COLS = 10, ROWS = 20, CELL = 28;
const GRID_X = (400 - COLS * CELL) / 2;
const GRID_Y = 650 - ROWS * CELL - 20;
let grid = [];
let gridColors = [];

// Tetrominoes
const SHAPES = {
    I: { blocks: [[0,0],[1,0],[2,0],[3,0]], color: '#00e5ff' },
    O: { blocks: [[0,0],[1,0],[0,1],[1,1]], color: '#ffea00' },
    T: { blocks: [[0,0],[1,0],[2,0],[1,1]], color: '#d500f9' },
    S: { blocks: [[1,0],[2,0],[0,1],[1,1]], color: '#76ff03' },
    Z: { blocks: [[0,0],[1,0],[1,1],[2,1]], color: '#ff1744' },
    J: { blocks: [[0,0],[0,1],[1,1],[2,1]], color: '#2979ff' },
    L: { blocks: [[2,0],[0,1],[1,1],[2,1]], color: '#ff9100' },
};
const PIECE_NAMES = ['I','O','T','S','Z','J','L'];

// Wall kick data (SRS)
const KICKS = [
    [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],
    [[0,0],[1,0],[1,1],[0,-2],[1,-2]],
    [[0,0],[1,0],[1,-1],[0,2],[1,2]],
    [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],
];
const KICKS_I = [
    [[0,0],[-2,0],[1,0],[-2,1],[1,-2]],
    [[0,0],[2,0],[-1,0],[2,-1],[-1,2]],
    [[0,0],[-1,0],[2,0],[-1,-2],[2,1]],
    [[0,0],[1,0],[-2,0],[1,2],[-2,-1]],
];

// Game state
let current = null, nextPiece = null, holdPiece = null, canHold = true;
let score = 0, level = 1, lines = 0, combo = 0;
let dropTimer = 0, dropInterval = 1000, lastTime = 0;
let lockTimer = 0, lockDelay = 500, locking = false;
let particles = [], lineClearEffects = [];
let gameOverDone = false;

// Garbage mechanic
let garbageTimer = 0;
let garbageInterval = 60000; // starts at 60s
let garbageLevel = 0;
let totalLinesCleared = 0;

// Bag randomizer
let bag = [];
function nextFromBag() {
    if (bag.length === 0) bag = [...PIECE_NAMES].sort(() => Math.random() - 0.5);
    return bag.pop();
}

function createPiece(name) {
    const s = SHAPES[name];
    return {
        name, blocks: s.blocks.map(b => [...b]), color: s.color,
        x: 3, y: 0, rotation: 0
    };
}

function rotatePiece(piece, dir) {
    const { name, blocks } = piece;
    if (name === 'O') return blocks.map(b => [...b]);
    // Find bounding box center
    let maxX = 0, maxY = 0;
    blocks.forEach(b => { maxX = Math.max(maxX, b[0]); maxY = Math.max(maxY, b[1]); });
    const size = Math.max(maxX, maxY) + 1;
    return blocks.map(b => dir > 0 ? [size - 1 - b[1], b[0]] : [b[1], size - 1 - b[0]]);
}

function collides(blocks, ox, oy) {
    for (const b of blocks) {
        const x = b[0] + ox, y = b[1] + oy;
        if (x < 0 || x >= COLS || y >= ROWS) return true;
        if (y >= 0 && grid[y][x]) return true;
    }
    return false;
}

function tryRotate(dir) {
    if (!current || current.name === 'O') return;
    const newBlocks = rotatePiece(current, dir);
    const fromRot = current.rotation;
    const toRot = (fromRot + dir + 4) % 4;
    const kicks = current.name === 'I' ? KICKS_I : KICKS;
    const kickSet = kicks[fromRot];
    for (const [kx, ky] of kickSet) {
        if (!collides(newBlocks, current.x + kx, current.y + ky)) {
            // T-spin detection
            let tSpin = false;
            if (current.name === 'T') {
                let corners = 0;
                const cx = current.x + kx + 1, cy = current.y + ky + 1;
                [[0,0],[2,0],[0,2],[2,2]].forEach(([dx,dy]) => {
                    const tx = cx + dx - 1, ty = cy + dy - 1;
                    if (tx < 0 || tx >= COLS || ty >= ROWS || (ty >= 0 && grid[ty][tx])) corners++;
                });
                if (corners >= 3) tSpin = true;
            }
            current.blocks = newBlocks;
            current.x += kx; current.y += ky;
            current.rotation = toRot;
            current.tSpin = tSpin;
            Sound.click();
            return;
        }
    }
}

function ghostY() {
    let gy = current.y;
    while (!collides(current.blocks, current.x, gy + 1)) gy++;
    return gy;
}

function lockPiece() {
    const tSpin = current.tSpin || false;
    current.blocks.forEach(b => {
        const x = b[0] + current.x, y = b[1] + current.y;
        if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
            grid[y][x] = 1;
            gridColors[y][x] = current.color;
        }
    });
    // Check lines - explicitly check every cell is non-zero
    let cleared = [];
    for (let r = ROWS - 1; r >= 0; r--) {
        let full = true;
        for (let c = 0; c < COLS; c++) {
            if (grid[r][c] === 0 || grid[r][c] === null || grid[r][c] === undefined) {
                full = false;
                break;
            }
        }
        if (full) cleared.push(r);
    }
    if (cleared.length > 0) {
        combo++;
        // Score
        const baseScores = [0, 100, 300, 500, 800];
        let pts = baseScores[Math.min(cleared.length, 4)] * level;
        if (tSpin) pts *= 2;
        pts *= (1 + combo * 0.5);
        score += Math.floor(pts);
        lines += cleared.length;
        totalLinesCleared += cleared.length;
        level = Math.floor(lines / 10) + 1;
        dropInterval = Math.max(100, 1000 - (level - 1) * 50);

        // Check garbage level milestones (every 10 lines cleared increases garbage speed)
        if (totalLinesCleared >= 30) {
            garbageInterval = 30000;
            garbageLevel = 3;
        } else if (totalLinesCleared >= 20) {
            garbageInterval = 45000;
            garbageLevel = 2;
        } else if (totalLinesCleared >= 10) {
            garbageInterval = 45000;
            garbageLevel = 1;
        }

        // Effects
        cleared.forEach(r => {
            for (let c = 0; c < COLS; c++) {
                for (let i = 0; i < 4; i++) {
                    particles.push({
                        x: GRID_X + c * CELL + CELL / 2,
                        y: GRID_Y + r * CELL + CELL / 2,
                        vx: (Math.random() - 0.5) * 6,
                        vy: (Math.random() - 0.5) * 4 - 2,
                        life: 1, color: gridColors[r][c] || '#00e5ff', size: 3
                    });
                }
            }
        });
        // Remove lines - sort descending and splice one at a time
        cleared.sort((a, b) => b - a);
        for (let i = 0; i < cleared.length; i++) {
            const r = cleared[i];
            grid.splice(r, 1);
            gridColors.splice(r, 1);
            grid.unshift(new Array(COLS).fill(0));
            gridColors.unshift(new Array(COLS).fill(null));
        }
        if (cleared.length === 4) Sound.levelUp();
        else Sound.hit();
    } else {
        combo = 0;
        Sound.stackPlace();
    }
    locking = false; lockTimer = 0;
    spawnPiece();
}

function spawnPiece() {
    if (!nextPiece) nextPiece = createPiece(nextFromBag());
    current = nextPiece;
    current.x = 3; current.y = 0; current.rotation = 0; current.tSpin = false;
    nextPiece = createPiece(nextFromBag());
    canHold = true;
    if (collides(current.blocks, current.x, current.y)) {
        state = GAMEOVER;
        Sound.death();
        gameOverDone = true;
        ArcadeSystem.submitScore('neon-tetris', score);
    }
}

function doHold() {
    if (!canHold) return;
    canHold = false;
    const name = current.name;
    if (holdPiece) {
        current = createPiece(holdPiece);
        current.x = 3; current.y = 0;
    } else {
        spawnPiece();
    }
    holdPiece = name;
    locking = false; lockTimer = 0;
    Sound.click();
}

function hardDrop() {
    const gy = ghostY();
    score += (gy - current.y) * 2;
    current.y = gy;
    // Drop particles
    current.blocks.forEach(b => {
        particles.push({
            x: GRID_X + (b[0] + current.x) * CELL + CELL / 2,
            y: GRID_Y + (b[1] + gy) * CELL + CELL,
            vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2 - 1,
            life: 0.8, color: current.color, size: 2
        });
    });
    lockPiece();
    Sound.explode();
}

function startGame() {
    grid = []; gridColors = [];
    for (let r = 0; r < ROWS; r++) {
        grid.push(new Array(COLS).fill(0));
        gridColors.push(new Array(COLS).fill(null));
    }
    score = 0; level = 1; lines = 0; combo = 0;
    dropTimer = 0; dropInterval = 1000;
    locking = false; lockTimer = 0;
    current = null; nextPiece = null; holdPiece = null; canHold = true;
    bag = []; particles = []; gameOverDone = false;
    garbageTimer = 0; garbageInterval = 60000; garbageLevel = 0; totalLinesCleared = 0;
    spawnPiece();
    state = PLAYING;
    Sound.gameStart();
}

// Input
let keys = {};
let touchStartX = 0, touchStartY = 0, touchStartTime = 0, lastTapTime = 0;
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
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        if (!collides(current.blocks, current.x - 1, current.y)) { current.x--; Sound.click(); }
    }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        if (!collides(current.blocks, current.x + 1, current.y)) { current.x++; Sound.click(); }
    }
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') tryRotate(1);
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        if (!collides(current.blocks, current.x, current.y + 1)) { current.y++; score++; dropTimer = 0; }
    }
    if (e.key === ' ') hardDrop();
    if (e.key === 'c' || e.key === 'C') doHold();
    if (e.key === 'z' || e.key === 'Z') tryRotate(-1);
});

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const sx = (t.clientX - rect.left) * (400 / rect.width);
    const sy = (t.clientY - rect.top) * (650 / rect.height);
    touchStartX = sx; touchStartY = sy; touchStartTime = Date.now();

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

    // Double tap detection for hold
    const now = Date.now();
    if (now - lastTapTime < 300) { doHold(); lastTapTime = 0; return; }
    lastTapTime = now;
});

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    if (state !== PLAYING || !current) return;
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const sx = (t.clientX - rect.left) * (400 / rect.width);
    const sy = (t.clientY - rect.top) * (650 / rect.height);
    const dx = sx - touchStartX, dy = sy - touchStartY;

    if (Math.abs(dx) > CELL * 0.8) {
        const dir = dx > 0 ? 1 : -1;
        if (!collides(current.blocks, current.x + dir, current.y)) { current.x += dir; }
        touchStartX = sx;
    }
    if (dy > CELL * 1.2) {
        if (!collides(current.blocks, current.x, current.y + 1)) { current.y++; score++; dropTimer = 0; }
        touchStartY = sy;
    }
});

canvas.addEventListener('touchend', e => {
    e.preventDefault();
    if (state !== PLAYING || !current) return;
    const dt = Date.now() - touchStartTime;
    const t = e.changedTouches[0];
    const rect = canvas.getBoundingClientRect();
    const ex = (t.clientX - rect.left) * (400 / rect.width);
    const ey = (t.clientY - rect.top) * (650 / rect.height);
    const dx = ex - touchStartX, dy = ey - touchStartY;
    const dist = Math.sqrt(dx*dx + dy*dy);

    if (dist < 15 && dt < 200) {
        // Tap = rotate
        tryRotate(1);
    } else if (dy > 60 && Math.abs(dx) < 40 && dt < 300) {
        // Swipe down = hard drop
        hardDrop();
    }
});

// Draw helpers
function drawBlock(x, y, color, alpha) {
    const px = GRID_X + x * CELL, py = GRID_Y + y * CELL;
    ctx.globalAlpha = alpha || 1;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
    ctx.shadowBlur = 0;
    // Inner highlight
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(px + 2, py + 2, CELL - 6, 3);
    ctx.globalAlpha = 1;
}

function drawMiniBlock(px, py, color, size) {
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 4;
    ctx.fillRect(px, py, size - 1, size - 1);
    ctx.shadowBlur = 0;
}

function drawPreview(piece, px, py, size) {
    if (!piece) return;
    const s = SHAPES[piece] || SHAPES[typeof piece === 'string' ? piece : piece.name];
    const name = typeof piece === 'string' ? piece : piece.name;
    const blocks = SHAPES[name].blocks;
    const color = SHAPES[name].color;
    blocks.forEach(b => {
        drawMiniBlock(px + b[0] * size, py + b[1] * size, color, size);
    });
}

function addGarbageLine() {
    // Create a garbage row with one random gap
    const gapCol = Math.floor(Math.random() * COLS);
    const garbageRow = [];
    const garbageColorRow = [];
    for (let c = 0; c < COLS; c++) {
        if (c === gapCol) {
            garbageRow.push(0);
            garbageColorRow.push(null);
        } else {
            garbageRow.push(1);
            garbageColorRow.push('#555555');
        }
    }
    // Remove top row, add garbage at bottom
    grid.shift();
    gridColors.shift();
    grid.push(garbageRow);
    gridColors.push(garbageColorRow);

    // Check if current piece now collides after push
    if (current && collides(current.blocks, current.x, current.y)) {
        current.y--;
        if (current.y < 0 || collides(current.blocks, current.x, current.y)) {
            state = GAMEOVER;
            Sound.death();
            gameOverDone = true;
            ArcadeSystem.submitScore('neon-tetris', score);
        }
    }

    // Particles for garbage line
    for (let c = 0; c < COLS; c++) {
        if (c !== gapCol) {
            particles.push({
                x: GRID_X + c * CELL + CELL / 2,
                y: GRID_Y + (ROWS - 1) * CELL + CELL / 2,
                vx: (Math.random() - 0.5) * 2,
                vy: -Math.random() * 3,
                life: 0.6, color: '#ff5555', size: 2
            });
        }
    }
}

function update(dt) {
    if (state !== PLAYING || !current) return;

    // Garbage timer
    garbageTimer += dt;
    if (garbageTimer >= garbageInterval) {
        garbageTimer = 0;
        // Add 1 garbage line (2 at higher garbage levels)
        const garbageCount = garbageLevel >= 3 ? 2 : 1;
        for (let i = 0; i < garbageCount; i++) {
            addGarbageLine();
        }
    }

    dropTimer += dt;
    if (dropTimer >= dropInterval) {
        dropTimer = 0;
        if (!collides(current.blocks, current.x, current.y + 1)) {
            current.y++;
            locking = false; lockTimer = 0;
        } else {
            locking = true;
        }
    }

    if (locking) {
        lockTimer += dt;
        if (lockTimer >= lockDelay) lockPiece();
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.1;
        p.life -= 0.02;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function draw() {
    // Background
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, 400, 650);

    if (state === GUIDE) { GameGuide.drawGuide(ctx, canvas, 'neon-tetris'); return; }
    if (state === MENU) {
        GameUI.drawMenu(ctx, 400, 650, {
            title: 'NEON TETRIS', subtitle: 'CLASSIC BLOCK STACKING',
            color: '#00e5ff', icon: '🟦',
            controlLines: ['←→ = MOVE   ↑ = ROTATE', '↓ = SOFT DROP   SPACE = HARD DROP', 'C = HOLD PIECE']
        });
        return;
    }

    if (state === PLAYING || state === GAMEOVER) {
        // Draw grid border
        ctx.strokeStyle = 'rgba(0,229,255,0.15)';
        ctx.lineWidth = 1;
        ctx.strokeRect(GRID_X - 1, GRID_Y - 1, COLS * CELL + 2, ROWS * CELL + 2);

        // Grid lines
        ctx.strokeStyle = 'rgba(255,255,255,0.03)';
        for (let r = 0; r <= ROWS; r++) {
            ctx.beginPath(); ctx.moveTo(GRID_X, GRID_Y + r * CELL); ctx.lineTo(GRID_X + COLS * CELL, GRID_Y + r * CELL); ctx.stroke();
        }
        for (let c = 0; c <= COLS; c++) {
            ctx.beginPath(); ctx.moveTo(GRID_X + c * CELL, GRID_Y); ctx.lineTo(GRID_X + c * CELL, GRID_Y + ROWS * CELL); ctx.stroke();
        }

        // Placed blocks
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (grid[r][c]) drawBlock(c, r, gridColors[r][c] || '#00e5ff');
            }
        }

        if (state === PLAYING && current) {
            // Ghost piece
            const gy = ghostY();
            current.blocks.forEach(b => {
                drawBlock(b[0] + current.x, b[1] + gy, current.color, 0.2);
            });
            // Current piece
            current.blocks.forEach(b => {
                drawBlock(b[0] + current.x, b[1] + current.y, current.color);
            });
        }

        // Particles
        particles.forEach(p => {
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 6;
            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        });
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;

        // HUD
        ctx.fillStyle = '#00e5ff'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'left';
        ctx.shadowColor = '#00e5ff'; ctx.shadowBlur = 4;
        ctx.fillText('SCORE', 10, 20);
        ctx.fillText(score.toLocaleString(), 10, 38);
        ctx.shadowBlur = 0;

        ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = '10px monospace';
        ctx.fillText(`LV ${level}`, 10, 56);
        ctx.fillText(`LINES ${lines}`, 10, 72);

        if (combo > 1) {
            ctx.fillStyle = '#ffea00'; ctx.font = 'bold 11px monospace';
            ctx.fillText(`COMBO x${combo}`, 10, 90);
        }

        // Next piece preview
        ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.font = '9px monospace'; ctx.textAlign = 'center';
        ctx.fillText('NEXT', 365, GRID_Y + 10);
        if (nextPiece) drawPreview(nextPiece.name, 345, GRID_Y + 18, 12);

        // Hold piece
        ctx.fillText('HOLD', 365, GRID_Y + 90);
        if (holdPiece) drawPreview(holdPiece, 345, GRID_Y + 98, 12);

        ctx.textAlign = 'left';
    }

    if (state === GAMEOVER) {
        const grades = GameUI.STANDARD_GRADES(15000, 10000, 6000, 3000, 1000);
        const { grade, color: gc } = GameUI.getGrade(score, grades);
        GameUI.drawGameOver(ctx, 400, 650, {
            score, stats: [`LEVEL ${level}`, `LINES ${lines}`, `COMBO BEST ${combo}`],
            grade, gradeColor: gc, color: '#00e5ff'
        });
    }
}

function gameLoop(ts) {
    const dt = ts - lastTime; lastTime = ts;
    GameUI.tick();
    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
}
requestAnimationFrame(ts => { lastTime = ts; gameLoop(ts); });

// ═══════════════════════════════════════════════════════════════
// NUMBER MERGE - 2048-Style Puzzle
// Swipe to slide tiles, merge same numbers!
// ═══════════════════════════════════════════════════════════════

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;

const STATE = { GUIDE: -1, MENU: 0, PLAYING: 1, GAMEOVER: 2 };
let gameState = STATE.GUIDE;

// ─── Config ───
const GRID = 4;
const TILE_GAP = 8;
const BOARD_PAD = 16;
const BOARD_TOP = 130;
const BOARD_SIZE = canvas.width - BOARD_PAD * 2;
const CELL_SIZE = (BOARD_SIZE - TILE_GAP * (GRID + 1)) / GRID;

const TILE_COLORS = {
    2: '#00e5ff', 4: '#76ff03', 8: '#ffea00', 16: '#ff9100',
    32: '#ff1744', 64: '#d500f9', 128: '#e040fb', 256: '#ffffff',
    512: '#00e5ff', 1024: '#76ff03', 2048: '#ffea00', 4096: '#ff9100',
    8192: '#ff1744'
};

function getTileColor(val) {
    return TILE_COLORS[val] || '#ffffff';
}

function getTileBg(val) {
    const c = getTileColor(val);
    // Darker version for background
    return c + '33';
}

// ─── Game State ───
let grid, score, highTile, moved, animating;
let animations = [];
let particles = [];
let frameCount = 0;
let canInput = true;
let reached2048 = false;
let celebrationTimer = 0;
let celebrationParticles = [];

// ─── Input ───
let touchStartX = 0, touchStartY = 0, touchActive = false;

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
    if (gameState === STATE.PLAYING && canInput) {
        if (e.code === 'ArrowUp' || e.code === 'KeyW') doMove('up');
        else if (e.code === 'ArrowDown' || e.code === 'KeyS') doMove('down');
        else if (e.code === 'ArrowLeft' || e.code === 'KeyA') doMove('left');
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') doMove('right');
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
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    touchStartX = (t.clientX - rect.left) * (canvas.width / rect.width);
    touchStartY = (t.clientY - rect.top) * (canvas.height / rect.height);
    touchActive = true;
}, { passive: false });

canvas.addEventListener('touchmove', e => { e.preventDefault(); }, { passive: false });

canvas.addEventListener('touchend', e => {
    e.preventDefault();
    if (!touchActive || gameState !== STATE.PLAYING || !canInput) { touchActive = false; return; }
    const t = e.changedTouches[0];
    const rect = canvas.getBoundingClientRect();
    const ex = (t.clientX - rect.left) * (canvas.width / rect.width);
    const ey = (t.clientY - rect.top) * (canvas.height / rect.height);
    const dx = ex - touchStartX;
    const dy = ey - touchStartY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 20) { touchActive = false; return; }
    if (Math.abs(dx) > Math.abs(dy)) {
        doMove(dx > 0 ? 'right' : 'left');
    } else {
        doMove(dy > 0 ? 'down' : 'up');
    }
    touchActive = false;
}, { passive: false });

// ─── Grid Helpers ───
function emptyGrid() {
    const g = [];
    for (let r = 0; r < GRID; r++) {
        g[r] = [];
        for (let c = 0; c < GRID; c++) g[r][c] = 0;
    }
    return g;
}

function cloneGrid(g) {
    return g.map(row => [...row]);
}

function emptyCells(g) {
    const cells = [];
    for (let r = 0; r < GRID; r++)
        for (let c = 0; c < GRID; c++)
            if (g[r][c] === 0) cells.push({ r, c });
    return cells;
}

function addRandomTile() {
    const empty = emptyCells(grid);
    if (empty.length === 0) return false;
    const cell = empty[Math.floor(Math.random() * empty.length)];
    const val = Math.random() < 0.9 ? 2 : 4;
    grid[cell.r][cell.c] = val;
    // Spawn animation
    animations.push({
        type: 'spawn', r: cell.r, c: cell.c, val,
        t: 0, dur: 12
    });
    return true;
}

function getCellPos(r, c) {
    const x = BOARD_PAD + TILE_GAP + c * (CELL_SIZE + TILE_GAP);
    const y = BOARD_TOP + TILE_GAP + r * (CELL_SIZE + TILE_GAP);
    return { x, y };
}

// ─── Slide Logic ───
function slideLine(line) {
    // Remove zeros
    let filtered = line.filter(v => v !== 0);
    let merged = [];
    let mergeScore = 0;
    let mergePositions = [];
    let i = 0;
    while (i < filtered.length) {
        if (i + 1 < filtered.length && filtered[i] === filtered[i + 1]) {
            const newVal = filtered[i] * 2;
            merged.push(newVal);
            mergeScore += newVal;
            mergePositions.push(merged.length - 1);
            i += 2;
        } else {
            merged.push(filtered[i]);
            i++;
        }
    }
    while (merged.length < GRID) merged.push(0);
    return { line: merged, mergeScore, mergePositions };
}

function doMove(dir) {
    if (animating) return;
    const oldGrid = cloneGrid(grid);
    let totalMergeScore = 0;
    let merges = [];
    let hasMoved = false;

    if (dir === 'left') {
        for (let r = 0; r < GRID; r++) {
            const row = grid[r].slice();
            const result = slideLine(row);
            grid[r] = result.line;
            totalMergeScore += result.mergeScore;
            for (const mp of result.mergePositions) {
                merges.push({ r, c: mp, val: result.line[mp] });
            }
        }
    } else if (dir === 'right') {
        for (let r = 0; r < GRID; r++) {
            const row = grid[r].slice().reverse();
            const result = slideLine(row);
            grid[r] = result.line.reverse();
            totalMergeScore += result.mergeScore;
            for (const mp of result.mergePositions) {
                merges.push({ r, c: GRID - 1 - mp, val: grid[r][GRID - 1 - mp] });
            }
        }
    } else if (dir === 'up') {
        for (let c = 0; c < GRID; c++) {
            const col = [];
            for (let r = 0; r < GRID; r++) col.push(grid[r][c]);
            const result = slideLine(col);
            for (let r = 0; r < GRID; r++) grid[r][c] = result.line[r];
            totalMergeScore += result.mergeScore;
            for (const mp of result.mergePositions) {
                merges.push({ r: mp, c, val: result.line[mp] });
            }
        }
    } else if (dir === 'down') {
        for (let c = 0; c < GRID; c++) {
            const col = [];
            for (let r = 0; r < GRID; r++) col.push(grid[r][c]);
            col.reverse();
            const result = slideLine(col);
            const newCol = result.line.reverse();
            for (let r = 0; r < GRID; r++) grid[r][c] = newCol[r];
            totalMergeScore += result.mergeScore;
            for (const mp of result.mergePositions) {
                merges.push({ r: GRID - 1 - mp, c, val: newCol[GRID - 1 - mp] });
            }
        }
    }

    // Check if anything changed
    for (let r = 0; r < GRID; r++)
        for (let c = 0; c < GRID; c++)
            if (grid[r][c] !== oldGrid[r][c]) hasMoved = true;

    if (!hasMoved) return;

    score += totalMergeScore;

    // Track high tile
    for (let r = 0; r < GRID; r++)
        for (let c = 0; c < GRID; c++)
            if (grid[r][c] > highTile) {
                highTile = grid[r][c];
                // Celebration when reaching 2048 for the first time
                if (highTile >= 2048 && !reached2048) {
                    reached2048 = true;
                    celebrationTimer = 180; // 3 seconds at 60fps
                    Sound.levelUp();
                    // Spawn lots of celebration particles
                    for (let i = 0; i < 50; i++) {
                        const a = Math.random() * Math.PI * 2;
                        const s = Math.random() * 6 + 2;
                        celebrationParticles.push({
                            x: canvas.width / 2,
                            y: canvas.height / 2,
                            vx: Math.cos(a) * s,
                            vy: Math.sin(a) * s - 3,
                            life: 60 + Math.random() * 40,
                            maxLife: 100,
                            color: ['#ffea00','#00e5ff','#76ff03','#ff9100','#d500f9'][Math.floor(Math.random()*5)],
                            size: Math.random() * 6 + 3
                        });
                    }
                }
            }

    // Create merge animations & particles
    for (const m of merges) {
        const pos = getCellPos(m.r, m.c);
        animations.push({
            type: 'merge', r: m.r, c: m.c, val: m.val,
            t: 0, dur: 10
        });
        spawnParticles(pos.x + CELL_SIZE / 2, pos.y + CELL_SIZE / 2, getTileColor(m.val), 12, 3);
        Sound.step();
    }

    // Slide animation
    canInput = false;
    animating = true;
    setTimeout(() => {
        addRandomTile();
        animating = false;
        canInput = true;
        if (!canMove()) {
            gameOver();
        }
    }, 80);
}

function canMove() {
    // Any empty cell?
    for (let r = 0; r < GRID; r++)
        for (let c = 0; c < GRID; c++)
            if (grid[r][c] === 0) return true;
    // Any adjacent match?
    for (let r = 0; r < GRID; r++)
        for (let c = 0; c < GRID; c++) {
            const v = grid[r][c];
            if (r + 1 < GRID && grid[r + 1][c] === v) return true;
            if (c + 1 < GRID && grid[r][c + 1] === v) return true;
        }
    return false;
}

// ─── Particles ───
function spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = Math.random() * speed + 1;
        particles.push({
            x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            life: 20, maxLife: 20, color, size: Math.random() * 4 + 2
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy;
        p.vx *= 0.95; p.vy *= 0.95;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
}

// ─── Draw ───
function drawBoard() {
    // Board background
    ctx.fillStyle = '#111118';
    ctx.strokeStyle = '#222233';
    ctx.lineWidth = 2;
    const bx = BOARD_PAD, by = BOARD_TOP;
    const bs = BOARD_SIZE;
    ctx.beginPath();
    ctx.roundRect(bx, by, bs, bs, 8);
    ctx.fill();
    ctx.stroke();

    // Empty cells
    for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
            const pos = getCellPos(r, c);
            ctx.fillStyle = '#1a1a25';
            ctx.beginPath();
            ctx.roundRect(pos.x, pos.y, CELL_SIZE, CELL_SIZE, 6);
            ctx.fill();
        }
    }

    // Tiles
    for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
            const val = grid[r][c];
            if (val === 0) continue;
            const pos = getCellPos(r, c);

            // Check for active animation
            let scale = 1;
            let animObj = null;
            for (const a of animations) {
                if (a.r === r && a.c === c) { animObj = a; break; }
            }
            if (animObj) {
                const prog = animObj.t / animObj.dur;
                if (animObj.type === 'spawn') {
                    scale = prog;
                } else if (animObj.type === 'merge') {
                    scale = 1 + Math.sin(prog * Math.PI) * 0.2;
                }
            }

            const color = getTileColor(val);
            const cx = pos.x + CELL_SIZE / 2;
            const cy = pos.y + CELL_SIZE / 2;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.scale(scale, scale);

            // Tile background
            ctx.fillStyle = getTileBg(val);
            ctx.beginPath();
            ctx.roundRect(-CELL_SIZE / 2, -CELL_SIZE / 2, CELL_SIZE, CELL_SIZE, 6);
            ctx.fill();

            // Tile border glow
            ctx.strokeStyle = color;
            ctx.shadowColor = color;
            ctx.shadowBlur = val >= 128 ? 15 : 8;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(-CELL_SIZE / 2, -CELL_SIZE / 2, CELL_SIZE, CELL_SIZE, 6);
            ctx.stroke();

            // Number
            ctx.shadowBlur = 4;
            ctx.fillStyle = color;
            ctx.font = val >= 1000 ? 'bold 18px monospace' : val >= 100 ? 'bold 22px monospace' : 'bold 28px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(val.toString(), 0, 1);

            ctx.restore();
            ctx.shadowBlur = 0;
        }
    }
}

function drawUI() {
    // Score
    ctx.fillStyle = '#888';
    ctx.font = '10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('SCORE', BOARD_PAD, 30);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(score.toString(), BOARD_PAD, 60);

    // High tile - displayed prominently
    ctx.fillStyle = '#888';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('BEST TILE', canvas.width - BOARD_PAD, 30);
    const htColor = getTileColor(highTile);
    ctx.fillStyle = htColor;
    ctx.shadowColor = htColor;
    ctx.shadowBlur = 10;
    ctx.font = 'bold 32px monospace';
    ctx.fillText(highTile.toString(), canvas.width - BOARD_PAD, 62);
    ctx.shadowBlur = 0;

    // Show milestone hint
    if (highTile < 2048) {
        ctx.fillStyle = '#555';
        ctx.font = '9px monospace';
        ctx.textAlign = 'right';
        ctx.fillText('GOAL: 2048', canvas.width - BOARD_PAD, 80);
    } else {
        ctx.fillStyle = '#ffea00';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'right';
        ctx.fillText('KEEP GOING!', canvas.width - BOARD_PAD, 80);
    }

    // Controls hint
    ctx.fillStyle = '#333';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SWIPE / WASD / ARROWS', canvas.width / 2, BOARD_TOP + BOARD_SIZE + 30);

    // Next tile indicator at bottom
    const boardBottom = BOARD_TOP + BOARD_SIZE + 50;
    ctx.fillStyle = '#444';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('MERGE SAME NUMBERS!', canvas.width / 2, boardBottom);

    // Celebration overlay
    if (celebrationTimer > 0) {
        celebrationTimer--;
        const alpha = Math.min(1, celebrationTimer / 30);
        ctx.save();
        ctx.globalAlpha = alpha * 0.6;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';

        // Pulsing text
        const pulse = 1 + Math.sin(frameCount * 0.15) * 0.1;
        ctx.font = `bold ${Math.floor(36 * pulse)}px monospace`;
        ctx.fillStyle = '#ffea00';
        ctx.shadowColor = '#ffea00';
        ctx.shadowBlur = 20;
        ctx.fillText('YOU WIN!', canvas.width / 2, canvas.height / 2 - 30);

        ctx.shadowBlur = 0;
        ctx.font = 'bold 14px monospace';
        ctx.fillStyle = '#fff';
        ctx.fillText('2048 REACHED!', canvas.width / 2, canvas.height / 2 + 10);

        ctx.font = '12px monospace';
        ctx.fillStyle = '#aaa';
        ctx.fillText('Keep going for a higher score!', canvas.width / 2, canvas.height / 2 + 40);
        ctx.restore();
    }

    // Celebration particles
    for (let i = celebrationParticles.length - 1; i >= 0; i--) {
        const p = celebrationParticles[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.08;
        p.life--;
        if (p.life <= 0) { celebrationParticles.splice(i, 1); continue; }
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
}

function drawMenu() {
    GameUI.drawMenu(ctx, canvas.width, canvas.height, {
        title: 'NUMBER MERGE',
        subtitle: '2048 PUZZLE',
        color: '#00e5ff',
        icon: '#',
        controlLines: ['Swipe / WASD / Arrows', 'Merge same numbers', 'Reach the highest tile!']
    });
}

function drawGameOverScreen() {
    const thresholds = GameUI.STANDARD_GRADES(20000, 12000, 7000, 4000, 1500);
    const { grade, color: gc } = GameUI.getGrade(score, thresholds);
    GameUI.drawGameOver(ctx, canvas.width, canvas.height, {
        score: score,
        stats: ['HIGHEST TILE: ' + highTile],
        grade: grade,
        gradeColor: gc,
        color: '#00e5ff'
    });
}

// ─── Game Flow ───
function startGame() {
    grid = emptyGrid();
    score = 0;
    highTile = 0;
    animations = [];
    particles = [];
    canInput = true;
    animating = false;
    reached2048 = false;
    celebrationTimer = 0;
    celebrationParticles = [];
    addRandomTile();
    addRandomTile();
    gameState = STATE.PLAYING;
    Sound.gameStart();
}

function gameOver() {
    gameState = STATE.GAMEOVER;
    Sound.death();
    ArcadeSystem.submitScore('number-merge', score);
}

// ─── Update Animations ───
function updateAnimations() {
    for (let i = animations.length - 1; i >= 0; i--) {
        animations[i].t++;
        if (animations[i].t >= animations[i].dur) {
            animations.splice(i, 1);
        }
    }
}

// ─── Main Loop ───
function gameLoop() {
    GameUI.tick();
    frameCount++;

    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    switch (gameState) {
        case STATE.GUIDE:
            GameGuide.drawGuide(ctx, canvas, 'number-merge');
            break;
        case STATE.MENU:
            drawMenu();
            break;
        case STATE.PLAYING:
            updateAnimations();
            updateParticles();
            drawBoard();
            drawParticles();
            drawUI();
            break;
        case STATE.GAMEOVER:
            updateAnimations();
            updateParticles();
            drawBoard();
            drawParticles();
            drawGameOverScreen();
            break;
    }

    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

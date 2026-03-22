// BUBBLE POP - Bubble Shooter with match-3 mechanics
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;
const W = canvas.width, H = canvas.height;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Grid constants
const BUBBLE_R = 16;
const BUBBLE_D = BUBBLE_R * 2;
const COLS = 12;
const TOP_OFFSET = 40;
const DEAD_LINE_Y = H - 100;

// Colors
const COLORS = ['#ff1744', '#00e5ff', '#76ff03', '#ffea00', '#d500f9', '#ff9100'];
const COLOR_NAMES = ['red', 'cyan', 'green', 'yellow', 'purple', 'orange'];

// Grid
let grid = []; // 2D array [row][col], each cell: { color, special } or null
let gridOffset = 0; // descent offset
let activeColors = 4; // starts with 4 colors, increases

// Shooter
let shooter = { x: W / 2, y: H - 50, angle: -Math.PI / 2 };
let currentBubble = null;
let nextBubble = null;
let flyingBubble = null;

// Game state
let score = 0;
let shotCount = 0;
let totalPopped = 0;
let maxChain = 0;
let currentChain = 0;
let particles = [];
let fallingBubbles = [];
let aimAngle = -Math.PI / 2;

// Stage system
let currentStage = 1;
let rowsCleared = 0;
let descentInterval = 8; // shots between descents (starts at 8, decreases)

const GRADES = GameUI.STANDARD_GRADES(12000, 8000, 5000, 3000, 1000);

// --- Input ---
let keys = { left: false, right: false };
let touchAiming = false;
let touchX = null;

document.addEventListener('keydown', e => {
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); return; }
    if (state === GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
        if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (state === PLAYING) {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); shootBubble(); }
    }
});

document.addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
});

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
        touchX = (e.touches[0].clientX - rect.left) * (W / rect.width);
        const touchY = (e.touches[0].clientY - rect.top) * (H / rect.height);
        // If touch is near shooter, start aiming
        if (touchY > H - 120) {
            touchAiming = true;
        } else {
            // Tap above to aim and shoot
            const dx = touchX - shooter.x;
            const dy = touchY - shooter.y;
            aimAngle = Math.atan2(dy, dx);
            aimAngle = Math.max(-Math.PI + 0.15, Math.min(-0.15, aimAngle));
            shootBubble();
        }
    }
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    if (touchAiming && state === PLAYING) {
        const rect = canvas.getBoundingClientRect();
        touchX = (e.touches[0].clientX - rect.left) * (W / rect.width);
        const touchY = (e.touches[0].clientY - rect.top) * (H / rect.height);
        const dx = touchX - shooter.x;
        const dy = touchY - shooter.y;
        aimAngle = Math.atan2(dy, dx);
        aimAngle = Math.max(-Math.PI + 0.15, Math.min(-0.15, aimAngle));
    }
}, { passive: false });

canvas.addEventListener('touchend', e => {
    e.preventDefault();
    if (touchAiming && state === PLAYING) {
        touchAiming = false;
        shootBubble();
    }
}, { passive: false });

// Mouse aiming
canvas.addEventListener('mousemove', e => {
    if (state !== PLAYING) return;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (W / rect.width);
    const my = (e.clientY - rect.top) * (H / rect.height);
    const dx = mx - shooter.x;
    const dy = my - shooter.y;
    aimAngle = Math.atan2(dy, dx);
    aimAngle = Math.max(-Math.PI + 0.15, Math.min(-0.15, aimAngle));
});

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
    if (state === PLAYING) shootBubble();
});

function randomColor() {
    return Math.floor(Math.random() * activeColors);
}

function createBubble() {
    // Special bubble chances increase with stage
    const rainbowChance = 0.05 + (currentStage - 1) * 0.02; // 5% + 2% per stage
    const bombChance = 0.03 + (currentStage - 1) * 0.015;   // 3% + 1.5% per stage
    const isRainbow = Math.random() < Math.min(rainbowChance, 0.20);
    const isBomb = !isRainbow && Math.random() < Math.min(bombChance, 0.15);
    return {
        colorIndex: isRainbow ? -1 : (isBomb ? -2 : randomColor()),
        isRainbow: isRainbow,
        isBomb: isBomb
    };
}

function initGrid(rows) {
    grid = [];
    for (let r = 0; r < rows; r++) {
        const row = [];
        const cols = r % 2 === 0 ? COLS : COLS - 1;
        for (let c = 0; c < cols; c++) {
            if (Math.random() < 0.7) {
                row.push({ colorIndex: randomColor(), isRainbow: false, isBomb: false });
            } else {
                row.push(null);
            }
        }
        grid.push(row);
    }
}

function getBubblePos(row, col) {
    const isOdd = row % 2 === 1;
    const x = BUBBLE_R + col * BUBBLE_D + (isOdd ? BUBBLE_R : 0);
    const y = TOP_OFFSET + gridOffset + row * (BUBBLE_D * 0.866);
    return { x, y };
}

function startGame() {
    state = PLAYING;
    Sound.gameStart();
    activeColors = 3; // Start with 3 colors (stage system adds more)
    gridOffset = 0;
    shotCount = 0;
    score = 0;
    totalPopped = 0;
    maxChain = 0;
    currentChain = 0;
    particles = [];
    fallingBubbles = [];
    flyingBubble = null;
    aimAngle = -Math.PI / 2;
    currentStage = 1;
    rowsCleared = 0;
    descentInterval = 8;

    initGrid(6);
    currentBubble = createBubble();
    nextBubble = createBubble();
}

function shootBubble() {
    if (flyingBubble || !currentBubble) return;

    Sound.shoot();
    const speed = 10;
    flyingBubble = {
        x: shooter.x,
        y: shooter.y,
        vx: Math.cos(aimAngle) * speed,
        vy: Math.sin(aimAngle) * speed,
        colorIndex: currentBubble.colorIndex,
        isRainbow: currentBubble.isRainbow,
        isBomb: currentBubble.isBomb
    };

    currentBubble = nextBubble;
    nextBubble = createBubble();
    shotCount++;
    currentChain = 0;

    // Ceiling descends based on stage-adjusted interval
    if (shotCount % descentInterval === 0) {
        // Instead of using gridOffset which causes alignment issues,
        // push all existing rows down by adding a new row at top
        // The new row must maintain proper hex grid alignment
        // Row 0 is always even-parity (COLS columns), row 1 is odd (COLS-1)
        // When we unshift, the old row 0 becomes row 1, etc.
        // So the new row must have the right column count for row 0 (even = COLS)
        const newRow = [];
        const cols = COLS; // Row 0 always has COLS columns
        for (let c = 0; c < cols; c++) {
            if (Math.random() < 0.6) {
                newRow.push({ colorIndex: randomColor(), isRainbow: false, isBomb: false });
            } else {
                newRow.push(null);
            }
        }

        // Fix column counts for all existing rows to match their new parity
        // After unshift, old row[i] becomes row[i+1], so its parity flips
        for (let r = 0; r < grid.length; r++) {
            const newRowIndex = r + 1;
            const expectedCols = newRowIndex % 2 === 0 ? COLS : COLS - 1;
            if (grid[r].length > expectedCols) {
                // Shrink: move last bubble to null or remove
                grid[r] = grid[r].slice(0, expectedCols);
            } else if (grid[r].length < expectedCols) {
                // Grow: add null at end
                while (grid[r].length < expectedCols) grid[r].push(null);
            }
        }

        grid.unshift(newRow);
        // gridOffset stays at 0 - we use row indices for positioning, no offset drift

        // Stage-based color increase
        // Colors increase per stage, not per shot count
    }
}

function snapToGrid(x, y) {
    // Find best row/col
    let bestRow = 0, bestCol = 0, bestDist = Infinity;

    for (let r = 0; r <= grid.length; r++) {
        const cols = r % 2 === 0 ? COLS : COLS - 1;
        for (let c = 0; c < cols; c++) {
            const pos = getBubblePos(r, c);
            const dx = x - pos.x;
            const dy = y - pos.y;
            const dist = dx * dx + dy * dy;
            if (dist < bestDist) {
                bestDist = dist;
                bestRow = r;
                bestCol = c;
            }
        }
    }

    return { row: bestRow, col: bestCol };
}

function getNeighbors(row, col) {
    const isOdd = row % 2 === 1;
    const dirs = isOdd
        ? [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0], [1, 1]]
        : [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]];

    const neighbors = [];
    for (const [dr, dc] of dirs) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr >= 0 && nr < grid.length) {
            const maxC = nr % 2 === 0 ? COLS : COLS - 1;
            if (nc >= 0 && nc < maxC) {
                neighbors.push({ row: nr, col: nc });
            }
        }
    }
    return neighbors;
}

function findConnected(row, col, targetColor) {
    const visited = new Set();
    const stack = [{ row, col }];
    const connected = [];

    while (stack.length > 0) {
        const { row: r, col: c } = stack.pop();
        const key = `${r},${c}`;
        if (visited.has(key)) continue;
        visited.add(key);

        if (r < 0 || r >= grid.length) continue;
        const maxC = r % 2 === 0 ? COLS : COLS - 1;
        if (c < 0 || c >= maxC) continue;

        const cell = grid[r] && grid[r][c];
        if (!cell) continue;
        if (targetColor !== -1 && cell.colorIndex !== targetColor && !cell.isRainbow) continue;

        connected.push({ row: r, col: c });

        for (const n of getNeighbors(r, c)) {
            stack.push(n);
        }
    }
    return connected;
}

function findHanging() {
    // BFS from top row to find all connected bubbles
    const visited = new Set();
    const stack = [];

    // Start from all bubbles in row 0
    if (grid.length > 0) {
        for (let c = 0; c < grid[0].length; c++) {
            if (grid[0][c]) {
                stack.push({ row: 0, col: c });
            }
        }
    }

    while (stack.length > 0) {
        const { row: r, col: c } = stack.pop();
        const key = `${r},${c}`;
        if (visited.has(key)) continue;
        visited.add(key);

        const cell = grid[r] && grid[r][c];
        if (!cell) continue;

        for (const n of getNeighbors(r, c)) {
            if (grid[n.row] && grid[n.row][n.col]) {
                stack.push(n);
            }
        }
    }

    // Find all bubbles NOT in visited
    const hanging = [];
    for (let r = 0; r < grid.length; r++) {
        if (!grid[r]) continue;
        for (let c = 0; c < grid[r].length; c++) {
            if (grid[r][c] && !visited.has(`${r},${c}`)) {
                hanging.push({ row: r, col: c });
            }
        }
    }
    return hanging;
}

function popBubbles(list) {
    // Track which rows had bubbles popped
    const affectedRows = new Set();
    for (const { row, col } of list) {
        const pos = getBubblePos(row, col);
        const cell = grid[row][col];
        if (!cell) continue;
        const color = cell.colorIndex >= 0 ? COLORS[cell.colorIndex] : '#fff';

        // Particles
        for (let i = 0; i < 6; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 2 + Math.random() * 3;
            particles.push({
                x: pos.x, y: pos.y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 20 + Math.random() * 10,
                maxLife: 30,
                radius: 3 + Math.random() * 3,
                color
            });
        }

        grid[row][col] = null;
        totalPopped++;
        affectedRows.add(row);
    }

    // Check if any rows are now completely empty and count them
    let newRowsCleared = 0;
    for (const r of affectedRows) {
        if (r < grid.length && grid[r]) {
            const allEmpty = grid[r].every(cell => cell === null);
            if (allEmpty) newRowsCleared++;
        }
    }

    // Clean up empty rows from top
    while (grid.length > 0 && grid[0] && grid[0].every(cell => cell === null)) {
        grid.shift();
        newRowsCleared++;
    }

    if (newRowsCleared > 0) {
        rowsCleared += newRowsCleared;
        // Stage up every 3 rows cleared
        const newStage = Math.floor(rowsCleared / 3) + 1;
        if (newStage > currentStage) {
            currentStage = newStage;
            // Add a color per stage, up to 7 (use all 6 COLORS indices 0-5 = 6, plus we cap at 7 via index)
            activeColors = Math.min(3 + (currentStage - 1), Math.min(COLORS.length, 7));
            // Decrease descent interval at higher stages
            if (currentStage >= 5) descentInterval = 4;
            else if (currentStage >= 3) descentInterval = 6;
            else descentInterval = 8;
            Sound.levelUp();
        }
    }
}

function dropHanging(hanging) {
    for (const { row, col } of hanging) {
        const pos = getBubblePos(row, col);
        const cell = grid[row][col];
        if (!cell) continue;

        fallingBubbles.push({
            x: pos.x, y: pos.y,
            vx: (Math.random() - 0.5) * 3,
            vy: 1 + Math.random() * 2,
            colorIndex: cell.colorIndex,
            isRainbow: cell.isRainbow,
            life: 60
        });

        grid[row][col] = null;
        totalPopped++;
    }
}

function update() {
    if (state !== PLAYING) return;

    // Keyboard aiming
    const AIM_SPEED = 0.03;
    if (keys.left) aimAngle -= AIM_SPEED;
    if (keys.right) aimAngle += AIM_SPEED;
    aimAngle = Math.max(-Math.PI + 0.15, Math.min(-0.15, aimAngle));

    // Flying bubble
    if (flyingBubble) {
        const fb = flyingBubble;
        fb.x += fb.vx;
        fb.y += fb.vy;

        // Wall bounce
        if (fb.x - BUBBLE_R <= 0) { fb.x = BUBBLE_R; fb.vx = Math.abs(fb.vx); }
        if (fb.x + BUBBLE_R >= W) { fb.x = W - BUBBLE_R; fb.vx = -Math.abs(fb.vx); }

        // Check collision with grid bubbles
        let collided = false;
        for (let r = 0; r < grid.length; r++) {
            if (!grid[r]) continue;
            for (let c = 0; c < grid[r].length; c++) {
                if (!grid[r][c]) continue;
                const pos = getBubblePos(r, c);
                const dx = fb.x - pos.x;
                const dy = fb.y - pos.y;
                if (dx * dx + dy * dy < BUBBLE_D * BUBBLE_D * 0.85) {
                    collided = true;
                    break;
                }
            }
            if (collided) break;
        }

        // Hit ceiling
        if (fb.y - BUBBLE_R <= TOP_OFFSET + gridOffset) {
            collided = true;
        }

        if (collided) {
            // Snap to grid
            const snap = snapToGrid(fb.x, fb.y);

            // Ensure row exists
            while (grid.length <= snap.row) {
                const cols = grid.length % 2 === 0 ? COLS : COLS - 1;
                const newRow = new Array(cols).fill(null);
                grid.push(newRow);
            }

            const maxC = snap.row % 2 === 0 ? COLS : COLS - 1;
            if (snap.col >= 0 && snap.col < maxC) {
                grid[snap.row][snap.col] = {
                    colorIndex: fb.colorIndex,
                    isRainbow: fb.isRainbow,
                    isBomb: fb.isBomb
                };

                Sound.stackPlace();

                // Check for matches
                if (fb.isBomb) {
                    // Bomb: pop all adjacent
                    const neighbors = getNeighbors(snap.row, snap.col);
                    const toPop = [{ row: snap.row, col: snap.col }];
                    for (const n of neighbors) {
                        if (grid[n.row] && grid[n.row][n.col]) toPop.push(n);
                    }
                    const pts = toPop.length * 20;
                    score += pts;
                    currentChain++;
                    popBubbles(toPop);
                    Sound.explode();
                } else {
                    const matchColor = fb.isRainbow ? -1 : fb.colorIndex;
                    let connected;

                    if (fb.isRainbow) {
                        // Find best color match from neighbors
                        let bestColor = -1;
                        let bestCount = 0;
                        for (let ci = 0; ci < activeColors; ci++) {
                            const conn = findConnected(snap.row, snap.col, ci);
                            // Rainbow matches any, so check each neighbor color
                            if (conn.length > bestCount) {
                                bestCount = conn.length;
                                bestColor = ci;
                            }
                        }
                        // Now do proper connected with the chosen color, plus rainbow
                        grid[snap.row][snap.col].colorIndex = bestColor >= 0 ? bestColor : 0;
                        connected = findConnected(snap.row, snap.col, bestColor >= 0 ? bestColor : 0);
                    } else {
                        connected = findConnected(snap.row, snap.col, fb.colorIndex);
                    }

                    if (connected.length >= 3) {
                        currentChain++;
                        maxChain = Math.max(maxChain, currentChain);
                        const chainMult = currentChain;
                        const pts = connected.length * 10 * chainMult;
                        score += pts;
                        popBubbles(connected);
                        Sound.coin();

                        // Check hanging
                        const hanging = findHanging();
                        if (hanging.length > 0) {
                            const hangPts = hanging.length * 15 * chainMult;
                            score += hangPts;
                            dropHanging(hanging);
                            Sound.explode();
                        }
                    }
                }
            }

            flyingBubble = null;

            // Check game over
            checkGameOver();
        }
    }

    // Falling bubbles
    for (let i = fallingBubbles.length - 1; i >= 0; i--) {
        const fb = fallingBubbles[i];
        fb.x += fb.vx;
        fb.y += fb.vy;
        fb.vy += 0.3;
        fb.life--;
        if (fb.life <= 0 || fb.y > H + 50) fallingBubbles.splice(i, 1);
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function checkGameOver() {
    // Check if any bubble is below dead line
    for (let r = 0; r < grid.length; r++) {
        if (!grid[r]) continue;
        for (let c = 0; c < grid[r].length; c++) {
            if (grid[r][c]) {
                const pos = getBubblePos(r, c);
                if (pos.y + BUBBLE_R >= DEAD_LINE_Y) {
                    gameOver();
                    return;
                }
            }
        }
    }
}

function gameOver() {
    state = GAMEOVER;
    Sound.death();
    ArcadeSystem.submitScore('bubble-pop', score);
}

function drawBubble(x, y, colorIndex, isRainbow, isBomb, r) {
    const radius = r || BUBBLE_R;
    if (isBomb) {
        ctx.fillStyle = '#555';
        ctx.shadowColor = '#ff1744';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ff1744';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('B', x, y + 4);
        return;
    }
    if (isRainbow) {
        const t = performance.now() * 0.003;
        const grad = ctx.createLinearGradient(x - radius, y, x + radius, y);
        grad.addColorStop(0, `hsl(${(t * 60) % 360}, 100%, 60%)`);
        grad.addColorStop(0.5, `hsl(${(t * 60 + 120) % 360}, 100%, 60%)`);
        grad.addColorStop(1, `hsl(${(t * 60 + 240) % 360}, 100%, 60%)`);
        ctx.fillStyle = grad;
        ctx.shadowColor = '#fff';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        return;
    }
    if (colorIndex < 0 || colorIndex >= COLORS.length) return;
    const color = COLORS[colorIndex];
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Highlight
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.arc(x - radius * 0.25, y - radius * 0.25, radius * 0.35, 0, Math.PI * 2);
    ctx.fill();
}

function draw() {
    ctx.fillStyle = '#0a0a14';
    ctx.fillRect(0, 0, W, H);

    if (state === GUIDE) {
        GameGuide.drawGuide(ctx, canvas, 'bubble-pop');
        return;
    }

    if (state === MENU) {
        GameUI.drawMenu(ctx, W, H, {
            title: 'BUBBLE POP',
            subtitle: 'Match 3+ to pop!',
            color: '#00e5ff',
            icon: '🫧',
            controlLines: ['←→ / Touch = Aim', 'Space / Tap = Shoot', 'Match 3+ same color to pop']
        });
        return;
    }

    // Dead line
    ctx.strokeStyle = 'rgba(255,23,68,0.3)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(0, DEAD_LINE_Y);
    ctx.lineTo(W, DEAD_LINE_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(255,23,68,0.15)';
    ctx.font = '8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DEAD LINE', W / 2, DEAD_LINE_Y + 12);

    // Draw grid bubbles
    for (let r = 0; r < grid.length; r++) {
        if (!grid[r]) continue;
        for (let c = 0; c < grid[r].length; c++) {
            if (!grid[r][c]) continue;
            const pos = getBubblePos(r, c);
            if (pos.y < -BUBBLE_R || pos.y > H + BUBBLE_R) continue;
            drawBubble(pos.x, pos.y, grid[r][c].colorIndex, grid[r][c].isRainbow, grid[r][c].isBomb);
        }
    }

    // Flying bubble
    if (flyingBubble) {
        drawBubble(flyingBubble.x, flyingBubble.y, flyingBubble.colorIndex, flyingBubble.isRainbow, flyingBubble.isBomb);
    }

    // Falling bubbles
    for (const fb of fallingBubbles) {
        const alpha = fb.life / 60;
        ctx.globalAlpha = alpha;
        drawBubble(fb.x, fb.y, fb.colorIndex, fb.isRainbow, false);
    }
    ctx.globalAlpha = 1;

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

    // Aim line (dotted trajectory preview)
    if (state === PLAYING && !flyingBubble) {
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 1;

        // Trace the trajectory with wall bounces
        let ax = shooter.x;
        let ay = shooter.y;
        let avx = Math.cos(aimAngle);
        let avy = Math.sin(aimAngle);

        ctx.beginPath();
        ctx.moveTo(ax, ay);
        for (let step = 0; step < 300; step++) {
            ax += avx * 3;
            ay += avy * 3;
            if (ax - BUBBLE_R <= 0 || ax + BUBBLE_R >= W) avx = -avx;
            if (ay <= TOP_OFFSET + gridOffset) break;
            ctx.lineTo(ax, ay);
        }
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // Shooter base
    ctx.fillStyle = '#1a1a2e';
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(shooter.x, shooter.y, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Current bubble on shooter
    if (currentBubble && !flyingBubble) {
        drawBubble(shooter.x, shooter.y, currentBubble.colorIndex, currentBubble.isRainbow, currentBubble.isBomb);

        // Aiming arrow
        const arrowLen = 35;
        const ax = shooter.x + Math.cos(aimAngle) * arrowLen;
        const ay = shooter.y + Math.sin(aimAngle) * arrowLen;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(shooter.x + Math.cos(aimAngle) * 15, shooter.y + Math.sin(aimAngle) * 15);
        ctx.lineTo(ax, ay);
        ctx.stroke();
    }

    // Next bubble preview
    if (nextBubble) {
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('NEXT', shooter.x + 55, shooter.y - 10);
        drawBubble(shooter.x + 55, shooter.y + 5, nextBubble.colorIndex, nextBubble.isRainbow, nextBubble.isBomb, BUBBLE_R * 0.7);
    }

    // HUD
    if (state === PLAYING) {
        GameUI.drawScoreHUD(ctx, W, score, {});

        // Stage display
        ctx.fillStyle = '#ffea00';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#ffea00';
        ctx.shadowBlur = 4;
        ctx.fillText(`STAGE ${currentStage}`, W / 2, 25);
        ctx.shadowBlur = 0;

        // Shot counter and descent warning
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.font = '9px monospace';
        ctx.textAlign = 'right';
        const shotsUntilDescent = descentInterval - (shotCount % descentInterval);
        ctx.fillText(`SHOTS: ${shotCount}  DROP: ${shotsUntilDescent}`, W - 10, 25);

        // Colors in play
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.textAlign = 'left';
        ctx.fillText(`COLORS: ${activeColors}`, 10, 25);

        // Chain
        if (currentChain > 1) {
            ctx.fillStyle = '#ffea00';
            ctx.font = 'bold 12px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`CHAIN x${currentChain}!`, W / 2, DEAD_LINE_Y + 30);
        }
    }

    if (state === GAMEOVER) {
        const g = GameUI.getGrade(score, GRADES);
        GameUI.drawGameOver(ctx, W, H, {
            score,
            stats: [
                `STAGE: ${currentStage}`,
                `BUBBLES POPPED: ${totalPopped}`,
                `MAX CHAIN: ${maxChain}`,
                `SHOTS: ${shotCount}`
            ],
            grade: g.grade,
            gradeColor: g.color,
            color: '#00e5ff'
        });
    }

    GameUI.drawFlash(ctx, W, H);
    GameUI.drawRipples(ctx);
}

function gameLoop() {
    GameUI.tick();
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

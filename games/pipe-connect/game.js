// PIPE CONNECT - Rotate pipes to connect start to end
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;
const W = canvas.width, H = canvas.height;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Pipe types: connections in [top, right, bottom, left] before rotation
const STRAIGHT = 0, ELBOW = 1, TEE = 2, CROSS = 3, EMPTY = 4;
const PIPE_CONNS = {
    [STRAIGHT]: [1,0,1,0],
    [ELBOW]:    [1,1,0,0],
    [TEE]:      [1,1,0,1],
    [CROSS]:    [1,1,1,1],
    [EMPTY]:    [0,0,0,0],
};

let round, score, totalScore, grid, gridSize, timer, timerMax;
let flowCells, flowAnim, flowComplete, flowTimer;
let hintTimer, showHint, particles;
let roundsCleared, lastTime = 0;
let moveCount, optimalMoves;

function getGridSize(r) {
    if (r <= 3) return 4;
    if (r <= 6) return 5;
    if (r <= 9) return 6;
    return 7;
}

function rotateConns(conns, times) {
    const c = [...conns];
    for (let i = 0; i < times; i++) {
        const last = c.pop();
        c.unshift(last);
    }
    return c;
}

function getConns(cell) {
    return rotateConns(PIPE_CONNS[cell.type], cell.rot);
}

// dir: 0=top, 1=right, 2=bottom, 3=left
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const OPP = [2, 3, 0, 1];

function generatePuzzle(size) {
    // Generate a solvable puzzle by building a path from (0,0) to (size-1,size-1)
    // then filling remaining cells, then scrambling rotations
    const g = [];
    for (let r = 0; r < size; r++) {
        g[r] = [];
        for (let c = 0; c < size; c++) {
            g[r][c] = { type: EMPTY, rot: 0, solvedRot: 0 };
        }
    }

    // BFS path from top-left to bottom-right
    const visited = Array.from({length: size}, () => Array(size).fill(false));
    const parent = Array.from({length: size}, () => Array(size).fill(null));
    const queue = [[0, 0]];
    visited[0][0] = true;

    // Random BFS for variety
    while (queue.length > 0) {
        const idx = Math.floor(Math.random() * queue.length);
        const [cy, cx] = queue.splice(idx, 1)[0];
        if (cy === size - 1 && cx === size - 1) break;
        const dirs = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
        for (const d of dirs) {
            const ny = cy + DY[d], nx = cx + DX[d];
            if (ny >= 0 && ny < size && nx >= 0 && nx < size && !visited[ny][nx]) {
                visited[ny][nx] = true;
                parent[ny][nx] = { y: cy, x: cx, dir: d };
                queue.push([ny, nx]);
            }
        }
    }

    // Trace path and set connections
    const connections = Array.from({length: size}, () =>
        Array.from({length: size}, () => [false, false, false, false])
    );

    let cur = { y: size - 1, x: size - 1 };
    while (parent[cur.y][cur.x] !== null) {
        const p = parent[cur.y][cur.x];
        connections[p.y][p.x][p.dir] = true;
        connections[cur.y][cur.x][OPP[p.dir]] = true;
        cur = { y: p.y, x: p.x };
    }

    // Add some extra connections for non-path cells to make it interesting
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (Math.random() < 0.3) {
                const d = Math.floor(Math.random() * 4);
                const nr = r + DY[d], nc = c + DX[d];
                if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
                    connections[r][c][d] = true;
                    connections[nr][nc][OPP[d]] = true;
                }
            }
        }
    }

    // Determine pipe type and solved rotation from connections
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            const conn = connections[r][c];
            const count = conn.filter(Boolean).length;
            if (count === 0) {
                g[r][c] = { type: EMPTY, rot: 0, solvedRot: 0 };
                continue;
            }

            // Find best matching pipe type and rotation
            let bestType = EMPTY, bestRot = 0;
            for (const ptype of [STRAIGHT, ELBOW, TEE, CROSS]) {
                for (let rot = 0; rot < 4; rot++) {
                    const pc = rotateConns(PIPE_CONNS[ptype], rot);
                    let match = true;
                    for (let d = 0; d < 4; d++) {
                        if ((pc[d] === 1) !== conn[d]) { match = false; break; }
                    }
                    if (match) { bestType = ptype; bestRot = rot; break; }
                }
                if (bestType !== EMPTY) break;
            }

            // If no exact match, use cross
            if (bestType === EMPTY && count > 0) {
                bestType = CROSS;
                bestRot = 0;
            }

            g[r][c] = { type: bestType, rot: bestRot, solvedRot: bestRot };
        }
    }

    // Scramble rotations
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (g[r][c].type !== EMPTY && g[r][c].type !== CROSS) {
                g[r][c].rot = Math.floor(Math.random() * 4);
            }
        }
    }

    return g;
}

function checkConnection(g, size) {
    // BFS from (0,0) to see if we reach (size-1,size-1)
    const visited = Array.from({length: size}, () => Array(size).fill(false));
    const queue = [[0, 0]];
    visited[0][0] = true;
    const connected = [[0, 0]];

    while (queue.length > 0) {
        const [cy, cx] = queue.shift();
        const conns = getConns(g[cy][cx]);
        for (let d = 0; d < 4; d++) {
            if (!conns[d]) continue;
            const ny = cy + DY[d], nx = cx + DX[d];
            if (ny < 0 || ny >= size || nx < 0 || nx >= size) continue;
            if (visited[ny][nx]) continue;
            const nconns = getConns(g[ny][nx]);
            if (!nconns[OPP[d]]) continue;
            visited[ny][nx] = true;
            queue.push([ny, nx]);
            connected.push([ny, nx]);
        }
    }

    return { success: visited[size - 1][size - 1], cells: connected };
}

function startGame() {
    state = PLAYING;
    Sound.gameStart();
    totalScore = 0;
    round = 1;
    roundsCleared = 0;
    particles = [];
    startRound();
}

function startRound() {
    gridSize = getGridSize(round);
    grid = generatePuzzle(gridSize);
    timerMax = 30 + (round - 1) * 5;
    timer = timerMax;
    flowCells = [];
    flowAnim = 0;
    flowComplete = false;
    flowTimer = 0;
    showHint = round <= 2;
    hintTimer = round <= 2 ? 2.0 : 0;
    moveCount = 0;
    // Calculate optimal moves: count how many pipes need rotation
    optimalMoves = 0;
    for (let r = 0; r < gridSize; r++) {
        for (let c = 0; c < gridSize; c++) {
            if (grid[r][c].type !== EMPTY && grid[r][c].type !== CROSS) {
                const needed = (grid[r][c].solvedRot - grid[r][c].rot + 4) % 4;
                if (needed > 0) optimalMoves += Math.min(needed, 4 - needed); // could go either way, take minimum
            }
        }
    }
    if (optimalMoves === 0) optimalMoves = 1; // avoid division by zero
}

function endGame() {
    state = GAMEOVER;
    Sound.death();
    ArcadeSystem.submitScore('pipe-connect', totalScore);
}

// Input
canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const tx = (t.clientX - rect.left) * (W / rect.width);
    const ty = (t.clientY - rect.top) * (H / rect.height);
    handleClick(tx, ty);
}, { passive: false });

canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (W / rect.width);
    const my = (e.clientY - rect.top) * (H / rect.height);
    handleClick(mx, my);
});

document.addEventListener('keydown', e => {
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); return; }
    if (state === GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startGame(); return; }
        if (e.code === 'Escape') { e.preventDefault(); window.location.href = '../../index.html'; return; }
        return;
    }
});

function handleClick(mx, my) {
    if (state === GUIDE) { state = MENU; return; }
    if (state === MENU) { startGame(); return; }
    if (state === GAMEOVER) {
        const btn = GameUI.checkGameOverClick(mx, my);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (state !== PLAYING || flowComplete) return;

    // Find cell size and offset
    const padding = 30;
    const cellSize = Math.min((W - padding * 2) / gridSize, (H - 140) / gridSize);
    const offsetX = (W - cellSize * gridSize) / 2;
    const offsetY = 100;

    const col = Math.floor((mx - offsetX) / cellSize);
    const row = Math.floor((my - offsetY) / cellSize);

    if (row >= 0 && row < gridSize && col >= 0 && col < gridSize) {
        if (grid[row][col].type !== EMPTY && grid[row][col].type !== CROSS) {
            grid[row][col].rot = (grid[row][col].rot + 1) % 4;
            moveCount++;
            Sound.click();
            GameUI.addRipple(mx, my, '#00e5ff');

            // Check connection - verify complete path from START (0,0) to END (size-1,size-1)
            const result = checkConnection(grid, gridSize);
            // Also verify the END tile actually has a connection facing toward the path
            let endValid = false;
            if (result.success) {
                const endConns = getConns(grid[gridSize - 1][gridSize - 1]);
                // END must have at least one connection that links to a neighbor
                for (let d = 0; d < 4; d++) {
                    if (!endConns[d]) continue;
                    const ny = (gridSize - 1) + DY[d], nx = (gridSize - 1) + DX[d];
                    if (ny < 0 || ny >= gridSize || nx < 0 || nx >= gridSize) continue;
                    const nconns = getConns(grid[ny][nx]);
                    if (nconns[OPP[d]]) { endValid = true; break; }
                }
            }
            if (result.success && endValid) {
                flowComplete = true;
                flowCells = result.cells;
                flowAnim = 0;
                flowTimer = 0;
                Sound.roundClear();

                // Score = base_points * (optimal_moves / actual_moves) * time_bonus
                const basePoints = 100 * round;
                const moveEfficiency = Math.min(1, optimalMoves / Math.max(1, moveCount));
                const timeBonus = 0.5 + (timer / timerMax) * 1.5; // 0.5 to 2.0
                const roundScore = Math.floor(basePoints * moveEfficiency * timeBonus);
                totalScore += roundScore;
                score = roundScore;
            }
        }
    }
}

function addFlowParticle(x, y) {
    particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 2,
        vy: (Math.random() - 0.5) * 2,
        life: 1,
        color: '#00e5ff',
        size: 2 + Math.random() * 2
    });
}

function update(dt) {
    if (state !== PLAYING) return;

    if (hintTimer > 0) {
        hintTimer -= dt;
        if (hintTimer <= 0) showHint = false;
    }

    if (flowComplete) {
        flowAnim += dt * 3;
        flowTimer += dt;
        if (flowTimer > 2.5) {
            round++;
            roundsCleared++;
            startRound();
        }
        return;
    }

    timer -= dt;
    if (timer <= 0) {
        timer = 0;
        endGame();
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= dt * 2;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function render() {
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, W, H);

    if (state === GUIDE) {
        GameGuide.drawGuide(ctx, canvas, 'pipe-connect');
        return;
    }
    if (state === MENU) {
        GameUI.drawMenu(ctx, W, H, {
            title: 'PIPE CONNECT',
            subtitle: 'Rotate pipes to connect flow!',
            color: '#00e5ff',
            icon: '🔧',
            controlLines: ['Tap tile = Rotate 90deg', 'Connect START to END', 'Grid grows each round', 'Beat the timer!']
        });
        return;
    }

    if (state === PLAYING) {
        const padding = 30;
        const cellSize = Math.min((W - padding * 2) / gridSize, (H - 140) / gridSize);
        const offsetX = (W - cellSize * gridSize) / 2;
        const offsetY = 100;

        // Draw grid background
        for (let r = 0; r < gridSize; r++) {
            for (let c = 0; c < gridSize; c++) {
                const x = offsetX + c * cellSize;
                const y = offsetY + r * cellSize;
                ctx.fillStyle = '#12121e';
                ctx.strokeStyle = '#222240';
                ctx.lineWidth = 1;
                ctx.fillRect(x, y, cellSize, cellSize);
                ctx.strokeRect(x, y, cellSize, cellSize);
            }
        }

        // Draw start/end markers
        ctx.fillStyle = '#76ff03';
        ctx.shadowColor = '#76ff03';
        ctx.shadowBlur = 10;
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('START', offsetX + cellSize / 2, offsetY - 8);
        ctx.fillStyle = '#ff1744';
        ctx.shadowColor = '#ff1744';
        ctx.fillText('END', offsetX + (gridSize - 0.5) * cellSize, offsetY + gridSize * cellSize + 16);
        ctx.shadowBlur = 0;

        // Draw pipes
        const t = performance.now() * 0.003;
        for (let r = 0; r < gridSize; r++) {
            for (let c = 0; c < gridSize; c++) {
                const cell = grid[r][c];
                if (cell.type === EMPTY) continue;

                const cx = offsetX + c * cellSize + cellSize / 2;
                const cy = offsetY + r * cellSize + cellSize / 2;
                const conns = getConns(cell);
                const pipeW = cellSize * 0.3;
                const halfCell = cellSize / 2;

                // Check if this cell is in flow
                let inFlow = false;
                if (flowComplete) {
                    const idx = flowCells.findIndex(fc => fc[0] === r && fc[1] === c);
                    inFlow = idx >= 0 && idx < flowAnim * flowCells.length;
                }

                // Hint glow
                let isHint = showHint && cell.rot !== cell.solvedRot;
                let pipeColor = inFlow ? '#00e5ff' : '#4a4a6a';
                let glowAmount = inFlow ? 12 : 0;

                if (isHint) {
                    pipeColor = '#76ff03';
                    glowAmount = 6;
                }

                ctx.strokeStyle = pipeColor;
                ctx.fillStyle = pipeColor;
                ctx.shadowColor = pipeColor;
                ctx.shadowBlur = glowAmount;
                ctx.lineWidth = pipeW;
                ctx.lineCap = 'round';

                // Draw pipe segments
                ctx.beginPath();
                if (conns[0]) { ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - halfCell); }
                if (conns[1]) { ctx.moveTo(cx, cy); ctx.lineTo(cx + halfCell, cy); }
                if (conns[2]) { ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + halfCell); }
                if (conns[3]) { ctx.moveTo(cx, cy); ctx.lineTo(cx - halfCell, cy); }
                ctx.stroke();

                // Center node
                ctx.beginPath();
                ctx.arc(cx, cy, pipeW * 0.4, 0, Math.PI * 2);
                ctx.fill();

                ctx.shadowBlur = 0;

                // Flow animation particles
                if (inFlow && Math.random() < 0.1) {
                    addFlowParticle(cx + (Math.random() - 0.5) * pipeW, cy + (Math.random() - 0.5) * pipeW);
                }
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

        // HUD
        ctx.fillStyle = '#00e5ff';
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('R' + round, 10, 24);
        ctx.textAlign = 'right';
        ctx.fillText(gridSize + 'x' + gridSize, W - 10, 24);

        ctx.textAlign = 'center';
        ctx.fillStyle = totalScore > 0 ? '#00e5ff' : '#666';
        ctx.font = 'bold 12px monospace';
        ctx.fillText('SCORE: ' + totalScore, W / 2, 24);

        // Move counter - prominently displayed
        ctx.fillStyle = moveCount <= optimalMoves ? '#76ff03' : moveCount <= optimalMoves * 2 ? '#ffea00' : '#ff1744';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('MOVES: ' + moveCount, 10, 38);
        ctx.fillStyle = '#555';
        ctx.font = '9px monospace';
        ctx.fillText('(opt: ' + optimalMoves + ')', 90, 38);

        // Timer bar
        const barW = W - 60;
        const barH = 8;
        const barX = 30, barY = 45;
        ctx.fillStyle = '#1a1a2e';
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW, barH, 4);
        ctx.fill();
        const ratio = timer / timerMax;
        const tColor = ratio > 0.5 ? '#00e5ff' : ratio > 0.2 ? '#ffea00' : '#ff1744';
        ctx.fillStyle = tColor;
        ctx.shadowColor = tColor;
        ctx.shadowBlur = 4;
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW * ratio, barH, 4);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#fff';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(Math.ceil(timer) + 's', W / 2, barY + 22);

        // Round score display when completed
        if (flowComplete) {
            ctx.fillStyle = '#76ff03';
            ctx.shadowColor = '#76ff03';
            ctx.shadowBlur = 10;
            ctx.font = 'bold 20px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('CONNECTED! +' + score, W / 2, H - 70);
            ctx.shadowBlur = 0;
            // Show move efficiency
            ctx.fillStyle = '#aaa';
            ctx.font = '11px monospace';
            ctx.fillText(`${moveCount} moves (optimal: ${optimalMoves})`, W / 2, H - 48);
        }

        GameUI.drawFlash(ctx, W, H);
        GameUI.drawRipples(ctx);
    }

    if (state === GAMEOVER) {
        const grades = GameUI.STANDARD_GRADES(8000, 5000, 3000, 1800, 800);
        const g = GameUI.getGrade(totalScore, grades);
        GameUI.drawGameOver(ctx, W, H, {
            score: totalScore,
            stats: [
                `Rounds Cleared: ${roundsCleared}`,
                `Final Grid: ${gridSize}x${gridSize}`,
                `Total Moves: ${moveCount || 0}`,
            ],
            grade: g.grade,
            gradeColor: g.color,
            color: '#00e5ff'
        });
    }
}

function gameLoop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;
    GameUI.tick();
    update(dt);
    render();
    requestAnimationFrame(gameLoop);
}

lastTime = performance.now();
requestAnimationFrame(gameLoop);

// ═══════════════════════════════════════════════════════════════
// MAZE RUNNER - Procedural Maze Navigation with Fog of War
// ═══════════════════════════════════════════════════════════════

(function() {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    canvas.width = 400;
    canvas.height = 650;
    const W = 400, H = 650;

    const GRADES = [
        { grade: 'S+', min: 8000, color: '#ffea00' },
        { grade: 'S',  min: 5500, color: '#ff9100' },
        { grade: 'A',  min: 3500, color: '#76ff03' },
        { grade: 'B',  min: 2000, color: '#00e5ff' },
        { grade: 'C',  min: 800,  color: '#ff9100' },
        { grade: 'D',  min: 0,    color: '#ff1744' },
    ];

    const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
    let state = GUIDE;

    // Game state
    let score = 0;
    let bestScore = 0;
    let roundNum = 0;
    let mazeW = 7, mazeH = 7;
    let maze = []; // 2D: maze[row][col] = { walls: {N,S,E,W}, star, key, locked }
    let playerR = 0, playerC = 0;
    let exitR = 0, exitC = 0;
    let timer = 0; // seconds remaining
    let timerStart = 0;
    let timerMax = 30;
    let starsCollected = 0;
    let totalStars = 0;
    let hasKey = false;
    let particles = [];
    let trailParticles = [];
    let roundComplete = false;
    let roundCompleteTimer = 0;

    // Swipe
    let touchStartX = 0, touchStartY = 0;

    // ─── Maze generation (recursive backtracking) ───
    function generateMaze(rows, cols) {
        const grid = [];
        for (let r = 0; r < rows; r++) {
            grid[r] = [];
            for (let c = 0; c < cols; c++) {
                grid[r][c] = { walls: { N: true, S: true, E: true, W: true }, visited: false, star: false, key: false, locked: false };
            }
        }

        const stack = [];
        const startR = 0, startC = 0;
        grid[startR][startC].visited = true;
        stack.push([startR, startC]);

        const dirs = [
            { dr: -1, dc: 0, wall: 'N', opp: 'S' },
            { dr: 1,  dc: 0, wall: 'S', opp: 'N' },
            { dr: 0,  dc: -1, wall: 'W', opp: 'E' },
            { dr: 0,  dc: 1,  wall: 'E', opp: 'W' },
        ];

        while (stack.length > 0) {
            const [cr, cc] = stack[stack.length - 1];
            const neighbors = [];
            for (const d of dirs) {
                const nr = cr + d.dr, nc = cc + d.dc;
                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !grid[nr][nc].visited) {
                    neighbors.push({ nr, nc, wall: d.wall, opp: d.opp });
                }
            }
            if (neighbors.length === 0) {
                stack.pop();
            } else {
                const n = neighbors[Math.floor(Math.random() * neighbors.length)];
                grid[cr][cc].walls[n.wall] = false;
                grid[n.nr][n.nc].walls[n.opp] = false;
                grid[n.nr][n.nc].visited = true;
                stack.push([n.nr, n.nc]);
            }
        }

        // Place stars
        let starCount = Math.floor(rows * cols * 0.08) + 1;
        totalStars = starCount;
        while (starCount > 0) {
            const r = Math.floor(Math.random() * rows);
            const c = Math.floor(Math.random() * cols);
            if ((r !== 0 || c !== 0) && (r !== rows - 1 || c !== cols - 1) && !grid[r][c].star) {
                grid[r][c].star = true;
                starCount--;
            }
        }

        // Always place a key - required to open exit
        {
            // Key somewhere in first half of maze
            let kr = Math.floor(Math.random() * Math.floor(rows / 2));
            let kc = Math.floor(Math.random() * cols);
            if (kr === 0 && kc === 0) kc = 1;
            // Make sure key isn't at exit
            if (kr === rows - 1 && kc === cols - 1) { kr = 0; kc = 1; }
            grid[kr][kc].key = true;
        }

        return grid;
    }

    function getRoundConfig(r) {
        if (r <= 3) return { w: 7, h: 7, time: 30 };
        if (r <= 6) return { w: 9, h: 9, time: 35 };
        if (r <= 9) return { w: 11, h: 11, time: 40 };
        return { w: Math.min(13 + Math.floor((r - 10) / 3) * 2, 19), h: Math.min(13 + Math.floor((r - 10) / 3) * 2, 19), time: 45 };
    }

    function startRound() {
        roundNum++;
        const config = getRoundConfig(roundNum);
        mazeW = config.w;
        mazeH = config.h;
        timerMax = config.time;
        maze = generateMaze(mazeH, mazeW);
        playerR = 0;
        playerC = 0;
        exitR = mazeH - 1;
        exitC = mazeW - 1;
        timerStart = performance.now();
        timer = timerMax;
        starsCollected = 0;
        hasKey = false;
        roundComplete = false;
        trailParticles = [];
        Sound.roundClear();
    }

    function movePlayer(dr, dc) {
        if (roundComplete) return;
        const cell = maze[playerR][playerC];
        let wallKey = '';
        if (dr === -1) wallKey = 'N';
        if (dr === 1) wallKey = 'S';
        if (dc === -1) wallKey = 'W';
        if (dc === 1) wallKey = 'E';

        // Check locked door
        if (cell.locked === wallKey) {
            if (hasKey) {
                // Unlock
                cell.walls[wallKey] = false;
                const opp = { N: 'S', S: 'N', E: 'W', W: 'E' }[wallKey];
                const nr = playerR + dr, nc = playerC + dc;
                if (nr >= 0 && nr < mazeH && nc >= 0 && nc < mazeW) {
                    maze[nr][nc].walls[opp] = false;
                }
                cell.locked = false;
                hasKey = false;
                Sound.pickup();
            } else {
                Sound.wrong();
                return;
            }
        }

        if (cell.walls[wallKey]) return;

        const nr = playerR + dr, nc = playerC + dc;
        if (nr < 0 || nr >= mazeH || nc < 0 || nc >= mazeW) return;

        // Trail particle
        const cellSize = getCellSize();
        const offsetX = getMazeOffsetX();
        const offsetY = getMazeOffsetY();
        trailParticles.push({
            x: offsetX + playerC * cellSize + cellSize / 2,
            y: offsetY + playerR * cellSize + cellSize / 2,
            life: 1,
            size: cellSize * 0.15
        });
        if (trailParticles.length > 50) trailParticles.shift();

        playerR = nr;
        playerC = nc;
        Sound.step();

        // Collect star
        if (maze[nr][nc].star) {
            maze[nr][nc].star = false;
            starsCollected++;
            score += 200;
            Sound.coin();
            const px = offsetX + nc * cellSize + cellSize / 2;
            const py = offsetY + nr * cellSize + cellSize / 2;
            spawnParticles(px, py, '#ffea00', 10);
            // Floating "+200" text
            particles.push({
                x: px, y: py, vx: 0, vy: -1.5,
                life: 1, decay: 0.02, size: 0,
                color: '#ffea00', text: '+200', isText: true
            });
        }

        // Collect key
        if (maze[nr][nc].key) {
            maze[nr][nc].key = false;
            hasKey = true;
            Sound.pickup();
            const px = offsetX + nc * cellSize + cellSize / 2;
            const py = offsetY + nr * cellSize + cellSize / 2;
            spawnParticles(px, py, '#00e5ff', 12);
        }

        // Check exit - must have key to open
        if (nr === exitR && nc === exitC) {
            if (!hasKey) {
                // Show LOCKED message and bounce player back
                const px = offsetX + nc * cellSize + cellSize / 2;
                const py = offsetY + nr * cellSize + cellSize / 2;
                particles.push({
                    x: px, y: py - 10, vx: 0, vy: -1,
                    life: 1, decay: 0.025, size: 0,
                    color: '#ff1744', text: 'LOCKED!', isText: true
                });
                Sound.wrong();
                // Move player back
                playerR = nr - dr;
                playerC = nc - dc;
            } else {
                roundComplete = true;
                roundCompleteTimer = performance.now();
                const timeBonus = Math.floor(timer * 100 * roundNum);
                score += timeBonus;
                Sound.levelUp();
                setTimeout(() => {
                    if (state === PLAYING) startRound();
                }, 1500);
            }
        }
    }

    function getCellSize() {
        const maxArea = Math.min(W - 20, H - 140);
        return Math.floor(maxArea / Math.max(mazeW, mazeH));
    }

    function getMazeOffsetX() {
        return (W - mazeW * getCellSize()) / 2;
    }

    function getMazeOffsetY() {
        return 80;
    }

    function spawnParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 1 + Math.random() * 3;
            particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1,
                decay: 0.02 + Math.random() * 0.03,
                size: 2 + Math.random() * 3,
                color
            });
        }
    }

    function updateParticles() {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += (p.vx || 0);
            p.y += (p.vy || 0);
            p.life -= p.decay;
            if (p.life <= 0) particles.splice(i, 1);
        }
        for (const t of trailParticles) {
            t.life -= 0.008;
        }
        trailParticles = trailParticles.filter(t => t.life > 0);
    }

    function drawParticles() {
        for (const p of particles) {
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.color;
            if (p.isText) {
                ctx.shadowColor = p.color;
                ctx.shadowBlur = 8;
                ctx.font = 'bold 14px monospace';
                ctx.textAlign = 'center';
                ctx.fillText(p.text, p.x, p.y);
                ctx.shadowBlur = 0;
            } else {
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.globalAlpha = 1;
    }

    function endGame() {
        state = GAMEOVER;
        Sound.death();
        try {
            bestScore = ArcadeSystem.submitScore('maze-runner', score);
        } catch(e) {
            bestScore = score;
        }
    }

    function resetGame() {
        score = 0;
        roundNum = 0;
        particles = [];
        trailParticles = [];
    }

    // ─── Drawing ───
    function dist(r1, c1, r2, c2) {
        return Math.abs(r1 - r2) + Math.abs(c1 - c2);
    }

    function drawPlaying() {
        const now = performance.now();
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, W, H);

        // Update timer
        if (!roundComplete) {
            timer = timerMax - (now - timerStart) / 1000;
            if (timer <= 0) {
                timer = 0;
                endGame();
                return;
            }
        }

        // HUD
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`R${roundNum}`, 10, 25);
        ctx.textAlign = 'center';
        ctx.fillStyle = timer < 10 ? '#ff1744' : '#fff';
        ctx.fillText(`${Math.ceil(timer)}s`, W / 2, 25);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffea00';
        ctx.fillText(`${score}`, W - 10, 25);

        // Key / stars indicator
        ctx.textAlign = 'left';
        ctx.font = '10px monospace';
        ctx.fillStyle = '#ffea00';
        ctx.fillText(`★ ${starsCollected}/${totalStars} (+200ea)`, 10, 45);
        // Key status - always shown
        if (hasKey) {
            ctx.fillStyle = '#76ff03';
            ctx.shadowColor = '#76ff03';
            ctx.shadowBlur = 6;
            ctx.fillText('🔑 GOT KEY!', W - 100, 45);
            ctx.shadowBlur = 0;
        } else {
            ctx.fillStyle = '#ff1744';
            ctx.fillText('🔑 NEED KEY', W - 100, 45);
        }

        // Timer bar
        const barW = W - 20;
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(10, 55, barW, 6);
        const ratio = timer / timerMax;
        ctx.fillStyle = ratio > 0.3 ? '#76ff03' : ratio > 0.15 ? '#ffea00' : '#ff1744';
        ctx.fillRect(10, 55, barW * ratio, 6);

        const cellSize = getCellSize();
        const offsetX = getMazeOffsetX();
        const offsetY = getMazeOffsetY();
        const fogRadius = 3;

        // Draw trail
        for (const t of trailParticles) {
            ctx.globalAlpha = t.life * 0.4;
            ctx.fillStyle = '#d500f9';
            ctx.beginPath();
            ctx.arc(t.x, t.y, t.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Draw maze cells
        for (let r = 0; r < mazeH; r++) {
            for (let c = 0; c < mazeW; c++) {
                const d = dist(r, c, playerR, playerC);
                if (d > fogRadius + 1) continue; // fog of war

                const alpha = d <= fogRadius ? 1 : Math.max(0, 1 - (d - fogRadius));
                ctx.globalAlpha = alpha;

                const x = offsetX + c * cellSize;
                const y = offsetY + r * cellSize;
                const cell = maze[r][c];

                // Floor
                ctx.fillStyle = (r === exitR && c === exitC) ? '#003300' : '#111122';
                ctx.fillRect(x, y, cellSize, cellSize);

                // Exit marker - shows LOCKED if player doesn't have key
                if (r === exitR && c === exitC) {
                    if (hasKey) {
                        ctx.fillStyle = '#76ff03';
                        ctx.shadowColor = '#76ff03';
                        ctx.shadowBlur = 8;
                        ctx.font = `${Math.floor(cellSize * 0.5)}px monospace`;
                        ctx.textAlign = 'center';
                        ctx.fillText('EXIT', x + cellSize / 2, y + cellSize / 2 + cellSize * 0.15);
                        ctx.shadowBlur = 0;
                    } else {
                        const lockPulse = 0.6 + Math.sin(performance.now() * 0.005) * 0.4;
                        ctx.fillStyle = `rgba(255,23,68,${lockPulse})`;
                        ctx.shadowColor = '#ff1744';
                        ctx.shadowBlur = 6;
                        ctx.font = `bold ${Math.floor(cellSize * 0.35)}px monospace`;
                        ctx.textAlign = 'center';
                        ctx.fillText('🔒', x + cellSize / 2, y + cellSize / 2 + cellSize * 0.1);
                        ctx.shadowBlur = 0;
                    }
                }

                // Star
                if (cell.star) {
                    ctx.fillStyle = '#ffea00';
                    ctx.shadowColor = '#ffea00';
                    ctx.shadowBlur = 6;
                    ctx.font = `${Math.floor(cellSize * 0.5)}px serif`;
                    ctx.textAlign = 'center';
                    ctx.fillText('★', x + cellSize / 2, y + cellSize / 2 + cellSize * 0.15);
                    ctx.shadowBlur = 0;
                }

                // Key
                if (cell.key) {
                    ctx.fillStyle = '#00e5ff';
                    ctx.shadowColor = '#00e5ff';
                    ctx.shadowBlur = 6;
                    ctx.font = `${Math.floor(cellSize * 0.45)}px serif`;
                    ctx.textAlign = 'center';
                    ctx.fillText('🔑', x + cellSize / 2, y + cellSize / 2 + cellSize * 0.15);
                    ctx.shadowBlur = 0;
                }

                // Walls
                ctx.strokeStyle = '#4444aa';
                ctx.lineWidth = 2;
                if (cell.walls.N) {
                    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + cellSize, y); ctx.stroke();
                }
                if (cell.walls.S) {
                    ctx.beginPath(); ctx.moveTo(x, y + cellSize); ctx.lineTo(x + cellSize, y + cellSize); ctx.stroke();
                }
                if (cell.walls.W) {
                    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + cellSize); ctx.stroke();
                }
                if (cell.walls.E) {
                    ctx.beginPath(); ctx.moveTo(x + cellSize, y); ctx.lineTo(x + cellSize, y + cellSize); ctx.stroke();
                }

                // Locked door indicator
                if (cell.locked) {
                    ctx.strokeStyle = '#ff9100';
                    ctx.lineWidth = 3;
                    const wd = cell.locked;
                    if (wd === 'N') { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + cellSize, y); ctx.stroke(); }
                    if (wd === 'S') { ctx.beginPath(); ctx.moveTo(x, y + cellSize); ctx.lineTo(x + cellSize, y + cellSize); ctx.stroke(); }
                    if (wd === 'W') { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + cellSize); ctx.stroke(); }
                    if (wd === 'E') { ctx.beginPath(); ctx.moveTo(x + cellSize, y); ctx.lineTo(x + cellSize, y + cellSize); ctx.stroke(); }
                }
            }
        }
        ctx.globalAlpha = 1;

        // Player
        const px = offsetX + playerC * cellSize + cellSize / 2;
        const py = offsetY + playerR * cellSize + cellSize / 2;
        const playerSize = cellSize * 0.35;

        ctx.fillStyle = '#d500f9';
        ctx.shadowColor = '#d500f9';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(px, py, playerSize, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Player inner glow
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(px, py - playerSize * 0.2, playerSize * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Round complete overlay
        if (roundComplete) {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = '#76ff03';
            ctx.shadowColor = '#76ff03';
            ctx.shadowBlur = 20;
            ctx.font = 'bold 28px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('CLEAR!', W / 2, H / 2 - 20);
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#ffea00';
            ctx.font = '14px monospace';
            ctx.fillText(`+${Math.floor(timer * 100 * roundNum)} time bonus`, W / 2, H / 2 + 20);
        }

        // Controls hint at bottom
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.font = '9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('WASD / Arrows / Swipe to move', W / 2, H - 15);

        drawParticles();
        updateParticles();
    }

    function drawGameOverScreen() {
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, W, H);

        const gradeInfo = GameUI.getGrade(score, GRADES);

        GameUI.drawGameOver(ctx, W, H, {
            score,
            color: '#d500f9',
            grade: gradeInfo.grade,
            gradeColor: gradeInfo.color,
            stats: [
                `ROUNDS CLEARED: ${roundNum - 1}`,
                `STARS COLLECTED: ${starsCollected}`,
                `BEST: ${bestScore}`,
            ]
        });
    }

    // ─── Main Loop ───
    function gameLoop() {
        GameUI.tick();

        if (state === GUIDE) {
            ctx.fillStyle = '#0a0a0f';
            ctx.fillRect(0, 0, W, H);
            GameGuide.drawGuide(ctx, canvas, 'maze-runner');
            requestAnimationFrame(gameLoop);
            return;
        }

        if (state === MENU) {
            ctx.fillStyle = '#0a0a0f';
            ctx.fillRect(0, 0, W, H);
            GameUI.drawMenu(ctx, W, H, {
                title: 'MAZE RUNNER',
                subtitle: 'Navigate the maze before time runs out!',
                color: '#d500f9',
                icon: '🏃',
                controlLines: [
                    'WASD / Arrows / Swipe',
                    'Find the EXIT before time runs out',
                    'Collect stars for bonus points',
                ]
            });
            requestAnimationFrame(gameLoop);
            return;
        }

        if (state === PLAYING) {
            drawPlaying();
        }

        if (state === GAMEOVER) {
            drawGameOverScreen();
        }

        GameUI.drawRipples(ctx);
        GameUI.drawFlash(ctx, W, H);
        requestAnimationFrame(gameLoop);
    }

    // ─── Input ───
    function handleInput(x, y) {
        GameUI.addRipple(x, y, '#d500f9');
        Sound.ensureCtx();

        if (state === GUIDE) {
            state = MENU;
            Sound.click();
            return;
        }

        if (state === MENU) {
            state = PLAYING;
            resetGame();
            Sound.gameStart();
            startRound();
            return;
        }

        if (state === GAMEOVER) {
            const btn = GameUI.checkGameOverClick(x, y);
            if (btn === 'retry') { state = PLAYING; resetGame(); Sound.gameStart(); startRound(); return; }
            if (btn === 'home') { window.location.href = '../../index.html'; return; }
            return;
        }
    }

    canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        handleInput((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY);
    });

    canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const t = e.touches[0];
        const x = (t.clientX - rect.left) * scaleX;
        const y = (t.clientY - rect.top) * scaleY;

        if (state !== PLAYING) {
            handleInput(x, y);
            return;
        }

        touchStartX = x;
        touchStartY = y;
    }, { passive: false });

    canvas.addEventListener('touchend', (e) => {
        if (state !== PLAYING) return;
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const t = e.changedTouches[0];
        const x = (t.clientX - rect.left) * scaleX;
        const y = (t.clientY - rect.top) * scaleY;
        const dx = x - touchStartX;
        const dy = y - touchStartY;
        const minSwipe = 20;

        if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

        if (Math.abs(dx) > Math.abs(dy)) {
            movePlayer(0, dx > 0 ? 1 : -1);
        } else {
            movePlayer(dy > 0 ? 1 : -1, 0);
        }
    }, { passive: false });

    document.addEventListener('keydown', (e) => {
        Sound.ensureCtx();

        if (state === GAMEOVER) {
            if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); state = PLAYING; resetGame(); Sound.gameStart(); startRound(); return; }
            if (e.code === 'Escape') { e.preventDefault(); window.location.href = '../../index.html'; return; }
            return;
        }
        if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            if (state === GUIDE) { state = MENU; Sound.click(); return; }
            if (state === MENU) { state = PLAYING; resetGame(); Sound.gameStart(); startRound(); return; }
        }

        if (state === PLAYING && !roundComplete) {
            const moveMap = {
                'KeyW': [-1, 0], 'ArrowUp': [-1, 0],
                'KeyS': [1, 0],  'ArrowDown': [1, 0],
                'KeyA': [0, -1], 'ArrowLeft': [0, -1],
                'KeyD': [0, 1],  'ArrowRight': [0, 1],
            };
            if (moveMap[e.code]) {
                e.preventDefault();
                movePlayer(moveMap[e.code][0], moveMap[e.code][1]);
            }
        }
    });

    gameLoop();
})();

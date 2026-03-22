// ═══════════════════════════════════════════════════════════════
// MEMORY GRID - Pattern Memory Game
// ═══════════════════════════════════════════════════════════════

(function() {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    canvas.width = 400;
    canvas.height = 650;

    // ─── Constants ───
    const GRADES = [
        { grade: 'S+', min: 8000, color: '#ffea00' },
        { grade: 'S',  min: 5000, color: '#ff9100' },
        { grade: 'A',  min: 3000, color: '#ff1744' },
        { grade: 'B',  min: 2000, color: '#d500f9' },
        { grade: 'C',  min: 1000, color: '#2979ff' },
        { grade: 'D',  min: 0,    color: '#666666' },
    ];

    const NEON_CYAN = '#00e5ff';
    const NEON_GREEN = '#76ff03';
    const NEON_RED = '#ff1744';
    const TILE_DARK = '#1a1a2e';
    const TILE_BORDER = 'rgba(255,255,255,0.08)';

    // ─── State ───
    let state = 'GUIDE'; // GUIDE, MENU, SHOWING, INPUT, GAMEOVER
    let round = 1;
    let score = 0;
    let mistakes = 0;
    let maxMistakes = 4;
    let bestScore = 0;

    let gridSize = 3;
    let litCount = 3;
    let showTime = 2000;
    let pattern = [];       // indices of lit tiles
    let playerPicked = [];  // indices player tapped
    let tileFlash = {};     // idx -> { color, time }
    let showStart = 0;
    let inputStart = 0;
    let particles = [];
    let lastTime = 0;
    let roundTransition = 0; // countdown for round transition display
    let roundDisplay = '';

    // ─── Utility ───
    function hexToRgba(hex, a) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r},${g},${b},${a})`;
    }

    function shuffle(arr) {
        const a = [...arr];
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    // ─── Round Config ───
    function getRoundConfig(r) {
        if (r <= 1)  return { grid: 3, tiles: 2, show: 4000 };   // R1: very easy warm-up
        if (r <= 3)  return { grid: 3, tiles: 3, show: 3000 };   // R2-3
        if (r <= 6)  return { grid: 3, tiles: 4, show: 2000 };   // R4-6
        if (r <= 9)  return { grid: 4, tiles: 4, show: 2000 };   // R7-9
        if (r <= 12) return { grid: 4, tiles: 5, show: 1500 };   // R10-12
        if (r <= 15) return { grid: 4, tiles: 6, show: 1200 };   // R13-15
        return { grid: 5, tiles: Math.min(6 + Math.floor((r - 16) / 3), 8), show: 1000 }; // R16+
    }

    // ─── Grid Layout ───
    function getGridLayout() {
        const totalTiles = gridSize * gridSize;
        const maxGridPx = 300;
        const tileGap = 6;
        const tileSize = Math.floor((maxGridPx - (gridSize - 1) * tileGap) / gridSize);
        const gridPx = gridSize * tileSize + (gridSize - 1) * tileGap;
        const offsetX = (400 - gridPx) / 2;
        const offsetY = 160;

        const tiles = [];
        for (let row = 0; row < gridSize; row++) {
            for (let col = 0; col < gridSize; col++) {
                tiles.push({
                    x: offsetX + col * (tileSize + tileGap),
                    y: offsetY + row * (tileSize + tileGap),
                    w: tileSize,
                    h: tileSize,
                    idx: row * gridSize + col,
                });
            }
        }
        return { tiles, tileSize, gridPx, offsetX, offsetY };
    }

    // ─── Generate Pattern ───
    function generatePattern() {
        const total = gridSize * gridSize;
        const indices = [];
        for (let i = 0; i < total; i++) indices.push(i);
        const shuffled = shuffle(indices);
        pattern = shuffled.slice(0, litCount);
        playerPicked = [];
        tileFlash = {};
    }

    // ─── Start Round ───
    function startRound() {
        const config = getRoundConfig(round);
        gridSize = config.grid;
        litCount = config.tiles;
        showTime = config.show;
        generatePattern();
        state = 'SHOWING';
        showStart = performance.now();
        roundTransition = 0;
        Sound.tileReveal();
    }

    // ─── Start Game ───
    function startGame() {
        Sound.gameStart();
        round = 1;
        score = 0;
        mistakes = 0;
        particles = [];
        tileFlash = {};
        roundTransition = 1500;
        roundDisplay = `ROUND ${round}`;
        state = 'SHOWING';
        // Will start round after transition
    }

    // ─── Game Over ───
    function gameOver() {
        Sound.death();
        state = 'GAMEOVER';
        try {
            bestScore = ArcadeSystem.submitScore('memory-grid', score);
        } catch(e) {
            bestScore = score;
        }
    }

    function getGrade(s) {
        for (const g of GRADES) {
            if (s >= g.min) return g;
        }
        return GRADES[GRADES.length - 1];
    }

    // ─── Particles ───
    function spawnParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            particles.push({
                x, y, color,
                vx: (Math.random() - 0.5) * 6,
                vy: (Math.random() - 0.5) * 6,
                life: 500 + Math.random() * 300,
                maxLife: 500 + Math.random() * 300,
                size: 2 + Math.random() * 3,
            });
        }
    }

    // ─── Handle Tile Tap ───
    function handleTileTap(tileIdx) {
        if (state !== 'INPUT') return;
        if (playerPicked.includes(tileIdx)) return; // already picked

        playerPicked.push(tileIdx);

        const layout = getGridLayout();
        const tile = layout.tiles[tileIdx];
        const cx = tile.x + tile.w / 2;
        const cy = tile.y + tile.h / 2;

        if (pattern.includes(tileIdx)) {
            // Correct tile
            Sound.tileCorrect();
            tileFlash[tileIdx] = { color: NEON_GREEN, time: 500 };
            spawnParticles(cx, cy, NEON_GREEN, 5);

            // Check if all found
            const found = playerPicked.filter(i => pattern.includes(i)).length;
            if (found >= pattern.length) {
                // Round complete
                Sound.roundClear();
                const timeUsed = performance.now() - inputStart;
                const timeLimit = showTime * 5; // generous time limit for input
                const speedBonus = Math.floor(Math.max(0, (timeLimit - timeUsed)) / 1000 * 50);
                const roundScore = 100 * round * litCount + speedBonus;
                score += roundScore;

                // Next round after brief delay
                setTimeout(() => {
                    round++;
                    roundTransition = 1200;
                    roundDisplay = `ROUND ${round}`;
                }, 600);
            }
        } else {
            // Wrong tile
            Sound.tileWrong();
            mistakes++;
            tileFlash[tileIdx] = { color: NEON_RED, time: 600 };
            spawnParticles(cx, cy, NEON_RED, 8);

            if (mistakes >= maxMistakes) {
                setTimeout(() => gameOver(), 500);
            }
        }
    }

    // ─── Update ───
    function update(dt) {
        // Particles
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.1;
            p.life -= dt;
            if (p.life <= 0) particles.splice(i, 1);
        }

        // Tile flashes
        for (const idx in tileFlash) {
            tileFlash[idx].time -= dt;
            if (tileFlash[idx].time <= 0) delete tileFlash[idx];
        }

        // Round transition
        if (roundTransition > 0) {
            roundTransition -= dt;
            if (roundTransition <= 0) {
                roundTransition = 0;
                startRound();
            }
            return;
        }

        if (state === 'SHOWING') {
            const elapsed = performance.now() - showStart;
            if (elapsed >= showTime) {
                state = 'INPUT';
                inputStart = performance.now();
            }
        }
    }

    // ─── Draw ───
    function drawMenu() {
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, 400, 650);
        GameUI.drawMenu(ctx, 400, 650, {
            title: 'MEMORY GRID',
            subtitle: 'PATTERN MEMORY',
            color: '#d500f9',
            icon: '🧠',
            controlLines: ['Tap/Click = Select Tile', 'Remember the pattern!', 'Only 4 mistakes allowed']
        });
    }

    function drawHUD() {
        // Round
        ctx.textAlign = 'left';
        ctx.font = '10px "Press Start 2P", monospace';
        ctx.fillStyle = NEON_CYAN;
        ctx.shadowColor = NEON_CYAN;
        ctx.shadowBlur = 8;
        ctx.fillText(`R${round}`, 20, 30);
        ctx.shadowBlur = 0;

        // Grid info
        ctx.font = '7px "Press Start 2P", monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillText(`${gridSize}x${gridSize}  ${litCount}tiles`, 20, 50);

        // Score
        ctx.textAlign = 'right';
        ctx.font = '10px "Press Start 2P", monospace';
        ctx.fillStyle = '#ffea00';
        ctx.shadowColor = '#ffea00';
        ctx.shadowBlur = 8;
        ctx.fillText(score.toString(), 380, 30);
        ctx.shadowBlur = 0;

        // Hearts (mistakes)
        const heartsLeft = maxMistakes - mistakes;
        ctx.textAlign = 'right';
        ctx.font = '12px "Press Start 2P", monospace';
        let heartStr = '';
        for (let i = 0; i < maxMistakes; i++) {
            heartStr += i < heartsLeft ? '\u2665' : '\u2661';
        }
        ctx.fillStyle = heartsLeft > 1 ? '#ff1744' : '#ff1744';
        ctx.shadowColor = '#ff1744';
        ctx.shadowBlur = heartsLeft <= 1 ? 15 : 6;
        ctx.fillText(heartStr, 380, 52);
        ctx.shadowBlur = 0;

        // State indicator
        ctx.textAlign = 'center';
        ctx.font = '8px "Press Start 2P", monospace';
        if (state === 'SHOWING') {
            const elapsed = performance.now() - showStart;
            const remaining = Math.max(0, showTime - elapsed);
            const dotCount = Math.ceil(remaining / (showTime / 3));
            ctx.fillStyle = '#ffea00';
            ctx.shadowColor = '#ffea00';
            ctx.shadowBlur = 10;
            ctx.fillText('기억하세요' + '.'.repeat(dotCount), 200, 80);
            ctx.shadowBlur = 0;
        } else if (state === 'INPUT') {
            ctx.fillStyle = NEON_GREEN;
            ctx.shadowColor = NEON_GREEN;
            ctx.shadowBlur = 10;
            ctx.fillText('터치하세요!', 200, 80);
            ctx.shadowBlur = 0;

            // Progress: found / total
            const found = playerPicked.filter(i => pattern.includes(i)).length;
            ctx.font = '7px "Press Start 2P", monospace';
            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.fillText(`${found} / ${pattern.length}`, 200, 98);
        }
    }

    function drawGrid() {
        const layout = getGridLayout();

        for (const tile of layout.tiles) {
            const isLit = pattern.includes(tile.idx);
            const isPicked = playerPicked.includes(tile.idx);
            const flash = tileFlash[tile.idx];

            let fillColor = TILE_DARK;
            let strokeColor = TILE_BORDER;
            let glowColor = null;
            let glowBlur = 0;

            if (state === 'SHOWING' && isLit) {
                // Show pattern - cyan glow
                const elapsed = performance.now() - showStart;
                const pulsePhase = Math.sin(elapsed / 200) * 0.2 + 0.8;
                fillColor = hexToRgba(NEON_CYAN, 0.35 * pulsePhase);
                strokeColor = NEON_CYAN;
                glowColor = NEON_CYAN;
                glowBlur = 15;
            } else if (flash) {
                // Flash effect
                const a = Math.min(1, flash.time / 300);
                fillColor = hexToRgba(flash.color, 0.4 * a);
                strokeColor = flash.color;
                glowColor = flash.color;
                glowBlur = 12 * a;
            } else if (state === 'INPUT' && isPicked && pattern.includes(tile.idx)) {
                // Correctly picked - stays green
                fillColor = hexToRgba(NEON_GREEN, 0.25);
                strokeColor = NEON_GREEN;
                glowColor = NEON_GREEN;
                glowBlur = 8;
            } else {
                // Default dark tile with subtle neon border
                fillColor = TILE_DARK;
                strokeColor = 'rgba(0,229,255,0.1)';
            }

            // Draw tile
            if (glowColor) {
                ctx.shadowColor = glowColor;
                ctx.shadowBlur = glowBlur;
            }

            ctx.beginPath();
            ctx.roundRect(tile.x, tile.y, tile.w, tile.h, 6);
            ctx.fillStyle = fillColor;
            ctx.fill();
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.shadowBlur = 0;

            // Inner highlight for lit tiles
            if ((state === 'SHOWING' && isLit) || (flash && flash.time > 150)) {
                const ic = state === 'SHOWING' ? NEON_CYAN : (flash ? flash.color : NEON_CYAN);
                ctx.beginPath();
                ctx.roundRect(tile.x + 4, tile.y + 4, tile.w - 8, tile.h - 8, 3);
                ctx.fillStyle = hexToRgba(ic, 0.15);
                ctx.fill();
            }
        }
    }

    function drawParticles() {
        for (const p of particles) {
            const a = p.life / p.maxLife;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
            ctx.fillStyle = hexToRgba(p.color, a * 0.8);
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 6;
            ctx.fill();
            ctx.shadowBlur = 0;
        }
    }

    function drawRoundTransition() {
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, 400, 650);

        ctx.textAlign = 'center';
        ctx.font = '20px "Press Start 2P", monospace';
        ctx.fillStyle = NEON_CYAN;
        ctx.shadowColor = NEON_CYAN;
        ctx.shadowBlur = 25;

        const scale = 1 + Math.sin(performance.now() / 200) * 0.05;
        ctx.save();
        ctx.translate(200, 300);
        ctx.scale(scale, scale);
        ctx.fillText(roundDisplay, 0, 0);
        ctx.restore();
        ctx.shadowBlur = 0;

        const config = getRoundConfig(round);
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillText(`${config.grid}x${config.grid} 그리드  ${config.tiles}개 타일`, 200, 340);
        ctx.fillText(`표시 시간: ${(config.show / 1000).toFixed(1)}초`, 200, 360);
    }

    function drawGameOver() {
        const thresholds = GameUI.STANDARD_GRADES(8000, 5000, 3000, 2000, 1000);
        const g = GameUI.getGrade(score, thresholds);
        GameUI.drawGameOver(ctx, 400, 650, {
            score: score,
            color: '#d500f9',
            grade: g.grade,
            gradeColor: g.color,
            stats: [
                `ROUNDS CLEARED: ${round - 1}`,
                `MISTAKES: ${mistakes}`
            ]
        });
    }

    // ─── Main Draw ───
    function draw() {
        if (state === 'GUIDE') {
            GameGuide.drawGuide(ctx, canvas, 'memory-grid');
            return;
        }
        if (state === 'MENU') {
            drawMenu();
            return;
        }

        if (state === 'GAMEOVER') {
            drawGameOver();
            return;
        }

        // Round transition overlay
        if (roundTransition > 0) {
            drawRoundTransition();
            return;
        }

        // SHOWING or INPUT
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, 400, 650);

        drawHUD();
        drawGrid();
        drawParticles();

        // Bottom tip
        if (state === 'INPUT') {
            ctx.textAlign = 'center';
            ctx.font = '6px "Press Start 2P", monospace';
            ctx.fillStyle = 'rgba(255,255,255,0.15)';
            const layout = getGridLayout();
            const bottomY = layout.offsetY + gridSize * (layout.tileSize + 6) + 30;
            ctx.fillText('순서는 상관없어요', 200, Math.min(bottomY, 580));
        }
    }

    // ─── Main Loop ───
    function gameLoop(timestamp) {
        GameUI.tick();
        const dt = lastTime ? timestamp - lastTime : 16;
        lastTime = timestamp;

        update(dt);
        draw();

        requestAnimationFrame(gameLoop);
    }

    // ─── Input ───
    function handleClick(x, y) {
        if (state === 'GUIDE') {
            state = 'MENU';
            return;
        }
        if (state === 'MENU') {
            startGame();
            return;
        }

        if (state === 'GAMEOVER') {
            const btn = GameUI.checkGameOverClick(x, y);
            if (btn === 'retry') { startGame(); return; }
            if (btn === 'home') { window.location.href = '../../index.html'; return; }
            return;
        }

        if (state === 'INPUT') {
            const layout = getGridLayout();
            for (const tile of layout.tiles) {
                if (x >= tile.x && x <= tile.x + tile.w &&
                    y >= tile.y && y <= tile.y + tile.h) {
                    handleTileTap(tile.idx);
                    return;
                }
            }
        }
    }

    canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const x = (e.clientX - rect.left) * scaleX;
        const y = (e.clientY - rect.top) * scaleY;
        handleClick(x, y);
    });

    document.addEventListener('keydown', (e) => {
        if (state === 'GUIDE' && (e.code === 'Enter' || e.code === 'Space')) { state = 'MENU'; return; }
        if (state === 'MENU' && (e.code === 'Enter' || e.code === 'Space')) { startGame(); return; }
        if (state === 'GAMEOVER') {
            if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
            if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
            return;
        }
    });

    canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const touch = e.touches[0];
        const x = (touch.clientX - rect.left) * scaleX;
        const y = (touch.clientY - rect.top) * scaleY;
        handleClick(x, y);
    }, { passive: false });

    // ─── Start ───
    requestAnimationFrame(gameLoop);
})();

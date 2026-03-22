// ═══════════════════════════════════════════════════════════════
// WHACK-A-MOLE - 3x3 Grid Whack Game (60 seconds)
// ═══════════════════════════════════════════════════════════════

(function() {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    canvas.width = 400;
    canvas.height = 650;
    const W = 400, H = 650;

    const GRADES = [
        { grade: 'S+', min: 6000, color: '#ffea00' },
        { grade: 'S',  min: 4000, color: '#ff9100' },
        { grade: 'A',  min: 2500, color: '#76ff03' },
        { grade: 'B',  min: 1500, color: '#00e5ff' },
        { grade: 'C',  min: 700,  color: '#ff9100' },
        { grade: 'D',  min: 0,    color: '#ff1744' },
    ];

    const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
    let state = GUIDE;

    const GAME_TIME = 60;
    const GRID_COLS = 3, GRID_ROWS = 3;

    // Hole layout
    const holeW = 100, holeH = 80;
    const holeGapX = 15, holeGapY = 20;
    const gridW = GRID_COLS * holeW + (GRID_COLS - 1) * holeGapX;
    const gridH = GRID_ROWS * holeH + (GRID_ROWS - 1) * holeGapY;
    const gridOffX = (W - gridW) / 2;
    const gridOffY = 160;

    // Game state
    let score = 0;
    let bestScore = 0;
    let combo = 0;
    let maxCombo = 0;
    let totalWhacks = 0;
    let totalMoles = 0;
    let misses = 0;
    let timer = GAME_TIME;
    let gameStartTime = 0;
    let particles = [];
    let floatingTexts = [];

    // Moles: array of 9 holes
    let holes = [];

    // Mole types
    const MOLE_NORMAL = 0;
    const MOLE_GOLDEN = 1;
    const MOLE_BOMB = 2;

    function initHoles() {
        holes = [];
        for (let r = 0; r < GRID_ROWS; r++) {
            for (let c = 0; c < GRID_COLS; c++) {
                holes.push({
                    x: gridOffX + c * (holeW + holeGapX),
                    y: gridOffY + r * (holeH + holeGapY),
                    active: false,
                    type: MOLE_NORMAL,
                    showTime: 0,
                    duration: 1500,
                    hitAnim: 0, // hit animation timer
                    popProgress: 0, // 0-1 for pop up animation
                });
            }
        }
    }

    function getPhase() {
        const elapsed = GAME_TIME - timer;
        if (elapsed < 15) return 0;
        if (elapsed < 30) return 1;
        if (elapsed < 45) return 2;
        return 3;
    }

    function getPhaseConfig() {
        const p = getPhase();
        if (p === 0) return { maxMoles: 1, visTime: 1500, spawnRate: 1200, golden: false, bombs: false };
        if (p === 1) return { maxMoles: 2, visTime: 1200, spawnRate: 1000, golden: false, bombs: false };
        if (p === 2) return { maxMoles: 3, visTime: 800,  spawnRate: 800,  golden: true,  bombs: false };
        return           { maxMoles: 3, visTime: 600,  spawnRate: 600,  golden: true,  bombs: true };
    }

    let lastSpawnTime = 0;

    function spawnMole() {
        const config = getPhaseConfig();
        const activeMoles = holes.filter(h => h.active).length;
        if (activeMoles >= config.maxMoles) return;

        // Find inactive holes
        const inactive = [];
        holes.forEach((h, i) => { if (!h.active && h.hitAnim <= 0) inactive.push(i); });
        if (inactive.length === 0) return;

        const idx = inactive[Math.floor(Math.random() * inactive.length)];
        const hole = holes[idx];

        // Determine type
        let type = MOLE_NORMAL;
        if (config.golden && Math.random() < 0.12) type = MOLE_GOLDEN;
        else if (config.bombs && Math.random() < 0.15) type = MOLE_BOMB;

        hole.active = true;
        hole.type = type;
        hole.showTime = performance.now();
        // Golden mole stays visible LONGER (at least 1.5 seconds)
        hole.duration = type === MOLE_GOLDEN ? Math.max(1500, config.visTime * 1.2) : config.visTime;
        hole.popProgress = 0;
        totalMoles++;
    }

    function whackHole(idx) {
        const hole = holes[idx];

        if (!hole.active) {
            // Miss - empty hole
            score = Math.max(0, score - 50);
            combo = 0;
            misses++;
            Sound.wrong();
            addFloatingText(hole.x + holeW / 2, hole.y, '-50', '#ff1744');
            return;
        }

        const now = performance.now();
        const elapsed = now - hole.showTime;
        const speedBonus = Math.max(1, Math.floor((hole.duration - elapsed) / hole.duration * 2 * 10) / 10);

        hole.active = false;
        hole.hitAnim = 15; // frames

        if (hole.type === MOLE_BOMB) {
            // Hit bomb - penalty
            score = Math.max(0, score - 200);
            combo = 0;
            Sound.explode();
            spawnParticles(hole.x + holeW / 2, hole.y + holeH / 3, '#ff1744', 15);
            addFloatingText(hole.x + holeW / 2, hole.y, '-200', '#ff1744');
            GameUI.screenFlash('#ff1744');
        } else if (hole.type === MOLE_GOLDEN) {
            const pts = Math.floor(300 * speedBonus);
            score += pts;
            combo++;
            totalWhacks++;
            Sound.coin();
            spawnParticles(hole.x + holeW / 2, hole.y + holeH / 3, '#ffea00', 20);
            addFloatingText(hole.x + holeW / 2, hole.y, `+${pts}`, '#ffea00');
        } else {
            const pts = Math.floor(100 * speedBonus);
            score += pts;
            combo++;
            totalWhacks++;
            Sound.hit();
            spawnParticles(hole.x + holeW / 2, hole.y + holeH / 3, '#76ff03', 8);
            addFloatingText(hole.x + holeW / 2, hole.y, `+${pts}`, '#76ff03');
        }

        if (combo > maxCombo) maxCombo = combo;

        // Combo bonus
        if (combo > 0 && combo % 5 === 0) {
            const bonus = combo * 10;
            score += bonus;
            Sound.pickup();
            addFloatingText(W / 2, 120, `COMBO BONUS +${bonus}`, '#ffea00');
        }
    }

    function addFloatingText(x, y, text, color) {
        floatingTexts.push({ x, y, text, color, life: 1 });
    }

    function spawnParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 1 + Math.random() * 4;
            particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 2,
                life: 1,
                decay: 0.02 + Math.random() * 0.03,
                size: 2 + Math.random() * 4,
                color
            });
        }
    }

    function updateParticles() {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.1;
            p.life -= p.decay;
            if (p.life <= 0) particles.splice(i, 1);
        }
    }

    function drawParticles() {
        for (const p of particles) {
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    function resetGame() {
        score = 0;
        combo = 0;
        maxCombo = 0;
        totalWhacks = 0;
        totalMoles = 0;
        misses = 0;
        timer = GAME_TIME;
        particles = [];
        floatingTexts = [];
        lastSpawnTime = 0;
        initHoles();
    }

    function endGame() {
        state = GAMEOVER;
        Sound.death();
        try {
            bestScore = ArcadeSystem.submitScore('whack-a-mole', score);
        } catch(e) {
            bestScore = score;
        }
    }

    // ─── Drawing ───
    function drawMoleFace(x, y, w, h, type, pop) {
        const cx = x + w / 2;
        const baseY = y + h * 0.4;
        const moleH = h * 0.6 * pop;

        // Clip to hole area (mole rises from hole)
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y - h * 0.3, w, h * 0.9);
        ctx.clip();

        const moleTop = baseY - moleH;

        if (type === MOLE_BOMB) {
            // Bomb mole - dark with warning
            ctx.fillStyle = '#333';
            ctx.beginPath();
            ctx.arc(cx, moleTop + moleH * 0.4, w * 0.32, 0, Math.PI * 2);
            ctx.fill();

            // Fuse
            ctx.strokeStyle = '#ff9100';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx, moleTop);
            ctx.quadraticCurveTo(cx + 10, moleTop - 10, cx + 5, moleTop - 15);
            ctx.stroke();

            // Spark
            const t = performance.now() * 0.01;
            ctx.fillStyle = Math.sin(t) > 0 ? '#ff1744' : '#ffea00';
            ctx.beginPath();
            ctx.arc(cx + 5, moleTop - 15, 3, 0, Math.PI * 2);
            ctx.fill();

            // Eyes (X X)
            ctx.fillStyle = '#ff1744';
            ctx.font = 'bold 12px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('X  X', cx, moleTop + moleH * 0.35);
        } else {
            // Normal or golden mole
            const bodyColor = type === MOLE_GOLDEN ? '#daa520' : '#8B6914';
            const noseColor = type === MOLE_GOLDEN ? '#ff9100' : '#c47a4a';

            // Body
            ctx.fillStyle = bodyColor;
            ctx.beginPath();
            ctx.arc(cx, moleTop + moleH * 0.45, w * 0.32, 0, Math.PI * 2);
            ctx.fill();

            if (type === MOLE_GOLDEN) {
                ctx.shadowColor = '#ffea00';
                ctx.shadowBlur = 12;
                ctx.beginPath();
                ctx.arc(cx, moleTop + moleH * 0.45, w * 0.32, 0, Math.PI * 2);
                ctx.fill();
                ctx.shadowBlur = 0;
            }

            // Eyes
            ctx.fillStyle = '#111';
            ctx.beginPath();
            ctx.arc(cx - 10, moleTop + moleH * 0.3, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(cx + 10, moleTop + moleH * 0.3, 4, 0, Math.PI * 2);
            ctx.fill();

            // Eye shine
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(cx - 9, moleTop + moleH * 0.28, 1.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(cx + 11, moleTop + moleH * 0.28, 1.5, 0, Math.PI * 2);
            ctx.fill();

            // Nose
            ctx.fillStyle = noseColor;
            ctx.beginPath();
            ctx.arc(cx, moleTop + moleH * 0.45, 5, 0, Math.PI * 2);
            ctx.fill();

            // Mouth (smile)
            ctx.strokeStyle = '#555';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(cx, moleTop + moleH * 0.45, 10, 0.1 * Math.PI, 0.9 * Math.PI);
            ctx.stroke();

            // Whiskers
            ctx.strokeStyle = '#777';
            ctx.lineWidth = 1;
            for (let side = -1; side <= 1; side += 2) {
                for (let j = -1; j <= 1; j++) {
                    ctx.beginPath();
                    ctx.moveTo(cx + side * 16, moleTop + moleH * 0.43 + j * 4);
                    ctx.lineTo(cx + side * 30, moleTop + moleH * 0.4 + j * 6);
                    ctx.stroke();
                }
            }

            // Golden mole: pulsing glow, larger, sparkle particles
            if (type === MOLE_GOLDEN) {
                const t = performance.now() * 0.005;
                // Pulsing outer glow
                const pulseSize = 1 + Math.sin(t * 3) * 0.15;
                ctx.save();
                ctx.shadowColor = '#ffea00';
                ctx.shadowBlur = 20 + Math.sin(t * 4) * 10;
                ctx.strokeStyle = '#ffea00';
                ctx.lineWidth = 2;
                ctx.globalAlpha = 0.6 + Math.sin(t * 3) * 0.3;
                ctx.beginPath();
                ctx.arc(cx, moleTop + moleH * 0.45, w * 0.38 * pulseSize, 0, Math.PI * 2);
                ctx.stroke();
                ctx.globalAlpha = 1;
                ctx.shadowBlur = 0;
                ctx.restore();

                // Sparkle particles around golden mole
                for (let i = 0; i < 5; i++) {
                    const sx = cx + Math.sin(t * 1.5 + i * 1.3) * 24;
                    const sy = moleTop + moleH * 0.3 + Math.cos(t * 1.2 + i * 1.7) * 16;
                    ctx.fillStyle = '#ffea00';
                    ctx.globalAlpha = 0.5 + Math.sin(t * 2.5 + i) * 0.4;
                    ctx.font = '10px serif';
                    ctx.textAlign = 'center';
                    ctx.fillText('✦', sx, sy);
                }
                // "GOLD!" label
                ctx.globalAlpha = 0.7 + Math.sin(t * 4) * 0.3;
                ctx.fillStyle = '#ffea00';
                ctx.font = 'bold 8px monospace';
                ctx.textAlign = 'center';
                ctx.fillText('GOLD!', cx, moleTop - 2);
                ctx.globalAlpha = 1;
            }
        }

        ctx.restore();
    }

    function drawHole(idx) {
        const hole = holes[idx];
        const x = hole.x, y = hole.y;

        // Hole depth illusion (dark ellipse)
        ctx.fillStyle = '#0a0a0f';
        ctx.beginPath();
        ctx.ellipse(x + holeW / 2, y + holeH * 0.7, holeW * 0.45, holeH * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Hole rim
        ctx.strokeStyle = '#4a3520';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(x + holeW / 2, y + holeH * 0.7, holeW * 0.47, holeH * 0.22, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Ground around hole
        ctx.fillStyle = '#3a2a15';
        ctx.beginPath();
        ctx.ellipse(x + holeW / 2, y + holeH * 0.7, holeW * 0.5, holeH * 0.25, 0, 0, Math.PI);
        ctx.fill();

        // Active mole
        if (hole.active) {
            const now = performance.now();
            const elapsed = now - hole.showTime;

            // Pop animation
            if (elapsed < 100) {
                hole.popProgress = Math.min(1, elapsed / 100);
            } else if (elapsed > hole.duration - 200) {
                hole.popProgress = Math.max(0, (hole.duration - elapsed) / 200);
            } else {
                hole.popProgress = 1;
            }

            // Auto-hide
            if (elapsed >= hole.duration) {
                hole.active = false;
                hole.popProgress = 0;
            } else {
                drawMoleFace(x, y, holeW, holeH, hole.type, hole.popProgress);
            }
        }

        // Hit animation (impact stars)
        if (hole.hitAnim > 0) {
            hole.hitAnim--;
            const alpha = hole.hitAnim / 15;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#ffea00';
            ctx.font = 'bold 20px serif';
            ctx.textAlign = 'center';
            ctx.fillText('💥', x + holeW / 2, y + holeH * 0.3);

            // Impact lines
            const t = 15 - hole.hitAnim;
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            for (let i = 0; i < 6; i++) {
                const angle = (Math.PI * 2 / 6) * i;
                const r1 = 10 + t * 1.5;
                const r2 = r1 + 8;
                ctx.beginPath();
                ctx.moveTo(x + holeW / 2 + Math.cos(angle) * r1, y + holeH * 0.4 + Math.sin(angle) * r1);
                ctx.lineTo(x + holeW / 2 + Math.cos(angle) * r2, y + holeH * 0.4 + Math.sin(angle) * r2);
                ctx.stroke();
            }
            ctx.globalAlpha = 1;
        }
    }

    function drawPlaying() {
        const now = performance.now();
        ctx.fillStyle = '#1a1208';
        ctx.fillRect(0, 0, W, H);

        // Update timer
        timer = GAME_TIME - (now - gameStartTime) / 1000;
        if (timer <= 0) {
            timer = 0;
            endGame();
            return;
        }

        // Spawn moles
        const config = getPhaseConfig();
        if (now - lastSpawnTime > config.spawnRate) {
            spawnMole();
            lastSpawnTime = now;
        }

        // HUD
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`SCORE: ${score}`, 10, 30);
        ctx.textAlign = 'right';
        const timeColor = timer < 10 ? '#ff1744' : timer < 20 ? '#ffea00' : '#76ff03';
        ctx.fillStyle = timeColor;
        ctx.fillText(`${Math.ceil(timer)}s`, W - 10, 30);

        // Timer bar
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(10, 42, W - 20, 6);
        ctx.fillStyle = timeColor;
        ctx.fillRect(10, 42, (W - 20) * (timer / GAME_TIME), 6);

        // Combo display
        if (combo >= 3) {
            const pulse = 1 + Math.sin(now * 0.01) * 0.08;
            ctx.save();
            ctx.translate(W / 2, 80);
            ctx.scale(pulse, pulse);
            ctx.fillStyle = combo >= 10 ? '#ffea00' : '#76ff03';
            ctx.shadowColor = ctx.fillStyle;
            ctx.shadowBlur = 8;
            ctx.font = 'bold 14px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`${combo} COMBO!`, 0, 0);
            ctx.shadowBlur = 0;
            ctx.restore();
        }

        // Phase indicator
        const phaseNames = ['WARM UP', 'SPEED UP!', 'GOLDEN AGE', 'BOMB RUSH!'];
        const phaseColors = ['#76ff03', '#ffea00', '#ffea00', '#ff1744'];
        const p = getPhase();
        ctx.fillStyle = phaseColors[p];
        ctx.font = '9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(phaseNames[p], W / 2, 110);

        // Draw grid background
        ctx.fillStyle = '#2a1a0a';
        ctx.beginPath();
        ctx.roundRect(gridOffX - 15, gridOffY - 15, gridW + 30, gridH + 30, 10);
        ctx.fill();

        // Draw all holes
        for (let i = 0; i < 9; i++) {
            drawHole(i);
        }

        // Floating texts
        for (let i = floatingTexts.length - 1; i >= 0; i--) {
            const ft = floatingTexts[i];
            ft.life -= 0.02;
            ft.y -= 1;
            if (ft.life <= 0) { floatingTexts.splice(i, 1); continue; }
            ctx.globalAlpha = ft.life;
            ctx.fillStyle = ft.color;
            ctx.font = 'bold 14px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(ft.text, ft.x, ft.y);
        }
        ctx.globalAlpha = 1;

        // Controls hint
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('Tap moles! Keys: 7-8-9 / 4-5-6 / 1-2-3', W / 2, H - 15);

        drawParticles();
        updateParticles();
    }

    function drawGameOverScreen() {
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, W, H);

        const accuracy = totalMoles > 0 ? Math.floor((totalWhacks / totalMoles) * 100) : 0;
        const gradeInfo = GameUI.getGrade(score, GRADES);

        GameUI.drawGameOver(ctx, W, H, {
            score,
            color: '#ff9100',
            grade: gradeInfo.grade,
            gradeColor: gradeInfo.color,
            stats: [
                `MOLES WHACKED: ${totalWhacks}`,
                `MAX COMBO: ${maxCombo}`,
                `ACCURACY: ${accuracy}%`,
                `MISSES: ${misses}`,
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
            GameGuide.drawGuide(ctx, canvas, 'whack-a-mole');
            requestAnimationFrame(gameLoop);
            return;
        }

        if (state === MENU) {
            ctx.fillStyle = '#0a0a0f';
            ctx.fillRect(0, 0, W, H);
            GameUI.drawMenu(ctx, W, H, {
                title: 'WHACK-A-MOLE',
                subtitle: 'Whack the moles! Avoid the bombs!',
                color: '#ff9100',
                icon: '🔨',
                controlLines: [
                    'Tap/Click moles to whack them',
                    'Golden mole = 300pts',
                    'Bomb = -200pts! Avoid!',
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
    function getHoleAtPos(x, y) {
        for (let i = 0; i < 9; i++) {
            const h = holes[i];
            if (x >= h.x && x <= h.x + holeW && y >= h.y - 10 && y <= h.y + holeH) return i;
        }
        return -1;
    }

    function handleInput(x, y) {
        GameUI.addRipple(x, y, '#ff9100');
        Sound.ensureCtx();

        if (state === GUIDE) {
            state = MENU;
            Sound.click();
            return;
        }

        if (state === MENU) {
            state = PLAYING;
            resetGame();
            gameStartTime = performance.now();
            lastSpawnTime = performance.now();
            Sound.gameStart();
            return;
        }

        if (state === PLAYING) {
            const idx = getHoleAtPos(x, y);
            if (idx >= 0) whackHole(idx);
            return;
        }

        if (state === GAMEOVER) {
            const btn = GameUI.checkGameOverClick(x, y);
            if (btn === 'retry') { state = PLAYING; resetGame(); gameStartTime = performance.now(); lastSpawnTime = performance.now(); Sound.gameStart(); return; }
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
        handleInput((t.clientX - rect.left) * scaleX, (t.clientY - rect.top) * scaleY);
    }, { passive: false });

    document.addEventListener('keydown', (e) => {
        Sound.ensureCtx();

        if (state === GAMEOVER) {
            if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); state = PLAYING; resetGame(); gameStartTime = performance.now(); lastSpawnTime = performance.now(); Sound.gameStart(); return; }
            if (e.code === 'Escape') { e.preventDefault(); window.location.href = '../../index.html'; return; }
            return;
        }

        if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            if (state === GUIDE) { state = MENU; Sound.click(); return; }
            if (state === MENU) { state = PLAYING; resetGame(); gameStartTime = performance.now(); lastSpawnTime = performance.now(); Sound.gameStart(); return; }
        }

        if (state === PLAYING) {
            // Numpad layout matches grid:
            // 7 8 9  →  0 1 2
            // 4 5 6  →  3 4 5
            // 1 2 3  →  6 7 8
            const keyMap = {
                'Numpad7': 0, 'Numpad8': 1, 'Numpad9': 2,
                'Numpad4': 3, 'Numpad5': 4, 'Numpad6': 5,
                'Numpad1': 6, 'Numpad2': 7, 'Numpad3': 8,
                // Alternative: Q W E / A S D / Z X C
                'KeyQ': 0, 'KeyW': 1, 'KeyE': 2,
                'KeyA': 3, 'KeyS': 4, 'KeyD': 5,
                'KeyZ': 6, 'KeyX': 7, 'KeyC': 8,
            };
            if (keyMap[e.code] !== undefined) {
                e.preventDefault();
                whackHole(keyMap[e.code]);
            }
        }
    });

    gameLoop();
})();

// ═══════════════════════════════════════════════════════════════
// COLOR CLASH - Stroop Effect Color Reaction Game
// ═══════════════════════════════════════════════════════════════

(function() {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    canvas.width = 400;
    canvas.height = 650;

    // ─── Constants ───
    const COLORS = [
        { name: '빨강', hex: '#ff1744' },
        { name: '파랑', hex: '#2979ff' },
        { name: '초록', hex: '#76ff03' },
        { name: '노랑', hex: '#ffea00' },
        { name: '보라', hex: '#d500f9' },
        { name: '주황', hex: '#ff9100' },
    ];

    const GRADES = [
        { grade: 'S+', min: 10000, color: '#ffea00' },
        { grade: 'S',  min: 7000,  color: '#ff9100' },
        { grade: 'A',  min: 5000,  color: '#ff1744' },
        { grade: 'B',  min: 3000,  color: '#d500f9' },
        { grade: 'C',  min: 1500,  color: '#2979ff' },
        { grade: 'D',  min: 0,     color: '#666666' },
    ];

    const MODE_COLOR = 'COLOR'; // match the paint color
    const MODE_TEXT  = 'TEXT';   // match the word meaning

    // ─── State ───
    let state = 'GUIDE';
    let score = 0;
    let hp = 100;
    let combo = 0;
    let maxCombo = 0;
    let elapsedTime = 0;
    let questionStart = 0;
    let timerMax = 5000;
    let timerLeft = 5000;
    let currentWord = null;   // { text, textColor, paintColor }
    let currentMode = MODE_COLOR;
    let activeColors = 4;
    let level = 1;
    let flashEffect = null;   // { type: 'correct'|'wrong', time }
    let shakeOffset = 0;
    let particles = [];
    let lastTime = 0;
    let gameStartTime = 0;
    let buttonRects = [];
    let bestScore = 0;

    // ─── Utility ───
    function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function hexToRgba(hex, a) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r},${g},${b},${a})`;
    }

    // ─── Difficulty ───
    function updateDifficulty() {
        if (elapsedTime < 10) {
            level = 1; timerMax = 7000; activeColors = 3;
        } else if (elapsedTime < 25) {
            level = 2; timerMax = 5000; activeColors = 4;
        } else if (elapsedTime < 40) {
            level = 3; timerMax = 4500; activeColors = 4;
        } else if (elapsedTime < 60) {
            level = 4; timerMax = 4000; activeColors = 5;
        } else if (elapsedTime < 80) {
            level = 5; timerMax = 3500; activeColors = 5;
        } else {
            level = 6; timerMax = 3000; activeColors = 6;
        }
    }

    function pickMode() {
        if (elapsedTime < 25) return MODE_COLOR;         // 0-25s: COLOR only
        if (elapsedTime < 40) return MODE_TEXT;           // 25-40s: TEXT introduced
        if (elapsedTime < 60) return combo % 2 === 0 ? MODE_COLOR : MODE_TEXT; // 40-60s: alternating
        return Math.random() < 0.5 ? MODE_COLOR : MODE_TEXT; // 60s+: MIXED random
    }

    // ─── Question Generation ───
    function generateQuestion() {
        updateDifficulty();
        currentMode = pickMode();

        const available = COLORS.slice(0, activeColors);
        const textIdx = randInt(0, available.length - 1);
        let paintIdx = randInt(0, available.length - 1);
        // Ensure text and paint are different for stroop effect
        while (paintIdx === textIdx && available.length > 1) {
            paintIdx = randInt(0, available.length - 1);
        }

        currentWord = {
            text: available[textIdx].name,
            textColorIdx: textIdx,
            paintColor: available[paintIdx].hex,
            paintColorIdx: paintIdx,
        };

        timerLeft = timerMax;
        questionStart = performance.now();
    }

    // ─── Answer Check ───
    function checkAnswer(colorIdx) {
        if (state !== 'PLAYING' || !currentWord) return;

        let correctIdx;
        if (currentMode === MODE_COLOR) {
            correctIdx = currentWord.paintColorIdx;
        } else {
            correctIdx = currentWord.textColorIdx;
        }

        if (colorIdx === correctIdx) {
            // Correct
            Sound.correct();
            const remaining = Math.max(0, timerLeft);
            const comboMult = Math.min(3.0, 1.0 + combo * 0.1);
            const pts = Math.floor((100 + remaining / 10) * comboMult);
            score += pts;
            combo++;
            maxCombo = Math.max(maxCombo, combo);
            flashEffect = { type: 'correct', time: 300 };
            spawnParticles(200, 400, COLORS[correctIdx].hex, 8);
        } else {
            // Wrong
            Sound.wrong();
            hp -= 20;
            combo = 0;
            flashEffect = { type: 'wrong', time: 400 };
            shakeOffset = 10;
        }

        if (hp <= 0) {
            hp = 0;
            gameOver();
            return;
        }

        generateQuestion();
    }

    function handleTimeout() {
        Sound.wrong();
        hp -= 15;
        combo = 0;
        flashEffect = { type: 'wrong', time: 300 };
        shakeOffset = 6;

        if (hp <= 0) {
            hp = 0;
            gameOver();
            return;
        }

        generateQuestion();
    }

    // ─── Game Flow ───
    function startGame() {
        Sound.gameStart();
        state = 'PLAYING';
        score = 0;
        hp = 100;
        combo = 0;
        maxCombo = 0;
        elapsedTime = 0;
        level = 1;
        flashEffect = null;
        shakeOffset = 0;
        particles = [];
        gameStartTime = performance.now();
        generateQuestion();
    }

    function gameOver() {
        Sound.death();
        state = 'GAMEOVER';
        try {
            bestScore = ArcadeSystem.submitScore('color-clash', score);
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
                vx: (Math.random() - 0.5) * 8,
                vy: (Math.random() - 0.5) * 8,
                life: 600 + Math.random() * 400,
                maxLife: 600 + Math.random() * 400,
                size: 2 + Math.random() * 4,
            });
        }
    }

    // ─── Update ───
    function update(dt) {
        // Particles
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.15;
            p.life -= dt;
            if (p.life <= 0) particles.splice(i, 1);
        }

        // Flash effect
        if (flashEffect) {
            flashEffect.time -= dt;
            if (flashEffect.time <= 0) flashEffect = null;
        }

        // Shake
        if (shakeOffset > 0) {
            shakeOffset *= 0.85;
            if (shakeOffset < 0.5) shakeOffset = 0;
        }

        if (state !== 'PLAYING') return;

        // Elapsed time
        elapsedTime = (performance.now() - gameStartTime) / 1000;

        // Timer
        const now = performance.now();
        timerLeft = timerMax - (now - questionStart);
        if (timerLeft <= 0) {
            timerLeft = 0;
            handleTimeout();
        }
    }

    // ─── Draw ───
    function drawMenu() {
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, 400, 650);
        GameUI.drawMenu(ctx, 400, 650, {
            title: 'COLOR CLASH',
            subtitle: 'REACTION GAME',
            color: '#e040fb',
            icon: '🎨',
            controlLines: ['1-6 = Select Color', 'Match the TEXT COLOR or WORD', 'Modes change over time!']
        });
    }

    function drawPlaying() {
        const sx = shakeOffset > 0 ? (Math.random() - 0.5) * shakeOffset : 0;
        const sy = shakeOffset > 0 ? (Math.random() - 0.5) * shakeOffset : 0;
        ctx.save();
        ctx.translate(sx, sy);

        // Background
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(-10, -10, 420, 670);

        // Flash overlay
        if (flashEffect) {
            const a = flashEffect.time / (flashEffect.type === 'correct' ? 300 : 400) * 0.15;
            ctx.fillStyle = flashEffect.type === 'correct'
                ? `rgba(118,255,3,${a})`
                : `rgba(255,23,68,${a})`;
            ctx.fillRect(0, 0, 400, 650);
        }

        // ─ Top HUD ─
        // HP bar background
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(20, 15, 260, 14);
        // HP bar
        const hpW = (hp / 100) * 256;
        const hpColor = hp > 60 ? '#76ff03' : hp > 30 ? '#ffea00' : '#ff1744';
        ctx.fillStyle = hpColor;
        ctx.shadowColor = hpColor;
        ctx.shadowBlur = 8;
        ctx.fillRect(22, 17, hpW, 10);
        ctx.shadowBlur = 0;
        // HP text
        ctx.font = '7px "Press Start 2P", monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#fff';
        ctx.fillText('HP', 22, 12);

        // Score
        ctx.textAlign = 'right';
        ctx.font = '10px "Press Start 2P", monospace';
        ctx.fillStyle = '#00e5ff';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 8;
        ctx.fillText(score.toString(), 380, 25);
        ctx.shadowBlur = 0;

        // Level & Time
        ctx.textAlign = 'left';
        ctx.font = '7px "Press Start 2P", monospace';
        ctx.fillStyle = '#d500f9';
        ctx.fillText(`LV${level}`, 22, 50);
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.textAlign = 'right';
        ctx.fillText(`${Math.floor(elapsedTime)}s`, 380, 50);

        // Combo
        if (combo > 1) {
            ctx.textAlign = 'center';
            ctx.font = '9px "Press Start 2P", monospace';
            const comboMult = Math.min(3.0, 1.0 + combo * 0.1).toFixed(1);
            ctx.fillStyle = '#ffea00';
            ctx.shadowColor = '#ffea00';
            ctx.shadowBlur = 10;
            ctx.fillText(`${combo} COMBO x${comboMult}`, 200, 50);
            ctx.shadowBlur = 0;
        }

        // Timer bar
        const timerRatio = Math.max(0, timerLeft / timerMax);
        const barW = 360 * timerRatio;
        const timerColor = timerRatio > 0.5 ? '#00e5ff' : timerRatio > 0.25 ? '#ffea00' : '#ff1744';
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(20, 60, 360, 6);
        ctx.fillStyle = timerColor;
        ctx.shadowColor = timerColor;
        ctx.shadowBlur = 6;
        ctx.fillRect(20, 60, barW, 6);
        ctx.shadowBlur = 0;

        // ─ Mode indicator ─
        ctx.textAlign = 'center';
        ctx.font = '12px "Press Start 2P", monospace';
        if (currentMode === MODE_COLOR) {
            ctx.fillStyle = '#76ff03';
            ctx.shadowColor = '#76ff03';
            ctx.shadowBlur = 15;
            ctx.fillText('글자색은?', 200, 110);
        } else {
            ctx.fillStyle = '#ffea00';
            ctx.shadowColor = '#ffea00';
            ctx.shadowBlur = 15;
            ctx.fillText('내용은?', 200, 110);
        }
        ctx.shadowBlur = 0;

        // Mode description
        ctx.font = '7px "Press Start 2P", monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        if (currentMode === MODE_COLOR) {
            ctx.fillText('글자가 칠해진 색깔을 맞추세요', 200, 130);
        } else {
            ctx.fillText('글자가 뜻하는 색깔을 맞추세요', 200, 130);
        }

        // ─ Color Word ─
        if (currentWord) {
            ctx.font = '42px "Press Start 2P", monospace';
            ctx.fillStyle = currentWord.paintColor;
            ctx.shadowColor = currentWord.paintColor;
            ctx.shadowBlur = 25;
            ctx.fillText(currentWord.text, 200, 280);
            ctx.shadowBlur = 0;

            // Subtle glow ring behind word
            ctx.beginPath();
            ctx.arc(200, 265, 70, 0, Math.PI * 2);
            ctx.strokeStyle = hexToRgba(currentWord.paintColor, 0.1);
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        // ─ Color Buttons ─
        const available = COLORS.slice(0, activeColors);
        buttonRects = [];
        const btnSize = 56;
        const gap = 12;
        const cols = Math.min(activeColors, 3);
        const rows = Math.ceil(activeColors / cols);
        const totalW = cols * btnSize + (cols - 1) * gap;
        const startX = (400 - totalW) / 2;
        const startY = 420;

        for (let i = 0; i < available.length; i++) {
            const row = Math.floor(i / cols);
            const col = i % cols;
            // Center last row if not full
            const colsInRow = row === rows - 1 ? available.length - row * cols : cols;
            const rowW = colsInRow * btnSize + (colsInRow - 1) * gap;
            const rowStartX = (400 - rowW) / 2;
            const x = rowStartX + col * (btnSize + gap);
            const y = startY + row * (btnSize + gap);

            const c = available[i];
            buttonRects.push({ x, y, w: btnSize, h: btnSize, idx: i });

            // Button circle
            const cx = x + btnSize / 2;
            const cy = y + btnSize / 2;
            const r = btnSize / 2 - 2;

            // Glow
            ctx.beginPath();
            ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
            ctx.fillStyle = hexToRgba(c.hex, 0.15);
            ctx.fill();

            // Main circle
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fillStyle = hexToRgba(c.hex, 0.25);
            ctx.strokeStyle = c.hex;
            ctx.lineWidth = 2.5;
            ctx.shadowColor = c.hex;
            ctx.shadowBlur = 12;
            ctx.fill();
            ctx.stroke();
            ctx.shadowBlur = 0;

            // Color name
            ctx.textAlign = 'center';
            ctx.font = '8px "Press Start 2P", monospace';
            ctx.fillStyle = c.hex;
            ctx.fillText(c.name, cx, cy + 4);

            // Key hint
            ctx.font = '6px "Press Start 2P", monospace';
            ctx.fillStyle = 'rgba(255,255,255,0.25)';
            ctx.fillText((i + 1).toString(), cx, cy - 14);
        }

        // Particles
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

        ctx.restore();
    }

    function drawGameOver() {
        const thresholds = GameUI.STANDARD_GRADES(10000, 7000, 5000, 3000, 1500);
        const g = GameUI.getGrade(score, thresholds);
        const totalAnswers = combo + Math.round((100 - hp) / 20);
        const correctPct = totalAnswers > 0 ? Math.round(combo / totalAnswers * 100) : 0;
        GameUI.drawGameOver(ctx, 400, 650, {
            score: score,
            color: '#e040fb',
            grade: g.grade,
            gradeColor: g.color,
            stats: [
                `LEVEL: ${level}`,
                `MAX COMBO: ${maxCombo}`,
                `CORRECT: ${correctPct}%`
            ]
        });
    }

    // ─── Main Loop ───
    function gameLoop(timestamp) {
        GameUI.tick();
        const dt = lastTime ? timestamp - lastTime : 16;
        lastTime = timestamp;

        update(dt);

        switch (state) {
            case 'GUIDE': GameGuide.drawGuide(ctx, canvas, 'color-clash'); break;
            case 'MENU': drawMenu(); break;
            case 'PLAYING': drawPlaying(); break;
            case 'GAMEOVER': drawGameOver(); break;
        }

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

        if (state === 'PLAYING') {
            for (const btn of buttonRects) {
                const cx = btn.x + btn.w / 2;
                const cy = btn.y + btn.h / 2;
                const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
                if (dist < btn.w / 2 + 5) {
                    checkAnswer(btn.idx);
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

    document.addEventListener('keydown', (e) => {
        if (state === 'GUIDE' && (e.code === 'Enter' || e.code === 'Space')) { state = 'MENU'; return; }
        if (state === 'MENU' && (e.code === 'Enter' || e.code === 'Space')) { startGame(); return; }
        if (state === 'GAMEOVER') {
            if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
            if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
            return;
        }

        if (state === 'PLAYING') {
            const key = parseInt(e.key);
            if (key >= 1 && key <= 6 && key <= activeColors) {
                checkAnswer(key - 1);
            }
        }
    });

    // ─── Start ───
    requestAnimationFrame(gameLoop);
})();

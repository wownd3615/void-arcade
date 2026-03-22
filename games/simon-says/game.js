// ═══════════════════════════════════════════════════════════════
// SIMON SAYS - Pattern Memory Game with 4 Colored Buttons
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

    // Button config
    const COLORS = [
        { name: 'red',    base: '#cc2222', bright: '#ff4444', dark: '#661111', freq: 261.63 },
        { name: 'blue',   base: '#2222cc', bright: '#4444ff', dark: '#111166', freq: 329.63 },
        { name: 'green',  base: '#22aa22', bright: '#44ff44', dark: '#115511', freq: 392.00 },
        { name: 'yellow', base: '#ccaa22', bright: '#ffee44', dark: '#665511', freq: 523.25 },
    ];

    const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
    let state = GUIDE;

    // Game state
    let score = 0;
    let bestScore = 0;
    let roundNum = 0;
    let pattern = [];
    let playerIndex = 0;
    let phase = 'IDLE'; // IDLE, SHOWING, INPUT, CORRECT, WRONG
    let showIndex = 0;
    let showTimer = 0;
    let litButton = -1; // which button is lit (-1 = none)
    let litTimer = 0;
    let wrongButton = -1;
    let correctButton = -1;
    let particles = [];
    let flashAlpha = 0;
    let flashColor = '#fff';

    // Shared AudioContext for playTone (avoid creating new ones each call)
    let _simonAudioCtx = null;
    function getAudioCtx() { if (!_simonAudioCtx) _simonAudioCtx = new (window.AudioContext || window.webkitAudioContext)(); return _simonAudioCtx; }

    // Button layout
    const btnSize = 130;
    const btnGap = 20;
    const btnStartX = (W - btnSize * 2 - btnGap) / 2;
    const btnStartY = 220;

    function getButtonRect(i) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        return {
            x: btnStartX + col * (btnSize + btnGap),
            y: btnStartY + row * (btnSize + btnGap),
            w: btnSize,
            h: btnSize
        };
    }

    function getSpeed() {
        if (roundNum <= 5) return 800;
        if (roundNum <= 10) return 600;
        if (roundNum <= 15) return 500;
        return 400;
    }

    // Sound for button
    function playTone(colorIdx, dur) {
        const freq = COLORS[colorIdx].freq;
        Sound.ensureCtx();
        try {
            const c = getAudioCtx();
            const t = c.currentTime;
            const osc = c.createOscillator();
            const gain = c.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.15, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + (dur || 0.3));
            osc.connect(gain);
            gain.connect(c.destination);
            osc.start(t);
            osc.stop(t + (dur || 0.3));
        } catch(e) {
            Sound.click();
        }
    }

    // Particles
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
            p.x += p.vx;
            p.y += p.vy;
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

    // Game logic
    function resetGame() {
        score = 0;
        roundNum = 0;
        pattern = [];
        playerIndex = 0;
        phase = 'IDLE';
        litButton = -1;
        wrongButton = -1;
        correctButton = -1;
        particles = [];
    }

    function nextRound() {
        roundNum++;
        pattern.push(Math.floor(Math.random() * 4));
        playerIndex = 0;
        phase = 'SHOWING';
        showIndex = 0;
        showTimer = performance.now() + 600; // initial delay before showing
        litButton = -1;
    }

    function showNext() {
        if (showIndex >= pattern.length) {
            litButton = -1;
            phase = 'INPUT';
            playerIndex = 0;
            return;
        }
        litButton = pattern[showIndex];
        playTone(litButton, getSpeed() / 2000);
        const rect = getButtonRect(litButton);
        spawnParticles(rect.x + rect.w / 2, rect.y + rect.h / 2, COLORS[litButton].bright, 6);
        showIndex++;
        showTimer = performance.now() + getSpeed();
    }

    function handleButtonPress(idx) {
        if (phase !== 'INPUT') return;

        litButton = idx;
        litTimer = performance.now() + 200;

        const rect = getButtonRect(idx);
        spawnParticles(rect.x + rect.w / 2, rect.y + rect.h / 2, COLORS[idx].bright, 8);

        if (pattern[playerIndex] === idx) {
            // Correct
            playTone(idx, 0.2);
            playerIndex++;

            if (playerIndex >= pattern.length) {
                // Round complete
                const speedBonus = Math.max(0, Math.floor((800 - getSpeed()) / 10));
                score += roundNum * 100 + speedBonus;
                phase = 'CORRECT';
                Sound.roundClear();
                flashAlpha = 0.3;
                flashColor = '#76ff03';
                setTimeout(() => {
                    if (state === PLAYING) nextRound();
                }, 800);
            }
        } else {
            // Wrong!
            wrongButton = idx;
            correctButton = pattern[playerIndex];
            phase = 'WRONG';
            Sound.wrong();
            flashAlpha = 0.4;
            flashColor = '#ff1744';
            setTimeout(() => {
                endGame();
            }, 1500);
        }
    }

    function endGame() {
        state = GAMEOVER;
        Sound.death();
        try {
            bestScore = ArcadeSystem.submitScore('simon-says', score);
        } catch(e) {
            bestScore = score;
        }
    }

    // ─── Drawing ───
    function drawButton(i, isLit) {
        const rect = getButtonRect(i);
        const c = COLORS[i];
        const isWrong = (phase === 'WRONG' && i === wrongButton);
        const isCorrectHighlight = (phase === 'WRONG' && i === correctButton);

        ctx.save();

        // Shadow / depth
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.roundRect(rect.x + 3, rect.y + 3, rect.w, rect.h, 15);
        ctx.fill();

        // Main button
        ctx.fillStyle = isLit ? c.bright : c.base;
        if (isWrong) ctx.fillStyle = '#ff1744';
        if (isCorrectHighlight) ctx.fillStyle = '#76ff03';

        ctx.beginPath();
        ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 15);
        ctx.fill();

        // Glow when lit
        if (isLit) {
            ctx.shadowColor = c.bright;
            ctx.shadowBlur = 30;
            ctx.beginPath();
            ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 15);
            ctx.fill();
            ctx.shadowBlur = 0;
        }

        // Border
        ctx.strokeStyle = isLit ? '#fff' : 'rgba(255,255,255,0.15)';
        ctx.lineWidth = isLit ? 3 : 1;
        ctx.beginPath();
        ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 15);
        ctx.stroke();

        // Inner highlight
        if (isLit) {
            ctx.globalAlpha = 0.3;
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.roundRect(rect.x + 10, rect.y + 10, rect.w - 20, rect.h / 3, 10);
            ctx.fill();
            ctx.globalAlpha = 1;
        }

        // Label for keyboard
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${i + 1}`, rect.x + rect.w / 2, rect.y + rect.h - 10);

        if (isWrong) {
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 14px monospace';
            ctx.fillText('✗', rect.x + rect.w / 2, rect.y + rect.h / 2 + 5);
        }
        if (isCorrectHighlight) {
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 14px monospace';
            ctx.fillText('✓', rect.x + rect.w / 2, rect.y + rect.h / 2 + 5);
        }

        ctx.restore();
    }

    function drawPlaying() {
        const now = performance.now();
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, W, H);

        // HUD
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`ROUND: ${roundNum}`, 10, 30);
        ctx.textAlign = 'right';
        ctx.fillText(`SCORE: ${score}`, W - 10, 30);

        // Pattern length indicator
        ctx.textAlign = 'center';
        ctx.fillStyle = '#00e5ff';
        ctx.font = '10px monospace';
        ctx.fillText(`PATTERN LENGTH: ${pattern.length}`, W / 2, 55);

        // Phase text
        ctx.font = 'bold 16px monospace';
        if (phase === 'SHOWING') {
            ctx.fillStyle = '#ffea00';
            ctx.shadowColor = '#ffea00';
            ctx.shadowBlur = 10;
            ctx.fillText('WATCH THE PATTERN...', W / 2, 190);
            ctx.shadowBlur = 0;
        } else if (phase === 'INPUT') {
            ctx.fillStyle = '#76ff03';
            ctx.shadowColor = '#76ff03';
            ctx.shadowBlur = 10;
            ctx.fillText('YOUR TURN!', W / 2, 190);
            ctx.shadowBlur = 0;

            // Progress dots
            for (let i = 0; i < pattern.length; i++) {
                ctx.fillStyle = i < playerIndex ? '#76ff03' : 'rgba(255,255,255,0.2)';
                ctx.beginPath();
                const dotX = W / 2 + (i - pattern.length / 2) * 12 + 6;
                ctx.arc(dotX, 200, 3, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (phase === 'CORRECT') {
            ctx.fillStyle = '#76ff03';
            ctx.shadowColor = '#76ff03';
            ctx.shadowBlur = 15;
            ctx.fillText('CORRECT!', W / 2, 190);
            ctx.shadowBlur = 0;
        } else if (phase === 'WRONG') {
            ctx.fillStyle = '#ff1744';
            ctx.shadowColor = '#ff1744';
            ctx.shadowBlur = 15;
            ctx.fillText('WRONG!', W / 2, 190);
            ctx.shadowBlur = 0;
        }

        // Show sequence update
        if (phase === 'SHOWING' && now >= showTimer) {
            showNext();
        }

        // Auto-unlit
        if (litTimer > 0 && now >= litTimer && phase === 'INPUT') {
            litButton = -1;
            litTimer = 0;
        }

        // Draw buttons
        for (let i = 0; i < 4; i++) {
            const isLit = (litButton === i);
            drawButton(i, isLit);
        }

        // Speed indicator
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.font = '9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`SPEED: ${getSpeed()}ms`, W / 2, H - 40);

        // Flash
        if (flashAlpha > 0) {
            ctx.globalAlpha = flashAlpha;
            ctx.fillStyle = flashColor;
            ctx.fillRect(0, 0, W, H);
            ctx.globalAlpha = 1;
            flashAlpha -= 0.015;
        }

        drawParticles();
        updateParticles();
    }

    function drawGameOverScreen() {
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, W, H);

        const gradeInfo = GameUI.getGrade(score, GRADES);

        GameUI.drawGameOver(ctx, W, H, {
            score,
            color: '#76ff03',
            grade: gradeInfo.grade,
            gradeColor: gradeInfo.color,
            stats: [
                `ROUNDS COMPLETED: ${roundNum - 1}`,
                `PATTERN LENGTH: ${pattern.length}`,
                `FINAL SPEED: ${getSpeed()}ms`,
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
            GameGuide.drawGuide(ctx, canvas, 'simon-says');
            requestAnimationFrame(gameLoop);
            return;
        }

        if (state === MENU) {
            ctx.fillStyle = '#0a0a0f';
            ctx.fillRect(0, 0, W, H);
            GameUI.drawMenu(ctx, W, H, {
                title: 'SIMON SAYS',
                subtitle: 'Remember and repeat the pattern!',
                color: '#76ff03',
                icon: '🔴',
                controlLines: [
                    'Watch the color sequence',
                    'Repeat it in order',
                    'Keys: 1=Red 2=Blue 3=Green 4=Yellow',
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
        requestAnimationFrame(gameLoop);
    }

    // ─── Input ───
    function getButtonAtPos(x, y) {
        for (let i = 0; i < 4; i++) {
            const r = getButtonRect(i);
            if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
        }
        return -1;
    }

    function handleInput(x, y) {
        GameUI.addRipple(x, y, '#76ff03');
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
            nextRound();
            return;
        }

        if (state === PLAYING && phase === 'INPUT') {
            const btn = getButtonAtPos(x, y);
            if (btn >= 0) handleButtonPress(btn);
            return;
        }

        if (state === GAMEOVER) {
            const btn = GameUI.checkGameOverClick(x, y);
            if (btn === 'retry') { state = PLAYING; resetGame(); Sound.gameStart(); nextRound(); return; }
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
            if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); state = PLAYING; resetGame(); Sound.gameStart(); nextRound(); return; }
            if (e.code === 'Escape') { e.preventDefault(); window.location.href = '../../index.html'; return; }
            return;
        }
        if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            if (state === GUIDE) { state = MENU; Sound.click(); return; }
            if (state === MENU) { state = PLAYING; resetGame(); Sound.gameStart(); nextRound(); return; }
        }
        if (state === PLAYING && phase === 'INPUT') {
            const keyMap = { 'Digit1': 0, 'Digit2': 1, 'Digit3': 2, 'Digit4': 3 };
            if (keyMap[e.code] !== undefined) {
                handleButtonPress(keyMap[e.code]);
            }
        }
    });

    gameLoop();
})();

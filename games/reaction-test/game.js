// ═══════════════════════════════════════════════════════════════
// REACTION TEST - Reaction Speed Test Game (20 Rounds)
// ═══════════════════════════════════════════════════════════════

(function() {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    canvas.width = 400;
    canvas.height = 650;
    const W = 400, H = 650;

    const GRADES = [
        { grade: 'S+', min: 5000, color: '#ffea00' },
        { grade: 'S',  min: 3500, color: '#ff9100' },
        { grade: 'A',  min: 2000, color: '#76ff03' },
        { grade: 'B',  min: 1200, color: '#00e5ff' },
        { grade: 'C',  min: 500,  color: '#ff9100' },
        { grade: 'D',  min: 0,    color: '#ff1744' },
    ];

    const MAX_ROUNDS = 20;

    // States
    const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
    let state = GUIDE;

    // Game state
    let score = 0;
    let bestScore = 0;
    let round = 0;
    let combo = 0;
    let maxCombo = 0;
    let phase = 'IDLE'; // IDLE, WAIT, FAKEOUT, GREEN, RESULT, TOO_EARLY
    let phaseTimer = 0;
    let greenStartTime = 0;
    let reactionTimes = [];
    let tooEarlyCount = 0;
    let successCount = 0;
    let resultText = '';
    let resultColor = '#fff';
    let resultTimer = 0;
    let pulseAnim = 0;
    let particles = [];
    let bgColor = '#0a0a0f';

    // Difficulty scaling
    function getDelay() {
        const base = 2000 + Math.random() * 3000;
        const reduction = Math.min(round * 80, 1500);
        return Math.max(800, base - reduction);
    }

    function getFakeOutChance() {
        return Math.min(0.1 + round * 0.04, 0.6);
    }

    function getComboMultiplier() {
        return 1 + Math.floor(combo / 3) * 0.5;
    }

    // Particles
    function spawnParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 1 + Math.random() * 4;
            particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1,
                decay: 0.01 + Math.random() * 0.03,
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
            p.life -= p.decay;
            p.vy += 0.05;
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

    // Start new round
    function startRound() {
        round++;
        if (round > MAX_ROUNDS) {
            endGame();
            return;
        }
        phase = 'WAIT';
        phaseTimer = performance.now() + getDelay();
        bgColor = '#0a0a0f';
        resultText = '';

        // Schedule fakeout
        if (Math.random() < getFakeOutChance() && round > 2) {
            const fakeDelay = 500 + Math.random() * (getDelay() - 800);
            setTimeout(() => {
                if (phase === 'WAIT') {
                    phase = 'FAKEOUT';
                    bgColor = '#cccc00';
                    Sound.wrong();
                    spawnParticles(W / 2, H / 2, '#ffea00', 10);
                    setTimeout(() => {
                        if (phase === 'FAKEOUT') {
                            phase = 'WAIT';
                            bgColor = '#0a0a0f';
                        }
                    }, 200 + Math.random() * 200);
                }
            }, fakeDelay);
        }
    }

    function triggerGreen() {
        phase = 'GREEN';
        bgColor = '#00cc44';
        greenStartTime = performance.now();
        pulseAnim = 1;
        Sound.correct();
        spawnParticles(W / 2, H / 2, '#76ff03', 20);
    }

    function handleTap() {
        if (phase === 'WAIT' || phase === 'FAKEOUT') {
            // Too early!
            phase = 'TOO_EARLY';
            score = Math.max(0, score - 200);
            combo = 0;
            tooEarlyCount++;
            resultText = 'TOO EARLY!';
            resultColor = '#ff1744';
            bgColor = '#440000';
            Sound.wrong();
            spawnParticles(W / 2, H / 3, '#ff1744', 15);
            resultTimer = performance.now();
            setTimeout(() => {
                if (state === PLAYING) startRound();
            }, 1500);
        } else if (phase === 'GREEN') {
            const reactionMs = performance.now() - greenStartTime;
            reactionTimes.push(reactionMs);
            successCount++;

            if (reactionMs < 400) {
                combo++;
                maxCombo = Math.max(maxCombo, combo);
            } else {
                combo = 0;
            }

            const mult = getComboMultiplier();
            const roundScore = Math.max(0, Math.floor((500 - reactionMs) * mult));
            score += roundScore;

            resultText = `${Math.floor(reactionMs)}ms`;
            if (reactionMs < 200) {
                resultColor = '#ffea00';
                resultText += ' AMAZING!';
                Sound.levelUp();
            } else if (reactionMs < 300) {
                resultColor = '#76ff03';
                resultText += ' GREAT!';
                Sound.correct();
            } else if (reactionMs < 400) {
                resultColor = '#00e5ff';
                resultText += ' GOOD';
                Sound.click();
            } else {
                resultColor = '#ff9100';
                resultText += ' SLOW';
                Sound.hit();
            }

            if (combo >= 3) {
                spawnParticles(W / 2, H / 2, '#ffea00', combo * 3);
            }

            phase = 'RESULT';
            bgColor = '#001a00';
            resultTimer = performance.now();
            setTimeout(() => {
                if (state === PLAYING) startRound();
            }, 1500);
        }
    }

    function endGame() {
        state = GAMEOVER;
        Sound.death();
        try {
            bestScore = ArcadeSystem.submitScore('reaction-test', score);
        } catch(e) {
            bestScore = score;
        }
    }

    function getAvgTime() {
        if (reactionTimes.length === 0) return 0;
        return reactionTimes.reduce((a, b) => a + b, 0) / reactionTimes.length;
    }

    function getBestTime() {
        if (reactionTimes.length === 0) return 0;
        return Math.min(...reactionTimes);
    }

    function resetGame() {
        score = 0;
        round = 0;
        combo = 0;
        maxCombo = 0;
        phase = 'IDLE';
        reactionTimes = [];
        tooEarlyCount = 0;
        successCount = 0;
        particles = [];
        bgColor = '#0a0a0f';
        resultText = '';
    }

    // ─── Drawing ───
    function drawPlaying() {
        const now = performance.now();

        // Background with pulse
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, W, H);

        // Neon pulse on color change
        if (pulseAnim > 0) {
            pulseAnim -= 0.02;
            ctx.globalAlpha = pulseAnim * 0.3;
            ctx.fillStyle = '#76ff03';
            ctx.fillRect(0, 0, W, H);
            ctx.globalAlpha = 1;
        }

        // HUD
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`ROUND ${round}/${MAX_ROUNDS}`, 10, 30);
        ctx.textAlign = 'right';
        ctx.fillText(`SCORE: ${score}`, W - 10, 30);

        // Combo
        if (combo >= 2) {
            ctx.fillStyle = '#ffea00';
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`COMBO x${combo} (×${getComboMultiplier().toFixed(1)})`, W / 2, 55);
        }

        ctx.textAlign = 'center';

        // Main area
        const centerY = H * 0.45;

        if (phase === 'WAIT') {
            // Pulsing red WAIT
            const pulse = 0.6 + Math.sin(now * 0.005) * 0.4;
            ctx.globalAlpha = pulse;
            ctx.fillStyle = '#ff1744';
            ctx.shadowColor = '#ff1744';
            ctx.shadowBlur = 30;
            ctx.font = 'bold 48px monospace';
            ctx.fillText('WAIT...', W / 2, centerY);
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 1;

            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            ctx.font = '12px monospace';
            ctx.fillText("Don't tap yet!", W / 2, centerY + 50);
        } else if (phase === 'FAKEOUT') {
            // Yellow fake out
            ctx.fillStyle = '#ffea00';
            ctx.shadowColor = '#ffea00';
            ctx.shadowBlur = 40;
            ctx.font = 'bold 48px monospace';
            ctx.fillText('WAIT...', W / 2, centerY);
            ctx.shadowBlur = 0;

            ctx.fillStyle = '#ffea00';
            ctx.font = 'bold 14px monospace';
            ctx.fillText("DON'T TAP!", W / 2, centerY + 50);
        } else if (phase === 'GREEN') {
            // Green TAP NOW
            const pulse = 1 + Math.sin(now * 0.02) * 0.1;
            ctx.save();
            ctx.translate(W / 2, centerY);
            ctx.scale(pulse, pulse);
            ctx.fillStyle = '#76ff03';
            ctx.shadowColor = '#76ff03';
            ctx.shadowBlur = 50;
            ctx.font = 'bold 52px monospace';
            ctx.fillText('TAP NOW!', 0, 0);
            ctx.shadowBlur = 0;
            ctx.restore();

            // Timer counting up
            const elapsed = now - greenStartTime;
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 20px monospace';
            ctx.fillText(`${Math.floor(elapsed)}ms`, W / 2, centerY + 60);
        } else if (phase === 'RESULT' || phase === 'TOO_EARLY') {
            ctx.fillStyle = resultColor;
            ctx.shadowColor = resultColor;
            ctx.shadowBlur = 20;
            ctx.font = 'bold 32px monospace';
            ctx.fillText(resultText, W / 2, centerY);
            ctx.shadowBlur = 0;

            if (phase === 'RESULT') {
                const mult = getComboMultiplier();
                if (mult > 1) {
                    ctx.fillStyle = '#ffea00';
                    ctx.font = 'bold 16px monospace';
                    ctx.fillText(`×${mult.toFixed(1)} COMBO BONUS`, W / 2, centerY + 40);
                }
            }
            if (phase === 'TOO_EARLY') {
                ctx.fillStyle = '#ff1744';
                ctx.font = '14px monospace';
                ctx.fillText('-200 pts | Combo Reset', W / 2, centerY + 40);
            }
        }

        // Progress bar at bottom
        const barY = H - 60;
        const barW = W - 40;
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(20, barY, barW, 8);
        ctx.fillStyle = '#00e5ff';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 6;
        ctx.fillRect(20, barY, barW * (round / MAX_ROUNDS), 8);
        ctx.shadowBlur = 0;

        // Round indicators
        ctx.font = '8px monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillText(`${round}/${MAX_ROUNDS} rounds`, W / 2, barY + 22);

        drawParticles();
        updateParticles();
    }

    function drawGameOverScreen() {
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, W, H);

        const avg = getAvgTime();
        const best = getBestTime();
        const accuracy = MAX_ROUNDS > 0 ? Math.floor((successCount / MAX_ROUNDS) * 100) : 0;
        const gradeInfo = GameUI.getGrade(score, GRADES);

        GameUI.drawGameOver(ctx, W, H, {
            score,
            color: '#ffea00',
            grade: gradeInfo.grade,
            gradeColor: gradeInfo.color,
            stats: [
                `AVG REACTION: ${Math.floor(avg)}ms`,
                `BEST TIME: ${Math.floor(best)}ms`,
                `ACCURACY: ${accuracy}%`,
                `COMBO MAX: ${maxCombo}`,
                `BEST: ${bestScore}`,
            ]
        });
    }

    // ─── Update loop ───
    function update() {
        const now = performance.now();

        if (phase === 'WAIT' && now >= phaseTimer) {
            triggerGreen();
        }
    }

    // ─── Main loop ───
    function gameLoop() {
        GameUI.tick();

        if (state === GUIDE) {
            ctx.fillStyle = '#0a0a0f';
            ctx.fillRect(0, 0, W, H);
            GameGuide.drawGuide(ctx, canvas, 'reaction-test');
            requestAnimationFrame(gameLoop);
            return;
        }

        if (state === MENU) {
            ctx.fillStyle = '#0a0a0f';
            ctx.fillRect(0, 0, W, H);
            GameUI.drawMenu(ctx, W, H, {
                title: 'REACTION TEST',
                subtitle: 'Test your reflexes! 20 rounds of speed',
                color: '#ffea00',
                icon: '⚡',
                controlLines: [
                    'Tap when GREEN appears',
                    'Don\'t tap on RED or YELLOW',
                    'Faster reaction = more points',
                ]
            });
            requestAnimationFrame(gameLoop);
            return;
        }

        if (state === PLAYING) {
            update();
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
        GameUI.addRipple(x, y, '#ffea00');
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

        if (state === PLAYING) {
            handleTap();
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
        handleInput((t.clientX - rect.left) * scaleX, (t.clientY - rect.top) * scaleY);
    }, { passive: false });

    document.addEventListener('keydown', (e) => {
        if (state === GAMEOVER) {
            if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); state = PLAYING; resetGame(); Sound.gameStart(); startRound(); return; }
            if (e.code === 'Escape') { e.preventDefault(); window.location.href = '../../index.html'; return; }
            return;
        }
        if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            handleInput(W / 2, H / 2);
        }
    });

    gameLoop();
})();

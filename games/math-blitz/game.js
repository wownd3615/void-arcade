// ═══════════════════════════════════════════════════════════════
// MATH BLITZ - Speed Math Arcade
// Solve math problems fast! Score = points × combo × speed
// ═══════════════════════════════════════════════════════════════

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;

const STATE = { MENU: 0, PLAYING: 1, GAMEOVER: 2, GUIDE: 3 };
let gameState = STATE.GUIDE;

// ─── Game State ───
let score = 0;
let hp = 100;
let level = 1;
let correctCount = 0;
let totalCorrect = 0;
let combo = 0;
let maxCombo = 0;
let frameCount = 0;
let screenShake = 0;

// ─── Problem State ───
let problem = null;       // { text, answer, answers, timeLeft, totalTime }
let selectedAnswer = -1;  // which button was pressed
let flashTimer = 0;       // flash effect timer
let flashCorrect = false; // was the answer correct?
let particles = [];

// ─── Button Layout ───
const BTN_COLS = 2;
const BTN_ROWS = 2;
const BTN_MARGIN = 12;
const BTN_AREA_Y = 400;
const BTN_AREA_X = 30;
const BTN_W = (canvas.width - BTN_AREA_X * 2 - BTN_MARGIN) / BTN_COLS;
const BTN_H = 65;

function getBtnRect(index) {
    const col = index % BTN_COLS;
    const row = Math.floor(index / BTN_COLS);
    return {
        x: BTN_AREA_X + col * (BTN_W + BTN_MARGIN),
        y: BTN_AREA_Y + row * (BTN_H + BTN_MARGIN),
        w: BTN_W,
        h: BTN_H
    };
}

// ─── Input ───
window.addEventListener('keydown', e => {
    e.preventDefault();
    if (gameState === STATE.GUIDE) {
        if (e.code === 'Enter' || e.code === 'Space') gameState = STATE.MENU;
        return;
    }
    if (gameState === STATE.MENU) {
        if (e.code === 'Enter' || e.code === 'Space') startGame();
        return;
    }
    if (gameState === STATE.GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
        if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (gameState === STATE.PLAYING && flashTimer <= 0) {
        if (e.code === 'Digit1' || e.code === 'Numpad1') submitAnswer(0);
        else if (e.code === 'Digit2' || e.code === 'Numpad2') submitAnswer(1);
        else if (e.code === 'Digit3' || e.code === 'Numpad3') submitAnswer(2);
        else if (e.code === 'Digit4' || e.code === 'Numpad4') submitAnswer(3);
    }
});

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    if (gameState === STATE.MENU) { startGame(); return; }
    if (gameState === STATE.GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const t = e.touches[0];
        const cx = (t.clientX - rect.left) * (canvas.width / rect.width);
        const cy = (t.clientY - rect.top) * (canvas.height / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (gameState === STATE.PLAYING && flashTimer <= 0) {
        const rect = canvas.getBoundingClientRect();
        const t = e.touches[0];
        const tx = (t.clientX - rect.left) * (canvas.width / rect.width);
        const ty = (t.clientY - rect.top) * (canvas.height / rect.height);
        for (let i = 0; i < 4; i++) {
            const b = getBtnRect(i);
            if (tx >= b.x && tx <= b.x + b.w && ty >= b.y && ty <= b.y + b.h) {
                submitAnswer(i);
                break;
            }
        }
    }
}, { passive: false });

canvas.addEventListener('mousedown', e => {
    if (gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    if (gameState === STATE.MENU) { startGame(); return; }
    if (gameState === STATE.GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
        const cy = (e.clientY - rect.top) * (canvas.height / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (gameState === STATE.PLAYING && flashTimer <= 0) {
        const rect = canvas.getBoundingClientRect();
        const tx = (e.clientX - rect.left) * (canvas.width / rect.width);
        const ty = (e.clientY - rect.top) * (canvas.height / rect.height);
        for (let i = 0; i < 4; i++) {
            const b = getBtnRect(i);
            if (tx >= b.x && tx <= b.x + b.w && ty >= b.y && ty <= b.y + b.h) {
                submitAnswer(i);
                break;
            }
        }
    }
});

// ─── Problem Generation ───
function getTimeForLevel() {
    if (totalCorrect < 3) return 12;
    if (totalCorrect < 8) return 10;
    if (totalCorrect < 15) return 8;
    if (totalCorrect < 20) return 7;
    if (totalCorrect < 25) return 6;
    return 5;
}

function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateProblem() {
    let text, answer;

    if (totalCorrect < 3) {
        // Q 1-3: addition 1-10
        const a = randInt(1, 10), b = randInt(1, 10);
        text = `${a} + ${b}`;
        answer = a + b;
    } else if (totalCorrect < 8) {
        // Q 4-8: addition 1-20
        const a = randInt(1, 20), b = randInt(1, 20);
        text = `${a} + ${b}`;
        answer = a + b;
    } else if (totalCorrect < 15) {
        // Q 9-15: subtraction 1-30
        const a = randInt(1, 30), b = randInt(1, a);
        text = `${a} - ${b}`;
        answer = a - b;
    } else if (totalCorrect < 20) {
        // Q 16-20: multiplication 1-12
        const a = randInt(1, 12), b = randInt(1, 12);
        text = `${a} × ${b}`;
        answer = a * b;
    } else if (totalCorrect < 25) {
        // Q 21-25: division (clean results)
        const b = randInt(1, 12);
        const answer_ = randInt(1, 12);
        const a = b * answer_;
        text = `${a} ÷ ${b}`;
        answer = answer_;
    } else {
        // Q 26+: mixed two-operation
        const ops = ['+', '-', '×'];
        const op1 = ops[randInt(0, 2)];
        const op2 = ops[randInt(0, 2)];
        let a, b, c, result;
        a = randInt(1, 15);
        b = randInt(1, 10);
        c = randInt(1, 10);
        let mid = applyOp(a, op1, b);
        result = applyOp(mid, op2, c);
        if (result < 0 || mid < 0) {
            a = randInt(10, 20);
            b = randInt(1, 5);
            c = randInt(1, 5);
            mid = applyOp(a, op1, b);
            result = applyOp(mid, op2, c);
        }
        if (result < 0) result = Math.abs(result);
        text = `${a} ${op1} ${b} ${op2} ${c}`;
        answer = result;
    }

    // Generate wrong answers
    const answers = generateAnswers(answer);
    const totalTime = getTimeForLevel();

    problem = {
        text,
        answer,
        answers,
        timeLeft: totalTime * 60, // in frames
        totalTime: totalTime * 60
    };
}

function applyOp(a, op, b) {
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '×') return a * b;
    return a; // fallback
}

function generateAnswers(correct) {
    const answers = [correct];
    const used = new Set([correct]);
    let attempts = 0;

    while (answers.length < 4 && attempts < 100) {
        attempts++;
        const offset = randInt(1, 5) * (Math.random() < 0.5 ? 1 : -1);
        const wrong = correct + offset;
        if (wrong >= 0 && !used.has(wrong)) {
            answers.push(wrong);
            used.add(wrong);
        }
    }

    // Fill remaining with wider range if needed
    let range = 6;
    while (answers.length < 4) {
        const wrong = correct + randInt(-range, range);
        if (wrong >= 0 && !used.has(wrong)) {
            answers.push(wrong);
            used.add(wrong);
        }
        range++;
    }

    // Shuffle
    for (let i = answers.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [answers[i], answers[j]] = [answers[j], answers[i]];
    }

    return answers;
}

// ─── Answer Submission ───
function submitAnswer(index) {
    if (!problem || flashTimer > 0) return;

    selectedAnswer = index;
    const chosen = problem.answers[index];

    if (chosen === problem.answer) {
        // Correct
        Sound.correct();
        flashCorrect = true;
        combo++;
        totalCorrect++;
        correctCount++;
        if (combo > maxCombo) maxCombo = combo;

        // Score calculation
        const comboMult = 1 + Math.floor(combo / 5) * 0.5;
        const speedMult = Math.min(2.0, problem.timeLeft / problem.totalTime + 1.0);
        const points = Math.floor(100 * level * comboMult * speedMult);
        score += points;

        // Particles
        const b = getBtnRect(index);
        spawnParticles(b.x + b.w / 2, b.y + b.h / 2, '#76ff03', 15, 4);

        // Level based on totalCorrect thresholds
        if (totalCorrect < 3) level = 1;
        else if (totalCorrect < 8) level = 2;
        else if (totalCorrect < 15) level = 3;
        else if (totalCorrect < 20) level = 4;
        else if (totalCorrect < 25) level = 5;
        else level = 6;
    } else {
        // Wrong
        Sound.wrong();
        flashCorrect = false;
        combo = 0;
        const hpLoss = totalCorrect < 3 ? 8 : totalCorrect < 8 ? 10 : totalCorrect >= 25 ? 15 : 10;
        hp -= hpLoss;

        screenShake = 8;
        const b = getBtnRect(index);
        spawnParticles(b.x + b.w / 2, b.y + b.h / 2, '#ff1744', 10, 3);

        if (hp <= 0) {
            hp = 0;
            gameOver();
            return;
        }
    }

    flashTimer = 30; // half second flash
}

// ─── Timeout ───
function handleTimeout() {
    Sound.wrong();
    combo = 0;
    hp -= 10;
    flashCorrect = false;
    selectedAnswer = -1;
    screenShake = 5;

    if (hp <= 0) {
        hp = 0;
        gameOver();
        return;
    }

    flashTimer = 25;
}

// ─── Particles ───
function spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = Math.random() * speed + 1;
        particles.push({
            x, y,
            vx: Math.cos(a) * s,
            vy: Math.sin(a) * s,
            life: 20 + Math.random() * 10,
            maxLife: 30,
            color,
            size: Math.random() * 4 + 1
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.95;
        p.vy *= 0.95;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
}

// ─── Game Flow ───
function startGame() {
    score = 0;
    hp = 100;
    level = 1;
    correctCount = 0;
    totalCorrect = 0;
    combo = 0;
    maxCombo = 0;
    frameCount = 0;
    screenShake = 0;
    flashTimer = 0;
    selectedAnswer = -1;
    particles = [];

    generateProblem();
    gameState = STATE.PLAYING;
    Sound.gameStart();
}

function gameOver() {
    gameState = STATE.GAMEOVER;
    Sound.death();
    ArcadeSystem.submitScore('math-blitz', score);
}

// ─── Drawing ───
function drawTimerBar() {
    if (!problem) return;
    const ratio = Math.max(0, problem.timeLeft / problem.totalTime);
    const barW = canvas.width - 40;
    const barH = 10;
    const barX = 20;
    const barY = 15;

    // Background
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(barX, barY, barW, barH);

    // Fill
    let color;
    if (ratio > 0.5) color = '#76ff03';
    else if (ratio > 0.25) color = '#ffea00';
    else color = '#ff1744';

    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.fillRect(barX, barY, barW * ratio, barH);
    ctx.shadowBlur = 0;

    // Time text
    const secs = (problem.timeLeft / 60).toFixed(1);
    ctx.fillStyle = '#fff';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${secs}s`, canvas.width / 2, barY + barH + 14);
}

function drawHP() {
    const barW = 120;
    const barH = 8;
    const barX = 15;
    const barY = 40;

    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(barX, barY, barW, barH);

    const ratio = hp / 100;
    let color = ratio > 0.5 ? '#76ff03' : ratio > 0.25 ? '#ffea00' : '#ff1744';
    ctx.fillStyle = color;
    ctx.fillRect(barX, barY, barW * ratio, barH);

    ctx.fillStyle = '#aaa';
    ctx.font = '8px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`HP ${hp}`, barX, barY + barH + 12);
}

function drawScoreUI() {
    // Score
    ctx.fillStyle = '#00e5ff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${score} PTS`, canvas.width - 15, 48);

    // Level
    ctx.fillStyle = '#d500f9';
    ctx.font = '10px monospace';
    ctx.fillText(`LV${level}`, canvas.width - 15, 62);

    // Combo
    if (combo > 0) {
        const comboMult = 1 + Math.floor(combo / 5) * 0.5;
        ctx.fillStyle = '#ffea00';
        ctx.shadowColor = '#ffea00';
        ctx.shadowBlur = combo > 5 ? 10 : 5;
        ctx.font = `bold ${Math.min(18, 12 + combo)}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(`${combo} COMBO`, canvas.width / 2, 82);
        if (comboMult > 1) {
            ctx.font = '10px monospace';
            ctx.fillText(`x${comboMult.toFixed(1)}`, canvas.width / 2, 96);
        }
        ctx.shadowBlur = 0;
    }
}

function drawProblem() {
    if (!problem) return;

    // Problem text
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 10;
    ctx.font = 'bold 36px monospace';
    ctx.fillText(problem.text, canvas.width / 2, 220);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#666';
    ctx.font = '12px monospace';
    ctx.fillText('= ?', canvas.width / 2, 260);
}

function drawButtons() {
    if (!problem) return;

    for (let i = 0; i < 4; i++) {
        const b = getBtnRect(i);
        const val = problem.answers[i];

        // Button background
        let bgColor = 'rgba(255,255,255,0.08)';
        let borderColor = 'rgba(255,255,255,0.2)';
        let textColor = '#fff';

        if (flashTimer > 0 && selectedAnswer === i) {
            if (flashCorrect) {
                bgColor = 'rgba(118,255,3,0.3)';
                borderColor = '#76ff03';
                textColor = '#76ff03';
            } else {
                bgColor = 'rgba(255,23,68,0.3)';
                borderColor = '#ff1744';
                textColor = '#ff1744';
            }
        }

        // Show correct answer on flash (wrong or timeout)
        if (flashTimer > 0 && !flashCorrect && val === problem.answer) {
            bgColor = 'rgba(118,255,3,0.15)';
            borderColor = '#76ff03';
            textColor = '#76ff03';
        }

        // Draw button
        ctx.fillStyle = bgColor;
        ctx.fillRect(b.x, b.y, b.w, b.h);

        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x, b.y, b.w, b.h);

        // Number key label
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.font = '9px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`[${i + 1}]`, b.x + 8, b.y + 16);

        // Answer text
        ctx.fillStyle = textColor;
        ctx.font = 'bold 22px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${val}`, b.x + b.w / 2, b.y + b.h / 2 + 8);
    }
}

// ─── Menu ───
function drawMenu() {
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    GameUI.drawMenu(ctx, canvas.width, canvas.height, {
        title: 'MATH BLITZ',
        subtitle: 'SPEED MATH',
        color: '#00e5ff',
        icon: '🔢',
        controlLines: ['1/2/3/4 = Select Answer', 'Faster = More Points!', 'Wrong = HP Loss']
    });
}

// ─── Game Over ───
function drawGameOver() {
    const thresholds = GameUI.STANDARD_GRADES(15000, 10000, 7000, 4000, 2000);
    const g = GameUI.getGrade(score, thresholds);
    const accuracy = totalCorrect > 0 ? Math.round(totalCorrect / (totalCorrect + (100 - hp) / 10) * 100) : 0;
    GameUI.drawGameOver(ctx, canvas.width, canvas.height, {
        score: score,
        color: '#00e5ff',
        grade: g.grade,
        gradeColor: g.color,
        stats: [
            `LEVEL: ${level}`,
            `ACCURACY: ${accuracy}%`,
            `MAX COMBO: ${maxCombo}`
        ]
    });
}

// ─── Background ───
function drawBackground() {
    ctx.strokeStyle = 'rgba(255,255,255,0.02)';
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let y = 0; y < canvas.height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }
    for (let x = 0; x < canvas.width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }
}

// ─── Main Loop ───
function gameLoop() {
    GameUI.tick();
    frameCount++;

    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    if (screenShake > 0) {
        ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
        screenShake *= 0.85;
        if (screenShake < 0.5) screenShake = 0;
    }

    switch (gameState) {
        case STATE.GUIDE:
            GameGuide.drawGuide(ctx, canvas, 'math-blitz');
            break;

        case STATE.MENU:
            drawMenu();
            break;

        case STATE.PLAYING:
            // Update timer
            if (problem && flashTimer <= 0) {
                problem.timeLeft--;
                if (problem.timeLeft <= 0) {
                    handleTimeout();
                }
            }

            // Flash timer (after answer or timeout)
            if (flashTimer > 0) {
                flashTimer--;
                if (flashTimer <= 0) {
                    generateProblem();
                    selectedAnswer = -1;
                }
            }

            updateParticles();
            drawBackground();
            drawTimerBar();
            drawHP();
            drawScoreUI();
            drawProblem();
            drawButtons();
            drawParticles();
            break;

        case STATE.GAMEOVER:
            updateParticles();
            drawParticles();
            drawGameOver();
            break;
    }

    ctx.restore();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

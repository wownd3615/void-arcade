// ═══════════════════════════════════════════════════════════════
// WORD SCRAMBLE - Unscramble the Letters
// Tap letters in order to form the word!
// ═══════════════════════════════════════════════════════════════

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;

const STATE = { GUIDE: -1, MENU: 0, PLAYING: 1, GAMEOVER: 2 };
let gameState = STATE.GUIDE;

// ─── Word Bank ───
const WORDS = {
    3: ['cat','dog','run','sun','fly','hat','box','cup','pen','net',
        'map','bed','jar','fox','owl','key','gem','ice','top','red'],
    4: ['game','play','star','moon','fire','wave','dart','lamp','ring','fish',
        'gold','hero','jump','kick','maze','neon','rain','ship','tank','zoom',
        'bird','code','disk','edge','frog'],
    5: ['score','world','laser','pixel','sword','arrow','blaze','charm','dream',
        'eagle','flame','ghost','heart','ivory','jewel','knack','light','magic',
        'noble','ocean','power','queen','rider','storm','tower'],
    6: ['arcade','player','shield','attack','battle','canyon','danger','effect',
        'flight','galaxy','hunter','impact','knight','legend','mystic','nimble',
        'oracle','pirate','rocket','shadow'],
    7: ['warrior','crystal','thunder','destiny','volcano','mystery','phoenix',
        'captain','dragon','crimson','emerald','fortune','horizon','javelin',
        'nuclear']
};

const WORD_LENGTHS = [3, 4, 5, 6, 7];

// ─── Game State ───
let score, currentWord, scrambled, selected, timer, maxTimer;
let wordIndex, difficulty, combo, wordsCompleted;
let particles, frameCount, hintUsed, gameActive;
let letterTiles, correctSoFar;
let usedWords;
let flashTimer, flashColor;

// ─── Input ───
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
    if (gameState === STATE.PLAYING && gameActive) {
        if (e.code === 'Backspace') {
            undoLetter();
        } else if (e.code === 'KeyH') {
            useHint();
        } else {
            const letter = e.key.toLowerCase();
            if (letter.length === 1 && letter >= 'a' && letter <= 'z') {
                typeLetter(letter);
            }
        }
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
    if (gameState === STATE.PLAYING && gameActive) {
        const rect = canvas.getBoundingClientRect();
        const tx = (e.touches[0].clientX - rect.left) * (canvas.width / rect.width);
        const ty = (e.touches[0].clientY - rect.top) * (canvas.height / rect.height);
        handleTap(tx, ty);
    }
}, { passive: false });

canvas.addEventListener('click', e => {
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
    if (gameState === STATE.PLAYING && gameActive) {
        const rect = canvas.getBoundingClientRect();
        const tx = (e.clientX - rect.left) * (canvas.width / rect.width);
        const ty = (e.clientY - rect.top) * (canvas.height / rect.height);
        handleTap(tx, ty);
    }
});

function handleTap(tx, ty) {
    // Check hint button
    if (tx > canvas.width - 70 && tx < canvas.width - 10 && ty > 85 && ty < 110) {
        useHint();
        return;
    }
    // Check undo button
    if (tx > 10 && tx < 70 && ty > 85 && ty < 110) {
        undoLetter();
        return;
    }
    // Check letter tiles
    for (let i = 0; i < letterTiles.length; i++) {
        const tile = letterTiles[i];
        if (!tile.used && tx > tile.x && tx < tile.x + tile.w && ty > tile.y && ty < tile.y + tile.h) {
            selectTile(i);
            return;
        }
    }
}

// ─── Word Logic ───
function getWordLength() {
    // Progressive difficulty
    if (wordsCompleted < 3) return 3;
    if (wordsCompleted < 6) return 4;
    if (wordsCompleted < 10) return 5;
    if (wordsCompleted < 15) return 6;
    if (wordsCompleted < 20) return 7;
    // After 20, random from harder pool
    return WORD_LENGTHS[Math.min(Math.floor(Math.random() * 3) + 2, 4)];
}

function pickWord() {
    const len = getWordLength();
    const pool = WORDS[len].filter(w => !usedWords.has(w));
    if (pool.length === 0) {
        // Reset used for this length
        WORDS[len].forEach(w => usedWords.delete(w));
        return WORDS[len][Math.floor(Math.random() * WORDS[len].length)];
    }
    const word = pool[Math.floor(Math.random() * pool.length)];
    usedWords.add(word);
    return word;
}

function scrambleWord(word) {
    let arr = word.split('');
    // Fisher-Yates, ensure different from original
    let attempts = 0;
    do {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        attempts++;
    } while (arr.join('') === word && attempts < 20);
    return arr;
}

function setupWord() {
    currentWord = pickWord();
    scrambled = scrambleWord(currentWord);
    selected = [];
    correctSoFar = '';
    hintUsed = false;
    gameActive = true;
    maxTimer = (15 + (currentWord.length - 3) * 3) * 60; // frames
    timer = maxTimer;

    // Create letter tiles
    const tileW = 50;
    const tileH = 55;
    const gap = 8;
    const totalW = scrambled.length * (tileW + gap) - gap;
    const startX = (canvas.width - totalW) / 2;
    const tileY = 320;

    letterTiles = scrambled.map((letter, i) => ({
        letter: letter,
        x: startX + i * (tileW + gap),
        y: tileY,
        w: tileW,
        h: tileH,
        used: false,
        correct: false,
        bobOffset: Math.random() * Math.PI * 2
    }));
}

function selectTile(index) {
    const tile = letterTiles[index];
    if (tile.used) return;

    tile.used = true;
    selected.push(index);
    correctSoFar += tile.letter;

    // Check if matches so far
    const target = currentWord.substring(0, correctSoFar.length);
    if (correctSoFar === currentWord) {
        // Word complete!
        wordComplete();
    } else if (target !== correctSoFar) {
        // Wrong - flash and reset after brief delay
        flashTimer = 15;
        flashColor = '#ff1744';
        Sound.death();
        setTimeout(() => {
            resetSelection();
        }, 200);
    } else {
        // Correct so far
        tile.correct = true;
        Sound.step();
    }
}

function typeLetter(letter) {
    // Find first unused tile with matching letter
    for (let i = 0; i < letterTiles.length; i++) {
        if (!letterTiles[i].used && letterTiles[i].letter === letter) {
            selectTile(i);
            return;
        }
    }
}

function undoLetter() {
    if (selected.length === 0) return;
    const idx = selected.pop();
    letterTiles[idx].used = false;
    letterTiles[idx].correct = false;
    correctSoFar = correctSoFar.substring(0, correctSoFar.length - 1);
}

function resetSelection() {
    for (const idx of selected) {
        letterTiles[idx].used = false;
        letterTiles[idx].correct = false;
    }
    selected = [];
    correctSoFar = '';
}

function useHint() {
    if (hintUsed) return;
    hintUsed = true;
    score = Math.max(0, score - 50);

    // Reveal first letter - find and select it
    resetSelection();
    const firstLetter = currentWord[0];
    for (let i = 0; i < letterTiles.length; i++) {
        if (!letterTiles[i].used && letterTiles[i].letter === firstLetter) {
            letterTiles[i].used = true;
            letterTiles[i].correct = true;
            selected.push(i);
            correctSoFar = firstLetter;
            break;
        }
    }
    Sound.step();
}

function wordComplete() {
    gameActive = false;
    combo++;
    wordsCompleted++;

    const timeRemaining = timer / maxTimer;
    const speedBonus = Math.floor(timeRemaining * 2 * 100) / 100;
    const wordScore = currentWord.length * 100 * (1 + speedBonus) + combo * 25;
    score += Math.floor(wordScore);

    flashTimer = 20;
    flashColor = '#76ff03';
    Sound.stepBonus();

    // Particles
    for (const tile of letterTiles) {
        spawnParticles(tile.x + tile.w / 2, tile.y + tile.h / 2, '#76ff03', 5, 3);
    }

    // Next word after delay
    setTimeout(() => {
        setupWord();
    }, 800);
}

function timeUp() {
    gameActive = false;
    combo = 0;
    flashTimer = 20;
    flashColor = '#ff1744';
    Sound.death();

    // Deduct points based on word length
    const penalty = currentWord.length * 50;
    score = Math.max(0, score - penalty);

    // Show penalty with particles
    spawnParticles(canvas.width / 2, 480, '#ff1744', 8, 4);

    // Show correct word briefly, then move on or game over
    setTimeout(() => {
        if (wordsCompleted === 0 && score === 0) {
            gameOver();
        } else {
            // Continue with penalty
            setupWord();
        }
    }, 1200);
}

// ─── Particles ───
function spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = Math.random() * speed + 1;
        particles.push({
            x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            life: 20, maxLife: 20, color, size: Math.random() * 3 + 2
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy;
        p.vy += 0.08;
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
function drawGame() {
    // Timer bar
    const timerPct = timer / maxTimer;
    const barW = canvas.width - 40;
    const barY = 130;
    ctx.fillStyle = '#1a1a25';
    ctx.fillRect(20, barY, barW, 8);
    const barColor = timerPct > 0.5 ? '#76ff03' : timerPct > 0.2 ? '#ffea00' : '#ff1744';
    ctx.fillStyle = barColor;
    ctx.shadowColor = barColor;
    ctx.shadowBlur = 6;
    ctx.fillRect(20, barY, barW * timerPct, 8);
    ctx.shadowBlur = 0;

    // Timer text
    const secs = Math.ceil(timer / 60);
    ctx.fillStyle = barColor;
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(secs + 's', canvas.width / 2, barY - 6);

    // Score
    ctx.fillStyle = '#888';
    ctx.font = '9px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('SCORE', 20, 40);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(score.toString(), 20, 65);

    // Combo
    if (combo > 1) {
        ctx.fillStyle = '#ffea00';
        ctx.shadowColor = '#ffea00';
        ctx.shadowBlur = 6;
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(combo + 'x COMBO', canvas.width / 2, 80);
        ctx.shadowBlur = 0;
    }

    // Word progress area
    const progressY = 200;
    const slotW = 40;
    const slotGap = 6;
    const totalSlotW = currentWord.length * (slotW + slotGap) - slotGap;
    const slotStartX = (canvas.width - totalSlotW) / 2;

    for (let i = 0; i < currentWord.length; i++) {
        const sx = slotStartX + i * (slotW + slotGap);
        const filled = i < correctSoFar.length;

        // Slot background
        ctx.fillStyle = filled ? '#76ff0322' : '#1a1a25';
        ctx.strokeStyle = filled ? '#76ff03' : '#333';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(sx, progressY, slotW, 50, 4);
        ctx.fill();
        ctx.stroke();

        if (filled) {
            ctx.fillStyle = '#76ff03';
            ctx.shadowColor = '#76ff03';
            ctx.shadowBlur = 8;
            ctx.font = 'bold 24px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(correctSoFar[i].toUpperCase(), sx + slotW / 2, progressY + 33);
            ctx.shadowBlur = 0;
        } else if (i === 0 && hintUsed) {
            // Already handled by filled
        }
    }

    // Scrambled letters label
    ctx.fillStyle = '#555';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('TAP LETTERS IN ORDER', canvas.width / 2, 305);

    // Letter tiles
    for (let i = 0; i < letterTiles.length; i++) {
        const tile = letterTiles[i];
        const bob = Math.sin(frameCount * 0.05 + tile.bobOffset) * 2;

        if (tile.used) {
            // Ghost tile
            ctx.globalAlpha = 0.2;
            ctx.fillStyle = '#222';
            ctx.beginPath();
            ctx.roundRect(tile.x, tile.y + bob, tile.w, tile.h, 6);
            ctx.fill();
            ctx.globalAlpha = 1;
            continue;
        }

        // Tile background
        ctx.fillStyle = '#1a1a30';
        ctx.beginPath();
        ctx.roundRect(tile.x, tile.y + bob, tile.w, tile.h, 6);
        ctx.fill();

        // Tile border
        const tColor = '#00e5ff';
        ctx.strokeStyle = tColor;
        ctx.shadowColor = tColor;
        ctx.shadowBlur = 6;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(tile.x, tile.y + bob, tile.w, tile.h, 6);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Letter
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 26px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tile.letter.toUpperCase(), tile.x + tile.w / 2, tile.y + tile.h / 2 + bob);
        ctx.textBaseline = 'alphabetic';
    }

    // Hint button
    ctx.fillStyle = hintUsed ? '#333' : '#ffea0033';
    ctx.strokeStyle = hintUsed ? '#444' : '#ffea00';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(canvas.width - 70, 85, 60, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hintUsed ? '#555' : '#ffea00';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('HINT -50', canvas.width - 40, 100);

    // Undo button
    ctx.fillStyle = '#ff174433';
    ctx.strokeStyle = '#ff1744';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(10, 85, 60, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff1744';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('UNDO', 40, 100);

    // Word length indicator
    ctx.fillStyle = '#444';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(currentWord.length + ' LETTERS', canvas.width / 2, 175);

    // Words completed
    ctx.fillStyle = '#555';
    ctx.font = '9px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('WORDS: ' + wordsCompleted, canvas.width - 20, 40);

    // Flash effect
    if (flashTimer > 0) {
        ctx.globalAlpha = flashTimer / 20 * 0.15;
        ctx.fillStyle = flashColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
        flashTimer--;
    }

    // Show correct word when time up and not active
    if (!gameActive && timer <= 0) {
        ctx.fillStyle = '#ff1744';
        ctx.shadowColor = '#ff1744';
        ctx.shadowBlur = 10;
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(currentWord.toUpperCase(), canvas.width / 2, 480);
        ctx.fillStyle = '#888';
        ctx.shadowBlur = 0;
        ctx.font = '12px monospace';
        ctx.fillText('THE WORD WAS...', canvas.width / 2, 455);
        // Show penalty
        ctx.fillStyle = '#ff1744';
        ctx.font = 'bold 14px monospace';
        ctx.fillText(`-${currentWord.length * 50} POINTS`, canvas.width / 2, 510);
    }
}

function drawMenu() {
    GameUI.drawMenu(ctx, canvas.width, canvas.height, {
        title: 'WORD SCRAMBLE',
        subtitle: 'UNSCRAMBLE IT',
        color: '#00e5ff',
        icon: 'W',
        controlLines: ['Tap letters in order', 'Type on keyboard', 'Unscramble the word!']
    });
}

function drawGameOverScreen() {
    const thresholds = GameUI.STANDARD_GRADES(8000, 5000, 3000, 1800, 700);
    const { grade, color: gc } = GameUI.getGrade(score, thresholds);
    GameUI.drawGameOver(ctx, canvas.width, canvas.height, {
        score: score,
        stats: ['WORDS: ' + wordsCompleted, 'BEST COMBO: ' + combo + 'x'],
        grade: grade,
        gradeColor: gc,
        color: '#00e5ff'
    });
}

// ─── Game Flow ───
function startGame() {
    score = 0;
    combo = 0;
    wordsCompleted = 0;
    consecutiveTimeouts = 0;
    particles = [];
    frameCount = 0;
    flashTimer = 0;
    usedWords = new Set();
    setupWord();
    gameState = STATE.PLAYING;
    Sound.gameStart();
}

function gameOver() {
    gameState = STATE.GAMEOVER;
    Sound.death();
    ArcadeSystem.submitScore('word-scramble', score);
}

// ─── Main Loop ───
let consecutiveTimeouts = 0;

function gameLoop() {
    GameUI.tick();
    frameCount++;

    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    switch (gameState) {
        case STATE.GUIDE:
            GameGuide.drawGuide(ctx, canvas, 'word-scramble');
            break;
        case STATE.MENU:
            drawMenu();
            break;
        case STATE.PLAYING:
            if (gameActive) {
                timer--;
                if (timer <= 0) {
                    timer = 0;
                    consecutiveTimeouts++;
                    if (consecutiveTimeouts >= 3) {
                        gameOver();
                    } else {
                        timeUp();
                    }
                }
            }
            updateParticles();
            drawGame();
            drawParticles();
            break;
        case STATE.GAMEOVER:
            updateParticles();
            drawGame();
            drawParticles();
            drawGameOverScreen();
            break;
    }

    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

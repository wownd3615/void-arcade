// SNAKE NEON - Classic Snake with neon glow
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;

const CELL = 20;
const COLS = Math.floor(canvas.width / CELL);   // 20
const ROWS = Math.floor(canvas.height / CELL);  // 32 (640px used, 10px bottom margin)
const GRID_H = ROWS * CELL;

// States
const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Snake
let snake = [];
let dir = { x: 1, y: 0 };
let nextDir = { x: 1, y: 0 };
let score = 0;
let moveTimer = 0;
let moveInterval = 150;
let lastTime = 0;

// Food
let food = null;
let foodTimer = 0; // for golden food blinking
const FOOD_NORMAL = 0, FOOD_GOLDEN = 1, FOOD_SHRINK = 2, FOOD_BOMB = 3;

// Particles
let particles = [];

// Trail effect history
let trailHistory = [];

// Input
let keys = {};
let swipeStart = null;

document.addEventListener('keydown', e => {
    keys[e.key] = true;
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); }
    if (state === GAMEOVER) {
        e.preventDefault();
        if (e.key === 'Enter' || e.key === ' ') { startGame(); return; }
        if (e.key === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }
    if (state === PLAYING) {
        e.preventDefault();
        if ((e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && dir.y !== 1) nextDir = { x: 0, y: -1 };
        if ((e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') && dir.y !== -1) nextDir = { x: 0, y: 1 };
        if ((e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') && dir.x !== 1) nextDir = { x: -1, y: 0 };
        if ((e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') && dir.x !== -1) nextDir = { x: 1, y: 0 };
    }
});
document.addEventListener('keyup', e => { keys[e.key] = false; });

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    swipeStart = { x: t.clientX - rect.left, y: t.clientY - rect.top };
    if (state === GUIDE) { state = MENU; return; }
    else if (state === MENU) startGame();
    else if (state === GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const cx = (e.touches[0].clientX - rect.left) * (canvas.width / rect.width);
        const cy = (e.touches[0].clientY - rect.top) * (canvas.height / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
    }
}, { passive: false });

canvas.addEventListener('touchmove', e => { e.preventDefault(); }, { passive: false });

canvas.addEventListener('touchend', e => {
    e.preventDefault();
    if (state !== PLAYING || !swipeStart) return;
    const t = e.changedTouches[0];
    const rect = canvas.getBoundingClientRect();
    const ex = t.clientX - rect.left;
    const ey = t.clientY - rect.top;
    const dx = ex - swipeStart.x;
    const dy = ey - swipeStart.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    if (Math.max(absDx, absDy) < 15) return; // too small

    if (absDx > absDy) {
        if (dx > 0 && dir.x !== -1) nextDir = { x: 1, y: 0 };
        else if (dx < 0 && dir.x !== 1) nextDir = { x: -1, y: 0 };
    } else {
        if (dy > 0 && dir.y !== -1) nextDir = { x: 0, y: 1 };
        else if (dy < 0 && dir.y !== 1) nextDir = { x: 0, y: -1 };
    }
    swipeStart = null;
}, { passive: false });

function startGame() {
    state = PLAYING;
    Sound.gameStart();
    score = 0;
    totalFoodsEaten = 0;
    dir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };
    moveTimer = 0;
    particles = [];
    trailHistory = [];

    // Start at center, length 3
    const cx = Math.floor(COLS / 2);
    const cy = Math.floor(ROWS / 2);
    snake = [
        { x: cx, y: cy },
        { x: cx - 1, y: cy },
        { x: cx - 2, y: cy }
    ];

    spawnFood();
}

function spawnFood() {
    // Determine type based on snake length for gradual difficulty
    const r = Math.random();
    let type;
    const len = snake.length;
    if (len <= 10) {
        // Length 1-10: only normal food
        type = FOOD_NORMAL;
    } else if (len <= 15) {
        // Length 11-15: introduce golden food
        if (r < 0.20) type = FOOD_GOLDEN;
        else type = FOOD_NORMAL;
    } else if (len <= 20) {
        // Length 16-20: introduce shrink food
        if (r < 0.10) type = FOOD_SHRINK;
        else if (r < 0.25) type = FOOD_GOLDEN;
        else type = FOOD_NORMAL;
    } else {
        // Length 21+: bomb food appears
        if (r < 0.06) type = FOOD_BOMB;
        else if (r < 0.15) type = FOOD_SHRINK;
        else if (r < 0.30) type = FOOD_GOLDEN;
        else type = FOOD_NORMAL;
    }

    // Find empty cell
    let fx, fy, attempts = 0;
    do {
        fx = Math.floor(Math.random() * COLS);
        fy = Math.floor(Math.random() * ROWS);
        attempts++;
    } while (snake.some(s => s.x === fx && s.y === fy) && attempts < 200);

    food = { x: fx, y: fy, type, timer: type === FOOD_GOLDEN ? 300 : -1 }; // 5 sec at ~60fps
    foodTimer = 0;
}

let totalFoodsEaten = 0;

function getSpeed() {
    // Speed increases with every food eaten for noticeable progression
    // Starts at 180ms, decreases by 5ms per food eaten, min 60ms
    const baseSpeed = 180;
    const speedReduction = totalFoodsEaten * 5;
    return Math.max(60, baseSpeed - speedReduction);
}

function getScoreMultiplier() {
    return 1 + Math.floor(snake.length / 10) * 0.5;
}

function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 2.5;
        particles.push({
            x: x * CELL + CELL / 2,
            y: y * CELL + CELL / 2,
            dx: Math.cos(angle) * speed,
            dy: Math.sin(angle) * speed,
            life: 25 + Math.random() * 20,
            maxLife: 45,
            color,
            size: 2 + Math.random() * 3
        });
    }
}

function update(dt) {
    if (state !== PLAYING) return;

    moveInterval = getSpeed();
    moveTimer += dt;

    // Golden food timer
    if (food && food.type === FOOD_GOLDEN) {
        food.timer--;
        if (food.timer <= 0) {
            spawnParticles(food.x, food.y, '#ffd600', 6);
            spawnFood();
        }
    }

    if (moveTimer < moveInterval) {
        updateParticles();
        return;
    }
    moveTimer -= moveInterval;

    // Apply direction
    dir = { ...nextDir };

    // Move head
    const head = snake[0];
    let nx = head.x + dir.x;
    let ny = head.y + dir.y;

    // Wall wrap
    if (nx < 0) nx = COLS - 1;
    if (nx >= COLS) nx = 0;
    if (ny < 0) ny = ROWS - 1;
    if (ny >= ROWS) ny = 0;

    // Self collision
    if (snake.some(s => s.x === nx && s.y === ny)) {
        state = GAMEOVER;
        Sound.snakeDeath();
        spawnParticles(nx, ny, '#f50057', 25);
        if (typeof ArcadeSystem !== 'undefined') ArcadeSystem.submitScore('snake-neon', score);
        return;
    }

    // Save trail
    trailHistory.unshift({ x: head.x, y: head.y, age: 0 });
    if (trailHistory.length > 60) trailHistory.pop();

    snake.unshift({ x: nx, y: ny });

    // Food check
    if (food && nx === food.x && ny === food.y) {
        totalFoodsEaten++;
        const mult = getScoreMultiplier();
        switch (food.type) {
            case FOOD_NORMAL:
                score += Math.floor(10 * mult);
                Sound.eat();
                spawnParticles(nx, ny, '#00e5ff', 10);
                break;
            case FOOD_GOLDEN:
                score += Math.floor(50 * mult);
                Sound.coin();
                spawnParticles(nx, ny, '#ffd600', 15);
                break;
            case FOOD_SHRINK:
                score += Math.floor(30 * mult);
                Sound.pickup();
                // Remove 3 from tail but min length 3
                for (let i = 0; i < 3 && snake.length > 3; i++) {
                    const removed = snake.pop();
                    spawnParticles(removed.x, removed.y, '#e040fb', 4);
                }
                spawnParticles(nx, ny, '#e040fb', 10);
                break;
            case FOOD_BOMB:
                state = GAMEOVER;
                Sound.death();
                spawnParticles(nx, ny, '#ff1744', 30);
                if (typeof ArcadeSystem !== 'undefined') ArcadeSystem.submitScore('snake-neon', score);
                return;
        }

        // Don't remove tail (grow) for normal and golden
        if (food.type === FOOD_SHRINK) {
            snake.pop(); // still remove tail for this move
        }
        // Normal/Golden: we already unshifted head and don't pop tail = growth

        spawnFood();
    } else {
        snake.pop(); // no food eaten, remove tail
    }

    updateParticles();
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.dx;
        p.y += p.dy;
        p.dy += 0.03;
        p.dx *= 0.98;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
    trailHistory.forEach(t => t.age++);
}

function draw() {
    // Background
    ctx.fillStyle = '#0a0a1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle grid
    ctx.strokeStyle = 'rgba(0,229,255,0.04)';
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= COLS; x++) {
        ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, GRID_H); ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(canvas.width, y * CELL); ctx.stroke();
    }

    if (state === GUIDE) {
        GameGuide.drawGuide(ctx, canvas, 'snake-neon');
        return;
    }
    if (state === MENU) {
        drawMenu();
        return;
    }
    if (state === GAMEOVER) {
        drawGameOver();
        return;
    }

    // HUD - draw at top of screen
    ctx.fillStyle = 'rgba(10,10,26,0.85)';
    ctx.fillRect(0, 0, canvas.width, 28);
    ctx.fillStyle = '#00e5ff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`SCORE: ${score}`, 10, 18);
    ctx.textAlign = 'right';
    ctx.fillText(`LEN: ${snake.length}`, canvas.width - 10, 18);
    ctx.textAlign = 'center';
    const mult = getScoreMultiplier();
    if (mult > 1) {
        ctx.fillStyle = '#ffd600';
        ctx.fillText(`x${mult.toFixed(1)}`, canvas.width / 2, 18);
    }

    // Trail glow
    trailHistory.forEach(t => {
        if (t.age > 30) return;
        const alpha = (1 - t.age / 30) * 0.15;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(t.x * CELL + 2, t.y * CELL + 2, CELL - 4, CELL - 4);
        ctx.restore();
    });

    // Snake body
    snake.forEach((seg, i) => {
        ctx.save();
        const isHead = i === 0;
        const ratio = 1 - (i / snake.length) * 0.5;

        if (isHead) {
            ctx.shadowColor = '#00ff88';
            ctx.shadowBlur = 18;
            ctx.fillStyle = '#00ff88';
        } else {
            ctx.shadowColor = '#00e5ff';
            ctx.shadowBlur = 8;
            // Gradient from head to tail
            const g = Math.floor(200 * ratio);
            const b = 255;
            ctx.fillStyle = `rgb(0,${g},${b})`;
        }

        const pad = isHead ? 1 : 2;
        ctx.fillRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2);

        // Inner highlight
        if (isHead) {
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            ctx.fillRect(seg.x * CELL + 4, seg.y * CELL + 4, CELL - 8, CELL / 3);
            // Eyes
            ctx.fillStyle = '#fff';
            const ex1 = seg.x * CELL + 5 + dir.x * 2;
            const ey1 = seg.y * CELL + 6 + dir.y * 2;
            const ex2 = seg.x * CELL + 12 + dir.x * 2;
            const ey2 = seg.y * CELL + 6 + dir.y * 2;
            ctx.beginPath(); ctx.arc(ex1, ey1, 2, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(ex2, ey2, 2, 0, Math.PI * 2); ctx.fill();
        } else {
            ctx.fillStyle = `rgba(255,255,255,${0.1 * ratio})`;
            ctx.fillRect(seg.x * CELL + 3, seg.y * CELL + 3, CELL - 6, CELL / 3);
        }
        ctx.restore();
    });

    // Food
    if (food) {
        ctx.save();
        let color, label;
        switch (food.type) {
            case FOOD_NORMAL: color = '#00e5ff'; label = '●'; break;
            case FOOD_GOLDEN: color = '#ffd600'; label = '★'; break;
            case FOOD_SHRINK: color = '#e040fb'; label = '◆'; break;
            case FOOD_BOMB: color = '#ff1744'; label = '✕'; break;
        }

        // Blink golden food when running out
        if (food.type === FOOD_GOLDEN && food.timer < 90 && Math.floor(food.timer / 8) % 2 === 0) {
            ctx.restore();
            // skip drawing this frame
        } else {
            // Glow
            ctx.shadowColor = color;
            ctx.shadowBlur = 15;

            // Pulsing
            const pulse = 1 + Math.sin(Date.now() / 200) * 0.15;
            const cx = food.x * CELL + CELL / 2;
            const cy = food.y * CELL + CELL / 2;
            const sz = (CELL - 4) * pulse;

            ctx.fillStyle = color;
            ctx.fillRect(cx - sz / 2, cy - sz / 2, sz, sz);

            // Inner glow
            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.font = 'bold 14px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(label, cx, cy + 5);
            ctx.restore();
        }
    }

    // Particles
    particles.forEach(p => {
        ctx.save();
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.restore();
    });
}

function drawMenu() {
    GameUI.drawMenu(ctx, canvas.width, canvas.height, {
        title: 'SNAKE NEON',
        subtitle: 'CLASSIC SNAKE',
        color: '#76ff03',
        icon: '\u{1F40D}',
        controlLines: ['WASD / Arrows = Direction', 'Swipe on mobile', 'Don\'t hit yourself!']
    });
}

function drawGameOver() {
    const thresholds = GameUI.STANDARD_GRADES(5000, 3000, 2000, 1000, 500);
    const {grade, color: gc} = GameUI.getGrade(score, thresholds);
    GameUI.drawGameOver(ctx, canvas.width, canvas.height, {
        score: score,
        stats: ['LENGTH: ' + snake.length, 'FOODS EATEN: ' + totalFoodsEaten],
        grade: grade,
        gradeColor: gc,
        color: '#76ff03'
    });
}

function gameLoop(time) {
    GameUI.tick();
    const dt = time - lastTime;
    lastTime = time;
    if (dt < 500) { // skip big jumps
        update(dt);
    }
    draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

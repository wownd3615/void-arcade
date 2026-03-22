// COIN CATCHER - Catch falling items with a basket
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;
const W = canvas.width, H = canvas.height;

const GUIDE = -1, MENU = 0, PLAYING = 1, GAMEOVER = 2;
let state = GUIDE;

// Game vars
let score, hp, maxHp, combo, maxCombo, timer, totalTime;
let basket, items = [], particles = [], raindrops = [];
let difficultyTimer, spawnTimer, spawnInterval;
let basketShrinkTimer, magnetActive, magnetTimer;
let coinsCollected, bombsHit;
let lastTime = 0;

// Basket
const BASKET_BASE_W = 60;

// Item types
const BRONZE = 0, SILVER = 1, GOLD = 2, DIAMOND = 3, BOMB = 4, POISON = 5;
const ITEM_COLORS = ['#cd7f32', '#c0c0c0', '#ffd700', '#b9f2ff', '#ff1744', '#9c27b0'];
const ITEM_PTS = [10, 30, 100, 500, 0, 0];
const ITEM_NAMES = ['Bronze', 'Silver', 'Gold', 'Diamond', 'Bomb', 'Poison'];

function startGame() {
    state = PLAYING;
    Sound.gameStart();
    score = 0; hp = 5; maxHp = 5;
    combo = 0; maxCombo = 0;
    totalTime = 90; timer = totalTime;
    coinsCollected = 0; bombsHit = 0;
    items = []; particles = []; raindrops = [];
    spawnTimer = 0; spawnInterval = 1.0;
    difficultyTimer = 0;
    basketShrinkTimer = 0; magnetActive = false; magnetTimer = 0;
    basket = { x: W / 2, y: H - 50, w: BASKET_BASE_W, targetX: W / 2 };
    for (let i = 0; i < 40; i++) {
        raindrops.push({ x: Math.random() * W, y: Math.random() * H, speed: 3 + Math.random() * 4, len: 8 + Math.random() * 12 });
    }
}

function spawnItem() {
    const elapsed = totalTime - timer;
    const r = Math.random();
    let type;
    if (r < 0.08) type = BOMB;
    else if (r < 0.12 && elapsed > 15) type = POISON;
    else if (r < 0.14 && elapsed > 30) type = DIAMOND;
    else if (r < 0.28 && elapsed > 10) type = GOLD;
    else if (r < 0.50) type = SILVER;
    else type = BRONZE;

    const size = type === DIAMOND ? 14 : type === BOMB ? 16 : 12;
    items.push({
        x: 20 + Math.random() * (W - 40),
        y: -20,
        type,
        size,
        speed: 2 + elapsed * 0.03 + Math.random() * 1.5,
        angle: 0,
        sparkle: 0
    });
}

function addParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 3;
        particles.push({
            x, y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 1,
            life: 1,
            color,
            size: 2 + Math.random() * 3
        });
    }
}

// Input
let keys = {};
let touchX = null, dragging = false;

document.addEventListener('keydown', e => {
    keys[e.key] = true;
    if (state === GUIDE && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state = MENU; return; }
    if (state === MENU && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startGame(); return; }
    if (state === GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startGame(); return; }
        if (e.code === 'Escape') { e.preventDefault(); window.location.href = '../../index.html'; return; }
        return;
    }
});
document.addEventListener('keyup', e => { keys[e.key] = false; });

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const tx = (t.clientX - rect.left) * (W / rect.width);
    if (state === GUIDE) { state = MENU; return; }
    if (state === MENU) { startGame(); return; }
    if (state === GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        const cx = (t.clientX - rect.left) * (W / rect.width);
        const cy = (t.clientY - rect.top) * (H / rect.height);
        const btn = GameUI.checkGameOverClick(cx, cy);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    touchX = tx;
    dragging = true;
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    if (state === PLAYING && dragging) {
        const t = e.touches[0];
        const rect = canvas.getBoundingClientRect();
        touchX = (t.clientX - rect.left) * (W / rect.width);
    }
}, { passive: false });

canvas.addEventListener('touchend', e => {
    e.preventDefault();
    dragging = false;
    touchX = null;
}, { passive: false });

canvas.addEventListener('mousedown', e => {
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (W / rect.width);
    if (state === GUIDE) { state = MENU; return; }
    if (state === MENU) { startGame(); return; }
    if (state === GAMEOVER) {
        const my = (e.clientY - rect.top) * (H / rect.height);
        const btn = GameUI.checkGameOverClick(mx, my);
        if (btn === 'retry') { startGame(); return; }
        if (btn === 'home') { window.location.href = '../../index.html'; return; }
        return;
    }
    touchX = mx; dragging = true;
});
canvas.addEventListener('mousemove', e => {
    if (state === PLAYING && dragging) {
        const rect = canvas.getBoundingClientRect();
        touchX = (e.clientX - rect.left) * (W / rect.width);
    }
});
canvas.addEventListener('mouseup', () => { dragging = false; touchX = null; });

function update(dt) {
    if (state !== PLAYING) return;

    timer -= dt;
    if (timer <= 0) { timer = 0; endGame(); return; }

    difficultyTimer += dt;

    // Basket movement
    const speed = 400;
    const bw = basketShrinkTimer > 0 ? basket.w * 0.6 : basket.w;
    if (touchX !== null) {
        basket.targetX = touchX;
    } else {
        if (keys['ArrowLeft'] || keys['a'] || keys['A']) basket.targetX = basket.x - speed * dt;
        if (keys['ArrowRight'] || keys['d'] || keys['D']) basket.targetX = basket.x + speed * dt;
    }
    basket.x += (basket.targetX - basket.x) * 0.2;
    basket.x = Math.max(bw / 2, Math.min(W - bw / 2, basket.x));

    if (basketShrinkTimer > 0) basketShrinkTimer -= dt;
    if (magnetTimer > 0) { magnetTimer -= dt; magnetActive = magnetTimer > 0; }

    // Spawn items
    const elapsed = totalTime - timer;
    spawnInterval = Math.max(0.25, 1.0 - elapsed * 0.008);
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
        spawnItem();
        // Extra items at higher difficulty
        if (elapsed > 30 && Math.random() < 0.3) spawnItem();
        if (elapsed > 60 && Math.random() < 0.4) spawnItem();
        spawnTimer = spawnInterval;
    }

    // Update items
    const currentBW = basketShrinkTimer > 0 ? basket.w * 0.6 : basket.w;
    for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.speed * 60 * dt;
        it.angle += dt * 3;
        it.sparkle += dt * 5;

        // Magnet effect
        if (magnetActive && it.type !== BOMB && it.type !== POISON) {
            const dx = basket.x - it.x;
            const dy = basket.y - it.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 120) {
                it.x += dx * 0.05;
                it.y += dy * 0.02;
            }
        }

        // Check basket collision
        const bLeft = basket.x - currentBW / 2;
        const bRight = basket.x + currentBW / 2;
        const bTop = basket.y - 15;
        if (it.y + it.size > bTop && it.y - it.size < basket.y + 10 &&
            it.x > bLeft - it.size && it.x < bRight + it.size) {
            // Caught!
            if (it.type === BOMB) {
                hp--;
                combo = 0;
                bombsHit++;
                Sound.playerHit();
                addParticles(it.x, it.y, '#ff1744', 15);
                GameUI.screenFlash('#ff1744');
                if (hp <= 0) { endGame(); return; }
            } else if (it.type === POISON) {
                basketShrinkTimer = 4;
                combo = 0;
                Sound.wrong();
                addParticles(it.x, it.y, '#9c27b0', 10);
            } else {
                const mult = 1 + Math.floor(combo / 10) * 0.5;
                score += Math.floor(ITEM_PTS[it.type] * mult);
                combo++;
                if (combo > maxCombo) maxCombo = combo;
                coinsCollected++;
                if (it.type === DIAMOND) {
                    Sound.levelUp();
                    addParticles(it.x, it.y, '#b9f2ff', 25);
                    // Diamond grants magnet
                    magnetActive = true;
                    magnetTimer = 5;
                } else if (it.type === GOLD) {
                    Sound.coin();
                    addParticles(it.x, it.y, '#ffd700', 18);
                    // Gold widens basket
                    basket.w = Math.min(120, basket.w + 3);
                } else {
                    Sound.pickup();
                    addParticles(it.x, it.y, ITEM_COLORS[it.type], 8);
                }
            }
            items.splice(i, 1);
            continue;
        }

        // Off screen = missed
        if (it.y > H + 20) {
            if (it.type !== BOMB && it.type !== POISON) {
                hp--;
                combo = 0;
                GameUI.screenFlash('#ff6600');
                if (hp <= 0) { endGame(); return; }
            }
            items.splice(i, 1);
        }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.1;
        p.life -= dt * 2;
        if (p.life <= 0) particles.splice(i, 1);
    }

    // Update raindrops
    for (const r of raindrops) {
        r.y += r.speed;
        if (r.y > H) { r.y = -r.len; r.x = Math.random() * W; }
    }
}

function drawBasket() {
    const bw = basketShrinkTimer > 0 ? basket.w * 0.6 : basket.w;
    const bx = basket.x - bw / 2;
    const by = basket.y - 15;

    // Basket body
    ctx.fillStyle = '#1a1a2e';
    ctx.strokeStyle = magnetActive ? '#b9f2ff' : '#ffea00';
    ctx.lineWidth = 2;
    ctx.shadowColor = magnetActive ? '#b9f2ff' : '#ffea00';
    ctx.shadowBlur = magnetActive ? 15 : 8;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - 5, by + 30);
    ctx.lineTo(bx + bw + 5, by + 30);
    ctx.lineTo(bx + bw, by);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Basket rim
    ctx.strokeStyle = '#ffea00';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx - 3, by);
    ctx.lineTo(bx + bw + 3, by);
    ctx.stroke();

    // Magnet indicator
    if (magnetActive) {
        const t = performance.now() * 0.005;
        ctx.globalAlpha = 0.3 + Math.sin(t) * 0.2;
        ctx.strokeStyle = '#b9f2ff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(basket.x, basket.y, 60 + Math.sin(t * 2) * 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
}

function drawItem(it) {
    const t = performance.now() * 0.003;
    ctx.save();
    ctx.translate(it.x, it.y);

    if (it.type === BOMB) {
        // Bomb - spiky circle
        ctx.fillStyle = '#1a1a2e';
        ctx.strokeStyle = '#ff1744';
        ctx.shadowColor = '#ff1744';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2 + it.angle;
            const r = i % 2 === 0 ? it.size : it.size * 0.6;
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Fuse
        ctx.strokeStyle = '#ff9100';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -it.size);
        ctx.lineTo(3, -it.size - 6);
        ctx.stroke();
        // Spark
        if (Math.sin(t * 10) > 0) {
            ctx.fillStyle = '#ffea00';
            ctx.beginPath();
            ctx.arc(3, -it.size - 7, 2, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (it.type === POISON) {
        // Poison bottle
        ctx.fillStyle = '#9c27b0';
        ctx.shadowColor = '#9c27b0';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(0, 0, it.size * 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4a0072';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('X', 0, 4);
    } else {
        // Coin
        const glow = it.type === GOLD || it.type === DIAMOND;
        ctx.fillStyle = ITEM_COLORS[it.type];
        ctx.shadowColor = ITEM_COLORS[it.type];
        ctx.shadowBlur = glow ? 15 + Math.sin(t * 3) * 5 : 5;
        ctx.beginPath();
        ctx.arc(0, 0, it.size, 0, Math.PI * 2);
        ctx.fill();

        // Inner circle
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.beginPath();
        ctx.arc(0, 0, it.size * 0.6, 0, Math.PI * 2);
        ctx.fill();

        // Symbol
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.font = `bold ${it.size}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const sym = it.type === DIAMOND ? '◆' : '$';
        ctx.fillText(sym, 0, 1);

        // Sparkle for diamond
        if (it.type === DIAMOND) {
            for (let i = 0; i < 4; i++) {
                const a = it.sparkle + i * Math.PI / 2;
                const sx = Math.cos(a) * (it.size + 5);
                const sy = Math.sin(a) * (it.size + 5);
                ctx.fillStyle = '#fff';
                ctx.globalAlpha = 0.5 + Math.sin(it.sparkle * 2 + i) * 0.3;
                ctx.beginPath();
                ctx.arc(sx, sy, 2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
        }
    }
    ctx.shadowBlur = 0;
    ctx.restore();
}

function render() {
    // Background
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, W, H);

    // Neon rain
    ctx.strokeStyle = 'rgba(0,229,255,0.15)';
    ctx.lineWidth = 1;
    for (const r of raindrops) {
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x, r.y + r.len);
        ctx.stroke();
    }

    if (state === GUIDE) {
        GameGuide.drawGuide(ctx, canvas, 'coin-catcher');
        return;
    }
    if (state === MENU) {
        GameUI.drawMenu(ctx, W, H, {
            title: 'COIN CATCHER',
            subtitle: 'Catch coins, avoid bombs!',
            color: '#ffea00',
            icon: '🪙',
            controlLines: ['←→ / Touch = Move basket', 'Catch coins for points!', 'Avoid bombs and poison!', '90 seconds - collect them all!']
        });
        return;
    }

    if (state === PLAYING) {
        // Draw items
        for (const it of items) drawItem(it);

        // Draw basket
        drawBasket();

        // Draw particles
        for (const p of particles) {
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // HUD
        GameUI.drawScoreHUD(ctx, W, score);
        GameUI.drawHPBar(ctx, W, hp, maxHp);
        GameUI.drawCombo(ctx, W, combo);

        // Timer
        ctx.fillStyle = timer < 10 ? '#ff1744' : '#fff';
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(Math.ceil(timer) + 's', W / 2, 24);

        // Shrink indicator
        if (basketShrinkTimer > 0) {
            ctx.fillStyle = '#9c27b0';
            ctx.font = '10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('SHRUNK! ' + Math.ceil(basketShrinkTimer) + 's', W / 2, 55);
        }
        if (magnetActive) {
            ctx.fillStyle = '#b9f2ff';
            ctx.font = '10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('MAGNET! ' + Math.ceil(magnetTimer) + 's', W / 2, basketShrinkTimer > 0 ? 70 : 55);
        }

        GameUI.drawFlash(ctx, W, H);
        GameUI.drawRipples(ctx);
    }

    if (state === GAMEOVER) {
        // Draw items and basket frozen
        for (const it of items) drawItem(it);
        drawBasket();

        const grades = GameUI.STANDARD_GRADES(5000, 3500, 2000, 1200, 500);
        const g = GameUI.getGrade(score, grades);
        GameUI.drawGameOver(ctx, W, H, {
            score,
            stats: [
                `Coins: ${coinsCollected}  |  Bombs: ${bombsHit}`,
                `Max Combo: ${maxCombo}`,
                `Time: ${Math.floor(totalTime - timer)}s`
            ],
            grade: g.grade,
            gradeColor: g.color,
            color: '#ffea00'
        });
    }
}

function endGame() {
    state = GAMEOVER;
    Sound.death();
    ArcadeSystem.submitScore('coin-catcher', score);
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

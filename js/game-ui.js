// ═══════════════════════════════════════════════════════════════
// VOID ARCADE - Shared Game UI Components
// Premium menu, game over, HUD, transitions
// ═══════════════════════════════════════════════════════════════

const GameUI = (() => {
    let _frameCount = 0;

    function tick() { _frameCount++; }

    // ─── Premium Menu Screen ───
    function drawMenu(ctx, W, H, opts) {
        const t = performance.now() * 0.001;
        const { title, subtitle, color, icon, controlLines } = opts;

        // Animated background grid
        ctx.strokeStyle = 'rgba(255,255,255,0.03)';
        ctx.lineWidth = 1;
        const gridSize = 30;
        const scrollY = (_frameCount * 0.3) % gridSize;
        for (let y = -gridSize + scrollY; y < H; y += gridSize) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
        }
        for (let x = 0; x < W; x += gridSize) {
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
        }

        // Floating particles
        for (let i = 0; i < 6; i++) {
            const px = W * 0.5 + Math.sin(t * 0.5 + i * 1.2) * W * 0.35;
            const py = H * 0.3 + Math.cos(t * 0.3 + i * 0.9) * H * 0.15;
            const size = 2 + Math.sin(t + i) * 1;
            ctx.globalAlpha = 0.15 + Math.sin(t * 0.8 + i) * 0.1;
            ctx.fillStyle = color;
            ctx.beginPath(); ctx.arc(px, py, size, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Icon
        if (icon) {
            ctx.font = '52px serif';
            ctx.textAlign = 'center';
            ctx.fillText(icon, W / 2, H * 0.28);
        }

        // Title with glow
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 30;
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(title || 'GAME', W / 2, H * 0.38);
        ctx.shadowBlur = 0;

        // Subtitle
        if (subtitle) {
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.font = '9px monospace';
            ctx.fillText(subtitle, W / 2, H * 0.38 + 25);
        }

        // Decorative line
        const lineW = 120;
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.3;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(W/2 - lineW/2, H * 0.44);
        ctx.lineTo(W/2 + lineW/2, H * 0.44);
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Controls
        if (controlLines && controlLines.length > 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.font = '8px monospace';
            const startY = H * 0.52;
            controlLines.forEach((line, i) => {
                ctx.fillText(line, W / 2, startY + i * 18);
            });
        }

        // Start prompt with pulse animation
        if (Math.sin(t * 3) > -0.3) {
            const pulse = 1 + Math.sin(t * 4) * 0.05;
            ctx.save();
            ctx.translate(W / 2, H * 0.78);
            ctx.scale(pulse, pulse);
            ctx.fillStyle = '#fff';
            ctx.shadowColor = '#fff';
            ctx.shadowBlur = 10;
            ctx.font = 'bold 11px monospace';
            ctx.textAlign = 'center';

            const lang = (typeof I18N !== 'undefined') ? I18N.getLang() : 'en';
            const labels = { ko: '터치 또는 ENTER', en: 'TAP OR ENTER', ja: 'タップ or ENTER' };
            ctx.fillText(labels[lang] || labels['en'], 0, 0);
            ctx.shadowBlur = 0;
            ctx.restore();
        }

        // Bottom decoration
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.font = '7px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('VOID ARCADE', W / 2, H - 20);
    }

    // ─── Premium Game Over Screen ───
    function drawGameOver(ctx, W, H, opts) {
        const t = performance.now() * 0.001;
        const { score, stats, grade, gradeColor, color } = opts;

        // Dark overlay with vignette
        const vignette = ctx.createRadialGradient(W/2, H/2, 0, W/2, H/2, H*0.7);
        vignette.addColorStop(0, 'rgba(0,0,0,0.7)');
        vignette.addColorStop(1, 'rgba(0,0,0,0.9)');
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, W, H);

        ctx.textAlign = 'center';

        // GAME OVER title with glitch effect
        const glitch = Math.random() > 0.95;
        const lang = (typeof I18N !== 'undefined') ? I18N.getLang() : 'en';
        const goLabels = { ko: '게임 오버', en: 'GAME OVER', ja: 'ゲームオーバー' };
        const goText = goLabels[lang] || goLabels['en'];

        if (glitch) {
            ctx.fillStyle = '#00e5ff';
            ctx.font = 'bold 26px monospace';
            ctx.fillText(goText, W/2 + 2, H*0.22 - 1);
        }
        ctx.fillStyle = '#ff1744';
        ctx.shadowColor = '#ff1744';
        ctx.shadowBlur = 20;
        ctx.font = 'bold 26px monospace';
        ctx.fillText(goText, W/2, H*0.22);
        ctx.shadowBlur = 0;

        // Score box
        const boxW = 220, boxH = 50;
        const boxX = W/2 - boxW/2, boxY = H*0.30;
        ctx.fillStyle = 'rgba(26,26,46,0.8)';
        ctx.strokeStyle = color || '#00e5ff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, 8);
        ctx.fill(); ctx.stroke();

        const scoreLabels = { ko: '점수', en: 'SCORE', ja: 'スコア' };
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.font = '8px monospace';
        ctx.fillText(scoreLabels[lang] || 'SCORE', W/2, boxY + 18);
        ctx.fillStyle = color || '#00e5ff';
        ctx.shadowColor = color || '#00e5ff';
        ctx.shadowBlur = 6;
        ctx.font = 'bold 20px monospace';
        ctx.fillText(score.toLocaleString(), W/2, boxY + 40);
        ctx.shadowBlur = 0;

        // Stats lines
        if (stats && stats.length > 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.font = '9px monospace';
            stats.forEach((line, i) => {
                ctx.fillText(line, W/2, H*0.48 + i * 18);
            });
        }

        // Grade with animated ring
        if (grade) {
            const gy = H * 0.68;
            const gc = gradeColor || '#ffea00';

            // Rotating ring
            ctx.save();
            ctx.translate(W/2, gy);
            ctx.rotate(t * 0.5);
            ctx.strokeStyle = gc;
            ctx.globalAlpha = 0.2;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, 38, 0, Math.PI * 1.5);
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.restore();

            // Grade letter
            ctx.fillStyle = gc;
            ctx.shadowColor = gc;
            ctx.shadowBlur = 20;
            ctx.font = 'bold 40px monospace';
            ctx.fillText(grade, W/2, gy + 14);
            ctx.shadowBlur = 0;
        }

        // Two buttons: RETRY + HOME
        const btnW = 130, btnH = 40, gap = 16;
        const btnY = H * 0.82;
        const retryX = W/2 - btnW - gap/2;
        const homeX = W/2 + gap/2;

        const retryLabels = { ko: '다시하기', en: 'RETRY', ja: 'リトライ' };
        const homeLabels = { ko: '홈으로', en: 'HOME', ja: 'ホームへ' };

        // Retry button
        ctx.fillStyle = 'rgba(0,229,255,0.12)';
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(retryX, btnY, btnW, btnH, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#00e5ff';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(retryLabels[lang] || 'RETRY', retryX + btnW/2, btnY + btnH/2 + 4);

        // Home button
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(homeX, btnY, btnW, btnH, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.font = '10px monospace';
        ctx.fillText(homeLabels[lang] || 'HOME', homeX + btnW/2, btnY + btnH/2 + 4);

        // Store button rects for hit detection
        GameUI._gameOverBtns = {
            retry: { x: retryX, y: btnY, w: btnW, h: btnH },
            home:  { x: homeX, y: btnY, w: btnW, h: btnH },
        };
    }

    // ─── Game Over Button Hit Test ───
    function checkGameOverClick(x, y) {
        const btns = GameUI._gameOverBtns;
        if (!btns) return null;
        if (x >= btns.retry.x && x <= btns.retry.x + btns.retry.w &&
            y >= btns.retry.y && y <= btns.retry.y + btns.retry.h) return 'retry';
        if (x >= btns.home.x && x <= btns.home.x + btns.home.w &&
            y >= btns.home.y && y <= btns.home.y + btns.home.h) return 'home';
        return null;
    }

    // ─── HUD Components ───
    function drawScoreHUD(ctx, W, score, opts) {
        const { label, x, y } = opts || {};
        ctx.fillStyle = '#00e5ff';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 3;
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(score.toString().padStart(8, '0'), x || 10, y || 24);
        ctx.shadowBlur = 0;
    }

    function drawHPBar(ctx, W, hp, maxHp, opts) {
        const { x, y, w, h, label } = opts || {};
        const bx = x || W - 120, by = y || 14, bw = w || 110, bh = h || 10;
        ctx.fillStyle = '#1a1a2e';
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 3);
        ctx.fill();

        const ratio = hp / maxHp;
        const hpColor = ratio > 0.6 ? '#00e5ff' : ratio > 0.3 ? '#ffea00' : '#ff1744';
        ctx.fillStyle = hpColor;
        ctx.shadowColor = hpColor;
        ctx.shadowBlur = 4;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw * ratio, bh, 3);
        ctx.fill();
        ctx.shadowBlur = 0;

        if (label !== false) {
            ctx.fillStyle = '#666';
            ctx.font = '8px monospace';
            ctx.textAlign = 'right';
            ctx.fillText('HP', bx - 4, by + 8);
        }
    }

    function drawCombo(ctx, W, combo, opts) {
        if (combo < 3) return;
        const { y } = opts || {};
        const pulse = 1 + Math.sin(_frameCount * 0.15) * 0.08;
        ctx.save();
        ctx.translate(W / 2, y || 75);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = combo >= 50 ? '#ffea00' : combo >= 20 ? '#76ff03' : '#00e5ff';
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 8;
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${combo} COMBO`, 0, 0);
        ctx.shadowBlur = 0;

        const mult = 1 + Math.floor(combo / 10) * 0.5;
        if (mult > 1) {
            ctx.fillStyle = '#ffea00';
            ctx.font = '9px monospace';
            ctx.fillText(`×${mult.toFixed(1)}`, 0, 16);
        }
        ctx.restore();
    }

    // ─── Grade Calculator ───
    function getGrade(score, thresholds) {
        // thresholds: [{min, grade, color}] sorted desc
        for (const t of thresholds) {
            if (score >= t.min) return { grade: t.grade, color: t.color };
        }
        return { grade: 'D', color: '#ff1744' };
    }

    const STANDARD_GRADES = (sPlus, s, a, b, c) => [
        { min: sPlus, grade: 'S+', color: '#ffea00' },
        { min: s, grade: 'S', color: '#ffea00' },
        { min: a, grade: 'A', color: '#76ff03' },
        { min: b, grade: 'B', color: '#00e5ff' },
        { min: c, grade: 'C', color: '#ff9100' },
        { min: 0, grade: 'D', color: '#ff1744' },
    ];

    // ─── Touch Ripple Effect ───
    let ripples = [];
    function addRipple(x, y, color) {
        ripples.push({ x, y, r: 0, maxR: 30, alpha: 0.5, color: color || '#fff' });
    }
    function drawRipples(ctx) {
        for (let i = ripples.length - 1; i >= 0; i--) {
            const rp = ripples[i];
            rp.r += 2;
            rp.alpha -= 0.03;
            if (rp.alpha <= 0) { ripples.splice(i, 1); continue; }
            ctx.globalAlpha = rp.alpha;
            ctx.strokeStyle = rp.color;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }

    // ─── Screen Flash ───
    let flash = { alpha: 0, color: '#fff' };
    function screenFlash(color) {
        flash = { alpha: 0.4, color: color || '#fff' };
    }
    function drawFlash(ctx, W, H) {
        if (flash.alpha > 0) {
            ctx.globalAlpha = flash.alpha;
            ctx.fillStyle = flash.color;
            ctx.fillRect(0, 0, W, H);
            ctx.globalAlpha = 1;
            flash.alpha -= 0.03;
        }
    }

    return {
        tick, drawMenu, drawGameOver, checkGameOverClick,
        drawScoreHUD, drawHPBar, drawCombo,
        getGrade, STANDARD_GRADES,
        addRipple, drawRipples,
        screenFlash, drawFlash,
    };
})();

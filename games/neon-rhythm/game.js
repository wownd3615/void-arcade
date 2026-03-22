// ═══════════════════════════════════════════════════════════════
// NEON RHYTHM - Timing-based Rhythm Arcade
// Hit notes in sync with beats | Hold notes | Gradual difficulty
// ═══════════════════════════════════════════════════════════════

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 400;
canvas.height = 650;

const STATE = { GUIDE: -1, MENU: 0, PLAYING: 1, GAMEOVER: 2 };
let gameState = STATE.GUIDE;

// ─── Audio Context ───
let audioCtx = null;
function initAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}
function playTone(freq, dur, type) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.value = 0.08;
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
}
function playBuzz() {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 100;
    gain.gain.value = 0.06;
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.15);
}

// ─── Config ───
const LANES = 4;
const LANE_W = 80;
const TOTAL_W = LANES * LANE_W;
const OFFSET_X = (canvas.width - TOTAL_W) / 2;
const HIT_Y = canvas.height - 100;
const LANE_COLORS = ['#ff1744', '#00e5ff', '#76ff03', '#d500f9'];
const LANE_KEYS = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
const LANE_LABELS = ['D', 'F', 'J', 'K'];

// ─── Phase config ───
// Speed burst state
let speedBurstActive = false;
let speedBurstTimer = 0;
let speedBurstCooldown = 0;

function getPhase(elapsed) {
    // elapsed in seconds
    if (elapsed < 15) return { phase: 1, bpm: 90, speed: 2, tolerance: 45, doubleChance: 0, tripleChance: 0, goldenChance: 0, holdChance: 0, syncopation: false, reverseChance: 0 };
    if (elapsed < 30) return { phase: 2, bpm: 100, speed: 2.5, tolerance: 40, doubleChance: 0, tripleChance: 0, goldenChance: 0, holdChance: 0, syncopation: false, reverseChance: 0 };
    if (elapsed < 50) return { phase: 3, bpm: 110, speed: 3, tolerance: 38, doubleChance: 0.2, tripleChance: 0, goldenChance: 0, holdChance: 0, syncopation: false, reverseChance: 0 };
    if (elapsed < 75) return { phase: 4, bpm: 120, speed: 3.5, tolerance: 36, doubleChance: 0.35, tripleChance: 0, goldenChance: 0.1, holdChance: 0, syncopation: false, reverseChance: 0 };
    if (elapsed < 100) return { phase: 5, bpm: 135, speed: 4, tolerance: 34, doubleChance: 0.3, tripleChance: 0, goldenChance: 0.08, holdChance: 0.15, syncopation: false, reverseChance: 0 };
    if (elapsed < 130) return { phase: 6, bpm: 150, speed: 4.5, tolerance: 32, doubleChance: 0.25, tripleChance: 0.15, goldenChance: 0.08, holdChance: 0.12, syncopation: true, reverseChance: 0 };
    // Phase 7+: truly infinite scaling with syncopation, reverse notes, higher BPM cap
    const extraPhases = Math.floor((elapsed - 130) / 30);
    const phase = 7 + extraPhases;
    const bpm = Math.min(220, 165 + extraPhases * 8);
    const speed = 5 + (elapsed - 130) / 40; // no cap - keeps increasing
    const density = Math.min(0.35, 0.2 + extraPhases * 0.03);
    return {
        phase, bpm, speed, tolerance: Math.max(26, 30 - extraPhases),
        doubleChance: 0.2, tripleChance: density, goldenChance: 0.1,
        holdChance: 0.15, syncopation: true,
        reverseChance: Math.min(0.2, 0.08 + extraPhases * 0.03)
    };
}

// ─── State ───
let score, combo, maxCombo, hp, notes, particles, hitEffects;
let totalNotes, perfectCount, greatCount, goodCount, missCount;
let frameCount, startTime, currentPhaseInfo;
let spawnAccum; // BPM-based spawn accumulator

// ─── Input ───
const keys = {};
const laneHeld = [false, false, false, false];
const laneFlash = [0, 0, 0, 0];

window.addEventListener('keydown', e => {
    if (keys[e.code]) return;
    keys[e.code] = true;
    e.preventDefault();

    if ((e.code === 'Enter' || e.code === 'Space') && gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    if ((e.code === 'Enter' || e.code === 'Space') && gameState === STATE.MENU) { initAudio(); startGame(); return; }
    if (gameState === STATE.GAMEOVER) {
        if (e.code === 'Enter' || e.code === 'Space') { startGame(); return; }
        if (e.code === 'Escape') { window.location.href = '../../index.html'; return; }
        return;
    }

    if (gameState === STATE.PLAYING) {
        for (let i = 0; i < LANES; i++) {
            if (e.code === LANE_KEYS[i]) {
                laneHeld[i] = true;
                laneFlash[i] = 10;
                checkHit(i);
            }
        }
    }
});
window.addEventListener('keyup', e => {
    keys[e.code] = false;
    for (let i = 0; i < LANES; i++) {
        if (e.code === LANE_KEYS[i]) {
            laneHeld[i] = false;
            checkHoldRelease(i);
        }
    }
});

// Touch
canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (gameState === STATE.GUIDE) { gameState = STATE.MENU; return; }
    if (gameState === STATE.MENU) { initAudio(); startGame(); return; }
    if (gameState === STATE.GAMEOVER) {
        const rect = canvas.getBoundingClientRect();
        for (const t of e.changedTouches) {
            const cx = (t.clientX - rect.left) * (canvas.width / rect.width);
            const cy = (t.clientY - rect.top) * (canvas.height / rect.height);
            const btn = GameUI.checkGameOverClick(cx, cy);
            if (btn === 'retry') { startGame(); return; }
            if (btn === 'home') { window.location.href = '../../index.html'; return; }
        }
        return;
    }
    const rect = canvas.getBoundingClientRect();
    for (const t of e.changedTouches) {
        const tx = (t.clientX - rect.left) * (canvas.width / rect.width);
        const lane = Math.floor((tx - OFFSET_X) / LANE_W);
        if (lane >= 0 && lane < LANES) {
            laneHeld[lane] = true;
            laneFlash[lane] = 10;
            checkHit(lane);
        }
    }
}, { passive: false });
canvas.addEventListener('touchend', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    // Figure out which lanes are no longer touched
    const activeLanes = new Set();
    for (const t of e.touches) {
        const tx = (t.clientX - rect.left) * (canvas.width / rect.width);
        const lane = Math.floor((tx - OFFSET_X) / LANE_W);
        if (lane >= 0 && lane < LANES) activeLanes.add(lane);
    }
    for (let i = 0; i < LANES; i++) {
        if (!activeLanes.has(i) && laneHeld[i]) {
            laneHeld[i] = false;
            checkHoldRelease(i);
        }
    }
}, { passive: false });

// ─── Note Generation ───
function generateNotes(dt) {
    const elapsed = (performance.now() - startTime) / 1000;
    currentPhaseInfo = getPhase(elapsed);
    const p = currentPhaseInfo;

    // Speed burst logic: brief 2-second sections where speed doubles
    if (p.phase >= 6) {
        if (speedBurstCooldown > 0) {
            speedBurstCooldown -= dt;
        } else if (!speedBurstActive && Math.random() < 0.003) {
            speedBurstActive = true;
            speedBurstTimer = 2.0;
        }
        if (speedBurstActive) {
            speedBurstTimer -= dt;
            if (speedBurstTimer <= 0) {
                speedBurstActive = false;
                speedBurstCooldown = 8.0; // cooldown before next burst
            }
        }
    }

    const effectiveSpeed = speedBurstActive ? p.speed * 2 : p.speed;

    // Spawn interval based on BPM (one note per beat)
    const beatInterval = 60 / p.bpm; // seconds per beat
    spawnAccum += dt;

    if (spawnAccum >= beatInterval) {
        spawnAccum -= beatInterval;

        // Syncopation: offset some notes by 0.3 beats for off-beat feel
        let syncoDelay = 0;
        if (p.syncopation && Math.random() < 0.3) {
            syncoDelay = beatInterval * 0.3 * effectiveSpeed * 60; // convert to pixels offset
        }

        const r = Math.random();
        let cumulative = 0;

        // Reverse note (phase 7+): comes from bottom going up
        cumulative += (p.reverseChance || 0);
        if (r < cumulative) {
            const lane = Math.floor(Math.random() * LANES);
            notes.push({ lane, y: canvas.height + 20 + syncoDelay, speed: effectiveSpeed, type: 'reverse', hit: false });
            return;
        }

        // Hold note
        cumulative += p.holdChance;
        if (r < cumulative) {
            const lane = Math.floor(Math.random() * LANES);
            const holdLength = 80 + Math.random() * 80; // pixels of tail
            notes.push({ lane, y: -20 - holdLength - syncoDelay, speed: effectiveSpeed, type: 'hold', holdLength, holdProgress: 0, holdStarted: false, holdComplete: false, hit: false });
            return;
        }

        // Triple
        cumulative += p.tripleChance;
        if (r < cumulative) {
            const lanes = [0,1,2,3].sort(() => Math.random() - 0.5).slice(0, 3);
            lanes.forEach(l => notes.push({ lane: l, y: -20 - syncoDelay, speed: effectiveSpeed, type: 'normal', hit: false }));
            return;
        }

        // Double
        cumulative += p.doubleChance;
        if (r < cumulative) {
            const lanes = [0,1,2,3].sort(() => Math.random() - 0.5).slice(0, 2);
            lanes.forEach(l => notes.push({ lane: l, y: -20 - syncoDelay, speed: effectiveSpeed, type: 'normal', hit: false }));
            return;
        }

        // Golden
        cumulative += p.goldenChance;
        if (r < cumulative) {
            const lane = Math.floor(Math.random() * LANES);
            notes.push({ lane, y: -20 - syncoDelay, speed: effectiveSpeed, type: 'golden', hit: false });
            return;
        }

        // Single
        const lane = Math.floor(Math.random() * LANES);
        notes.push({ lane, y: -20 - syncoDelay, speed: effectiveSpeed, type: 'normal', hit: false });
    }
}

// ─── Hit Detection ───
function getComboMultiplier() {
    return 1 + Math.floor(combo / 10) * 0.5;
}

function checkHit(lane) {
    const p = currentPhaseInfo || getPhase(0);
    const tolerance = p.tolerance;
    let bestNote = null;
    let bestDist = Infinity;

    for (const note of notes) {
        if (note.lane !== lane || note.hit) continue;
        if (note.type === 'hold' && note.holdStarted) continue;

        // For hold notes, check against the head position (bottom of the hold = y + holdLength)
        const noteHitY = note.type === 'hold' ? note.y + note.holdLength : note.y;
        const dist = Math.abs(noteHitY - HIT_Y);

        if (dist < tolerance && dist < bestDist) {
            bestNote = note;
            bestDist = dist;
        }
    }

    if (bestNote) {
        if (bestNote.type === 'hold') {
            // Start holding
            bestNote.holdStarted = true;
            bestNote.holdProgress = 0;
            // Give initial GOOD feedback
            hitEffects.push({ x: OFFSET_X + lane * LANE_W + LANE_W/2, y: HIT_Y, text: 'HOLD!', color: '#00e5ff', timer: 20 });
            playTone(440, 0.05, 'sine');
        } else {
            bestNote.hit = true;
            totalNotes++;
            const dist = bestDist;
            let grade, points, color;

            if (dist < 10) {
                grade = 'PERFECT'; points = 300; color = '#ffea00'; perfectCount++;
                Sound.rhythmPerfect();
            } else if (dist < 25) {
                grade = 'GREAT'; points = 200; color = '#76ff03'; greatCount++;
                Sound.rhythmGreat();
            } else {
                grade = 'GOOD'; points = 100; color = '#00e5ff'; goodCount++;
                Sound.rhythmGood();
            }

            if (bestNote.type === 'golden') { points *= 3; grade = '★ ' + grade; }

            combo++;
            if (combo > maxCombo) maxCombo = combo;
            score += Math.floor(points * getComboMultiplier());

            if (grade.includes('PERFECT')) hp = Math.min(100, hp + 2);
            else if (grade.includes('GREAT')) hp = Math.min(100, hp + 1);

            hitEffects.push({ x: OFFSET_X + lane * LANE_W + LANE_W/2, y: HIT_Y, text: grade, color, timer: 30 });
            spawnHitParticles(OFFSET_X + lane * LANE_W + LANE_W/2, HIT_Y, color);
        }
    } else {
        // Empty press (no penalty, just buzz)
        Sound.rhythmMiss();
    }
}

function checkHoldRelease(lane) {
    for (const note of notes) {
        if (note.lane !== lane || note.type !== 'hold' || !note.holdStarted || note.holdComplete) continue;

        // Calculate how much of the hold was completed
        const ratio = note.holdProgress / note.holdLength;
        totalNotes++;
        note.hit = true;
        note.holdComplete = true;

        let grade, points, color;
        if (ratio >= 0.9) {
            grade = 'PERFECT'; points = 300; color = '#ffea00'; perfectCount++;
            Sound.rhythmPerfect();
        } else if (ratio >= 0.6) {
            grade = 'GREAT'; points = 200; color = '#76ff03'; greatCount++;
            Sound.rhythmGreat();
        } else if (ratio >= 0.3) {
            grade = 'GOOD'; points = 100; color = '#00e5ff'; goodCount++;
            Sound.rhythmGood();
        } else {
            grade = 'MISS'; points = 0; missCount++;
            hp -= 4;
            combo = 0;
            Sound.rhythmMiss();
        }

        if (points > 0) {
            combo++;
            if (combo > maxCombo) maxCombo = combo;
            score += Math.floor(points * getComboMultiplier());
            if (grade === 'PERFECT') hp = Math.min(100, hp + 2);
            else if (grade === 'GREAT') hp = Math.min(100, hp + 1);
        }

        hitEffects.push({ x: OFFSET_X + lane * LANE_W + LANE_W/2, y: HIT_Y, text: grade, color, timer: 30 });
        spawnHitParticles(OFFSET_X + lane * LANE_W + LANE_W/2, HIT_Y, color);

        if (hp <= 0) { hp = 0; gameOver(); }
    }
}

function spawnHitParticles(x, y, color) {
    for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = Math.random() * 5 + 2;
        particles.push({ x, y, vx: Math.cos(a)*s, vy: Math.sin(a)*s - 2, life: 25, maxLife: 25, color, size: Math.random()*3+1 });
    }
}

// ─── Update ───
function updateNotes() {
    const p = currentPhaseInfo || getPhase(0);
    const tolerance = p.tolerance;

    for (let i = notes.length - 1; i >= 0; i--) {
        const n = notes[i];

        // Reverse notes move upward
        if (n.type === 'reverse') {
            n.y -= n.speed;
        } else {
            n.y += n.speed;
        }

        if (n.hit && n.type !== 'hold') { notes.splice(i, 1); continue; }
        if (n.hit && n.type === 'hold' && n.holdComplete) { notes.splice(i, 1); continue; }

        // Hold note logic
        if (n.type === 'hold' && n.holdStarted && !n.holdComplete) {
            if (laneHeld[n.lane]) {
                n.holdProgress += n.speed;
                // Spawn hold particles
                if (frameCount % 3 === 0) {
                    const x = OFFSET_X + n.lane * LANE_W + LANE_W/2;
                    particles.push({ x: x + (Math.random()-0.5)*10, y: HIT_Y, vx: (Math.random()-0.5)*2, vy: -Math.random()*3, life: 12, maxLife: 12, color: LANE_COLORS[n.lane], size: 2 });
                }
            } else {
                // Released - handled in checkHoldRelease
            }

            // Hold note head has fully passed
            if (n.y > HIT_Y + n.holdLength + 20) {
                if (!n.holdComplete) {
                    // Auto-complete if still holding
                    if (laneHeld[n.lane]) {
                        checkHoldRelease(n.lane);
                    } else {
                        // Missed hold
                        n.holdComplete = true;
                        n.hit = true;
                        totalNotes++;
                        missCount++;
                        combo = 0;
                        hp -= 4;
                        hitEffects.push({ x: OFFSET_X + n.lane * LANE_W + LANE_W/2, y: HIT_Y, text: 'MISS', color: '#ff1744', timer: 25 });
                        Sound.rhythmMiss();
                        if (hp <= 0) { hp = 0; gameOver(); }
                    }
                }
                notes.splice(i, 1);
                continue;
            }
            continue;
        }

        // Missed normal/golden note (moving downward past hit zone)
        if (n.type !== 'hold' && n.type !== 'reverse' && n.y > HIT_Y + tolerance) {
            combo = 0;
            missCount++;
            totalNotes++;
            hp -= 4;
            hitEffects.push({ x: OFFSET_X + n.lane * LANE_W + LANE_W/2, y: HIT_Y, text: 'MISS', color: '#ff1744', timer: 25 });
            Sound.rhythmMiss();
            notes.splice(i, 1);
            if (hp <= 0) { hp = 0; gameOver(); }
            continue;
        }

        // Missed reverse note (moving upward past hit zone)
        if (n.type === 'reverse' && n.y < HIT_Y - tolerance) {
            combo = 0;
            missCount++;
            totalNotes++;
            hp -= 4;
            hitEffects.push({ x: OFFSET_X + n.lane * LANE_W + LANE_W/2, y: HIT_Y, text: 'MISS', color: '#ff1744', timer: 25 });
            Sound.rhythmMiss();
            notes.splice(i, 1);
            if (hp <= 0) { hp = 0; gameOver(); }
            continue;
        }

        // Remove reverse notes that went off screen top
        if (n.type === 'reverse' && n.y < -40) {
            notes.splice(i, 1);
            continue;
        }

        // Missed hold note that was never started
        if (n.type === 'hold' && !n.holdStarted && (n.y + n.holdLength) > HIT_Y + tolerance) {
            combo = 0;
            missCount++;
            totalNotes++;
            hp -= 4;
            hitEffects.push({ x: OFFSET_X + n.lane * LANE_W + LANE_W/2, y: HIT_Y, text: 'MISS', color: '#ff1744', timer: 25 });
            Sound.rhythmMiss();
            notes.splice(i, 1);
            if (hp <= 0) { hp = 0; gameOver(); }
        }
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.1; p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

// ─── Draw ───
function drawLanes() {
    const p = currentPhaseInfo || getPhase(0);
    const beatPulse = Math.sin(frameCount * (p.bpm / 60) * Math.PI / 30);

    for (let i = 0; i < LANES; i++) {
        const x = OFFSET_X + i * LANE_W;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(x, 0, LANE_W, canvas.height);

        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }

    // Hit zone with BPM pulse
    const pulseAlpha = 0.05 + Math.max(0, beatPulse) * 0.06;
    ctx.fillStyle = `rgba(255,255,255,${pulseAlpha})`;
    ctx.fillRect(OFFSET_X, HIT_Y - 22, TOTAL_W, 44);

    // Hit line
    const lineAlpha = 0.3 + Math.max(0, beatPulse) * 0.3;
    ctx.strokeStyle = `rgba(255,255,255,${lineAlpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(OFFSET_X, HIT_Y); ctx.lineTo(OFFSET_X + TOTAL_W, HIT_Y); ctx.stroke();

    // Lane buttons
    for (let i = 0; i < LANES; i++) {
        const x = OFFSET_X + i * LANE_W + LANE_W/2;
        const flash = laneFlash[i] > 0;

        if (flash) {
            ctx.fillStyle = LANE_COLORS[i] + '20';
            ctx.fillRect(OFFSET_X + i * LANE_W, 0, LANE_W, canvas.height);
            laneFlash[i]--;
        }

        // Held lane glow
        if (laneHeld[i]) {
            ctx.fillStyle = LANE_COLORS[i] + '10';
            ctx.fillRect(OFFSET_X + i * LANE_W, 0, LANE_W, canvas.height);
        }

        ctx.beginPath();
        ctx.arc(x, HIT_Y, 16, 0, Math.PI * 2);
        ctx.strokeStyle = flash || laneHeld[i] ? LANE_COLORS[i] : 'rgba(255,255,255,0.2)';
        ctx.lineWidth = flash || laneHeld[i] ? 3 : 1;
        if (flash) { ctx.shadowColor = LANE_COLORS[i]; ctx.shadowBlur = 15; }
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.fillStyle = flash || laneHeld[i] ? LANE_COLORS[i] : 'rgba(255,255,255,0.3)';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(LANE_LABELS[i], x, HIT_Y + 5);
    }
}

function drawNotes() {
    for (const n of notes) {
        if (n.hit && n.type !== 'hold') continue;
        if (n.hit && n.holdComplete) continue;

        const x = OFFSET_X + n.lane * LANE_W + LANE_W/2;
        const laneColor = LANE_COLORS[n.lane];

        // Draw reverse notes (come from bottom, different color)
        if (n.type === 'reverse') {
            const color = '#ff6600'; // orange to distinguish from normal
            const proximity = 1 - Math.abs(n.y - HIT_Y) / canvas.height;
            ctx.shadowColor = color;
            ctx.shadowBlur = 4 + proximity * 14;
            ctx.fillStyle = color;
            ctx.beginPath();
            // Draw as a diamond/arrow shape pointing up
            ctx.moveTo(x, n.y - 10);
            ctx.lineTo(x + LANE_W/2 - 8, n.y + 6);
            ctx.lineTo(x - LANE_W/2 + 8, n.y + 6);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            // Up arrow indicator
            if (frameCount % 8 < 4) {
                ctx.fillStyle = '#fff';
                ctx.globalAlpha = 0.8;
                ctx.font = '8px monospace';
                ctx.textAlign = 'center';
                ctx.fillText('▲', x, n.y + 3);
                ctx.globalAlpha = 1;
            }
            ctx.shadowBlur = 0;
            continue;
        }

        if (n.type === 'hold') {
            // Draw hold tail
            const tailTop = n.y;
            const tailBottom = n.y + n.holdLength;
            const drawTop = Math.max(0, tailTop);
            const drawBottom = Math.min(canvas.height, tailBottom);

            if (drawBottom > drawTop) {
                // Tail gradient
                const grad = ctx.createLinearGradient(0, drawTop, 0, drawBottom);
                grad.addColorStop(0, laneColor + '40');
                grad.addColorStop(1, laneColor + 'AA');
                ctx.fillStyle = grad;
                ctx.fillRect(x - LANE_W/2 + 14, drawTop, LANE_W - 28, drawBottom - drawTop);

                // Tail border
                ctx.strokeStyle = laneColor + '60';
                ctx.lineWidth = 1;
                ctx.strokeRect(x - LANE_W/2 + 14, drawTop, LANE_W - 28, drawBottom - drawTop);
            }

            // Hold head (bottom of hold)
            const headY = tailBottom;
            if (headY > -20 && headY < canvas.height + 20) {
                const proximity = 1 - Math.abs(headY - HIT_Y) / canvas.height;
                ctx.shadowColor = laneColor;
                ctx.shadowBlur = 6 + proximity * 12;
                ctx.fillStyle = laneColor;
                ctx.beginPath();
                ctx.roundRect(x - LANE_W/2 + 8, headY - 8, LANE_W - 16, 16, 4);
                ctx.fill();

                // Hold indicator
                ctx.fillStyle = '#fff';
                ctx.font = 'bold 8px monospace';
                ctx.textAlign = 'center';
                ctx.fillText('HOLD', x, headY + 3);
            }

            // If being held, draw progress fill
            if (n.holdStarted && !n.holdComplete) {
                const progressY = tailBottom - n.holdProgress;
                const fillTop = Math.max(drawTop, progressY);
                if (tailBottom > fillTop) {
                    ctx.fillStyle = laneColor + '50';
                    ctx.fillRect(x - LANE_W/2 + 14, fillTop, LANE_W - 28, tailBottom - fillTop);
                }
            }

            ctx.shadowBlur = 0;
        } else {
            // Normal / golden note
            const color = n.type === 'golden' ? '#ffea00' : laneColor;
            const proximity = 1 - Math.abs(n.y - HIT_Y) / canvas.height;
            ctx.shadowColor = color;
            ctx.shadowBlur = 4 + proximity * 14;

            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.roundRect(x - LANE_W/2 + 8, n.y - 8, LANE_W - 16, 16, 4);
            ctx.fill();

            if (n.type === 'golden') {
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 1.5;
                ctx.stroke();
                // Sparkle
                if (frameCount % 6 < 3) {
                    ctx.fillStyle = '#fff';
                    ctx.globalAlpha = 0.7;
                    ctx.font = '10px monospace';
                    ctx.textAlign = 'center';
                    ctx.fillText('★', x, n.y + 4);
                    ctx.globalAlpha = 1;
                }
            }
        }
    }
    ctx.shadowBlur = 0;
}

function drawEffects() {
    for (let i = hitEffects.length - 1; i >= 0; i--) {
        const e = hitEffects[i];
        const alpha = e.timer / 30;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = e.color;
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(e.text, e.x, e.y - (30 - e.timer) * 1.5);
        e.timer--;
        if (e.timer <= 0) hitEffects.splice(i, 1);
    }
    ctx.globalAlpha = 1;
}

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size/2, p.y - p.size/2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
}

function drawUI() {
    const p = currentPhaseInfo || getPhase(0);

    // Score
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(score.toString().padStart(8, '0'), 10, 30);

    // Combo
    if (combo >= 5) {
        const pulse = 1 + Math.sin(frameCount * 0.15) * 0.1;
        ctx.save();
        ctx.translate(canvas.width / 2, 55);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = combo >= 50 ? '#ffea00' : combo >= 20 ? '#76ff03' : '#00e5ff';
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 10;
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${combo} COMBO`, 0, 0);
        ctx.shadowBlur = 0;
        ctx.restore();

        const mult = getComboMultiplier();
        if (mult > 1) {
            ctx.fillStyle = '#ffea00';
            ctx.font = '10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`x${mult.toFixed(1)}`, canvas.width/2, 72);
        }
    }

    // HP bar
    const hpW = canvas.width - 20;
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(10, canvas.height - 25, hpW, 8);
    const hpColor = hp > 60 ? '#00e5ff' : hp > 30 ? '#ffea00' : '#ff1744';
    ctx.fillStyle = hpColor;
    ctx.shadowColor = hpColor;
    ctx.shadowBlur = 4;
    ctx.fillRect(10, canvas.height - 25, hpW * (hp / 100), 8);
    ctx.shadowBlur = 0;

    // Phase indicator
    ctx.fillStyle = '#555';
    ctx.font = '8px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`PHASE ${p.phase} | BPM ${p.bpm}`, canvas.width - 10, 20);

    // Elapsed time
    const elapsed = ((performance.now() - startTime) / 1000).toFixed(1);
    ctx.fillText(`${elapsed}s`, canvas.width - 10, 32);

    // Speed burst indicator
    if (speedBurstActive) {
        ctx.fillStyle = '#ff6600';
        ctx.shadowColor = '#ff6600';
        ctx.shadowBlur = 10;
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('⚡ SPEED BURST ⚡', canvas.width / 2, 20);
        ctx.shadowBlur = 0;
    }
}

// ─── Screens ───
function drawMenuScreen() {
    GameUI.tick();
    const controlLines = [
        'D  F  J  K  = HIT LANES',
        'HOLD NOTES: PRESS & HOLD',
        'TOUCH LANES ON MOBILE',
    ];
    GameUI.drawMenu(ctx, 400, 650, {
        title: 'NEON RHYTHM',
        subtitle: 'TIMING ARCADE',
        color: '#ff1744',
        icon: '🎵',
        controlLines,
    });
}

function drawGameOverScreen() {
    GameUI.tick();
    const accuracy = totalNotes > 0 ? ((perfectCount * 1 + greatCount * 0.8 + goodCount * 0.5) / totalNotes * 100) : 0;

    let grade, gradeColor;
    if (score >= 20000) { grade = 'S+'; gradeColor = '#ffea00'; }
    else if (score >= 15000) { grade = 'S'; gradeColor = '#ffea00'; }
    else if (score >= 10000) { grade = 'A'; gradeColor = '#76ff03'; }
    else if (score >= 6000) { grade = 'B'; gradeColor = '#00e5ff'; }
    else if (score >= 3000) { grade = 'C'; gradeColor = '#ff9100'; }
    else { grade = 'D'; gradeColor = '#ff1744'; }

    const stats = [
        `ACCURACY: ${accuracy.toFixed(1)}%`,
        `MAX COMBO: ${maxCombo}`,
        `PERFECT: ${perfectCount}  GREAT: ${greatCount}`,
        `GOOD: ${goodCount}  MISS: ${missCount}`,
    ];

    GameUI.drawGameOver(ctx, 400, 650, {
        score,
        stats,
        grade,
        gradeColor,
        color: '#ff1744',
    });
}

// ─── Game Flow ───
function startGame() {
    notes = []; particles = []; hitEffects = [];
    score = 0; combo = 0; maxCombo = 0; hp = 100;
    totalNotes = 0; perfectCount = 0; greatCount = 0; goodCount = 0; missCount = 0;
    frameCount = 0; spawnAccum = 0;
    speedBurstActive = false; speedBurstTimer = 0; speedBurstCooldown = 0;
    startTime = performance.now();
    currentPhaseInfo = getPhase(0);
    for (let i = 0; i < LANES; i++) { laneHeld[i] = false; laneFlash[i] = 0; }
    gameState = STATE.PLAYING;
    Sound.gameStart();
}

function gameOver() {
    gameState = STATE.GAMEOVER;
    Sound.death();
    ArcadeSystem.submitScore('neon-rhythm', score);
}

// ─── Main Loop ───
let lastTime = performance.now();

function gameLoop() {
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.05); // cap delta
    lastTime = now;
    frameCount++;

    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    switch (gameState) {
        case STATE.GUIDE:
            GameGuide.drawGuide(ctx, canvas, 'neon-rhythm');
            break;
        case STATE.MENU:
            drawMenuScreen();
            break;
        case STATE.PLAYING:
            generateNotes(dt);
            updateNotes();
            updateParticles();
            drawLanes();
            drawNotes();
            drawParticles();
            drawEffects();
            drawUI();
            break;
        case STATE.GAMEOVER:
            drawGameOverScreen();
            break;
    }

    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

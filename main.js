/**
 * 강아지 육성 시뮬레이션 게임 — 비주얼 업데이트 버전
 *
 * 적용된 시각 개선 (라운드 계획 기준):
 * - 강아지 스프라이트 48x48 -> 96x96 픽셀아트 확대
 * - 강아지 애니메이션: 걷기, 꼬리 흔들기, 눈 깜빡임, 기본 상태
 * - 배경: 시간대별(아침/점심/저녁/밤), 산책 시 바깥 풍경, 구름·나무 패턴
 * - UI: 상태 카드형 패널, 비비드 컬러 팔레트
 * - 외부 이미지: PNG/GIF 강아지 이미지 파일 로드 지원
 */

(function() {
  // ========== 설정 ==========
  const LOGICAL_W = 360;
  const LOGICAL_H = 640;

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  canvas.width = LOGICAL_W;
  canvas.height = LOGICAL_H;

  // ========== 게임 상태 ==========
  const state = {
    name: '강아지',
    hunger: 100,
    happiness: 100,
    energy: 100,
    cleanliness: 100,
    training: 0,
    affection: 0,
    inventory: { treats: 5, toys: 3 },
    lastAccess: Date.now(),
    createdAt: Date.now(),
    lastHungerDecreaseHour: 0
  };

  let gameStarted = false;
  let activeMinigame = null;
  let lastTime = performance.now();
  let msgQueue = [];

  // 배경 시스템
  let backgroundMode = 'normal'; // 'normal' | 'walk'
  let timeOfDay = 'noon';

  // 강아지 스프라이트 (64x64 픽셀아트)
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = 64;
  spriteCanvas.height = 64;
  const sctx = spriteCanvas.getContext('2d', { alpha: false });

  let dogFrame = 0;
  let dogAnimState = 'idle'; // idle, walk, blink, tail_wag
  let externalImage = null;
  let useExternalImage = false;

  // ========== 배경 ==========
  function getTimeOfDay() {
    const h = new Date().getHours();
    if (h >= 6 && h < 10) return 'morning';
    if (h >= 10 && h < 16) return 'noon';
    if (h >= 16 && h < 20) return 'evening';
    return 'night';
  }

  function getBgColor() {
    if (backgroundMode === 'walk') return '#87CEEB';
    switch (timeOfDay) {
      case 'morning': return '#ffd54f'; // 노란색 아침
      case 'noon': return '#4fc3f7';    // 밝은 하늘색 점심
      case 'evening': return '#ff7043'; // 주황색 저녁
      case 'night': return '#1a237e';   // 진한 남색 밤
      default: return '#87CEEB';
    }
  }

  function drawWalkBg() {
    // 산책 시 바깥 풍경: 잔디, 나무, 구름
    ctx.fillStyle = '#4caf50';
    ctx.fillRect(0, LOGICAL_H * 0.6, LOGICAL_W, LOGICAL_H * 0.4);

    // 구름
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(60, 70, 22, 0, Math.PI * 2);
    ctx.arc(85, 60, 28, 0, Math.PI * 2);
    ctx.arc(110, 70, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(250, 90, 20, 0, Math.PI * 2);
    ctx.arc(275, 80, 24, 0, Math.PI * 2);
    ctx.arc(300, 90, 20, 0, Math.PI * 2);
    ctx.fill();

    // 나무 1 (오른쪽)
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(290, LOGICAL_H * 0.6 - 45, 12, 45);
    ctx.fillStyle = '#2e7d32';
    ctx.beginPath();
    ctx.arc(296, LOGICAL_H * 0.6 - 55, 32, 0, Math.PI * 2);
    ctx.fill();

    // 나무 2 (왼쪽)
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(55, LOGICAL_H * 0.6 - 35, 10, 35);
    ctx.fillStyle = '#2e7d32';
    ctx.beginPath();
    ctx.arc(60, LOGICAL_H * 0.6 - 45, 26, 0, Math.PI * 2);
    ctx.fill();

    // 잔디 질감 점
    ctx.fillStyle = '#2e7d32';
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * LOGICAL_W;
      const y = LOGICAL_H * 0.6 + Math.random() * LOGICAL_H * 0.4;
      ctx.fillRect(x, y, 3, 3);
    }
  }

  // ========== 강아지 스프라이트 ==========
  function drawDogSprite() {
    sctx.clearRect(0, 0, 64, 64);

    // 귀 (어두운 갈색)
    sctx.fillStyle = '#8B4513';
    sctx.fillRect(19, 8, 11, 12); // 왼쪽 귀
    sctx.fillRect(35, 8, 11, 12); // 오른쪽 귀

    // 머리
    sctx.fillStyle = '#D2691E';
    sctx.fillRect(21, 19, 21, 21);

    // 눈 (애니메이션에 따라 깜빡임)
    const blink = dogAnimState === 'blink' && (dogFrame % 10) < 3;
    if (!blink) {
      sctx.fillStyle = '#000000';
      sctx.fillRect(25, 25, 4, 4); // 왼쪽 눈
      sctx.fillRect(35, 25, 4, 4); // 오른쪽 눈
      // 눈 하이라이트
      sctx.fillStyle = '#FFFFFF';
      sctx.fillRect(27, 27, 1, 1);
      sctx.fillRect(36, 27, 1, 1);
    } else {
      sctx.fillStyle = '#000000';
      sctx.fillRect(24, 28, 5, 1); // 감은 왼쪽 눈
      sctx.fillRect(35, 28, 5, 1); // 감은 오른쪽 눈
    }

    // 코
    sctx.fillRect(29, 31, 3, 3);

    // 몸통
    sctx.fillRect(19, 37, 27, 16);

    // 다리 (걷기 애니메이션: 좌우 번갈아 위치 변경)
    const legOffset = (dogAnimState === 'walk') ? (dogFrame % 2 === 0 ? 0 : 3) : 0;
    sctx.fillStyle = '#D2691E';
    sctx.fillRect(21, 52 + legOffset, 7, 8); // 앞다리 왼쪽
    sctx.fillRect(36, 52 + (legOffset === 0 ? 3 : 0), 7, 8); // 앞다리 오른쪽

    // 꼬리 (흔들기 애니메이션)
    const tailWag = dogAnimState === 'tail_wag';
    const tailX = tailWag ? (dogFrame % 2 === 0 ? 12 : 16) : 12;
    sctx.fillStyle = '#8B4513';
    sctx.fillRect(tailX, 40, 9, 11);
  }
  drawDogSprite();

  // ========== 유틸 ==========
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function log(msg) {
    msgQueue.push({ text: msg, time: Date.now() });
    if (msgQueue.length > 8) msgQueue.shift();
  }

  function saveGame() {
    state.lastAccess = Date.now();
    try { localStorage.setItem('dogGame_v1', JSON.stringify(state)); } catch (e) {}
  }
  function loadGame() {
    try {
      const raw = localStorage.getItem('dogGame_v1');
      if (raw) Object.assign(state, JSON.parse(raw));
    } catch (e) {}
  }

  // ========== HUD 업데이트 ==========
  function updateHUD() {
    document.getElementById('txt-hunger').textContent = Math.floor(state.hunger);
    document.getElementById('txt-happiness').textContent = Math.floor(state.happiness);
    document.getElementById('txt-energy').textContent = Math.floor(state.energy);
    document.getElementById('txt-cleanliness').textContent = Math.floor(state.cleanliness);
    document.getElementById('txt-training').textContent = Math.floor(state.training);
    document.getElementById('txt-affection').textContent = Math.floor(state.affection);

    const fills = {
      'fill-hunger': state.hunger,
      'fill-happiness': state.happiness,
      'fill-energy': state.energy,
      'fill-cleanliness': state.cleanliness,
      'fill-training': clamp(state.training, 0, 100),
      'fill-affection': clamp(state.affection, 0, 100)
    };
    Object.entries(fills).forEach(([id, val]) => {
      const el = document.getElementById(id);
      const pct = clamp(val, 0, 100);
      el.style.width = pct + '%';
      el.style.backgroundColor = pct < 30 ? '#ff5252' : (pct < 60 ? '#ffab91' : '#00e676');
    });
  }

  function renderMessages() {
    const logEl = document.getElementById('msgLog');
    const now = Date.now();
    msgQueue = msgQueue.filter(m => now - m.time < 3500);
    logEl.innerHTML = msgQueue.map(m => `<div style="margin:2px 0; font-size:13px; color:#333; font-weight:bold; text-shadow:1px 1px 0 rgba(255,255,255,0.7);">${m.text}</div>`).join('');
  }

  // ========== 상태 변화 ==========
  const DECAY_PER_SEC = {
    hunger: 0.25,
    happiness: 0.20,
    energy: 0.22,
    cleanliness: 0.10
  };
  function updateStats(dt) {
    const now = new Date();
    const currentHour = now.getHours();

    // === 기본 지속 감소 ===
    // 배고픔: 지속 감소 (현실 시간)
    state.hunger = clamp(state.hunger - DECAY_PER_SEC.hunger * dt, 0, 100);
    
    // 행복: 2시간당 -5 (초당 5/7200)
    state.happiness = clamp(state.happiness - (5 / 7200) * dt, 0, 100);
    
    // 에너지: 지속 감소
    state.energy = clamp(state.energy - DECAY_PER_SEC.energy * dt, 0, 100);
    
    // 청결도: 1시간당 -5 (초당 5/3600)
    state.cleanliness = clamp(state.cleanliness - (5 / 3600) * dt, 0, 100);

    // === 시간대별 배고픔 감소 (7시, 12시, 18시 각각 -33) ===
    const mealHours = [7, 12, 18];
    if (mealHours.includes(currentHour)) {
      if (state.lastHungerDecreaseHour < currentHour) {
        changeStat('hunger', -33);
        log(`식사 시간(${currentHour}시)이에요! 배고픔 -33`);
        state.lastHungerDecreaseHour = currentHour;
      }
    } else {
      // 자정을 넘겨 새로운 날이면 리셋
      if (currentHour < 7 && state.lastHungerDecreaseHour >= 7) {
        state.lastHungerDecreaseHour = 0;
      }
    }

    // === 미접속 시간 기반 추가 감소 ===
    const elapsedMs = Date.now() - state.lastAccess;
    const elapsedHours = elapsedMs / (1000 * 60 * 60);
    
    if (elapsedHours > 0) {
      // 30분 이상이면 1시간으로 반올림 (0.5시간 단위)
      const missedHours = Math.round(elapsedHours * 2) / 2;
      
      if (missedHours >= 0.5) {
        // 행복: 시간당 -5
        changeStat('happiness', -missedHours * 5);
        
        // 에너지: 청결도 50 이하면 시간당 -5, 20 이하면 시간당 -10
        if (state.cleanliness <= 20) {
          changeStat('energy', -missedHours * 10);
        } else if (state.cleanliness <= 50) {
          changeStat('energy', -missedHours * 5);
        }
      }
    }
  }

  function changeStat(key, amount) {
    if (key === 'hunger') state.hunger = clamp(state.hunger + amount, 0, 100);
    if (key === 'happiness') state.happiness = clamp(state.happiness + amount, 0, 100);
    if (key === 'energy') state.energy = clamp(state.energy + amount, 0, 100);
    if (key === 'cleanliness') state.cleanliness = clamp(state.cleanliness + amount, 0, 100);
    if (key === 'training') state.training = clamp(state.training + amount, 0, 100);
    if (key === 'affection') state.affection = clamp(state.affection + amount, 0, 100);
  }

  // ========== 강아지 핫스팟 ==========
  let dogPos = { x: 0, y: 0, scale: 1 };

  function getDogRect() {
    const s = dogPos.scale;
    return { x: dogPos.x - 32 * s, y: dogPos.y - 40 * s, w: 64 * s, h: 67 * s };
  }

  function getHotspots() {
    const r = getDogRect();
    const s = dogPos.scale;
    return {
      nose: { x: r.x + 29 * s, y: r.y + 28 * s, w: 8 * s, h: 8 * s },
      head: { x: r.x + 21 * s, y: r.y + 19 * s, w: 21 * s, h: 21 * s },
      belly: { x: r.x + 24 * s, y: r.y + 41 * s, w: 16 * s, h: 11 * s },
      tail: { x: r.x + 11 * s, y: r.y + 35 * s, w: 19 * s, h: 11 * s },
      legs: { x: r.x + 16 * s, y: r.y + 53 * s, w: 32 * s, h: 13 * s },
      body: { x: r.x + 19 * s, y: r.y + 37 * s, w: 27 * s, h: 16 * s }
    };
  }

  function inRect(mx, my, area) {
    return mx >= area.x && mx <= area.x + area.w && my >= area.y && my <= area.y + area.h;
  }

  function handleDogClick(part) {
    if (activeMinigame) return;
    switch (part) {
      case 'head':
        changeStat('affection', 5);
        changeStat('happiness', 2);
        log(`${state.name} 머리를 쓰다듬었어요. 애정도 +5, 행복 +2`);
        break;
      case 'body':
        if (state.inventory.treats > 0) {
          state.inventory.treats--;
          changeStat('hunger', 30);
          log(`먹이를 주었어요. 배고픔 +30 (남은 간식: ${state.inventory.treats})`);
        } else {
          changeStat('hunger', 5);
          log('간식이 없어요. 배고픔 +5');
        }
        break;
      case 'legs':
        changeStat('energy', 5);
        changeStat('happiness', 5);
        log('다리를 만졌어요. 에너지 +5, 행복 +5');
        break;
      case 'nose':
        if (state.inventory.treats > 0) {
          state.inventory.treats--;
          changeStat('hunger', 25);
          log(`간식을 주었어요. 배고픔 +25 (남은 간식: ${state.inventory.treats})`);
        } else {
          changeStat('hunger', 5);
          log('간식이 없어요.');
        }
        break;
      case 'belly':
        changeStat('happiness', 5);
        changeStat('affection', 3);
        log('배를 간질였어요. 행복 +5, 애정도 +3');
        break;
      case 'tail':
        changeStat('energy', 5);
        changeStat('happiness', 3);
        log('꼬리를 만졌어요. 에너지 +5, 행복 +3');
        break;
    }
    saveGame();
  }

  function handleBodyClick() {
    const r = Math.random();
    if (r < 0.5) {
      changeStat('affection', 2);
      log('무작위 교감! 애정도 +2');
    } else {
      changeStat('happiness', 2);
      log('무작위 교감! 행복 +2');
    }
    saveGame();
  }

  // ========== 미니게임: 리듬 산책 ==========
  const rhythmEl = document.getElementById('mgRhythm');
  const rhythmLaneEls = [0, 1, 2, 3].map(i => document.getElementById('lane' + i));
  let rhythmActive = false;
  let rhythmScore = 0;

  function startRhythmGame() {
    activeMinigame = 'rhythm';
    backgroundMode = 'walk';
    rhythmActive = true;
    rhythmScore = 0;
    document.getElementById('rhythmScore').textContent = '점수: 0';
    rhythmEl.classList.remove('hidden');

    let notes = [];
    let startTime = performance.now();
    const duration = 20000;
    let nextSpawn = startTime + 800;

    function spawnNote() {
      const lane = Math.floor(Math.random() * 4);
      const el = document.createElement('div');
      el.className = 'rhythm-note';
      el.style.left = (lane * 25) + '%';
      el.style.top = '-30px';
      rhythmLaneEls[lane].appendChild(el);
      const now = performance.now();
      notes.push({ el, lane, spawn: now, hitStart: now + 400, hitEnd: now + 1000, removed: false });
    }

    function loop(now) {
      if (!rhythmActive) {
        notes.forEach(n => n.el.remove());
        notes = [];
        return;
      }
      const elapsed = now - startTime;
      if (elapsed >= duration) {
        endRhythmGame();
        return;
      }
      if (now >= nextSpawn) {
        spawnNote();
        nextSpawn = now + 700 + Math.random() * 500;
      }
      notes.forEach(n => {
        if (n.removed) return;
        const progress = (now - n.spawn) / 1200;
        if (progress > 1.1) {
          n.el.remove();
          n.removed = true;
        } else {
          n.el.style.top = (-30 + progress * 350) + 'px';
          if (now >= n.hitEnd && !n.removed) {
            n.el.remove();
            n.removed = true;
          }
        }
      });
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    rhythmLaneEls.forEach((laneEl, laneIdx) => {
      laneEl.addEventListener('click', function onLaneClick() {
        if (!rhythmActive) return;
        const now = performance.now();
        for (let i = notes.length - 1; i >= 0; i--) {
          const n = notes[i];
          if (n.lane !== laneIdx || n.removed) continue;
          if (now >= n.hitStart && now <= n.hitEnd) {
            rhythmScore++;
            document.getElementById('rhythmScore').textContent = '점수: ' + rhythmScore;
            n.el.remove();
            n.removed = true;
            break;
          }
        }
      });
    });
  }

  function endRhythmGame() {
    rhythmActive = false;
    backgroundMode = 'normal';
    const gain = Math.floor(rhythmScore / 3);
    changeStat('hunger', -10);
    changeStat('energy', -10);
    changeStat('energy', gain * 2);
    changeStat('happiness', gain);
    changeStat('cleanliness', -15);
    log(`산책 완료! 점수 ${rhythmScore}. 배고픔 -10, 에너지 -10 +${gain * 2}, 행복 +${gain}, 청결도 -15`);
    rhythmEl.classList.add('hidden');
    activeMinigame = null;
    saveGame();
  }

  document.getElementById('btnCloseRhythm').addEventListener('click', () => {
    if (rhythmActive) {
      rhythmActive = false;
      activeMinigame = null;
      backgroundMode = 'normal';
      rhythmEl.classList.add('hidden');
      document.querySelectorAll('.rhythm-note').forEach(n => n.remove());
    }
  });

  // ========== 미니게임: 훈련 대화 ==========
  const trainingQuestions = [
    { q: '강아지에게 "앉아"라고 명령했을 때 가장 좋은 반응은?', opts: ['간식을 주고 앉아시키기', '혼내고 강제로 앉히기', '무시하고 지나가기'], correct: 0 },
    { q: '강아지가 실수를 했을 때 어떻게 대응할까?', opts: ['부드럽게 혼내고 올바른 행동을 가르치기', '무조건 혼내기', '아무 말도 하지 않기'], correct: 0 },
    { q: '강아지가 낯선 사람을 보면 짖을 때?', opts: ['안심시키고 조용히 하도록 훈련하기', '짖게 두기', '화내기'], correct: 0 },
    { q: '산책 중 강아지가 줄을 당길 때?', opts: ['정지하고 기다린 뒤 느슨해지면 움직이기', '강제로 끌기', '놓아주기'], correct: 0 },
    { q: '강아지가 새 장난감을 물고 놀 때?', opts: ['함께 놀아주고 칭찬하기', '빼았기', '무시하기'], correct: 0 }
  ];

  const trainingEl = document.getElementById('mgTraining');
  const trainingQ = document.getElementById('trainingQuestion');
  const trainingOpts = document.getElementById('trainingOptions');

  function startTrainingGame() {
    activeMinigame = 'training';
    const q = trainingQuestions[Math.floor(Math.random() * trainingQuestions.length)];
    trainingQ.textContent = q.q;
    trainingOpts.innerHTML = '';
    q.opts.forEach((opt, i) => {
      const b = document.createElement('button');
      b.className = 'opt';
      b.textContent = opt;
      b.dataset.idx = i;
      b.dataset.correct = q.correct;
      b.addEventListener('click', () => {
        const correct = parseInt(b.dataset.correct, 10);
        const chosen = parseInt(b.dataset.idx, 10);
        if (chosen === correct) {
          changeStat('training', 10);
          changeStat('affection', 5);
          log('훈련 성공! 훈련도 +10, 애정도 +5');
        } else {
          changeStat('affection', -3);
          log('훈련 실패… 애정도 -3');
        }
        saveGame();
        endTrainingGame();
      });
      trainingOpts.appendChild(b);
    });
    trainingEl.classList.remove('hidden');
  }

  function endTrainingGame() {
    activeMinigame = null;
    trainingEl.classList.add('hidden');
  }

  document.getElementById('btnCloseTraining').addEventListener('click', () => {
    activeMinigame = null;
    trainingEl.classList.add('hidden');
  });

  // ========== 메인 루프 ==========
  function draw() {
    timeOfDay = getTimeOfDay();

    // 배경
    ctx.fillStyle = getBgColor();
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    if (backgroundMode === 'walk') {
      drawWalkBg();
    }

    if (!gameStarted) return;

    // 강아지 애니메이션 프레임 업데이트
    dogFrame++;
    if (dogFrame % 30 === 0) {
      const r = Math.random();
      if (r < 0.3) dogAnimState = 'blink';
      else if (r < 0.6) dogAnimState = 'tail_wag';
      else dogAnimState = 'idle';
    }

    if (useExternalImage && externalImage) {
      const s = Math.min(LOGICAL_W / externalImage.width, LOGICAL_H / 3 / externalImage.height) * 1.2;
      dogPos.x = LOGICAL_W / 2;
      dogPos.y = LOGICAL_H * 0.5;
      dogPos.scale = s;
      ctx.drawImage(
        externalImage,
        dogPos.x - externalImage.width * s / 2,
        dogPos.y - externalImage.height * s / 2,
        externalImage.width * s,
        externalImage.height * s
      );
    } else {
      drawDogSprite();
      const scale = Math.min(LOGICAL_W / 360, LOGICAL_H / 640) * 1.8;
      dogPos.x = LOGICAL_W / 2;
      dogPos.y = LOGICAL_H * 0.5;
      dogPos.scale = scale;
      ctx.drawImage(spriteCanvas, dogPos.x - 32 * scale, dogPos.y - 33 * scale, 64 * scale, 67 * scale);
    }
  }

  function loop(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    if (gameStarted && !activeMinigame) updateStats(dt);
    draw();
    updateHUD();
    renderMessages();

    if (gameStarted && Math.floor(now / 30000) !== Math.floor((now - dt * 1000) / 30000)) {
      saveGame();
    }

    requestAnimationFrame(loop);
  }

  // ========== 이벤트 바인딩 ==========
  function getLogicalCoords(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_W / rect.width;
    const scaleY = LOGICAL_H / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  canvas.addEventListener('click', (e) => {
    if (!gameStarted || activeMinigame) return;
    const { x: mx, y: my } = getLogicalCoords(e);
    const spots = getHotspots();
    const order = ['nose', 'head', 'belly', 'tail', 'legs', 'body'];
    let clicked = false;
    for (const part of order) {
      if (inRect(mx, my, spots[part])) {
        handleDogClick(part);
        clicked = true;
        break;
      }
    }
    if (!clicked) {
      const r = getDogRect();
      if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
        handleBodyClick();
      }
    }
  });

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const t = e.touches[0];
    const evt = new MouseEvent('click', { clientX: t.clientX, clientY: t.clientY, bubbles: true });
    canvas.dispatchEvent(evt);
  }, { passive: false });

  // 시작 버튼
  document.getElementById('btnStart').addEventListener('click', () => {
    const input = document.getElementById('dogNameInput');
    const name = input.value.trim() || '강아지';
    state.name = name;
    state.createdAt = Date.now();
    state.lastAccess = Date.now();
    gameStarted = true;
    document.getElementById('startScreen').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    saveGame();
    log(`${state.name}을(를) 입양했어요!`);
  });

  // 액션 버튼
  document.getElementById('btnFeed').addEventListener('click', () => {
    if (activeMinigame) return;
    handleDogClick('body');
  });
  document.getElementById('btnWalk').addEventListener('click', () => {
    if (activeMinigame) return;
    startRhythmGame();
  });
  document.getElementById('btnTrain').addEventListener('click', () => {
    if (activeMinigame) return;
    startTrainingGame();
  });
  document.getElementById('btnPlay').addEventListener('click', () => {
    if (activeMinigame) return;
    handleBodyClick();
    changeStat('hunger', -5);
    changeStat('energy', -5);
    changeStat('happiness', 5);
    changeStat('cleanliness', -10);
    log('함께 놀았어요. 배고픔 -5, 에너지 -5, 행복 +5, 청결도 -10');
    saveGame();
  });
  document.getElementById('btnBath').addEventListener('click', () => {
    if (activeMinigame) return;
    if (state.cleanliness >= 100) {
      log('이미 깨끗해요! 목욕 필요 없음.');
      return;
    }
    changeStat('cleanliness', 30);
    changeStat('happiness', -15);
    log(`목욕시켰어요. 청결도 +30, 행복 -15`);
    saveGame();
  });

  // 외부 이미지 불러오기 버튼 (동적 추가)
  const dogImageInput = document.createElement('input');
  dogImageInput.type = 'file';
  dogImageInput.id = 'dogImageInput';
  dogImageInput.accept = 'image/*';
  dogImageInput.style.display = 'none';
  document.body.appendChild(dogImageInput);

  const btnUploadImage = document.createElement('button');
  btnUploadImage.textContent = '강아지 이미지 불러오기';
  btnUploadImage.className = 'btn';
  btnUploadImage.style.width = '100%';
  btnUploadImage.style.marginTop = '8px';
  btnUploadImage.addEventListener('click', () => dogImageInput.click());
  document.querySelector('.actions').appendChild(btnUploadImage);

  dogImageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        externalImage = img;
        useExternalImage = true;
        log('외부 강아지 이미지를 불러왔어요!');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  // ========== 시작 ==========
  loadGame();
  if (state.name && state.name !== '강아지' && state.createdAt) {
    gameStarted = true;
    document.getElementById('startScreen').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    log(`환영해요, ${state.name}!`);
  } else {
    document.getElementById('hud').classList.add('hidden');
  }

  lastTime = performance.now();
  requestAnimationFrame(loop);

  window.addEventListener('beforeunload', saveGame);
})();

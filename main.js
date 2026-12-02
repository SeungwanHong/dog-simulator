/**
 * 강아지 육성 시뮬레이션 게임
 *
 * 설계 기준 (라운드 1~4 확정):
 * - 플랫폼: 웹브라우저 (모바일 우선)
 * - 아트 스타일: 픽셀아트 (2D)
 * - 핵심 플레이: 한 마리 강아지 집중 육성 (먹이주기, 산책, 훈련, 교감)
 * - 수익 모델: 없음 (개인용)
 * - 기술 스택: 순수 HTML5 Canvas + JavaScript
 * - 저장: localStorage (단일 JSON, 추후 클라우드 연동 고려)
 * - 상태 수치: 배고픔, 행복, 에너지, 청결도, 훈련도, 애정도 (6가지)
 * - 시간 흐름: 플레이 시간만 흐름; 상태별 고유 감소 주기; 아이템으로 직접 회복
 * - 활동 방식: 미니게임(산책 리듬, 훈련 대화) + 인터랙티브 클릭(부위별/몸전체)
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
    hunger: 100,      // 100 = 배부름, 0 = 배고픔
    happiness: 100,
    energy: 100,
    cleanliness: 70,
    training: 0,
    affection: 0,
    inventory: { treats: 5, toys: 3 },
    lastAccess: Date.now(),
    createdAt: Date.now()
  };

  let gameStarted = false;
  let activeMinigame = null;
  let lastTime = performance.now();
  let msgQueue = [];

  // 강아지 픽셀아트 스프라이트 (오프스크린 캔버스)
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = 48;
  spriteCanvas.height = 48;
  const sctx = spriteCanvas.getContext('2d', { alpha: false });

  function drawDogSprite() {
    // 배경 (하늘색)
    sctx.fillStyle = '#87CEEB';
    sctx.fillRect(0, 0, 48, 48);

    // 귀 (어두운 갈색)
    sctx.fillStyle = '#8B4513';
    sctx.fillRect(14, 8, 8, 10);  // 왼쪽 귀
    sctx.fillRect(26, 8, 8, 10); // 오른쪽 귀

    // 머리
    sctx.fillStyle = '#D2691E';
    sctx.fillRect(16, 18, 16, 16);

    // 몸통
    sctx.fillRect(14, 30, 20, 14);

    // 눈 반짝임
    sctx.fillStyle = '#FFFFFF';
    sctx.fillRect(20, 22, 2, 2);
    sctx.fillRect(28, 22, 2, 2);

    // 눈 / 코
    sctx.fillStyle = '#000000';
    sctx.fillRect(19, 24, 2, 2); // 왼쪽 눈
    sctx.fillRect(27, 24, 2, 2); // 오른쪽 눈
    sctx.fillRect(23, 28, 2, 2); // 코

    // 다리
    sctx.fillStyle = '#D2691E';
    sctx.fillRect(16, 42, 5, 6); // 앞다리 왼쪽
    sctx.fillRect(27, 42, 5, 6); // 앞다리 오른쪽
    sctx.fillRect(20, 42, 5, 6); // 뒷다리 왼쪽
    sctx.fillRect(24, 42, 5, 6); // 뒷다리 오른쪽

    // 꼬리
    sctx.fillStyle = '#8B4513';
    sctx.fillRect(10, 32, 6, 8);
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
    try {
      localStorage.setItem('dogGame_v1', JSON.stringify(state));
    } catch (e) {
      console.warn('저장 실패', e);
    }
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem('dogGame_v1');
      if (raw) {
        const data = JSON.parse(raw);
        Object.assign(state, data);
      }
    } catch (e) {
      console.warn('불러오기 실패', e);
    }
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
      el.style.backgroundColor = pct < 30 ? '#ff5252' : (pct < 60 ? '#ffab91' : '#4caf50');
    });
  }

  function renderMessages() {
    const logEl = document.getElementById('msgLog');
    const now = Date.now();
    msgQueue = msgQueue.filter(m => now - m.time < 3500);
    logEl.innerHTML = msgQueue.map(m => `<div style="margin:2px 0; font-size:13px; color:#333;">${m.text}</div>`).join('');
  }

  // ========== 상태 변화 ==========
  const DECAY_PER_SEC = {
    hunger: 0.25,
    happiness: 0.20,
    energy: 0.22,
    cleanliness: 0.10
  };

  function updateStats(dt) {
    state.hunger = clamp(state.hunger - DECAY_PER_SEC.hunger * dt, 0, 100);
    state.happiness = clamp(state.happiness - DECAY_PER_SEC.happiness * dt, 0, 100);
    state.energy = clamp(state.energy - DECAY_PER_SEC.energy * dt, 0, 100);
    state.cleanliness = clamp(state.cleanliness - DECAY_PER_SEC.cleanliness * dt, 0, 100);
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
    return {
      x: dogPos.x - 24 * s,
      y: dogPos.y - 40 * s,
      w: 48 * s,
      h: 56 * s
    };
  }

  function getHotspots() {
    const r = getDogRect();
    return {
      nose:   { x: r.x + 22 * dogPos.scale, y: r.y + 26 * dogPos.scale, w: 6 * dogPos.scale, h: 6 * dogPos.scale },
      head:   { x: r.x + 14 * dogPos.scale, y: r.y + 18 * dogPos.scale, w: 16 * dogPos.scale, h: 16 * dogPos.scale },
      belly:  { x: r.x + 18 * dogPos.scale, y: r.y + 36 * dogPos.scale, w: 12 * dogPos.scale, h: 8 * dogPos.scale },
      tail:   { x: r.x - 10 * dogPos.scale, y: r.y + 30 * dogPos.scale, w: 10 * dogPos.scale, h: 8 * dogPos.scale },
      legs:   { x: r.x + 12 * dogPos.scale, y: r.y + 44 * dogPos.scale, w: 24 * dogPos.scale, h: 10 * dogPos.scale },
      body:   { x: r.x + 14 * dogPos.scale, y: r.y + 30 * dogPos.scale, w: 20 * dogPos.scale, h: 14 * dogPos.scale }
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
          changeStat('hunger', 20);
          log(`먹이를 주었어요. 배고픔 +20 (남은 간식: ${state.inventory.treats})`);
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
  const rhythmLaneEls = [0,1,2,3].map(i => document.getElementById('lane' + i));
  let rhythmActive = false;
  let rhythmScore = 0;

  function startRhythmGame() {
    activeMinigame = 'rhythm';
    rhythmActive = true;
    rhythmScore = 0;
    document.getElementById('rhythmScore').textContent = '점수: 0';
    rhythmEl.classList.remove('hidden');

    let notes = [];
    let startTime = performance.now();
    const duration = 20000; // 20초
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
    const gain = Math.floor(rhythmScore / 3);
    changeStat('energy', gain * 2);
    changeStat('happiness', gain);
    changeStat('cleanliness', -15);
    log(`산책 완료! 점수 ${rhythmScore}. 에너지 +${gain * 2}, 행복 +${gain}, 청결도 -15`);
    rhythmEl.classList.add('hidden');
    activeMinigame = null;
    saveGame();
  }

  document.getElementById('btnCloseRhythm').addEventListener('click', () => {
    if (rhythmActive) {
      rhythmActive = false;
      activeMinigame = null;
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
    ctx.fillStyle = '#87CEEB';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    if (!gameStarted) return;

    const scale = Math.min(LOGICAL_W / 360, LOGICAL_H / 640) * 1.5;
    dogPos.x = LOGICAL_W / 2;
    dogPos.y = LOGICAL_H * 0.72;
    dogPos.scale = scale;

    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.ellipse(dogPos.x, dogPos.y + 30 * scale, 24 * scale, 6 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 강아지 스프라이트
    ctx.drawImage(
      spriteCanvas,
      dogPos.x - 24 * scale,
      dogPos.y - 40 * scale,
      48 * scale,
      48 * scale
    );
  }

  function loop(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    if (gameStarted && !activeMinigame) {
      updateStats(dt);
    }
    draw();
    updateHUD();
    renderMessages();

    // 30초마다 자동 저장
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

    // 우선순위: 코 > 머리 > 배 > 꼬리 > 다리 > 몸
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

  // 시작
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
    changeStat('energy', 5);
    changeStat('happiness', 5);
    changeStat('cleanliness', -10);
    log('함께 놀았어요. 에너지 +5, 행복 +5, 청결도 -10');
    saveGame();
  });

  document.getElementById('btnBath').addEventListener('click', () => {
    if (activeMinigame) return;
    if (state.cleanliness >= 100) {
      log('이미 깨끗해요! 목욕 필요 없음.');
      return;
    }
    changeStat('cleanliness', 30);
    changeStat('happiness', -5);
    log(`목욕시켰어요. 청결도 +30, 행복 -5`);
    saveGame();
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

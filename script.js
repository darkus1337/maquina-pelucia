(() => {
  const STORAGE_KEY = "maquina_pelucia_save_v2";
  const DROP_X = 16;          // centro da abertura de cesto_saida.png (% da janela de vidro)
  const CLAW_MIN_X = 14;
  const CLAW_MAX_X = 86;
  const IDLE_CABLE_CQW = 8.0; // comprimento recolhido do cabo
  const DROP_CABLE_CQW = 54.0; // comprimento estendido até as pelúcias
  const CAR_MAX_SPEED = 46;   // % da largura do vidro por segundo
  const SHIP_GOAL = 5;

  const TIERS = {
    pequena: { name: "MÁQUINA PEQUENA", price: 2, baseChance: 22, pityStep: 3, maxChance: 85 },
    media:   { name: "MÁQUINA MÉDIA",   price: 5, baseChance: 12, pityStep: 2, maxChance: 75 },
    grande:  { name: "MÁQUINA GRANDE",  price: 10, baseChance: 6, pityStep: 2, maxChance: 65 }
  };

  const defaultState = {
    balance: 15,
    tier: "media",
    inventory: 0,
    pity: { pequena: 0, media: 0, grande: 0 },
    muted: false
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(defaultState),
        ...parsed,
        pity: { ...defaultState.pity, ...(parsed.pity || {}) }
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }

  // Elementos DOM
  const cabinet = document.getElementById("cabinet");
  const machineBg = document.getElementById("machineBg");
  const plushPile = document.getElementById("plushPile");
  const balanceText = document.getElementById("balanceText");
  const addBalanceBtn = document.getElementById("addBalanceBtn");
  const invCountTop = document.getElementById("invCountTop");
  const muteBtn = document.getElementById("muteBtn");
  const shipProgressText = document.getElementById("shipProgressText");
  const shipFill = document.getElementById("shipFill");
  const tierButtons = Array.from(document.querySelectorAll(".tier-tab"));
  const railTrolley = document.getElementById("railTrolley");
  const clawPendulum = document.getElementById("clawPendulum");
  const clawCable = document.getElementById("clawCable");
  const clawImg = document.getElementById("clawImg");
  const caughtPlush = document.getElementById("caughtPlush");
  const droppingPlush = document.getElementById("droppingPlush");
  const chanceText = document.getElementById("chanceText");
  const pityText = document.getElementById("pityText");
  const tierNameText = document.getElementById("tierNameText");
  const btnLeft = document.getElementById("btnLeft");
  const btnRight = document.getElementById("btnRight");
  const btnLeftImg = document.getElementById("btnLeftImg");
  const btnRightImg = document.getElementById("btnRightImg");
  const btnLeftSvg = document.getElementById("btnLeftSvg");
  const btnRightSvg = document.getElementById("btnRightSvg");
  const btnGrab = document.getElementById("btnGrab");
  const grabPriceText = document.getElementById("grabPriceText");
  const pityNoteText = document.getElementById("pityNoteText");
  const invGrid = document.getElementById("invGrid");
  const invSubText = document.getElementById("invSubText");
  const toastBanner = document.getElementById("toastBanner");
  const winModal = document.getElementById("winModal");
  const winTitle = document.getElementById("winTitle");
  const winDesc = document.getElementById("winDesc");
  const winCloseBtn = document.getElementById("winCloseBtn");
  const shipModal = document.getElementById("shipModal");
  const shipCloseBtn = document.getElementById("shipCloseBtn");

  // Fallback automático de extensão (.png / .jpeg / .jpg / maiúsculas)
  function attachAssetFallback(imgEl, baseName, onAllFailed) {
    const candidates = [
      assets/${baseName}.png,
      assets/${baseName}.jpeg,
      assets/${baseName}.jpg,
      assets/${baseName}.PNG,
      assets/${baseName}.JPEG,
      assets/${baseName}.JPG
    ];
    let idx = 0;

    function tryNext() {
      idx += 1;
      if (idx < candidates.length) {
        imgEl.src = candidates[idx];
      } else {
        console.warn([PEREZ] Asset não encontrado em assets/: ${baseName}.(png/jpeg/jpg));
        if (onAllFailed) onAllFailed();
      }
    }

    imgEl.addEventListener("error", tryNext);
    // Se já falhou antes do listener registrar:
    if (imgEl.complete && imgEl.naturalWidth === 0) {
      tryNext();
    }
  }

  attachAssetFallback(machineBg, "maquina_fundo", () => {
    machineBg.classList.add("hidden");
    cabinet.classList.add("no-bg");
  });

  attachAssetFallback(plushPile, "pilha_pelucias", () => {
    plushPile.classList.add("hidden");
  });

  attachAssetFallback(btnLeftImg, "botao_esquerda", () => {
    btnLeftImg.classList.add("hidden");
    btnLeftSvg.classList.remove("hidden");
  });

  attachAssetFallback(btnRightImg, "botao_direita", () => {
    btnRightImg.classList.add("hidden");
    btnRightSvg.classList.remove("hidden");
  });

  // Áudio retrô simples (Web Audio API)
  let audioCtx = null;
  function beep(freq, dur = 0.08, type = "square", gainVal = 0.045) {
    if (state.muted) return;
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch {}
  }

  function showToast(msg, ms = 1800) {
    toastBanner.textContent = msg;
    toastBanner.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toastBanner.classList.add("hidden"), ms);
  }

  function formatBRL(v) {
    return R$ ${v.toFixed(2).replace(".", ",")};
  }

  function getCurrentTier() {
    return TIERS[state.tier] || TIERS.media;
  }

  function getCurrentChance() {
    const t = getCurrentTier();
    const pityBonus = state.pity[state.tier] || 0;
    return Math.min(t.maxChance, t.baseChance + pityBonus);
  }

  function renderUI() {
    const t = getCurrentTier();
    const pityBonus = state.pity[state.tier] || 0;
    const totalChance = getCurrentChance();

    balanceText.textContent = R$ ${state.balance.toFixed(0)};
    invCountTop.textContent = ${state.inventory}/${SHIP_GOAL};
    shipProgressText.textContent = ${state.inventory}/${SHIP_GOAL} PELÚCIAS • FRETE GRÁTIS;
    shipFill.style.width = ${Math.min(100, (state.inventory / SHIP_GOAL) * 100)}%;

    tierButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tier === state.tier);
    });

    chanceText.textContent = ${totalChance}%;
    pityText.textContent = +${pityBonus}%;
    tierNameText.textContent = t.name;
    grabPriceText.textContent = formatBRL(t.price);
    pityNoteText.innerHTML = Próxima tentativa <b>+${t.pityStep}%</b> de chance se falhar!;
    invSubText.textContent = (${state.inventory}/${SHIP_GOAL} para Envio);
    muteBtn.textContent = state.muted ? "🔇" : "🔊";

    // Miniatura do inventário (3 slots visuais compactos)
    invGrid.innerHTML = "";
    const shown = Math.min(state.inventory, 3);
    for (let i = 0; i < 3; i++) {
      const img = document.createElement("img");
      img.draggable = false;
      const isWon = i < shown;
      img.src = isWon ? "assets/urso_pelucia.png" : "assets/urso_misterioso.png";
      img.alt = isWon ? "Pelúcia obtida" : "Silhueta misteriosa";
      invGrid.appendChild(img);
    }
  }

  // Estado da física do pêndulo e da máquina
  let clawX = 50;
  let clawVel = 0;
  let prevVel = 0;
  let cableLen = IDLE_CABLE_CQW;
  let angleRad = 0;
  let angVel = 0;

  let leftHeld = false;
  let rightHeld = false;
  let phase = "idle"; // idle | lowering | grabbing | rising | carrying | dropping | returning
  let phaseTimer = 0;
  let willWin = false;
  let dropAnimY = 0;

  function setClawSprite(mode) {
    if (mode === "open") clawImg.src = "assets/garra_aberta.png";
    else if (mode === "semi") clawImg.src = "assets/garra_semiaberta.png";
    else clawImg.src = "assets/garra_fechada.png";
  }

  function applyTransform() {
    const deg = (angleRad * 180) / Math.PI;
    railTrolley.style.left = ${clawX}%;
    clawPendulum.style.left = ${clawX}%;
    clawPendulum.style.transform = translateX(-50%) rotate(${deg.toFixed(2)}deg);
    clawCable.style.height = ${cableLen.toFixed(2)}cqw;
  }

  function startGrab() {
    if (phase !== "idle") return;
    const t = getCurrentTier();
    if (state.balance < t.price) {
      showToast("SALDO INSUFICIENTE! TOQUE NO +");
      beep(190, 0.16, "sawtooth", 0.05);
      return;
    }

    state.balance -= t.price;
    const chance = getCurrentChance();
    willWin = Math.random() * 100 < chance;
    saveState();
    renderUI();

    btnGrab.disabled = true;
    leftHeld = false;
    rightHeld = false;
    btnLeft.classList.remove("is-pressed");
    btnRight.classList.remove("is-pressed");

    phase = "lowering";
    phaseTimer = 0;
    setClawSprite("open");
    beep(420, 0.09, "square");
  }

  function finishRound(won) {
    const t = getCurrentTier();
    if (won) {
      state.pity[state.tier] = 0;
      state.inventory += 1;
      saveState();
      renderUI();
      beep(660, 0.1, "square");
      setTimeout(() => beep(880, 0.16, "square"), 90);

      if (state.inventory >= SHIP_GOAL) {
        shipModal.classList.remove("hidden");
      } else {
        winTitle.textContent = "VOCÊ GANHOU!";
        winDesc.textContent = Urso capturado! Agora você tem ${state.inventory}/${SHIP_GOAL} pelúcias.;
        winModal.classList.remove("hidden");
      }
    } else {
      state.pity[state.tier] = Math.min(
        t.maxChance - t.baseChance,
        (state.pity[state.tier] || 0) + t.pityStep
      );
      saveState();
      renderUI();
      showToast(ESCAPOU! PITY +${t.pityStep}%);
      beep(240, 0.16, "sawtooth", 0.045);
    }

    btnGrab.disabled = false;
    phase = "idle";
  }

  // Loop principal em 60fps com pêndulo físico real
  let lastTs = performance.now();
  function tick(now) {
    const dt = Math.min((now - lastTs) / 1000, 0.04);
    lastTs = now;
    phaseTimer += dt;
    prevVel = clawVel;

    if (phase === "idle") {
      const dir = (leftHeld ? -1 : 0) + (rightHeld ? 1 : 0);
      const targetVel = dir * CAR_MAX_SPEED;
      clawVel += (targetVel - clawVel) * Math.min(1, dt * 11);
      clawX += clawVel * dt;

      if (clawX <= CLAW_MIN_X) {
        clawX = CLAW_MIN_X;
        if (clawVel < 0) clawVel = 0;
      } else if (clawX >= CLAW_MAX_X) {
        clawX = CLAW_MAX_X;
        if (clawVel > 0) clawVel = 0;
      }
    } else if (phase === "lowering") {
      clawVel *= Math.max(0, 1 - dt * 12);
      clawX += clawVel * dt;
      cableLen += 36 * dt;
      if (cableLen >= DROP_CABLE_CQW) {
        cableLen = DROP_CABLE_CQW;
        phase = "grabbing";
        phaseTimer = 0;
        setClawSprite("semi");
        beep(300, 0.07, "triangle");
      }
    } else if (phase === "grabbing") {
      clawVel *= Math.max(0, 1 - dt * 14);
      if (phaseTimer >= 0.22) {
        setClawSprite("closed");
        if (willWin) {
          caughtPlush.classList.remove("hidden");
        }
        phase = "rising";
        phaseTimer = 0;
        beep(510, 0.08, "square");
      }
    } else if (phase === "rising") {
      clawVel *= Math.max(0, 1 - dt * 12);
      cableLen -= 32 * dt;
      // Escapa no meio da subida se perdeu (efeito arcade realista!)
      if (!willWin && phaseTimer > 0.45 && caughtPlush.classList.contains("hidden")) {
        // só solta efeito de "semiaberta" na subida
        setClawSprite("semi");
      }
      if (cableLen <= IDLE_CABLE_CQW) {
        cableLen = IDLE_CABLE_CQW;
        if (willWin) {
          phase = "carrying";
          phaseTimer = 0;
        } else {
          setClawSprite("open");
          finishRound(false);
        }
      }
    } else if (phase === "carrying") {
      const dist = DROP_X - clawX;
      const desired = Math.max(-36, Math.min(36, dist * 3.8));
      clawVel += (desired - clawVel) * Math.min(1, dt * 8);
      clawX += clawVel * dt;
      if (Math.abs(dist) < 0.7 && Math.abs(clawVel) < 3) {
        clawX = DROP_X;
        clawVel = 0;
        phase = "dropping";
        phaseTimer = 0;
        setClawSprite("open");
        caughtPlush.classList.add("hidden");
        droppingPlush.style.left = ${DROP_X}%;
        dropAnimY = 30;
        droppingPlush.style.top = ${dropAnimY}%;
        droppingPlush.style.opacity = "1";
        droppingPlush.classList.remove("hidden");
        beep(360, 0.09, "triangle");
      }
    } else if (phase === "dropping") {
      dropAnimY += 95 * dt;
      droppingPlush.style.top = ${dropAnimY}%;
      if (dropAnimY > 68) {
        droppingPlush.style.opacity = ${Math.max(0, 1 - (dropAnimY - 68) / 14)};
      }
      if (phaseTimer >= 0.56) {
        droppingPlush.classList.add("hidden");
        phase = "returning";
        phaseTimer = 0;
      }
    } else if (phase === "returning") {
      const dist = 50 - clawX;
      const desired = Math.max(-42, Math.min(42, dist * 4));
      clawVel += (desired - clawVel) * Math.min(1, dt * 8);
      clawX += clawVel * dt;
      if (Math.abs(dist) < 0.8 && Math.abs(clawVel) < 3) {
        clawX = 50;
        clawVel = 0;
        finishRound(true);
      }
    }

    // Dinâmica real de pêndulo amortecido puxado pela aceleração do carrinho
    const accel = (clawVel - prevVel) / Math.max(dt, 0.008);
    const effectiveL = 0.55 + (cableLen / 100) * 1.15;
    const gravityTorque = -(20.0 / effectiveL) * Math.sin(angleRad);
    // Acelerar para direita (+accel) -> garra inclina para trás/esquerda (+deg em CSS)
    const driveTorque = (accel * 0.0115) * Math.cos(angleRad);
    const damping = phase === "lowering" || phase === "rising" ? 3.4 : 1.7;

    angVel += (gravityTorque + driveTorque - damping * angVel) * dt;
    angleRad += angVel * dt;

    // Limita balanço extremo para ficar natural dentro do vidro
    const maxAngle = 0.42; // ~24 graus
    if (angleRad > maxAngle) {
      angleRad = maxAngle;
      angVel *= -0.35;
    } else if (angleRad < -maxAngle) {
      angleRad = -maxAngle;
      angVel *= -0.35;
    }

    applyTransform();
    requestAnimationFrame(tick);
  }

  // Eventos de controle (toque, mouse e teclado)
  function bindHoldButton(btn, onChange) {
    const start = (e) => {
      e.preventDefault();
      if (phase !== "idle") return;
      onChange(true);
      btn.classList.add("is-pressed");
    };
    const stop = () => {
      onChange(false);
      btn.classList.remove("is-pressed");
    };
    btn.addEventListener("pointerdown", start);
    btn.addEventListener("pointerup", stop);
    btn.addEventListener("pointercancel", stop);
    btn.addEventListener("pointerleave", stop);
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  bindHoldButton(btnLeft, (v) => { leftHeld = v; });
  bindHoldButton(btnRight, (v) => { rightHeld = v; });
  btnGrab.addEventListener("click", startGrab);

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      if (phase === "idle") { leftHeld = true; btnLeft.classList.add("is-pressed"); }
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      if (phase === "idle") { rightHeld = true; btnRight.classList.add("is-pressed"); }
    } else if (e.key === " " || e.key === "Enter") {
      if (!winModal.classList.contains("hidden")) {
        winModal.classList.add("hidden");
        return;
      }
      if (!shipModal.classList.contains("hidden")) {
        shipCloseBtn.click();
        return;
      }
      e.preventDefault();
      startGrab();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      leftHeld = false;
      btnLeft.classList.remove("is-pressed");
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      rightHeld = false;
      btnRight.classList.remove("is-pressed");
    }
  });

  tierButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (phase !== "idle") return;
      state.tier = btn.dataset.tier;
      saveState();
      renderUI();
      beep(520, 0.06, "square");
    });
  });

  addBalanceBtn.addEventListener("click", () => {
    state.balance += 10;
    saveState();
    renderUI();
    showToast("+R$ 10 DE SALDO DE TESTE!");
    beep(740, 0.08, "triangle");
  });

  muteBtn.addEventListener("click", () => {
    state.muted = !state.muted;
    saveState();
    renderUI();
  });

  winCloseBtn.addEventListener("click", () => {
    winModal.classList.add("hidden");
  });

  shipCloseBtn.addEventListener("click", () => {
    shipModal.classList.add("hidden");
    state.inventory = 0;
    saveState();
    renderUI();
    showToast("PEDIDO ENVIADO (SIMULAÇÃO)!");
  });

  // Inicialização
  renderUI();
  applyTransform();
  requestAnimationFrame(tick);
})();

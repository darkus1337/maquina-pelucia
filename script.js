(() => {
  const SAVE_KEY = "maquina_pelucia_save_v1";

  const TIERS = {
    pequena: { label: "MÁQUINA PEQUENA", price: 2, baseChance: 22, pityStep: 4, maxPity: 50 },
    media:   { label: "MÁQUINA MÉDIA",   price: 5, baseChance: 10, pityStep: 2, maxPity: 50 },
    grande:  { label: "MÁQUINA GRANDE",  price: 10, baseChance: 6, pityStep: 2, maxPity: 60 },
  };

  const PLUSH_POOL = [
    { id: "caramelo", name: "Urso Caramelo",      rarity: "COMUM",    variant: "variant-caramelo", weight: 32 },
    { id: "rosa",     name: "Urso Rosa Morango",  rarity: "COMUM",    variant: "variant-rosa",     weight: 26 },
    { id: "menta",    name: "Urso Menta",         rarity: "INCOMUM",  variant: "variant-menta",    weight: 18 },
    { id: "celeste",  name: "Urso Celeste",       rarity: "RARO",     variant: "variant-celeste",  weight: 12 },
    { id: "lavanda",  name: "Urso Lavanda",       rarity: "ÉPICO",    variant: "variant-lavanda",  weight: 8  },
    { id: "dourado",  name: "Urso Dourado",       rarity: "LENDÁRIO", variant: "variant-dourado",  weight: 4  },
  ];

  const CLAW_SPRITES = {
    open: "assets/garra_aberta.png",
    semi: "assets/garra_semiaberta.png",
    closed: "assets/garra_fechada.png",
  };

  const MIN_X = 16;   // Posição sobre o cesto de saída
  const MAX_X = 85;   // Limite direito dentro do vidro
  const HOME_X = 50;
  const MOVE_SPEED = 42; // % por segundo
  const CABLE_REST_PX = 20;

  // Estado salvo
  const defaultState = {
    balance: 20,
    tier: "media",
    pity: { pequena: 0, media: 0, grande: 0 },
    inventory: [], // lista de ids
    muted: false,
  };

  let state = loadState();
  let clawX = HOME_X;
  let movingDir = 0; // -1, 0, 1
  let isBusy = false;
  let lastTs = 0;
  let audioCtx = null;

  // Elementos
  const el = {
    glassViewport: document.getElementById("glassViewport"),
    clawAssembly: document.getElementById("clawAssembly"),
    clawCable: document.getElementById("clawCable"),
    clawHead: document.getElementById("clawHead"),
    clawImg: document.getElementById("clawImg"),
    railTrolley: document.getElementById("railTrolley"),
    caughtPrize: document.getElementById("caughtPrize"),
    caughtPrizeImg: document.getElementById("caughtPrizeImg"),
    grabFx: document.getElementById("grabFx"),
    balanceText: document.getElementById("balanceText"),
    topInvCount: document.getElementById("topInvCount"),
    shippingText: document.getElementById("shippingText"),
    shippingFill: document.getElementById("shippingFill"),
    chanceText: document.getElementById("chanceText"),
    machineTierLabel: document.getElementById("machineTierLabel"),
    pityDesc: document.getElementById("pityDesc"),
    grabPrice: document.getElementById("grabPrice"),
    miniInvIcons: document.getElementById("miniInvIcons"),
    bottomInvCount: document.getElementById("bottomInvCount"),
    resultToast: document.getElementById("resultToast"),
    btnLeft: document.getElementById("btnLeft"),
    btnRight: document.getElementById("btnRight"),
    btnGrab: document.getElementById("btnGrab"),
    btnMute: document.getElementById("btnMute"),
    btnAddBalance: document.getElementById("btnAddBalance"),
    btnTopInventory: document.getElementById("btnTopInventory"),
    btnInventory: document.getElementById("btnInventory"),
    invModal: document.getElementById("invModal"),
    btnCloseModal: document.getElementById("btnCloseModal"),
    modalGrid: document.getElementById("modalGrid"),
    modalShipStatus: document.getElementById("modalShipStatus"),
    btnRequestShip: document.getElementById("btnRequestShip"),
    btnAddCreditModal: document.getElementById("btnAddCreditModal"),
    winModal: document.getElementById("winModal"),
    winPrizeImg: document.getElementById("winPrizeImg"),
    winPrizeName: document.getElementById("winPrizeName"),
    winPrizeRarity: document.getElementById("winPrizeRarity"),
    btnCloseWin: document.getElementById("btnCloseWin"),
    tierBtns: Array.from(document.querySelectorAll(".tier-btn")),
  };

  // Verifica se o sprite PNG da garra existe; caso contrário, ativa SVG fallback
  let useSvgClaw = false;
  el.clawImg.addEventListener("error", () => {
    useSvgClaw = true;
    el.clawHead.classList.add("use-svg");
  });

  function setClawState(nextState) {
    el.clawHead.dataset.state = nextState;
    if (!useSvgClaw && CLAW_SPRITES[nextState]) {
      el.clawImg.src = CLAW_SPRITES[nextState];
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(defaultState),
        ...parsed,
        pity: { ...defaultState.pity, ...(parsed.pity || {}) },
        inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {
      // ignora se storage estiver bloqueado
    }
  }

  function formatBRL(val) {
    return `R$ ${val.toFixed(2).replace(".", ",")}`;
  }

  function playTone(freq, duration = 0.08, type = "square", volume = 0.05, slideTo = null) {
    if (state.muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + duration);
      }
      gain.gain.setValueAtTime(volume, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // ignora bloqueio de áudio
    }
  }

  function playWinFanfare() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => playTone(f, 0.14, "square", 0.055), idx * 90);
    });
  }

  function playMissSound() {
    playTone(300, 0.22, "sawtooth", 0.04, 140);
  }

  function pickRandomPlush() {
    const total = PLUSH_POOL.reduce((sum, p) => sum + p.weight, 0);
    let r = Math.random() * total;
    for (const item of PLUSH_POOL) {
      r -= item.weight;
      if (r <= 0) return item;
    }
    return PLUSH_POOL[0];
  }

  function updateClawPosition(x) {
    clawX = Math.max(MIN_X, Math.min(MAX_X, x));
    el.clawAssembly.style.left = `${clawX}%`;
    el.railTrolley.style.left = `${clawX}%`;
  }

  function updateHUD() {
    const tier = TIERS[state.tier];
    const pityBonus = state.pity[state.tier] || 0;
    const totalChance = Math.min(95, tier.baseChance + pityBonus);
    const invCount = state.inventory.length;
    const capped = Math.min(5, invCount);

    el.balanceText.textContent = `R$ ${state.balance}`;
    el.grabPrice.textContent = formatBRL(tier.price);
    el.chanceText.textContent = `CHANCE: ${totalChance}% • PITY: +${pityBonus}%`;
    el.machineTierLabel.textContent = tier.label;
    el.pityDesc.textContent = `Próxima tentativa +${tier.pityStep}% de chance se falhar!`;

    el.topInvCount.textContent = `${invCount}/5`;
    el.bottomInvCount.textContent = `(${invCount}/5 para Envio)`;
    el.shippingText.textContent =
      invCount >= 5
        ? `${invCount}/5 PELÚCIAS • FRETE GRÁTIS LIBERADO!`
        : `${invCount}/5 PELÚCIAS • FRETE GRÁTIS`;
    el.shippingFill.style.width = `${(capped / 5) * 100}%`;

    el.tierBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tier === state.tier);
    });

    el.btnMute.textContent = state.muted ? "🔇" : "🔊";

    // Mini ícones no canto inferior direito
    el.miniInvIcons.innerHTML = "";
    const previewCount = 3;
    for (let i = 0; i < previewCount; i++) {
      const id = state.inventory[state.inventory.length - previewCount + i];
      const img = document.createElement("img");
      img.className = "pixel-art";
      if (id) {
        const plush = PLUSH_POOL.find((p) => p.id === id) || PLUSH_POOL[0];
        img.src = "assets/urso_pelucia.png";
        img.classList.add(plush.variant);
        img.alt = plush.name;
      } else {
        img.src = "assets/urso_misterioso.png";
        img.alt = "Pelúcia bloqueada";
      }
      el.miniInvIcons.appendChild(img);
    }

    el.btnGrab.disabled = isBusy;
  }

  let toastTimer = null;
  function showToast(msg, isMiss = false) {
    clearTimeout(toastTimer);
    el.resultToast.textContent = msg;
    el.resultToast.classList.toggle("miss", isMiss);
    el.resultToast.classList.add("show");
    toastTimer = setTimeout(() => {
      el.resultToast.classList.remove("show");
    }, 2100);
  }

  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

  function animateCable(targetHeightPx, durationMs) {
    return new Promise((resolve) => {
      const start = parseFloat(el.clawCable.style.height) || CABLE_REST_PX;
      const startTime = performance.now();
      function step(now) {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        el.clawCable.style.height = `${start + (targetHeightPx - start) * eased}px`;
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
  }

  function animateClawX(targetX, durationMs) {
    return new Promise((resolve) => {
      const startX = clawX;
      const startTime = performance.now();
      function step(now) {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        updateClawPosition(startX + (targetX - startX) * eased);
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
  }

  async function runGrabSequence() {
    if (isBusy) return;
    const tier = TIERS[state.tier];

    if (state.balance < tier.price) {
      playMissSound();
      showToast("SALDO INSUFICIENTE! Clique no + para recarregar.", true);
      return;
    }

    isBusy = true;
    movingDir = 0;
    state.balance -= tier.price;
    saveState();
    updateHUD();

    const glassH = el.glassViewport.clientHeight || 400;
    const maxDrop = Math.round(glassH * 0.56);
    const midLift = Math.round(glassH * 0.14);

    // Determina sucesso com base na chance atual + pity
    const pityBonus = state.pity[state.tier] || 0;
    const totalChance = Math.min(95, tier.baseChance + pityBonus);
    const won = Math.random() * 100 < totalChance;
    const rolledPlush = pickRandomPlush();

    // 1. Abrir e descer atrás da pilha
    setClawState("open");
    playTone(420, 0.18, "triangle", 0.04, 180);
    await animateCable(maxDrop, 900);

    // 2. Fechar garras
    setClawState("semi");
    await sleep(160);
    setClawState("closed");
    playTone(220, 0.12, "square", 0.04);

    // Mostra o prêmio preso (se falhar, escorrega no meio da subida!)
    el.caughtPrizeImg.src = "assets/urso_pelucia.png";
    el.caughtPrizeImg.className = `pixel-art ${won ? rolledPlush.variant : ""}`;
    if (!won) {
      el.caughtPrizeImg.src = "assets/urso_misterioso.png";
    }
    el.caughtPrize.classList.remove("slipping");
    el.caughtPrize.classList.add("visible");
    if (won) el.grabFx.classList.add("active");
    await sleep(260);

    if (won) {
      // 3a. Subida vitoriosa
      playTone(300, 0.3, "triangle", 0.04, 580);
      await animateCable(midLift, 850);

      // Leva até o cesto de saída
      await animateClawX(MIN_X, 900);

      // Abre e solta dentro do cesto
      setClawState("open");
      el.grabFx.classList.remove("active");
      el.caughtPrize.classList.add("slipping");
      playTone(660, 0.18, "square", 0.045, 320);
      await sleep(550);
      el.caughtPrize.classList.remove("visible", "slipping");

      // Atualiza pity e inventário
      state.pity[state.tier] = 0;
      state.inventory.push(rolledPlush.id);
      saveState();

      await animateCable(CABLE_REST_PX, 420);
      playWinFanfare();
      openWinModal(rolledPlush);
    } else {
      // 3b. Sobe um pouco e escorrega
      await animateCable(Math.round(glassH * 0.34), 480);
      el.caughtPrize.classList.add("slipping");
      playMissSound();
      await sleep(520);
      el.caughtPrize.classList.remove("visible", "slipping");
      setClawState("open");
      await animateCable(CABLE_REST_PX, 550);

      state.pity[state.tier] = Math.min(tier.maxPity, pityBonus + tier.pityStep);
      saveState();
      showToast(`Escorregou! Pity +${tier.pityStep}% nesta máquina.`, true);
    }

    isBusy = false;
    updateHUD();
  }

  function openWinModal(plush) {
    el.winPrizeImg.src = "assets/urso_pelucia.png";
    el.winPrizeImg.className = `pixel-art ${plush.variant}`;
    el.winPrizeName.textContent = plush.name;
    el.winPrizeRarity.textContent = plush.rarity;
    el.winModal.hidden = false;
  }

  function openInventoryModal() {
    const counts = {};
    state.inventory.forEach((id) => {
      counts[id] = (counts[id] || 0) + 1;
    });

    el.modalGrid.innerHTML = "";
    PLUSH_POOL.forEach((plush) => {
      const qty = counts[plush.id] || 0;
      const slot = document.createElement("div");
      slot.className = "inv-slot";

      const img = document.createElement("img");
      img.className = "pixel-art";
      if (qty > 0) {
        img.src = "assets/urso_pelucia.png";
        img.classList.add(plush.variant);
        img.alt = plush.name;
      } else {
        img.src = "assets/urso_misterioso.png";
        img.alt = "Não descoberto";
      }

      const name = document.createElement("div");
      name.className = "inv-slot-name";
      name.textContent = qty > 0 ? plush.name : "???";

      const qtyEl = document.createElement("div");
      qtyEl.className = "inv-slot-qty";
      qtyEl.textContent = qty > 0 ? `x${qty}` : "Bloqueado";

      slot.append(img, name, qtyEl);
      el.modalGrid.appendChild(slot);
    });

    const total = state.inventory.length;
    el.modalShipStatus.textContent =
      total >= 5
        ? `Você tem ${total} pelúcias! Envio grátis disponível (modo demonstração).`
        : `Faltam ${5 - total} pelúcia(s) para liberar o frete grátis.`;
    el.btnRequestShip.disabled = total < 5;
    el.btnRequestShip.textContent = `PEDIR ENVIO (${total}/5)`;
    el.invModal.hidden = false;
  }

  function addTestCredit() {
    state.balance += 20;
    saveState();
    updateHUD();
    playTone(720, 0.09, "square", 0.04, 960);
    showToast("+ R$ 20,00 adicionados!");
  }

  // Loop de movimento contínuo da garra
  function gameLoop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (!isBusy && movingDir !== 0) {
      updateClawPosition(clawX + movingDir * MOVE_SPEED * dt);
    }
    requestAnimationFrame(gameLoop);
  }

  // Bind botões direcionais (mouse + toque)
  function bindHoldButton(btn, dir) {
    const start = (e) => {
      e.preventDefault();
      if (isBusy) return;
      movingDir = dir;
      btn.classList.add("pressed");
      playTone(dir < 0 ? 320 : 380, 0.04, "square", 0.025);
    };
    const end = () => {
      if (movingDir === dir) movingDir = 0;
      btn.classList.remove("pressed");
    };
    btn.addEventListener("pointerdown", start);
    btn.addEventListener("pointerup", end);
    btn.addEventListener("pointerleave", end);
    btn.addEventListener("pointercancel", end);
  }

  bindHoldButton(el.btnLeft, -1);
  bindHoldButton(el.btnRight, 1);

  el.btnGrab.addEventListener("click", runGrabSequence);

  el.tierBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (isBusy) return;
      state.tier = btn.dataset.tier;
      saveState();
      updateHUD();
      playTone(540, 0.05, "square", 0.03);
    });
  });

  el.btnMute.addEventListener("click", () => {
    state.muted = !state.muted;
    saveState();
    updateHUD();
  });

  el.btnAddBalance.addEventListener("click", addTestCredit);
  el.btnAddCreditModal.addEventListener("click", addTestCredit);
  el.btnTopInventory.addEventListener("click", openInventoryModal);
  el.btnInventory.addEventListener("click", openInventoryModal);
  el.btnCloseModal.addEventListener("click", () => { el.invModal.hidden = true; });
  el.btnCloseWin.addEventListener("click", () => { el.winModal.hidden = true; });

  el.btnRequestShip.addEventListener("click", () => {
    if (state.inventory.length < 5) return;
    state.inventory = [];
    saveState();
    updateHUD();
    el.invModal.hidden = true;
    playWinFanfare();
    showToast("Pedido de envio simulado com sucesso!");
  });

  // Teclado: setas / A / D e Espaço / Enter
  window.addEventListener("keydown", (e) => {
    if (!el.invModal.hidden || !el.winModal.hidden) return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      if (!isBusy) movingDir = -1;
      el.btnLeft.classList.add("pressed");
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      if (!isBusy) movingDir = 1;
      el.btnRight.classList.add("pressed");
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      runGrabSequence();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      if (movingDir === -1) movingDir = 0;
      el.btnLeft.classList.remove("pressed");
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      if (movingDir === 1) movingDir = 0;
      el.btnRight.classList.remove("pressed");
    }
  });

  // Inicialização
  el.clawCable.style.height = `${CABLE_REST_PX}px`;
  updateClawPosition(HOME_X);
  updateHUD();
  requestAnimationFrame(gameLoop);
})();

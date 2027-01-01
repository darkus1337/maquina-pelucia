(function () {
  var STORAGE_KEY = "maquina_pelucia_save_v3";
  var DROP_X = 16;
  var CLAW_MIN_X = 14;
  var CLAW_MAX_X = 86;
  var IDLE_CABLE_CQW = 8.0;
  var DROP_CABLE_CQW = 54.0;
  var CAR_MAX_SPEED = 46;
  var SHIP_GOAL = 5;

  var TIERS = {
    pequena: { name: "MÁQUINA PEQUENA", price: 2, baseChance: 22, pityStep: 3, maxChance: 85 },
    media:   { name: "MÁQUINA MÉDIA",   price: 5, baseChance: 12, pityStep: 2, maxChance: 75 },
    grande:  { name: "MÁQUINA GRANDE",  price: 10, baseChance: 6, pityStep: 2, maxChance: 65 }
  };

  function createDefaultState() {
    return {
      balance: 15,
      tier: "media",
      inventory: 0,
      pity: { pequena: 0, media: 0, grande: 0 },
      muted: false
    };
  }

  function loadState() {
    var base = createDefaultState();
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return base;

      var tier = (typeof parsed.tier === "string" && TIERS[parsed.tier]) ? parsed.tier : base.tier;
      var balance = Number(parsed.balance);
      var inventory = Number(parsed.inventory);
      var pityIn = (parsed.pity && typeof parsed.pity === "object") ? parsed.pity : {};

      return {
        balance: (isFinite(balance) && balance >= 0) ? balance : base.balance,
        tier: tier,
        inventory: (isFinite(inventory) && inventory >= 0) ? Math.min(SHIP_GOAL, Math.floor(inventory)) : 0,
        pity: {
          pequena: Math.max(0, Number(pityIn.pequena) || 0),
          media: Math.max(0, Number(pityIn.media) || 0),
          grande: Math.max(0, Number(pityIn.grande) || 0)
        },
        muted: Boolean(parsed.muted)
      };
    } catch (e) {
      return base;
    }
  }

  var state = loadState();

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function byId(id) {
    return document.getElementById(id);
  }

  var cabinet = byId("cabinet");
  var machineBg = byId("machineBg");
  var plushPile = byId("plushPile");
  var balanceText = byId("balanceText");
  var addBalanceBtn = byId("addBalanceBtn");
  var invCountTop = byId("invCountTop");
  var muteBtn = byId("muteBtn");
  var shipProgressText = byId("shipProgressText");
  var shipFill = byId("shipFill");
  var tierButtons = Array.prototype.slice.call(document.querySelectorAll(".tier-tab"));
  var railTrolley = byId("railTrolley");
  var clawPendulum = byId("clawPendulum");
  var clawCable = byId("clawCable");
  var clawImg = byId("clawImg");
  var caughtPlush = byId("caughtPlush");
  var droppingPlush = byId("droppingPlush");
  var chanceText = byId("chanceText");
  var pityText = byId("pityText");
  var tierNameText = byId("tierNameText");
  var btnLeft = byId("btnLeft");
  var btnRight = byId("btnRight");
  var btnLeftImg = byId("btnLeftImg");
  var btnRightImg = byId("btnRightImg");
  var btnLeftSvg = byId("btnLeftSvg");
  var btnRightSvg = byId("btnRightSvg");
  var btnGrab = byId("btnGrab");
  var grabPriceText = byId("grabPriceText");
  var pityNoteText = byId("pityNoteText");
  var invGrid = byId("invGrid");
  var invSubText = byId("invSubText");
  var toastBanner = byId("toastBanner");
  var winModal = byId("winModal");
  var winTitle = byId("winTitle");
  var winDesc = byId("winDesc");
  var winCloseBtn = byId("winCloseBtn");
  var shipModal = byId("shipModal");
  var shipCloseBtn = byId("shipCloseBtn");

  // Pré-carrega os 3 frames da garra para evitar piscar na troca
  ["assets/garra_aberta.png", "assets/garra_semiaberta.png", "assets/garra_fechada.png"].forEach(function (src) {
    var im = new Image();
    im.src = src;
  });

  function attachAssetFallback(imgEl, baseName, onAllFailed) {
    if (!imgEl) return;
    var candidates = [
      "assets/" + baseName + ".png",
      "assets/" + baseName + ".jpeg",
      "assets/" + baseName + ".jpg",
      "assets/" + baseName + ".PNG",
      "assets/" + baseName + ".JPEG",
      "assets/" + baseName + ".JPG"
    ];
    var idx = 0;

    function tryNext() {
      idx += 1;
      if (idx < candidates.length) {
        imgEl.src = candidates[idx];
      } else {
        if (window.console && console.warn) {
          console.warn("Asset não encontrado em assets/: " + baseName);
        }
        if (onAllFailed) onAllFailed();
      }
    }

    imgEl.addEventListener("error", tryNext);
    if (imgEl.complete && imgEl.naturalWidth === 0) {
      tryNext();
    }
  }

  attachAssetFallback(machineBg, "maquina_fundo", function () {
    if (machineBg) machineBg.classList.add("hidden");
    if (cabinet) cabinet.classList.add("no-bg");
  });

  attachAssetFallback(plushPile, "pilha_pelucias", function () {
    if (plushPile) plushPile.classList.add("hidden");
  });

  attachAssetFallback(btnLeftImg, "botao_esquerda", function () {
    if (btnLeftImg) btnLeftImg.classList.add("hidden");
    if (btnLeftSvg) btnLeftSvg.classList.remove("hidden");
  });

  attachAssetFallback(btnRightImg, "botao_direita", function () {
    if (btnRightImg) btnRightImg.classList.add("hidden");
    if (btnRightSvg) btnRightSvg.classList.remove("hidden");
  });

  var audioCtx = null;
  function beep(freq, dur, type, gainVal) {
    if (state.muted) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = type || "square";
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal || 0.045, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (dur || 0.08));
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + (dur || 0.08));
    } catch (e) {}
  }

  var toastTimer = null;
  function showToast(msg, ms) {
    if (!toastBanner) return;
    toastBanner.textContent = msg;
    toastBanner.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastBanner.classList.add("hidden");
    }, ms || 1800);
  }

  function formatBRL(v) {
    return "R$ " + v.toFixed(2).replace(".", ",");
  }

  function getCurrentTier() {
    return TIERS[state.tier] || TIERS.media;
  }

  function getCurrentChance() {
    var t = getCurrentTier();
    var pityBonus = state.pity[state.tier] || 0;
    return Math.min(t.maxChance, t.baseChance + pityBonus);
  }

  function renderUI() {
    var t = getCurrentTier();
    var pityBonus = state.pity[state.tier] || 0;
    var totalChance = getCurrentChance();

    if (balanceText) balanceText.textContent = "R$ " + state.balance.toFixed(0);
    if (invCountTop) invCountTop.textContent = state.inventory + "/" + SHIP_GOAL;
    if (shipProgressText) shipProgressText.textContent = state.inventory + "/" + SHIP_GOAL + " PELÚCIAS • FRETE GRÁTIS";
    if (shipFill) shipFill.style.width = Math.min(100, (state.inventory / SHIP_GOAL) * 100) + "%";

    tierButtons.forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-tier") === state.tier);
    });

    if (chanceText) chanceText.textContent = totalChance + "%";
    if (pityText) pityText.textContent = "+" + pityBonus + "%";
    if (tierNameText) tierNameText.textContent = t.name;
    if (grabPriceText) grabPriceText.textContent = formatBRL(t.price);
    if (pityNoteText) pityNoteText.innerHTML = "Próxima tentativa <b>+" + t.pityStep + "%</b> de chance se falhar!";
    if (invSubText) invSubText.textContent = "(" + state.inventory + "/" + SHIP_GOAL + " para Envio)";
    if (muteBtn) muteBtn.textContent = state.muted ? "🔇" : "🔊";

    if (invGrid) {
      invGrid.innerHTML = "";
      var shown = Math.min(state.inventory, 3);
      for (var i = 0; i < 3; i++) {
        var img = document.createElement("img");
        img.draggable = false;
        var isWon = i < shown;
        img.src = isWon ? "assets/urso_pelucia.png" : "assets/urso_misterioso.png";
        img.alt = isWon ? "Pelúcia obtida" : "Silhueta misteriosa";
        invGrid.appendChild(img);
      }
    }
  }

  var clawX = 50;
  var clawVel = 0;
  var prevVel = 0;
  var cableLen = IDLE_CABLE_CQW;
  var angleRad = 0;
  var angVel = 0;

  var leftHeld = false;
  var rightHeld = false;
  var phase = "idle";
  var phaseTimer = 0;
  var willWin = false;
  var dropAnimY = 0;
  var currentClawMode = "open";

  function setClawSprite(mode) {
    if (!clawImg || mode === currentClawMode) return;
    currentClawMode = mode;
    if (mode === "open") clawImg.src = "assets/garra_aberta.png";
    else if (mode === "semi") clawImg.src = "assets/garra_semiaberta.png";
    else clawImg.src = "assets/garra_fechada.png";
  }

  function applyTransform() {
    var deg = (angleRad * 180) / Math.PI;
    if (railTrolley) railTrolley.style.left = clawX + "%";
    if (clawPendulum) {
      clawPendulum.style.left = clawX + "%";
      clawPendulum.style.transform = "translateX(-50%) rotate(" + deg.toFixed(2) + "deg)";
    }
    if (clawCable) clawCable.style.height = cableLen.toFixed(2) + "cqw";
  }

  function startGrab() {
    if (phase !== "idle") return;
    var t = getCurrentTier();
    if (state.balance < t.price) {
      showToast("SALDO INSUFICIENTE! TOQUE NO +");
      beep(190, 0.16, "sawtooth", 0.05);
      return;
    }

    state.balance -= t.price;
    willWin = Math.random() * 100 < getCurrentChance();
    saveState();
    renderUI();

    if (btnGrab) btnGrab.disabled = true;
    leftHeld = false;
    rightHeld = false;
    if (btnLeft) btnLeft.classList.remove("is-pressed");
    if (btnRight) btnRight.classList.remove("is-pressed");

    phase = "lowering";
    phaseTimer = 0;
    setClawSprite("open");
    beep(420, 0.09, "square");
  }

  function finishRound(won) {
    var t = getCurrentTier();
    if (won) {
      state.pity[state.tier] = 0;
      state.inventory += 1;
      saveState();
      renderUI();
      beep(660, 0.1, "square");
      setTimeout(function () { beep(880, 0.16, "square"); }, 90);

      if (state.inventory >= SHIP_GOAL) {
        if (shipModal) shipModal.classList.remove("hidden");
      } else {
        if (winTitle) winTitle.textContent = "VOCÊ GANHOU!";
        if (winDesc) winDesc.textContent = "Urso capturado! Agora você tem " + state.inventory + "/" + SHIP_GOAL + " pelúcias.";
        if (winModal) winModal.classList.remove("hidden");
      }
    } else {
      state.pity[state.tier] = Math.min(
        t.maxChance - t.baseChance,
        (state.pity[state.tier] || 0) + t.pityStep
      );
      saveState();
      renderUI();
      showToast("ESCAPOU! PITY +" + t.pityStep + "%");
      beep(240, 0.16, "sawtooth", 0.045);
    }

    if (btnGrab) btnGrab.disabled = false;
    phase = "idle";
  }

  var lastTs = null;
  function tick(now) {
    if (lastTs === null) lastTs = now;
    var rawDt = (now - lastTs) / 1000;
    var dt = Math.max(0.001, Math.min(isFinite(rawDt) ? rawDt : 0.016, 0.04));
    lastTs = now;
    phaseTimer += dt;
    prevVel = clawVel;

    if (phase === "idle") {
      var dir = (leftHeld ? -1 : 0) + (rightHeld ? 1 : 0);
      var targetVel = dir * CAR_MAX_SPEED;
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
        if (willWin && caughtPlush) {
          caughtPlush.classList.remove("hidden");
        }
        phase = "rising";
        phaseTimer = 0;
        beep(510, 0.08, "square");
      }
    } else if (phase === "rising") {
      clawVel *= Math.max(0, 1 - dt * 12);
      cableLen -= 32 * dt;
      if (!willWin && phaseTimer > 0.45 && caughtPlush && caughtPlush.classList.contains("hidden")) {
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
      var dist = DROP_X - clawX;
      var desired = Math.max(-36, Math.min(36, dist * 3.8));
      clawVel += (desired - clawVel) * Math.min(1, dt * 8);
      clawX += clawVel * dt;
      if (Math.abs(dist) < 0.7 && Math.abs(clawVel) < 3) {
        clawX = DROP_X;
        clawVel = 0;
        phase = "dropping";
        phaseTimer = 0;
        setClawSprite("open");
        if (caughtPlush) caughtPlush.classList.add("hidden");
        if (droppingPlush) {
          droppingPlush.style.left = DROP_X + "%";
          dropAnimY = 30;
          droppingPlush.style.top = dropAnimY + "%";
          droppingPlush.style.opacity = "1";
          droppingPlush.classList.remove("hidden");
        }
        beep(360, 0.09, "triangle");
      }
    } else if (phase === "dropping") {
      dropAnimY += 95 * dt;
      if (droppingPlush) {
        droppingPlush.style.top = dropAnimY + "%";
        if (dropAnimY > 68) {
          droppingPlush.style.opacity = String(Math.max(0, 1 - (dropAnimY - 68) / 14));
        }
      }
      if (phaseTimer >= 0.56) {
        if (droppingPlush) droppingPlush.classList.add("hidden");
        phase = "returning";
        phaseTimer = 0;
      }
    } else if (phase === "returning") {
      var rDist = 50 - clawX;
      var rDesired = Math.max(-42, Math.min(42, rDist * 4));
      clawVel += (rDesired - clawVel) * Math.min(1, dt * 8);
      clawX += clawVel * dt;
      if (Math.abs(rDist) < 0.8 && Math.abs(clawVel) < 3) {
        clawX = 50;
        clawVel = 0;
        finishRound(true);
      }
    }

    var accel = (clawVel - prevVel) / Math.max(dt, 0.008);
    var effectiveL = 0.55 + (cableLen / 100) * 1.15;
    var gravityTorque = -(20.0 / effectiveL) * Math.sin(angleRad);
    var driveTorque = (accel * 0.0115) * Math.cos(angleRad);
    var damping = (phase === "lowering" || phase === "rising") ? 3.4 : 1.7;

    angVel += (gravityTorque + driveTorque - damping * angVel) * dt;
    angleRad += angVel * dt;

    var maxAngle = 0.42;
    if (angleRad > maxAngle) {
      angleRad = maxAngle;
      angVel *= -0.35;
    } else if (angleRad < -maxAngle) {
      angleRad = -maxAngle;
      angVel *= -0.35;
    }

    applyTransform();
    window.requestAnimationFrame(tick);
  }

  function bindHoldButton(btn, onChange) {
    if (!btn) return;
    function start(e) {
      if (e && e.cancelable) e.preventDefault();
      if (phase !== "idle") return;
      onChange(true);
      btn.classList.add("is-pressed");
    }
    function stop() {
      onChange(false);
      btn.classList.remove("is-pressed");
    }
    if (window.PointerEvent) {
      btn.addEventListener("pointerdown", start);
      btn.addEventListener("pointerup", stop);
      btn.addEventListener("pointercancel", stop);
      btn.addEventListener("pointerleave", stop);
      window.addEventListener("pointerup", stop);
    } else {
      btn.addEventListener("touchstart", start, { passive: false });
      btn.addEventListener("touchend", stop);
      btn.addEventListener("touchcancel", stop);
      btn.addEventListener("mousedown", start);
      btn.addEventListener("mouseup", stop);
      btn.addEventListener("mouseleave", stop);
      window.addEventListener("mouseup", stop);
    }
    btn.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  }

  bindHoldButton(btnLeft, function (v) { leftHeld = v; });
  bindHoldButton(btnRight, function (v) { rightHeld = v; });
  if (btnGrab) btnGrab.addEventListener("click", startGrab);

  window.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      if (phase === "idle") {
        leftHeld = true;
        if (btnLeft) btnLeft.classList.add("is-pressed");
      }
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      if (phase === "idle") {
        rightHeld = true;
        if (btnRight) btnRight.classList.add("is-pressed");
      }
    } else if (e.key === " " || e.key === "Enter") {
      if (winModal && !winModal.classList.contains("hidden")) {
        winModal.classList.add("hidden");
        return;
      }
      if (shipModal && !shipModal.classList.contains("hidden")) {
        if (shipCloseBtn) shipCloseBtn.click();
        return;
      }
      e.preventDefault();
      startGrab();
    }
  });

  window.addEventListener("keyup", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      leftHeld = false;
      if (btnLeft) btnLeft.classList.remove("is-pressed");
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      rightHeld = false;
      if (btnRight) btnRight.classList.remove("is-pressed");
    }
  });

  tierButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (phase !== "idle") return;
      var tier = btn.getAttribute("data-tier");
      if (!tier || !TIERS[tier]) return;
      state.tier = tier;
      saveState();
      renderUI();
      beep(520, 0.06, "square");
    });
  });

  if (addBalanceBtn) {
    addBalanceBtn.addEventListener("click", function () {
      state.balance += 10;
      saveState();
      renderUI();
      showToast("+R$ 10 DE SALDO DE TESTE!");
      beep(740, 0.08, "triangle");
    });
  }

  if (muteBtn) {
    muteBtn.addEventListener("click", function () {
      state.muted = !state.muted;
      saveState();
      renderUI();
    });
  }

  if (winCloseBtn && winModal) {
    winCloseBtn.addEventListener("click", function () {
      winModal.classList.add("hidden");
    });
  }

  if (shipCloseBtn && shipModal) {
    shipCloseBtn.addEventListener("click", function () {
      shipModal.classList.add("hidden");
      state.inventory = 0;
      saveState();
      renderUI();
      showToast("PEDIDO ENVIADO (SIMULAÇÃO)!");
    });
  }

  renderUI();
  applyTransform();
  window.requestAnimationFrame(tick);
})();

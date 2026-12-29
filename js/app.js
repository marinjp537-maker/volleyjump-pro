/**
 * Controlador principal de VolleyJump Pro.
 * Regla clave: 3 intentos por sección -> calcula y guarda SOLO el valor más alto (bestCm),
 * junto con la fecha y el tipo de salto (bloqueo o ataque).
 */
(function () {
  const CATEGORIES = ['sj', 'cmj_spike', 'bloqueo'];
  const CAT_LABELS = {
    sj: 'SJ (Sin impulso)',
    cmj_spike: 'CMJ / Spike',
    bloqueo: 'Altura de Bloqueo'
  };
  const COURT_KEY = 'volleyjump_court_mode_v1';

  const state = {
    players: [],
    records: [],
    activeView: 'registrar',
    selectedPlayerId: '',
    globalJumpType: 'ataque',
    sectionTypes: {
      sj: 'ataque',
      cmj_spike: 'ataque',
      bloqueo: 'bloqueo'
    },
    cloudCfg: null,
    syncState: 'local' // local | online | syncing | error
  };

  function uid(prefix = 'id') {
    if (window.crypto && crypto.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function fmtCm(val) {
    if (val === null || val === undefined || val === '' || Number.isNaN(Number(val))) return '—';
    const n = Number(val);
    return `${Number.isInteger(n) ? n : n.toFixed(1)} cm`;
  }

  function formatDateShort(iso) {
    if (!iso) return '—';
    const [y, m, d] = String(iso).slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg, kind = 'info') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast toast-${kind}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3400);
  }

  // --- Navegación ---
  function switchView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${viewName}`));
    document.querySelectorAll('.nav-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === viewName));
    if (viewName === 'evolucion') {
      renderEvolutionView();
    } else if (viewName === 'equipo') {
      renderPlayersGrid();
    } else if (viewName === 'datos') {
      renderDataView();
    } else {
      renderRegisterView();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --- Modo Cancha ---
  function applyCourtMode(enabled) {
    document.body.classList.toggle('court-mode', enabled);
    const btn = document.getElementById('btnCourtMode');
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    localStorage.setItem(COURT_KEY, enabled ? '1' : '0');
    if (state.activeView === 'evolucion') {
      renderEvolutionView();
    }
  }

  // --- Datos de ejemplo iniciales ---
  function buildDemoData() {
    const now = new Date();
    const daysAgo = (n) => {
      const d = new Date(now);
      d.setDate(d.getDate() - n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    const p1 = { id: 'demo_p1', name: 'Valentina Gómez', number: '7', position: 'Punta', heightCm: 179, standingReachCm: 229, notes: 'Salto explosivo', updatedAt: now.toISOString() };
    const p2 = { id: 'demo_p2', name: 'Mateo Herrera', number: '12', position: 'Central', heightCm: 193, standingReachCm: 249, notes: 'Especialista en bloqueo', updatedAt: now.toISOString() };
    const p3 = { id: 'demo_p3', name: 'Camila Rojas', number: '4', position: 'Opuesto', heightCm: 183, standingReachCm: 235, notes: 'Zurda', updatedAt: now.toISOString() };

    const records = [
      // Valentina (progresión 6 semanas)
      { id: 'demo_r1', playerId: p1.id, date: daysAgo(42), category: 'sj', jumpType: 'ataque', bestCm: 280, standingReachCm: 229 },
      { id: 'demo_r2', playerId: p1.id, date: daysAgo(42), category: 'cmj_spike', jumpType: 'ataque', bestCm: 294, standingReachCm: 229 },
      { id: 'demo_r3', playerId: p1.id, date: daysAgo(42), category: 'bloqueo', jumpType: 'bloqueo', bestCm: 283, standingReachCm: 229 },
      { id: 'demo_r4', playerId: p1.id, date: daysAgo(28), category: 'sj', jumpType: 'ataque', bestCm: 283, standingReachCm: 229 },
      { id: 'demo_r5', playerId: p1.id, date: daysAgo(28), category: 'cmj_spike', jumpType: 'ataque', bestCm: 298, standingReachCm: 229 },
      { id: 'demo_r6', playerId: p1.id, date: daysAgo(28), category: 'bloqueo', jumpType: 'bloqueo', bestCm: 286, standingReachCm: 229 },
      { id: 'demo_r7', playerId: p1.id, date: daysAgo(14), category: 'sj', jumpType: 'ataque', bestCm: 286, standingReachCm: 229 },
      { id: 'demo_r8', playerId: p1.id, date: daysAgo(14), category: 'cmj_spike', jumpType: 'ataque', bestCm: 302, standingReachCm: 229 },
      { id: 'demo_r9', playerId: p1.id, date: daysAgo(14), category: 'bloqueo', jumpType: 'bloqueo', bestCm: 290, standingReachCm: 229 },
      { id: 'demo_r10', playerId: p1.id, date: daysAgo(3), category: 'sj', jumpType: 'ataque', bestCm: 288, standingReachCm: 229 },
      { id: 'demo_r11', playerId: p1.id, date: daysAgo(3), category: 'cmj_spike', jumpType: 'ataque', bestCm: 306, standingReachCm: 229 },
      { id: 'demo_r12', playerId: p1.id, date: daysAgo(3), category: 'bloqueo', jumpType: 'bloqueo', bestCm: 293, standingReachCm: 229 },
      // Mateo
      { id: 'demo_r13', playerId: p2.id, date: daysAgo(35), category: 'sj', jumpType: 'bloqueo', bestCm: 306, standingReachCm: 249 },
      { id: 'demo_r14', playerId: p2.id, date: daysAgo(35), category: 'cmj_spike', jumpType: 'ataque', bestCm: 325, standingReachCm: 249 },
      { id: 'demo_r15', playerId: p2.id, date: daysAgo(35), category: 'bloqueo', jumpType: 'bloqueo', bestCm: 312, standingReachCm: 249 },
      { id: 'demo_r16', playerId: p2.id, date: daysAgo(10), category: 'sj', jumpType: 'bloqueo', bestCm: 310, standingReachCm: 249 },
      { id: 'demo_r17', playerId: p2.id, date: daysAgo(10), category: 'cmj_spike', jumpType: 'ataque', bestCm: 331, standingReachCm: 249 },
      { id: 'demo_r18', playerId: p2.id, date: daysAgo(10), category: 'bloqueo', jumpType: 'bloqueo', bestCm: 318, standingReachCm: 249 },
      // Camila
      { id: 'demo_r19', playerId: p3.id, date: daysAgo(21), category: 'sj', jumpType: 'ataque', bestCm: 286, standingReachCm: 235 },
      { id: 'demo_r20', playerId: p3.id, date: daysAgo(21), category: 'cmj_spike', jumpType: 'ataque', bestCm: 305, standingReachCm: 235 },
      { id: 'demo_r21', playerId: p3.id, date: daysAgo(5), category: 'cmj_spike', jumpType: 'ataque', bestCm: 309, standingReachCm: 235 },
      { id: 'demo_r22', playerId: p3.id, date: daysAgo(5), category: 'bloqueo', jumpType: 'bloqueo', bestCm: 295, standingReachCm: 235 }
    ].map((r) => ({ ...r, updatedAt: now.toISOString() }));

    return { players: [p1, p2, p3], records };
  }

  // --- Carga y sincronización ---
  async function reloadFromDB() {
    state.players = await VolleyDB.getAllPlayers();
    state.records = await VolleyDB.getAllRecords();
    if (!state.selectedPlayerId || !state.players.some((p) => p.id === state.selectedPlayerId)) {
      state.selectedPlayerId = state.players[0] ? state.players[0].id : '';
    }
    populatePlayerSelects();
  }

  function getPlayerById(id) {
    return state.players.find((p) => p.id === id) || null;
  }

  function populatePlayerSelects() {
    const regSelect = document.getElementById('sessionPlayer');
    const chartSelect = document.getElementById('chartPlayer');
    const histSelect = document.getElementById('histPlayer');

    const prevChart = chartSelect.value;
    const prevHist = histSelect.value;

    regSelect.innerHTML = '';
    if (!state.players.length) {
      regSelect.innerHTML = '<option value="">— Sin jugadores —</option>';
    } else {
      state.players.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.number ? `#${p.number} ${p.name}` : p.name;
        regSelect.appendChild(opt);
      });
      regSelect.value = state.selectedPlayerId;
    }

    chartSelect.innerHTML = '<option value="all">Todo el equipo</option>';
    histSelect.innerHTML = '<option value="all">Todos los jugadores</option>';
    state.players.forEach((p) => {
      const label = p.number ? `#${p.number} ${p.name}` : p.name;
      const o1 = new Option(label, p.id);
      const o2 = new Option(label, p.id);
      chartSelect.appendChild(o1);
      histSelect.appendChild(o2);
    });

    if (prevChart && Array.from(chartSelect.options).some((o) => o.value === prevChart)) {
      chartSelect.value = prevChart;
    }
    if (prevHist && Array.from(histSelect.options).some((o) => o.value === prevHist)) {
      histSelect.value = prevHist;
    }
  }

  function getBestForPlayer(playerId, category) {
    const list = state.records.filter((r) => r.playerId === playerId && r.category === category);
    if (!list.length) return null;
    return Math.max(...list.map((r) => r.bestCm));
  }

  // --- Vista Registrar ---
  function renderRegisterView() {
    const player = getPlayerById(state.selectedPlayerId);
    const reachInput = document.getElementById('sessionReach');
    const summaryBar = document.getElementById('playerSummaryBar');
    const today = todayISO();
    const todayCount = state.records.filter((r) => r.date === today).length;
    document.getElementById('todayCountBadge').textContent = `${todayCount} ${todayCount === 1 ? 'registro' : 'registros'} hoy`;

    if (player) {
      reachInput.value = player.standingReachCm ?? '';
      const bestSJ = getBestForPlayer(player.id, 'sj');
      const bestCMJ = getBestForPlayer(player.id, 'cmj_spike');
      const bestBLK = getBestForPlayer(player.id, 'bloqueo');
      summaryBar.innerHTML = `
        <span class="summary-chip">${escapeHtml(player.position)}${player.number ? ` · #${escapeHtml(player.number)}` : ''}</span>
        <span class="summary-chip">Alcance: <strong>${fmtCm(player.standingReachCm)}</strong></span>
        <span class="summary-chip">PR SJ: <strong>${fmtCm(bestSJ)}</strong></span>
        <span class="summary-chip">PR CMJ/Spike: <strong>${fmtCm(bestCMJ)}</strong></span>
        <span class="summary-chip">PR Bloqueo: <strong>${fmtCm(bestBLK)}</strong></span>
      `;
    } else {
      reachInput.value = '';
      summaryBar.innerHTML = '<span class="summary-chip">Agrega un jugador con el botón <strong>＋</strong> para comenzar a registrar.</span>';
    }

    CATEGORIES.forEach((cat) => updateSectionBest(cat));
    renderRecentList();
  }

  function getSectionAttempts(cat) {
    const values = [1, 2, 3].map((i) => {
      const input = document.getElementById(`${cat}-${i}`);
      const raw = input.value.trim();
      const num = raw === '' ? null : Number(raw);
      return num !== null && Number.isFinite(num) && num > 0 ? { index: i, val: num } : null;
    });
    return values;
  }

  function updateSectionBest(cat) {
    const attempts = getSectionAttempts(cat);
    const valid = attempts.filter(Boolean);
    const banner = document.getElementById(`best-banner-${cat}`);
    const valEl = document.getElementById(`best-val-${cat}`);
    const metaEl = document.getElementById(`best-meta-${cat}`);
    const saveBtn = document.querySelector(`.btn-save-section[data-category="${cat}"]`);

    // Quitar resaltado previo
    [1, 2, 3].forEach((i) => {
      const box = document.getElementById(`${cat}-${i}`).closest('.attempt-box');
      box.classList.remove('is-best');
    });

    if (!valid.length) {
      banner.classList.remove('has-best');
      valEl.textContent = '— cm';
      metaEl.textContent = 'Ingresa al menos 1 intento';
      saveBtn.disabled = true;
    } else {
      const best = valid.reduce((a, b) => (b.val > a.val ? b : a));
      const bestBox = document.getElementById(`${cat}-${best.index}`).closest('.attempt-box');
      bestBox.classList.add('is-best');
      banner.classList.add('has-best');
      valEl.textContent = fmtCm(best.val);

      const reachRaw = Number(document.getElementById('sessionReach').value);
      let extra = `Intento #${best.index} · Tipo: ${state.sectionTypes[cat] === 'bloqueo' ? 'Bloqueo' : 'Ataque'}`;
      if (Number.isFinite(reachRaw) && reachRaw > 0 && best.val > reachRaw) {
        const diff = best.val - reachRaw;
        extra += ` · Salto neto: +${fmtCm(diff)}`;
      }
      metaEl.textContent = extra;
      saveBtn.disabled = !state.selectedPlayerId;
    }

    updateSaveAllButton();
  }

  function updateSaveAllButton() {
    const btn = document.getElementById('btnSaveAll');
    const anyReady = state.selectedPlayerId && CATEGORIES.some((cat) => getSectionAttempts(cat).some(Boolean));
    btn.disabled = !anyReady;
  }

  function clearSection(cat) {
    [1, 2, 3].forEach((i) => {
      document.getElementById(`${cat}-${i}`).value = '';
    });
    updateSectionBest(cat);
  }

  function setSectionTypeUI(cat, type) {
    state.sectionTypes[cat] = type;
    const chip = document.querySelector(`.type-chip[data-section-type="${cat}"]`);
    if (chip) {
      chip.dataset.type = type;
      chip.textContent = type === 'bloqueo' ? 'Bloqueo' : 'Ataque';
      chip.classList.toggle('type-bloqueo', type === 'bloqueo');
    }
    updateSectionBest(cat);
  }

  async function saveSectionRecord(cat, silent = false) {
    const player = getPlayerById(state.selectedPlayerId);
    if (!player) {
      toast('Selecciona o crea un jugador primero.', 'error');
      return null;
    }
    const valid = getSectionAttempts(cat).filter(Boolean);
    if (!valid.length) return null;

    // REGLA PRINCIPAL: calcular y guardar SOLO el valor más alto de los 3 intentos
    const bestVal = Math.max(...valid.map((v) => v.val));
    const date = document.getElementById('sessionDate').value || todayISO();
    const reachVal = document.getElementById('sessionReach').value;
    const reach = reachVal !== '' && Number.isFinite(Number(reachVal)) ? Number(reachVal) : player.standingReachCm;

    const record = {
      id: uid('rec'),
      playerId: player.id,
      date,
      category: cat,
      jumpType: state.sectionTypes[cat],
      bestCm: bestVal,
      standingReachCm: reach,
      updatedAt: new Date().toISOString()
    };

    await VolleyDB.saveRecord(record);
    clearSection(cat);

    if (!silent) {
      await reloadFromDB();
      renderRegisterView();
      toast(`Guardado mejor ${CAT_LABELS[cat]}: ${fmtCm(bestVal)} (${record.jumpType})`, 'success');
      maybeAutoSync();
    }
    return record;
  }

  async function saveAllSections() {
    const saved = [];
    for (const cat of CATEGORIES) {
      const rec = await saveSectionRecord(cat, true);
      if (rec) saved.push(rec);
    }
    if (!saved.length) {
      toast('No hay intentos ingresados para guardar.', 'error');
      return;
    }
    await reloadFromDB();
    renderRegisterView();
    const summary = saved.map((r) => `${CAT_LABELS[r.category]}: ${fmtCm(r.bestCm)}`).join(' · ');
    toast(`Sesión guardada (${saved.length}): ${summary}`, 'success');
    maybeAutoSync();
  }

  function renderRecentList() {
    const container = document.getElementById('recentRecordsList');
    const latest = state.records.slice(0, 6);
    if (!latest.length) {
      container.innerHTML = '<p class="card-desc">Aún no hay saltos guardados.</p>';
      return;
    }
    container.innerHTML = latest
      .map((r) => {
        const p = getPlayerById(r.playerId);
        const typeCls = r.jumpType === 'bloqueo' ? 'badge-bloqueo' : 'badge-ataque';
        return `
          <div class="recent-item">
            <div class="recent-item-meta">
              <span class="recent-item-title">${escapeHtml(p ? p.name : 'Jugador')}</span>
              <span class="recent-item-sub">${formatDateShort(r.date)} · ${escapeHtml(CAT_LABELS[r.category] || r.category)} · <span class="badge ${typeCls}">${escapeHtml(r.jumpType)}</span></span>
            </div>
            <strong class="recent-item-val">${fmtCm(r.bestCm)}</strong>
          </div>
        `;
      })
      .join('');
  }

  // --- Vista Evolución ---
  function renderEvolutionView() {
    const playerFilter = document.getElementById('chartPlayer').value || 'all';
    const categoryFilter = document.getElementById('chartCategory').value || 'all';
    const typeFilter = document.getElementById('chartJumpType').value || 'all';
    const groupBy = document.getElementById('chartGroupBy').value || 'week';

    const filtered = state.records.filter((r) => {
      if (playerFilter !== 'all' && r.playerId !== playerFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (typeFilter !== 'all' && r.jumpType !== typeFilter) return false;
      return true;
    });

    const kpis = VolleyCharts.computeKPIs(filtered);
    document.getElementById('kpiPR').textContent = kpis.pr ? fmtCm(kpis.pr.bestCm) : '—';
    document.getElementById('kpiPRMeta').textContent = kpis.pr
      ? `${formatDateShort(kpis.pr.date)} · ${CAT_LABELS[kpis.pr.category]} (${kpis.pr.jumpType})`
      : 'Sin datos';

    document.getElementById('kpiWeekAvg').textContent = kpis.weekAvg !== null ? fmtCm(kpis.weekAvg) : '—';
    document.getElementById('kpiWeekMeta').textContent = kpis.weeksCount
      ? `Promedio sobre ${kpis.weeksCount} ${kpis.weeksCount === 1 ? 'semana' : 'semanas'}`
      : 'Mejor salto semanal';

    document.getElementById('kpiMonthAvg').textContent = kpis.monthAvg !== null ? fmtCm(kpis.monthAvg) : '—';
    document.getElementById('kpiMonthMeta').textContent = kpis.monthsCount
      ? `Promedio sobre ${kpis.monthsCount} ${kpis.monthsCount === 1 ? 'mes' : 'meses'}`
      : 'Mejor salto mensual';

    if (kpis.gain !== null) {
      const sign = kpis.gain >= 0 ? '+' : '';
      document.getElementById('kpiGain').textContent = `${sign}${fmtCm(kpis.gain)}`;
      document.getElementById('kpiGainMeta').textContent = `Inicial: ${fmtCm(kpis.first.bestCm)} → PR: ${fmtCm(kpis.pr.bestCm)}`;
    } else {
      document.getElementById('kpiGain').textContent = '—';
      document.getElementById('kpiGainMeta').textContent = 'Del primer al mejor registro';
    }

    const groupText = groupBy === 'week' ? 'semanas' : groupBy === 'month' ? 'meses' : 'sesiones';
    document.getElementById('evolutionChartSubtitle').textContent = `Mejor marca registrada por ${groupText} (${filtered.length} registros)`;

    VolleyCharts.renderEvolution(filtered, categoryFilter, groupBy);
    VolleyCharts.renderTeamChart(state.players, state.records);
    renderTeamSummaryTable();
  }

  function renderTeamSummaryTable() {
    const tbody = document.querySelector('#teamSummaryTable tbody');
    if (!state.players.length) {
      tbody.innerHTML = '<tr><td colspan="5">Sin jugadores registrados.</td></tr>';
      return;
    }
    tbody.innerHTML = state.players
      .map((p) => `
        <tr>
          <td><strong>${p.number ? `#${escapeHtml(p.number)} ` : ''}${escapeHtml(p.name)}</strong></td>
          <td>${fmtCm(p.standingReachCm)}</td>
          <td>${fmtCm(getBestForPlayer(p.id, 'sj'))}</td>
          <td>${fmtCm(getBestForPlayer(p.id, 'cmj_spike'))}</td>
          <td>${fmtCm(getBestForPlayer(p.id, 'bloqueo'))}</td>
        </tr>
      `)
      .join('');
  }

  // --- Vista Equipo ---
  function renderPlayersGrid() {
    const grid = document.getElementById('playersGrid');
    if (!state.players.length) {
      grid.innerHTML = `
        <div class="panel empty-state" style="grid-column: 1 / -1;">
          <p>Todavía no hay jugadores en tu equipo.</p>
          <button type="button" class="btn btn-primary btn-lg" id="btnEmptyAddPlayer">＋ Agregar primer jugador</button>
        </div>
      `;
      const btn = document.getElementById('btnEmptyAddPlayer');
      if (btn) btn.addEventListener('click', () => openPlayerModal(null));
      return;
    }

    grid.innerHTML = state.players
      .map((p) => {
        const initials = p.name.split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';
        const bestSJ = getBestForPlayer(p.id, 'sj');
        const bestCMJ = getBestForPlayer(p.id, 'cmj_spike');
        const bestBLK = getBestForPlayer(p.id, 'bloqueo');
        const count = state.records.filter((r) => r.playerId === p.id).length;
        return `
          <article class="player-card">
            <div class="player-card-top">
              <div class="player-avatar">${escapeHtml(p.number || initials)}</div>
              <div>
                <h3>${escapeHtml(p.name)}</h3>
                <p>${escapeHtml(p.position)}${p.heightCm ? ` · ${fmtCm(p.heightCm)}` : ''} · ${count} reg.</p>
              </div>
            </div>
            <div class="player-metrics-row">
              <div class="pm-cell"><strong>${fmtCm(p.standingReachCm)}</strong><span>Alcance</span></div>
              <div class="pm-cell"><strong>${fmtCm(bestSJ)}</strong><span>SJ</span></div>
              <div class="pm-cell"><strong>${fmtCm(bestCMJ)}</strong><span>CMJ/Spike</span></div>
              <div class="pm-cell"><strong>${fmtCm(bestBLK)}</strong><span>Bloqueo</span></div>
            </div>
            ${p.notes ? `<p class="card-desc">${escapeHtml(p.notes)}</p>` : ''}
            <div class="player-card-actions">
              <button type="button" class="btn btn-primary" data-log-player="${escapeHtml(p.id)}">Registrar</button>
              <button type="button" class="btn btn-secondary" data-edit-player="${escapeHtml(p.id)}">Editar</button>
              <button type="button" class="btn btn-danger-ghost" data-del-player="${escapeHtml(p.id)}" title="Eliminar jugador">🗑️</button>
            </div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-log-player]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedPlayerId = btn.dataset.logPlayer;
        populatePlayerSelects();
        switchView('registrar');
      });
    });
    grid.querySelectorAll('[data-edit-player]').forEach((btn) => {
      btn.addEventListener('click', () => openPlayerModal(getPlayerById(btn.dataset.editPlayer)));
    });
    grid.querySelectorAll('[data-del-player]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const p = getPlayerById(btn.dataset.delPlayer);
        if (!p) return;
        if (!confirm(`¿Eliminar a ${p.name} y todos sus registros de salto?`)) return;
        await VolleyDB.deletePlayer(p.id);
        if (VolleyCloud.isConfigured(state.cloudCfg) && state.cloudCfg.autoSync) {
          VolleyCloud.deletePlayerRemote(state.cloudCfg, p.id).catch(() => {});
        }
        await reloadFromDB();
        renderPlayersGrid();
        toast(`${p.name} eliminado.`);
      });
    });
  }

  function openPlayerModal(player) {
    const dialog = document.getElementById('playerModal');
    document.getElementById('playerModalTitle').textContent = player ? 'Editar jugador' : 'Nuevo jugador';
    document.getElementById('pmId').value = player ? player.id : '';
    document.getElementById('pmName').value = player ? player.name : '';
    document.getElementById('pmNumber').value = player ? player.number || '' : '';
    document.getElementById('pmPosition').value = player ? player.position || 'Punta' : 'Punta';
    document.getElementById('pmHeight').value = player && player.heightCm != null ? player.heightCm : '';
    document.getElementById('pmReach').value = player && player.standingReachCm != null ? player.standingReachCm : '';
    document.getElementById('pmNotes').value = player ? player.notes || '' : '';
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', 'open');
  }

  function closePlayerModal() {
    const dialog = document.getElementById('playerModal');
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  // --- Vista Datos, Respaldo y Nube ---
  function renderDataView() {
    document.getElementById('statPlayers').textContent = state.players.length;
    document.getElementById('statRecords').textContent = state.records.length;
    renderCloudForm();
    renderHistoryTable();
  }

  function renderHistoryTable() {
    const pFilter = document.getElementById('histPlayer').value || 'all';
    const tFilter = document.getElementById('histType').value || 'all';
    const cFilter = document.getElementById('histCategory').value || 'all';

    const list = state.records.filter((r) => {
      if (pFilter !== 'all' && r.playerId !== pFilter) return false;
      if (tFilter !== 'all' && r.jumpType !== tFilter) return false;
      if (cFilter !== 'all' && r.category !== cFilter) return false;
      return true;
    });

    const tbody = document.querySelector('#historyTable tbody');
    const emptyEl = document.getElementById('historyEmpty');
    if (!list.length) {
      tbody.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');

    tbody.innerHTML = list
      .map((r) => {
        const p = getPlayerById(r.playerId);
        const typeCls = r.jumpType === 'bloqueo' ? 'badge-bloqueo' : 'badge-ataque';
        const diff = r.standingReachCm && r.bestCm > r.standingReachCm ? `+${fmtCm(r.bestCm - r.standingReachCm)}` : '—';
        return `
          <tr>
            <td>${formatDateShort(r.date)}</td>
            <td><strong>${escapeHtml(p ? p.name : 'Jugador')}</strong></td>
            <td>${escapeHtml(CAT_LABELS[r.category] || r.category)}</td>
            <td><span class="badge ${typeCls}">${escapeHtml(r.jumpType)}</span></td>
            <td><strong>${fmtCm(r.bestCm)}</strong></td>
            <td>${fmtCm(r.standingReachCm)}</td>
            <td>${diff}</td>
            <td>
              <button type="button" class="btn btn-danger-ghost btn-sm" data-del-rec="${escapeHtml(r.id)}" title="Eliminar registro">Eliminar</button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('[data-del-rec]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('¿Eliminar este registro de salto?')) return;
        const id = btn.dataset.delRec;
        await VolleyDB.deleteRecord(id);
        if (VolleyCloud.isConfigured(state.cloudCfg) && state.cloudCfg.autoSync) {
          VolleyCloud.deleteRecordRemote(state.cloudCfg, id).catch(() => {});
        }
        await reloadFromDB();
        renderDataView();
        toast('Registro eliminado.');
      });
    });
  }

  // --- Exportación / Importación ---
  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildExportRows() {
    return state.records.map((r) => {
      const p = getPlayerById(r.playerId);
      const diff = r.standingReachCm && r.bestCm > r.standingReachCm ? Number((r.bestCm - r.standingReachCm).toFixed(1)) : '';
      return {
        Fecha: r.date,
        Jugador: p ? p.name : r.playerId,
        Dorsal: p ? p.number || '' : '',
        Posicion: p ? p.position || '' : '',
        Seccion: CAT_LABELS[r.category] || r.category,
        Categoria_Codigo: r.category,
        Tipo_Salto: r.jumpType,
        Mejor_Salto_cm: r.bestCm,
        Alcance_Parado_cm: r.standingReachCm ?? '',
        Salto_Neto_cm: diff
      };
    });
  }

  function csvCell(val) {
    const s = String(val ?? '');
    if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function exportCSV() {
    const rows = buildExportRows();
    if (!rows.length) {
      toast('No hay registros para exportar.', 'error');
      return;
    }
    const headers = Object.keys(rows[0]);
    const lines = [
      headers.map(csvCell).join(','),
      ...rows.map((row) => headers.map((h) => csvCell(row[h])).join(','))
    ];
    // BOM UTF-8 para que Excel abra acentos y eñes correctamente
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `volleyjump_registros_${todayISO()}.csv`);
    toast('CSV exportado correctamente (compatible con Excel).', 'success');
  }

  function exportExcel() {
    const rows = buildExportRows();
    if (!rows.length) {
      toast('No hay registros para exportar.', 'error');
      return;
    }
    if (typeof window.XLSX === 'undefined') {
      toast('Excel nativo (.xlsx) requiere conexión la primera vez. Exportando CSV compatible con Excel...', 'info');
      exportCSV();
      return;
    }
    const wb = window.XLSX.utils.book_new();
    const wsRec = window.XLSX.utils.json_to_sheet(rows);
    window.XLSX.utils.book_append_sheet(wb, wsRec, 'Registros');

    const pRows = state.players.map((p) => ({
      Nombre: p.name,
      Dorsal: p.number || '',
      Posicion: p.position || '',
      Estatura_cm: p.heightCm ?? '',
      Alcance_Parado_cm: p.standingReachCm ?? '',
      PR_SJ_cm: getBestForPlayer(p.id, 'sj') ?? '',
      PR_CMJ_Spike_cm: getBestForPlayer(p.id, 'cmj_spike') ?? '',
      PR_Bloqueo_cm: getBestForPlayer(p.id, 'bloqueo') ?? '',
      Notas: p.notes || ''
    }));
    const wsPlayers = window.XLSX.utils.json_to_sheet(pRows);
    window.XLSX.utils.book_append_sheet(wb, wsPlayers, 'Equipo');

    window.XLSX.writeFile(wb, `volleyjump_equipo_${todayISO()}.xlsx`);
    toast('Archivo Excel (.xlsx) descargado.', 'success');
  }

  function exportJSON() {
    const payload = {
      app: 'VolleyJump Pro',
      version: 1,
      exportedAt: new Date().toISOString(),
      players: state.players,
      records: state.records
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
    triggerDownload(blob, `volleyjump_respaldo_${todayISO()}.json`);
    toast('Respaldo JSON descargado.', 'success');
  }

  function parseCSVLine(line, delimiter = ',') {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === delimiter) {
          result.push(current);
          current = '';
        } else {
          current += ch;
        }
      }
    }
    result.push(current);
    return result;
  }

  async function handleImportFile(file) {
    if (!file) return;
    const mode = document.getElementById('importMode').value;
    try {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      let playersToImport = [];
      let recordsToImport = [];

      if (file.name.toLowerCase().endsWith('.json')) {
        const data = JSON.parse(text);
        if (!Array.isArray(data.players) && !Array.isArray(data.records)) {
          throw new Error('El JSON no tiene el formato de respaldo de VolleyJump.');
        }
        playersToImport = data.players || [];
        recordsToImport = data.records || [];
      } else if (file.name.toLowerCase().endsWith('.csv')) {
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) throw new Error('El CSV está vacío.');
        const delimiter = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : ',';
        const headers = parseCSVLine(lines[0], delimiter).map((h) => h.trim().toLowerCase());
        const idx = (names) => headers.findIndex((h) => names.includes(h));

        const iDate = idx(['fecha', 'date']);
        const iName = idx(['jugador', 'player', 'nombre']);
        const iNum = idx(['dorsal', 'number']);
        const iPos = idx(['posicion', 'posición', 'position']);
        const iCat = idx(['categoria_codigo', 'category', 'seccion', 'sección']);
        const iType = idx(['tipo_salto', 'tipo', 'jumptype', 'jump_type']);
        const iBest = idx(['mejor_salto_cm', 'mejor_salto', 'bestcm', 'best_cm', 'salto_cm']);
        const iReach = idx(['alcance_parado_cm', 'alcance', 'standingreachcm', 'standing_reach_cm']);

        if (iDate < 0 || iName < 0 || iBest < 0) {
          throw new Error('El CSV debe contener al menos las columnas Fecha, Jugador y Mejor_Salto_cm.');
        }

        const existingByName = new Map(state.players.map((p) => [p.name.toLowerCase(), p]));
        const normalizeCat = (raw) => {
          const v = String(raw || '').toLowerCase();
          if (v.includes('sj') || v.includes('sin impulso')) return 'sj';
          if (v.includes('bloq')) return 'bloqueo';
          return 'cmj_spike';
        };

        for (let r = 1; r < lines.length; r++) {
          const cols = parseCSVLine(lines[r], delimiter);
          const name = (cols[iName] || '').trim();
          const best = Number((cols[iBest] || '').replace(',', '.'));
          const date = (cols[iDate] || '').trim().slice(0, 10);
          if (!name || !date || !Number.isFinite(best) || best <= 0) continue;

          const reach = iReach >= 0 && cols[iReach] !== '' ? Number(String(cols[iReach]).replace(',', '.')) : null;
          let player = existingByName.get(name.toLowerCase());
          if (!player) {
            player = {
              id: uid('pl'),
              name,
              number: iNum >= 0 ? (cols[iNum] || '').trim() : '',
              position: iPos >= 0 ? (cols[iPos] || 'Punta').trim() : 'Punta',
              heightCm: null,
              standingReachCm: Number.isFinite(reach) ? reach : null,
              notes: '',
              updatedAt: new Date().toISOString()
            };
            existingByName.set(name.toLowerCase(), player);
            playersToImport.push(player);
          }

          const rawType = iType >= 0 ? String(cols[iType] || '').toLowerCase() : '';
          recordsToImport.push({
            id: uid('rec'),
            playerId: player.id,
            date,
            category: normalizeCat(iCat >= 0 ? cols[iCat] : ''),
            jumpType: rawType.includes('bloq') ? 'bloqueo' : 'ataque',
            bestCm: best,
            standingReachCm: Number.isFinite(reach) ? reach : player.standingReachCm,
            updatedAt: new Date().toISOString()
          });
        }
      } else {
        throw new Error('Formato no soportado. Usa un archivo .json o .csv.');
      }

      if (mode === 'replace') {
        if (!confirm('¿Reemplazar TODOS tus datos locales con este respaldo?')) return;
        await VolleyDB.clearAll();
      }
      await VolleyDB.bulkUpsert(playersToImport, recordsToImport);
      await reloadFromDB();
      renderDataView();
      renderRegisterView();
      toast(`Importación lista: ${playersToImport.length} jugadores y ${recordsToImport.length} registros.`, 'success');
    } catch (err) {
      toast(`Error al importar: ${err.message}`, 'error');
    }
  }

  // --- Nube (Supabase / Firestore) ---
  function updateCloudStatusBadge(status, label) {
    state.syncState = status;
    const dot = document.getElementById('cloudDot');
    const txt = document.getElementById('cloudStatusText');
    dot.className = 'status-dot';
    if (status === 'online') dot.classList.add('online');
    else if (status === 'syncing') dot.classList.add('syncing');
    else if (status === 'error') dot.classList.add('error');
    txt.textContent = label;
  }

  function renderCloudForm() {
    const cfg = state.cloudCfg;
    document.querySelectorAll('[data-cloud-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cloudTab === cfg.provider);
    });
    document.getElementById('cloudFormSupabase').classList.toggle('hidden', cfg.provider !== 'supabase');
    document.getElementById('cloudFormFirestore').classList.toggle('hidden', cfg.provider !== 'firestore');
    document.getElementById('cloudFormNone').classList.toggle('hidden', cfg.provider !== 'none');

    document.getElementById('sbUrl').value = cfg.supabaseUrl || '';
    document.getElementById('sbKey').value = cfg.supabaseAnonKey || '';
    document.getElementById('fsProjectId').value = cfg.firebaseProjectId || '';
    document.getElementById('fsApiKey').value = cfg.firebaseApiKey || '';
    document.getElementById('cloudAutoSync').checked = Boolean(cfg.autoSync);

    const session = cfg.provider === 'supabase' ? VolleyCloud.getSession() : null;
    const outBox = document.getElementById('authSignedOutBox');
    const inBox = document.getElementById('authSignedInBox');
    if (session) {
      outBox.classList.add('hidden');
      inBox.classList.remove('hidden');
      document.getElementById('authUserEmail').textContent = session.user.email || 'Usuario autenticado';
    } else {
      outBox.classList.remove('hidden');
      inBox.classList.add('hidden');
    }

    const last = VolleyCloud.getLastSync();
    document.getElementById('cloudSyncLog').textContent = last
      ? `Última sincronización: ${new Date(last).toLocaleString('es')}`
      : 'Última sincronización: nunca';

    if (cfg.provider === 'supabase' && VolleyCloud.isConfigured(cfg)) {
      if (session) {
        const shortUser = (session.user.email || 'Cuenta').split('@')[0];
        updateCloudStatusBadge('online', shortUser.slice(0, 14));
      } else {
        updateCloudStatusBadge('local', 'Iniciar sesión');
      }
    } else if (cfg.provider === 'firestore' && VolleyCloud.isConfigured(cfg)) {
      updateCloudStatusBadge('online', 'Firestore');
    } else {
      updateCloudStatusBadge('local', 'Local');
    }
  }

  function readCloudForm() {
    const activeTab = document.querySelector('[data-cloud-tab].active');
    return {
      provider: activeTab ? activeTab.dataset.cloudTab : 'none',
      autoSync: document.getElementById('cloudAutoSync').checked,
      supabaseUrl: document.getElementById('sbUrl').value,
      supabaseAnonKey: document.getElementById('sbKey').value,
      firebaseProjectId: document.getElementById('fsProjectId').value,
      firebaseApiKey: document.getElementById('fsApiKey').value
    };
  }

  async function runCloudSync(mode = 'sync') {
    if (!VolleyCloud.isConfigured(state.cloudCfg)) {
      toast('Configura Supabase o Firestore primero.', 'error');
      return;
    }
    if (!VolleyCloud.isAuthenticated(state.cloudCfg)) {
      toast('Inicia sesión con tu cuenta en Datos y Nube para sincronizar.', 'error');
      return;
    }
    updateCloudStatusBadge('syncing', 'Sincronizando...');
    try {
      if (mode === 'push') {
        await VolleyCloud.pushAll(state.cloudCfg, state.players, state.records);
        VolleyCloud.setLastSync(new Date().toISOString());
        toast('Datos locales subidos a la nube.', 'success');
      } else if (mode === 'pull') {
        const remote = await VolleyCloud.pullAll(state.cloudCfg);
        await VolleyDB.bulkUpsert(remote.players, remote.records);
        VolleyCloud.setLastSync(new Date().toISOString());
        await reloadFromDB();
        toast(`Descargados ${remote.players.length} jugadores y ${remote.records.length} registros.`, 'success');
      } else {
        const res = await VolleyCloud.syncBidirectional(state.cloudCfg, state.players, state.records);
        await VolleyDB.bulkUpsert(res.players, res.records);
        await reloadFromDB();
        toast('Sincronización completada con la nube.', 'success');
      }
      renderDataView();
      if (state.activeView === 'evolucion') renderEvolutionView();
      if (state.activeView === 'equipo') renderPlayersGrid();
      renderRegisterView();
    } catch (err) {
      updateCloudStatusBadge('error', 'Error nube');
      toast(err.message, 'error');
    }
  }

  function maybeAutoSync() {
    if (state.cloudCfg && state.cloudCfg.autoSync && VolleyCloud.isAuthenticated(state.cloudCfg)) {
      runCloudSync('sync');
    }
  }

  // --- Eventos ---
  function bindEvents() {
    // Navegación
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.querySelectorAll('[data-goto]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.goto));
    });
    document.getElementById('btnCloudStatus').addEventListener('click', () => switchView('datos'));

    // Modo Cancha
    document.getElementById('btnCourtMode').addEventListener('click', () => {
      applyCourtMode(!document.body.classList.contains('court-mode'));
    });

    // Sesión
    document.getElementById('sessionPlayer').addEventListener('change', (e) => {
      state.selectedPlayerId = e.target.value;
      renderRegisterView();
    });

    document.getElementById('sessionReach').addEventListener('input', () => {
      CATEGORIES.forEach((cat) => updateSectionBest(cat));
    });

    document.getElementById('btnSaveReach').addEventListener('click', async () => {
      const player = getPlayerById(state.selectedPlayerId);
      if (!player) return toast('Selecciona un jugador.', 'error');
      const val = Number(document.getElementById('sessionReach').value);
      if (!Number.isFinite(val) || val < 100 || val > 320) {
        return toast('Ingresa un alcance parado válido (100 a 320 cm).', 'error');
      }
      await VolleyDB.savePlayer({ ...player, standingReachCm: val, updatedAt: new Date().toISOString() });
      await reloadFromDB();
      renderRegisterView();
      toast(`Alcance parado de ${player.name} actualizado a ${fmtCm(val)}.`, 'success');
      maybeAutoSync();
    });

    document.getElementById('btnQuickAddPlayer').addEventListener('click', () => openPlayerModal(null));
    document.getElementById('btnAddPlayerModal').addEventListener('click', () => openPlayerModal(null));

    // Toggle global Ataque / Bloqueo
    document.querySelectorAll('[data-global-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.globalType;
        state.globalJumpType = type;
        document.querySelectorAll('[data-global-type]').forEach((b) => b.classList.toggle('active', b === btn));
        CATEGORIES.forEach((cat) => setSectionTypeUI(cat, type));
      });
    });

    // Toggle por sección
    document.querySelectorAll('[data-section-type]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const cat = chip.dataset.sectionType;
        const next = chip.dataset.type === 'bloqueo' ? 'ataque' : 'bloqueo';
        setSectionTypeUI(cat, next);
      });
    });

    // Inputs de intentos y botones +/-
    document.querySelectorAll('.attempt-input').forEach((input) => {
      input.addEventListener('input', () => updateSectionBest(input.dataset.category));
    });

    document.querySelectorAll('.nudge-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = btn.closest('.nudge-row');
        const input = document.getElementById(row.dataset.target);
        const delta = Number(btn.dataset.delta);
        const reach = Number(document.getElementById('sessionReach').value);
        let current = input.value === '' ? (Number.isFinite(reach) && reach > 0 ? reach : 0) : Number(input.value);
        const next = Math.max(0, Math.round((current + delta) * 2) / 2);
        input.value = next > 0 ? next : '';
        updateSectionBest(input.dataset.category);
      });
    });

    document.querySelectorAll('.btn-clear-section').forEach((btn) => {
      btn.addEventListener('click', () => clearSection(btn.dataset.category));
    });

    document.querySelectorAll('.btn-save-section').forEach((btn) => {
      btn.addEventListener('click', () => saveSectionRecord(btn.dataset.category));
    });

    document.getElementById('btnClearAll').addEventListener('click', () => CATEGORIES.forEach(clearSection));
    document.getElementById('btnSaveAll').addEventListener('click', saveAllSections);

    // Filtros de evolución
    ['chartPlayer', 'chartCategory', 'chartJumpType', 'chartGroupBy'].forEach((id) => {
      document.getElementById(id).addEventListener('change', renderEvolutionView);
    });

    // Filtros de historial
    ['histPlayer', 'histType', 'histCategory'].forEach((id) => {
      document.getElementById(id).addEventListener('change', renderHistoryTable);
    });

    // Exportar / Importar
    document.getElementById('btnExportCSV').addEventListener('click', exportCSV);
    document.getElementById('btnExportExcel').addEventListener('click', exportExcel);
    document.getElementById('btnExportJSON').addEventListener('click', exportJSON);
    document.getElementById('inputImportFile').addEventListener('change', (e) => {
      handleImportFile(e.target.files[0]);
      e.target.value = '';
    });

    document.getElementById('btnSeedDemo').addEventListener('click', async () => {
      const demo = buildDemoData();
      await VolleyDB.bulkUpsert(demo.players, demo.records);
      await reloadFromDB();
      renderDataView();
      renderRegisterView();
      toast('Datos de ejemplo cargados (3 jugadores, 22 registros).', 'success');
    });

    document.getElementById('btnWipeLocal').addEventListener('click', async () => {
      if (!confirm('¿Borrar TODOS los jugadores y registros guardados en este navegador? Haz un respaldo antes.')) return;
      await VolleyDB.clearAll();
      await VolleyDB.setMeta('initialized', true);
      await reloadFromDB();
      renderDataView();
      renderRegisterView();
      toast('Base de datos local vaciada.');
    });

    // Nube UI
    document.querySelectorAll('[data-cloud-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.cloudCfg.provider = tab.dataset.cloudTab;
        document.querySelectorAll('[data-cloud-tab]').forEach((b) => b.classList.toggle('active', b === tab));
        document.getElementById('cloudFormSupabase').classList.toggle('hidden', tab.dataset.cloudTab !== 'supabase');
        document.getElementById('cloudFormFirestore').classList.toggle('hidden', tab.dataset.cloudTab !== 'firestore');
        document.getElementById('cloudFormNone').classList.toggle('hidden', tab.dataset.cloudTab !== 'none');
      });
    });

    document.getElementById('btnCopySql').addEventListener('click', async () => {
      const sql = document.getElementById('supabaseSqlPreview').textContent;
      try {
        await navigator.clipboard.writeText(sql);
        toast('SQL copiado al portapapeles.', 'success');
      } catch (_) {
        toast('No se pudo copiar automáticamente; selecciónalo manualmente.', 'error');
      }
    });

    document.getElementById('btnSaveCloudCfg').addEventListener('click', () => {
      state.cloudCfg = VolleyCloud.saveConfig(readCloudForm());
      renderCloudForm();
      toast('Configuración de nube guardada en este dispositivo.', 'success');
    });

    document.getElementById('btnAuthSignIn').addEventListener('click', async () => {
      const cfg = VolleyCloud.saveConfig(readCloudForm());
      state.cloudCfg = cfg;
      const email = document.getElementById('authEmail').value.trim();
      const password = document.getElementById('authPassword').value;
      if (!email || !password) return toast('Ingresa tu correo y contraseña.', 'error');
      try {
        await VolleyCloud.signIn(cfg, email, password);
        document.getElementById('authPassword').value = '';
        renderCloudForm();
        toast('Sesión iniciada correctamente.', 'success');
        await runCloudSync('sync');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('btnAuthSignUp').addEventListener('click', async () => {
      const cfg = VolleyCloud.saveConfig(readCloudForm());
      state.cloudCfg = cfg;
      const email = document.getElementById('authEmail').value.trim();
      const password = document.getElementById('authPassword').value;
      if (!email || !password) return toast('Ingresa un correo y contraseña (mín. 6 caracteres).', 'error');
      try {
        const res = await VolleyCloud.signUp(cfg, email, password);
        document.getElementById('authPassword').value = '';
        if (res.needsConfirmation) {
          toast('Cuenta creada. Revisa tu correo para confirmar tu cuenta antes de iniciar sesión.', 'info');
        } else {
          renderCloudForm();
          toast('Cuenta creada y sesión iniciada.', 'success');
          await runCloudSync('sync');
        }
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('btnAuthSignOut').addEventListener('click', async () => {
      await VolleyCloud.signOut(state.cloudCfg);
      renderCloudForm();
      toast('Sesión cerrada. Los datos locales siguen disponibles en IndexedDB.');
    });

    document.getElementById('btnTestCloud').addEventListener('click', async () => {
      const cfg = VolleyCloud.saveConfig(readCloudForm());
      state.cloudCfg = cfg;
      try {
        const msg = await VolleyCloud.testConnection(cfg);
        renderCloudForm();
        toast(msg, 'success');
      } catch (err) {
        updateCloudStatusBadge('error', 'Error nube');
        toast(err.message, 'error');
      }
    });

    document.getElementById('btnSyncNow').addEventListener('click', () => {
      state.cloudCfg = VolleyCloud.saveConfig(readCloudForm());
      runCloudSync('sync');
    });
    document.getElementById('btnPushCloud').addEventListener('click', () => {
      state.cloudCfg = VolleyCloud.saveConfig(readCloudForm());
      runCloudSync('push');
    });
    document.getElementById('btnPullCloud').addEventListener('click', () => {
      state.cloudCfg = VolleyCloud.saveConfig(readCloudForm());
      runCloudSync('pull');
    });

    // Modal Jugador
    document.getElementById('btnClosePlayerModal').addEventListener('click', closePlayerModal);
    document.getElementById('btnCancelPlayerModal').addEventListener('click', closePlayerModal);
    document.getElementById('playerForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('pmId').value || uid('pl');
      const saved = await VolleyDB.savePlayer({
        id,
        name: document.getElementById('pmName').value,
        number: document.getElementById('pmNumber').value,
        position: document.getElementById('pmPosition').value,
        heightCm: document.getElementById('pmHeight').value,
        standingReachCm: document.getElementById('pmReach').value,
        notes: document.getElementById('pmNotes').value,
        updatedAt: new Date().toISOString()
      });
      state.selectedPlayerId = saved.id;
      closePlayerModal();
      await reloadFromDB();
      if (state.activeView === 'equipo') renderPlayersGrid();
      else renderRegisterView();
      toast(`Jugador ${saved.name} guardado.`, 'success');
      maybeAutoSync();
    });
  }

  // --- Inicialización ---
  async function init() {
    document.getElementById('sessionDate').value = todayISO();
    state.cloudCfg = VolleyCloud.loadConfig();
    applyCourtMode(localStorage.getItem(COURT_KEY) === '1');
    setSectionTypeUI('sj', 'ataque');
    setSectionTypeUI('cmj_spike', 'ataque');
    setSectionTypeUI('bloqueo', 'bloqueo');

    try {
      await VolleyDB.init();
      document.getElementById('statDBStatus').textContent = 'OK';
    } catch (err) {
      document.getElementById('statDBStatus').textContent = 'Error';
      toast(`Error con IndexedDB: ${err.message}`, 'error');
      return;
    }

    const initialized = await VolleyDB.getMeta('initialized');
    if (!initialized) {
      let loadedFromCloud = false;
      if (VolleyCloud.isAuthenticated(state.cloudCfg)) {
        try {
          const remote = await VolleyCloud.pullAll(state.cloudCfg);
          if (remote.players.length || remote.records.length) {
            await VolleyDB.bulkUpsert(remote.players, remote.records);
            loadedFromCloud = true;
            toast(`Conectado a la nube: ${remote.players.length} jugadores y ${remote.records.length} registros cargados.`, 'success');
          }
        } catch (_) {
          // Si está sin conexión en cancha, continúa en modo local
        }
      }
      if (!loadedFromCloud) {
        const demo = buildDemoData();
        await VolleyDB.bulkUpsert(demo.players, demo.records);
        toast('Cargamos 3 jugadores de ejemplo para que pruebes la app.', 'info');
      }
      await VolleyDB.setMeta('initialized', true);
    }

    await reloadFromDB();
    bindEvents();
    renderCloudForm();
    renderRegisterView();

    if (initialized && state.cloudCfg.autoSync && VolleyCloud.isAuthenticated(state.cloudCfg)) {
      VolleyCloud.pullAll(state.cloudCfg)
        .then(async (remote) => {
          if (remote.players.length || remote.records.length) {
            await VolleyDB.bulkUpsert(remote.players, remote.records);
            await reloadFromDB();
            renderRegisterView();
          }
        })
        .catch(() => {});
    }

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();

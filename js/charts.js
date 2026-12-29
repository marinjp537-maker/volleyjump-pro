/**
 * Libreta visual de evolución con Chart.js y cálculo de métricas clave.
 */
(function () {
  let evolutionChart = null;
  let teamChart = null;

  const CATEGORY_META = {
    sj: { label: 'SJ (Sin impulso)', color: '#7c3aed', courtColor: '#d8b4fe' },
    cmj_spike: { label: 'CMJ / Spike', color: '#ea580c', courtColor: '#ff8c00' },
    bloqueo: { label: 'Altura de Bloqueo', color: '#0284c7', courtColor: '#00e5ff' }
  };

  function parseLocalDate(iso) {
    const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }

  function getISOWeekKey(iso) {
    const d = parseLocalDate(iso);
    const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = target.getUTCDay() || 7;
    target.setUTCDate(target.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((target - yearStart) / 86400000) + 1) / 7);
    return `${target.getUTCFullYear()}-S${String(weekNo).padStart(2, '0')}`;
  }

  function getMonthKey(iso) {
    return String(iso).slice(0, 7); // YYYY-MM
  }

  function formatBucketLabel(key, groupBy) {
    if (groupBy === 'month') {
      const [y, m] = key.split('-');
      const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
      return `${months[Number(m) - 1] || m} ${y.slice(2)}`;
    }
    if (groupBy === 'week') {
      return key.replace(/^20\d{2}-/, '');
    }
    const [y, m, d] = key.split('-');
    return `${d}/${m}/${y.slice(2)}`;
  }

  function groupMaxByBucket(records, groupBy) {
    const map = new Map();
    records.forEach((r) => {
      const key =
        groupBy === 'week'
          ? getISOWeekKey(r.date)
          : groupBy === 'month'
          ? getMonthKey(r.date)
          : r.date;
      const prev = map.get(key);
      if (prev === undefined || r.bestCm > prev.bestCm) {
        map.set(key, r);
      }
    });
    return map;
  }

  function avg(nums) {
    if (!nums.length) return null;
    return nums.reduce((a, b) => a + b, 0) / nums.length;
  }

  function computeKPIs(records) {
    if (!records.length) {
      return {
        pr: null,
        weekAvg: null,
        weeksCount: 0,
        monthAvg: null,
        monthsCount: 0,
        gain: null,
        first: null,
        latest: null
      };
    }

    const sorted = [...records].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (a.updatedAt || '').localeCompare(b.updatedAt || '');
    });

    const pr = sorted.reduce((best, r) => (r.bestCm > best.bestCm ? r : best), sorted[0]);
    const first = sorted[0];
    const latest = sorted[sorted.length - 1];

    const weekMap = groupMaxByBucket(sorted, 'week');
    const monthMap = groupMaxByBucket(sorted, 'month');

    const weekValues = Array.from(weekMap.values()).map((r) => r.bestCm);
    const monthValues = Array.from(monthMap.values()).map((r) => r.bestCm);

    return {
      pr,
      weekAvg: avg(weekValues),
      weeksCount: weekValues.length,
      monthAvg: avg(monthValues),
      monthsCount: monthValues.length,
      gain: pr.bestCm - first.bestCm,
      first,
      latest
    };
  }

  function getThemeColors() {
    const isCourt = document.body.classList.contains('court-mode');
    return {
      isCourt,
      ink: isCourt ? '#ffffff' : '#0f172a',
      muted: isCourt ? '#d4d4d8' : '#64748b',
      grid: isCourt ? 'rgba(255,255,255,0.2)' : 'rgba(148,163,184,0.28)',
      bgTooltip: isCourt ? '#ffd60a' : '#0f172a',
      inkTooltip: isCourt ? '#000000' : '#ffffff'
    };
  }

  function fmtCm(val) {
    if (val === null || val === undefined || Number.isNaN(val)) return '—';
    return `${Number(val).toFixed(val % 1 === 0 ? 0 : 1)} cm`;
  }

  function renderEvolution(filteredRecords, categoryFilter, groupBy) {
    const canvas = document.getElementById('evolutionChart');
    const emptyEl = document.getElementById('evolutionEmpty');
    if (!canvas) return;

    if (evolutionChart) {
      evolutionChart.destroy();
      evolutionChart = null;
    }

    if (!filteredRecords.length || typeof window.Chart === 'undefined') {
      canvas.classList.add('hidden');
      emptyEl.classList.remove('hidden');
      if (typeof window.Chart === 'undefined') {
        emptyEl.querySelector('p').textContent = 'Chart.js no pudo cargarse (sin conexión). Conéctate una vez para habilitar las gráficas.';
      } else {
        emptyEl.querySelector('p').textContent = 'Aún no hay registros suficientes para graficar con estos filtros.';
      }
      return;
    }

    canvas.classList.remove('hidden');
    emptyEl.classList.add('hidden');

    const theme = getThemeColors();
    const bucketKeyFn =
      groupBy === 'week' ? getISOWeekKey : groupBy === 'month' ? getMonthKey : (d) => d;

    const allKeysSet = new Set();
    filteredRecords.forEach((r) => allKeysSet.add(bucketKeyFn(r.date)));
    const sortedKeys = Array.from(allKeysSet).sort();
    const labels = sortedKeys.map((k) => formatBucketLabel(k, groupBy));

    const categoriesToPlot =
      categoryFilter === 'all' ? ['sj', 'cmj_spike', 'bloqueo'] : [categoryFilter];

    const datasets = [];
    categoriesToPlot.forEach((cat) => {
      const catRecords = filteredRecords.filter((r) => r.category === cat);
      if (!catRecords.length) return;
      const bucketMap = groupMaxByBucket(catRecords, groupBy);
      const color = theme.isCourt ? CATEGORY_META[cat].courtColor : CATEGORY_META[cat].color;
      datasets.push({
        label: CATEGORY_META[cat].label,
        data: sortedKeys.map((k) => (bucketMap.has(k) ? bucketMap.get(k).bestCm : null)),
        borderColor: color,
        backgroundColor: color,
        borderWidth: theme.isCourt ? 4 : 3,
        pointRadius: theme.isCourt ? 6 : 5,
        pointHoverRadius: 8,
        tension: 0.25,
        spanGaps: true,
        fill: false
      });
    });

    evolutionChart = new window.Chart(canvas.getContext('2d'), {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            labels: {
              color: theme.ink,
              font: { weight: '700', size: 12 },
              usePointStyle: true
            }
          },
          tooltip: {
            backgroundColor: theme.bgTooltip,
            titleColor: theme.inkTooltip,
            bodyColor: theme.inkTooltip,
            padding: 10,
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${fmtCm(ctx.parsed.y)}`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: theme.muted, font: { weight: '600' } },
            grid: { color: theme.grid }
          },
          y: {
            ticks: {
              color: theme.muted,
              font: { weight: '600' },
              callback: (v) => `${v} cm`
            },
            grid: { color: theme.grid }
          }
        }
      }
    });
  }

  function renderTeamChart(players, records) {
    const canvas = document.getElementById('teamChart');
    if (!canvas) return;
    if (teamChart) {
      teamChart.destroy();
      teamChart = null;
    }
    if (!players.length || typeof window.Chart === 'undefined') return;

    const theme = getThemeColors();
    const labels = players.map((p) => (p.number ? `#${p.number} ${p.name.split(' ')[0]}` : p.name.split(' ')[0]));

    const bestFor = (playerId, cat) => {
      const list = records.filter((r) => r.playerId === playerId && r.category === cat);
      if (!list.length) return null;
      return Math.max(...list.map((r) => r.bestCm));
    };

    const datasets = ['sj', 'cmj_spike', 'bloqueo'].map((cat) => ({
      label: CATEGORY_META[cat].label,
      data: players.map((p) => bestFor(p.id, cat)),
      backgroundColor: theme.isCourt ? CATEGORY_META[cat].courtColor : CATEGORY_META[cat].color,
      borderRadius: 6
    }));

    teamChart = new window.Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top',
            labels: { color: theme.ink, font: { weight: '700', size: 11 } }
          },
          tooltip: {
            backgroundColor: theme.bgTooltip,
            titleColor: theme.inkTooltip,
            bodyColor: theme.inkTooltip,
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${fmtCm(ctx.parsed.y)}`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: theme.muted, font: { weight: '600' } },
            grid: { display: false }
          },
          y: {
            ticks: {
              color: theme.muted,
              callback: (v) => `${v} cm`
            },
            grid: { color: theme.grid }
          }
        }
      }
    });
  }

  window.VolleyCharts = {
    CATEGORY_META,
    computeKPIs,
    renderEvolution,
    renderTeamChart,
    fmtCm
  };
})();

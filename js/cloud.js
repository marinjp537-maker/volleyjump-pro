/**
 * Adaptador real de sincronización en la nube (Supabase Auth + REST / Firebase Firestore REST).
 * No requiere bundler ni dependencias externas.
 */
(function () {
  const CFG_KEY = 'volleyjump_cloud_cfg_v1';
  const SYNC_KEY = 'volleyjump_last_sync_v1';
  const SB_SESSION_KEY = 'volleyjump_sb_session_v1';

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      if (raw) return { ...window.VOLLEY_DEFAULT_CLOUD, ...JSON.parse(raw) };
    } catch (_) {
      // ignore malformed storage
    }
    return { ...window.VOLLEY_DEFAULT_CLOUD };
  }

  function saveConfig(cfg) {
    const clean = {
      provider: cfg.provider || 'none',
      autoSync: Boolean(cfg.autoSync),
      supabaseUrl: (cfg.supabaseUrl || '').trim().replace(/\/+$/, ''),
      supabaseAnonKey: (cfg.supabaseAnonKey || '').trim(),
      firebaseProjectId: (cfg.firebaseProjectId || '').trim(),
      firebaseApiKey: (cfg.firebaseApiKey || '').trim()
    };
    localStorage.setItem(CFG_KEY, JSON.stringify(clean));
    return clean;
  }

  function isConfigured(cfg) {
    if (!cfg) return false;
    if (cfg.provider === 'supabase') {
      return Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
    }
    if (cfg.provider === 'firestore') {
      return Boolean(cfg.firebaseProjectId && cfg.firebaseApiKey);
    }
    return false;
  }

  function getLastSync() {
    return localStorage.getItem(SYNC_KEY) || null;
  }

  function setLastSync(iso) {
    localStorage.setItem(SYNC_KEY, iso);
  }

  // --- Gestión de sesión Supabase Auth ---
  function getSession() {
    try {
      const raw = localStorage.getItem(SB_SESSION_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      return s && s.access_token && s.user ? s : null;
    } catch (_) {
      return null;
    }
  }

  function setSession(data) {
    if (!data || !data.access_token) {
      localStorage.removeItem(SB_SESSION_KEY);
      return null;
    }
    const expiresIn = Number(data.expires_in) || 3600;
    const expiresAt = data.expires_at ? Number(data.expires_at) : Math.floor(Date.now() / 1000) + expiresIn;
    const session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || '',
      expires_at: expiresAt,
      user: {
        id: data.user ? data.user.id : '',
        email: data.user ? data.user.email : ''
      }
    };
    localStorage.setItem(SB_SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function clearSession() {
    localStorage.removeItem(SB_SESSION_KEY);
  }

  function isAuthenticated(cfg) {
    if (!isConfigured(cfg)) return false;
    if (cfg.provider === 'supabase') return Boolean(getSession());
    return true;
  }

  function parseAuthError(data, fallback) {
    if (!data) return fallback;
    const msg = data.error_description || data.msg || data.message || data.error || fallback;
    if (/invalid login credentials/i.test(msg)) return 'Correo o contraseña incorrectos.';
    if (/email not confirmed/i.test(msg)) return 'Confirma tu correo electrónico antes de iniciar sesión.';
    if (/user already registered/i.test(msg)) return 'Este correo ya está registrado. Inicia sesión.';
    if (/password should be at least/i.test(msg)) return 'La contraseña debe tener al menos 6 caracteres.';
    return msg;
  }

  async function signUp(cfg, email, password) {
    if (!cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
      throw new Error('Configura primero la URL y clave pública de Supabase.');
    }
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseAnonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: email.trim(), password })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(parseAuthError(data, `Error al registrar (${res.status})`));
    if (data && data.access_token) {
      return { session: setSession(data), needsConfirmation: false };
    }
    // Si la confirmación por correo está activa en Supabase, no devuelve access_token aún
    return { session: null, needsConfirmation: true, user: data ? data.user || data : null };
  }

  async function signIn(cfg, email, password) {
    if (!cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
      throw new Error('Configura primero la URL y clave pública de Supabase.');
    }
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseAnonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: email.trim(), password })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(parseAuthError(data, `Error al iniciar sesión (${res.status})`));
    return setSession(data);
  }

  async function refreshSession(cfg) {
    const current = getSession();
    if (!current || !current.refresh_token) {
      clearSession();
      throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
    }
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseAnonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ refresh_token: current.refresh_token })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.access_token) {
      clearSession();
      throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
    }
    return setSession(data);
  }

  async function getValidAccessToken(cfg) {
    const current = getSession();
    if (!current) {
      throw new Error('Inicia sesión para sincronizar con la nube.');
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (current.expires_at && current.expires_at - nowSec < 60 && current.refresh_token) {
      const refreshed = await refreshSession(cfg);
      return refreshed.access_token;
    }
    return current.access_token;
  }

  async function signOut(cfg) {
    const current = getSession();
    if (current && cfg && cfg.supabaseUrl && cfg.supabaseAnonKey) {
      try {
        await fetch(`${cfg.supabaseUrl}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            apikey: cfg.supabaseAnonKey,
            Authorization: `Bearer ${current.access_token}`
          }
        });
      } catch (_) {
        // Ignorar si no hay red al cerrar sesión
      }
    }
    clearSession();
  }

  // --- Mapas snake_case <-> camelCase para Supabase ---
  function playerToSupabase(p, userId) {
    const row = {
      id: p.id,
      name: p.name,
      number: p.number || '',
      position: p.position || 'Punta',
      height_cm: p.heightCm ?? null,
      standing_reach_cm: p.standingReachCm ?? null,
      notes: p.notes || '',
      updated_at: p.updatedAt || new Date().toISOString()
    };
    if (userId) row.user_id = userId;
    return row;
  }

  function playerFromSupabase(row) {
    return {
      id: row.id,
      name: row.name,
      number: row.number || '',
      position: row.position || 'Punta',
      heightCm: row.height_cm != null ? Number(row.height_cm) : null,
      standingReachCm: row.standing_reach_cm != null ? Number(row.standing_reach_cm) : null,
      notes: row.notes || '',
      updatedAt: row.updated_at || new Date().toISOString()
    };
  }

  function recordToSupabase(r, userId) {
    const row = {
      id: r.id,
      player_id: r.playerId,
      date: r.date,
      category: r.category,
      jump_type: r.jumpType,
      best_cm: r.bestCm,
      standing_reach_cm: r.standingReachCm ?? null,
      updated_at: r.updatedAt || new Date().toISOString()
    };
    if (userId) row.user_id = userId;
    return row;
  }

  function recordFromSupabase(row) {
    return {
      id: row.id,
      playerId: row.player_id,
      date: String(row.date).slice(0, 10),
      category: row.category,
      jumpType: row.jump_type,
      bestCm: Number(row.best_cm),
      standingReachCm: row.standing_reach_cm != null ? Number(row.standing_reach_cm) : null,
      updatedAt: row.updated_at || new Date().toISOString()
    };
  }

  async function sbFetch(cfg, path, options = {}, retried = false) {
    const token = await getValidAccessToken(cfg);
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${path}`, {
      ...options,
      headers: {
        apikey: cfg.supabaseAnonKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    if (res.status === 401 && !retried) {
      await refreshSession(cfg);
      return sbFetch(cfg, path, options, true);
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Supabase (${res.status}): ${txt || res.statusText}`);
    }
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) return res.json();
    return null;
  }

  // --- Conversores REST para Firebase Firestore ---
  function toFsFields(obj) {
    const fields = {};
    Object.entries(obj).forEach(([k, v]) => {
      if (v === null || v === undefined) {
        fields[k] = { nullValue: null };
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        fields[k] = { doubleValue: v };
      } else if (typeof v === 'boolean') {
        fields[k] = { booleanValue: v };
      } else {
        fields[k] = { stringValue: String(v) };
      }
    });
    return fields;
  }

  function fromFsDoc(doc) {
    const obj = {};
    const fields = doc.fields || {};
    Object.entries(fields).forEach(([k, val]) => {
      if ('stringValue' in val) obj[k] = val.stringValue;
      else if ('doubleValue' in val) obj[k] = Number(val.doubleValue);
      else if ('integerValue' in val) obj[k] = Number(val.integerValue);
      else if ('booleanValue' in val) obj[k] = Boolean(val.booleanValue);
      else if ('nullValue' in val) obj[k] = null;
    });
    if (!obj.id && doc.name) {
      obj.id = doc.name.split('/').pop();
    }
    return obj;
  }

  function fsBaseUrl(cfg) {
    return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.firebaseProjectId)}/databases/(default)/documents`;
  }

  async function fsListCollection(cfg, collection) {
    const items = [];
    let pageToken = '';
    do {
      const qs = new URLSearchParams({ key: cfg.firebaseApiKey, pageSize: '300' });
      if (pageToken) qs.set('pageToken', pageToken);
      const res = await fetch(`${fsBaseUrl(cfg)}/${collection}?${qs.toString()}`);
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`Firestore (${res.status}): ${txt || res.statusText}`);
      }
      const data = await res.json();
      (data.documents || []).forEach((doc) => items.push(fromFsDoc(doc)));
      pageToken = data.nextPageToken || '';
    } while (pageToken);
    return items;
  }

  async function fsUpsertDoc(cfg, collection, obj) {
    const url = `${fsBaseUrl(cfg)}/${collection}/${encodeURIComponent(obj.id)}?key=${encodeURIComponent(cfg.firebaseApiKey)}`;
    const res = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: toFsFields(obj) })
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Firestore (${res.status}): ${txt || res.statusText}`);
    }
  }

  async function fsDeleteDoc(cfg, collection, id) {
    const url = `${fsBaseUrl(cfg)}/${collection}/${encodeURIComponent(id)}?key=${encodeURIComponent(cfg.firebaseApiKey)}`;
    const res = await fetch(url, { method: 'DELETE' });
    if (!res.ok && res.status !== 404) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Firestore (${res.status}): ${txt || res.statusText}`);
    }
  }

  // --- Operaciones públicas ---
  async function testConnection(cfg) {
    if (!isConfigured(cfg)) {
      throw new Error('Completa los datos de conexión primero.');
    }
    if (cfg.provider === 'supabase') {
      if (getSession()) {
        await sbFetch(cfg, 'players?select=id&limit=1');
        return 'Conexión y sesión autenticada correctas en Supabase.';
      }
      const res = await fetch(`${cfg.supabaseUrl}/auth/v1/settings`, {
        headers: { apikey: cfg.supabaseAnonKey }
      });
      if (!res.ok) {
        throw new Error(`No se pudo conectar con Supabase (${res.status}).`);
      }
      return 'Servidor Supabase accesible. Inicia sesión para acceder a tus datos.';
    }
    if (cfg.provider === 'firestore') {
      const qs = new URLSearchParams({ key: cfg.firebaseApiKey, pageSize: '1' });
      const res = await fetch(`${fsBaseUrl(cfg)}/players?${qs.toString()}`);
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`Firestore (${res.status}): ${txt || res.statusText}`);
      }
      return 'Conexión correcta con Firebase Firestore.';
    }
    throw new Error('Proveedor no soportado.');
  }

  async function pullAll(cfg) {
    if (!isConfigured(cfg)) throw new Error('La nube no está configurada.');
    if (cfg.provider === 'supabase') {
      const [pRows, rRows] = await Promise.all([
        sbFetch(cfg, 'players?select=*'),
        sbFetch(cfg, 'jump_records?select=*')
      ]);
      return {
        players: (pRows || []).map(playerFromSupabase),
        records: (rRows || []).map(recordFromSupabase)
      };
    }
    if (cfg.provider === 'firestore') {
      const [players, records] = await Promise.all([
        fsListCollection(cfg, 'players'),
        fsListCollection(cfg, 'jump_records')
      ]);
      return { players, records };
    }
    return { players: [], records: [] };
  }

  async function pushAll(cfg, players, records) {
    if (!isConfigured(cfg)) throw new Error('La nube no está configurada.');
    if (cfg.provider === 'supabase') {
      const session = getSession();
      if (!session) throw new Error('Inicia sesión para subir datos a Supabase.');
      const userId = session.user.id;
      if (players.length) {
        await sbFetch(cfg, 'players?on_conflict=id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(players.map((p) => playerToSupabase(p, userId)))
        });
      }
      if (records.length) {
        await sbFetch(cfg, 'jump_records?on_conflict=id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(records.map((r) => recordToSupabase(r, userId)))
        });
      }
      return true;
    }
    if (cfg.provider === 'firestore') {
      await Promise.all(players.map((p) => fsUpsertDoc(cfg, 'players', p)));
      await Promise.all(records.map((r) => fsUpsertDoc(cfg, 'jump_records', r)));
      return true;
    }
    return false;
  }

  async function deleteRecordRemote(cfg, recordId) {
    if (!isAuthenticated(cfg)) return;
    if (cfg.provider === 'supabase') {
      await sbFetch(cfg, `jump_records?id=eq.${encodeURIComponent(recordId)}`, { method: 'DELETE' });
    } else if (cfg.provider === 'firestore') {
      await fsDeleteDoc(cfg, 'jump_records', recordId);
    }
  }

  async function deletePlayerRemote(cfg, playerId) {
    if (!isAuthenticated(cfg)) return;
    if (cfg.provider === 'supabase') {
      await sbFetch(cfg, `players?id=eq.${encodeURIComponent(playerId)}`, { method: 'DELETE' });
    } else if (cfg.provider === 'firestore') {
      await fsDeleteDoc(cfg, 'players', playerId);
    }
  }

  function mergeByUpdatedAt(localItems, remoteItems) {
    const map = new Map();
    const put = (item) => {
      if (!item || !item.id) return;
      const prev = map.get(item.id);
      if (!prev) {
        map.set(item.id, item);
      } else {
        const tPrev = Date.parse(prev.updatedAt || 0) || 0;
        const tNext = Date.parse(item.updatedAt || 0) || 0;
        if (tNext >= tPrev) map.set(item.id, item);
      }
    };
    localItems.forEach(put);
    remoteItems.forEach(put);
    return Array.from(map.values());
  }

  async function syncBidirectional(cfg, localPlayers, localRecords) {
    const remote = await pullAll(cfg);
    const mergedPlayers = mergeByUpdatedAt(localPlayers, remote.players);
    const mergedRecords = mergeByUpdatedAt(localRecords, remote.records);
    await pushAll(cfg, mergedPlayers, mergedRecords);
    const now = new Date().toISOString();
    setLastSync(now);
    return {
      players: mergedPlayers,
      records: mergedRecords,
      syncedAt: now
    };
  }

  window.VolleyCloud = {
    loadConfig,
    saveConfig,
    isConfigured,
    isAuthenticated,
    getSession,
    signUp,
    signIn,
    signOut,
    refreshSession,
    getLastSync,
    setLastSync,
    testConnection,
    pullAll,
    pushAll,
    syncBidirectional,
    deleteRecordRemote,
    deletePlayerRemote
  };
})();

/**
 * Capa de persistencia local usando IndexedDB (funciona sin conexión en la cancha).
 * Solo guarda el mejor valor (bestCm) de los 3 intentos por sección.
 */
(function () {
  const DB_NAME = 'VolleyJumpDB';
  const DB_VERSION = 1;
  let dbInstance = null;

  function openDB() {
    if (dbInstance) return Promise.resolve(dbInstance);
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        return reject(new Error('Tu navegador no soporta IndexedDB.'));
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('players')) {
          const playersStore = db.createObjectStore('players', { keyPath: 'id' });
          playersStore.createIndex('name', 'name', { unique: false });
        }
        if (!db.objectStoreNames.contains('records')) {
          const recStore = db.createObjectStore('records', { keyPath: 'id' });
          recStore.createIndex('playerId', 'playerId', { unique: false });
          recStore.createIndex('date', 'date', { unique: false });
          recStore.createIndex('category', 'category', { unique: false });
          recStore.createIndex('jumpType', 'jumpType', { unique: false });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };

      req.onsuccess = (event) => {
        dbInstance = event.target.result;
        dbInstance.onversionchange = () => {
          dbInstance.close();
          dbInstance = null;
        };
        resolve(dbInstance);
      };

      req.onerror = () => reject(req.error || new Error('Error abriendo IndexedDB'));
    });
  }

  function txPromise(storeName, mode, operation) {
    return openDB().then((db) => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;
        try {
          result = operation(store);
        } catch (err) {
          return reject(err);
        }
        tx.oncomplete = () => resolve(result && 'result' in result ? result.result : result);
        tx.onerror = () => reject(tx.error || new Error('Error en transacción IndexedDB'));
        tx.onabort = () => reject(tx.error || new Error('Transacción cancelada'));
      });
    });
  }

  const VolleyDB = {
    async init() {
      await openDB();
      return true;
    },

    // Players
    getAllPlayers() {
      return txPromise('players', 'readonly', (store) => store.getAll())
        .then((list) => (list || []).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es')));
    },

    savePlayer(player) {
      const normalized = {
        id: player.id,
        name: String(player.name || '').trim(),
        number: String(player.number || '').trim(),
        position: String(player.position || 'Punta'),
        heightCm: player.heightCm != null && player.heightCm !== '' ? Number(player.heightCm) : null,
        standingReachCm: player.standingReachCm != null && player.standingReachCm !== '' ? Number(player.standingReachCm) : null,
        notes: String(player.notes || '').trim(),
        updatedAt: player.updatedAt || new Date().toISOString()
      };
      return txPromise('players', 'readwrite', (store) => store.put(normalized)).then(() => normalized);
    },

    async deletePlayer(playerId) {
      // Eliminar jugador y sus registros asociados
      const db = await openDB();
      const allRecords = await this.getAllRecords();
      const toDelete = allRecords.filter((r) => r.playerId === playerId);
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['players', 'records'], 'readwrite');
        tx.objectStore('players').delete(playerId);
        const recStore = tx.objectStore('records');
        toDelete.forEach((r) => recStore.delete(r.id));
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    },

    // Jump Records (STRICTLY stores only the highest jump value: bestCm)
    getAllRecords() {
      return txPromise('records', 'readonly', (store) => store.getAll())
        .then((list) => (list || []).sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return (b.updatedAt || '').localeCompare(a.updatedAt || '');
        }));
    },

    saveRecord(record) {
      const normalized = {
        id: record.id,
        playerId: record.playerId,
        date: record.date, // YYYY-MM-DD
        category: record.category, // 'sj' | 'cmj_spike' | 'bloqueo'
        jumpType: record.jumpType, // 'ataque' | 'bloqueo'
        bestCm: Number(record.bestCm),
        standingReachCm: record.standingReachCm != null && record.standingReachCm !== '' ? Number(record.standingReachCm) : null,
        updatedAt: record.updatedAt || new Date().toISOString()
      };
      return txPromise('records', 'readwrite', (store) => store.put(normalized)).then(() => normalized);
    },

    deleteRecord(recordId) {
      return txPromise('records', 'readwrite', (store) => store.delete(recordId));
    },

    async bulkUpsert(players = [], records = []) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['players', 'records'], 'readwrite');
        const pStore = tx.objectStore('players');
        const rStore = tx.objectStore('records');
        players.forEach((p) => {
          if (!p || !p.id || !p.name) return;
          pStore.put({
            id: p.id,
            name: String(p.name).trim(),
            number: String(p.number || '').trim(),
            position: String(p.position || 'Punta'),
            heightCm: p.heightCm != null && p.heightCm !== '' && !Number.isNaN(Number(p.heightCm)) ? Number(p.heightCm) : null,
            standingReachCm: p.standingReachCm != null && p.standingReachCm !== '' && !Number.isNaN(Number(p.standingReachCm)) ? Number(p.standingReachCm) : null,
            notes: String(p.notes || '').trim(),
            updatedAt: p.updatedAt || new Date().toISOString()
          });
        });
        records.forEach((r) => {
          if (!r || !r.id || !r.playerId || !r.date || Number.isNaN(Number(r.bestCm))) return;
          rStore.put({
            id: r.id,
            playerId: r.playerId,
            date: String(r.date).slice(0, 10),
            category: r.category || 'cmj_spike',
            jumpType: r.jumpType === 'bloqueo' ? 'bloqueo' : 'ataque',
            bestCm: Number(r.bestCm),
            standingReachCm: r.standingReachCm != null && r.standingReachCm !== '' && !Number.isNaN(Number(r.standingReachCm)) ? Number(r.standingReachCm) : null,
            updatedAt: r.updatedAt || new Date().toISOString()
          });
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    },

    async clearAll() {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['players', 'records'], 'readwrite');
        tx.objectStore('players').clear();
        tx.objectStore('records').clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    },

    // Meta
    getMeta(key) {
      return txPromise('meta', 'readonly', (store) => store.get(key))
        .then((row) => (row ? row.value : null));
    },

    setMeta(key, value) {
      return txPromise('meta', 'readwrite', (store) => store.put({ key, value }));
    }
  };

  window.VolleyDB = VolleyDB;
})();

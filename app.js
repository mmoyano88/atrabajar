(() => {
  'use strict';

  const STORAGE_CONFIG = 'agenda_mm_config_v1';
  const STORAGE_CACHE = 'agenda_mm_cache_v1';
  const STORAGE_COLORS = 'agenda_mm_colors_v1'; // colores elegidos en este dispositivo
  const STORAGE_COLORS_PENDING = 'agenda_mm_colors_pending_v1';
  const STORAGE_COLORS_SYNCED = 'agenda_mm_colors_synced_v1';
  const STORAGE_CALS = 'agenda_mm_visible_cals_v1';

  const WEEKDAYS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const EMOJI_PRESETS = ['📝', '🎥', '📷', '✅', '💡', '📌', '🗓️', '⚙️', '📋', '⭐', '🔥', '🏠'];

  const DEFAULT_COLORS = [
    { id: '1', name: 'Lavanda', hex: '#a4bdfc' },
    { id: '2', name: 'Salvia', hex: '#7ae7bf' },
    { id: '3', name: 'Uva', hex: '#dbadff' },
    { id: '4', name: 'Flamenco', hex: '#ff887c' },
    { id: '5', name: 'Platano', hex: '#fbd75b' },
    { id: '6', name: 'Mandarina', hex: '#ffb878' },
    { id: '7', name: 'Pavo real', hex: '#46d6db' },
    { id: '8', name: 'Grafito', hex: '#e1e1e1' },
    { id: '9', name: 'Arandano', hex: '#5484ed' },
    { id: '10', name: 'Albahaca', hex: '#51b749' },
    { id: '11', name: 'Tomate', hex: '#dc2127' },
  ];

  const state = {
    tab: 'agenda',
    config: loadJson(STORAGE_CONFIG, { apiUrl: '', token: '' }),
    visibleCalIds: loadJson(STORAGE_CALS, null),
    rangeStart: addDays(todayYmd(), -7),
    rangeEnd: addDays(todayYmd(), 45),
    selectedTaskListId: null,
    showCompletedTasks: false,
    showArchivedNotes: false,
    notesQuery: '',
    isDemo: false,
    isSyncing: false,
    data: {
      today: todayYmd(),
      calendars: [],
      eventColors: DEFAULT_COLORS,
      events: [],
      taskLists: [],
      tasksByList: {},
      notes: [],
    },
  };

  // --- Helpers de fecha (sin drift UTC) ---
  function todayYmd() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function parseYmd(ymd) {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(ymd, delta) {
    const d = parseYmd(ymd);
    d.setDate(d.getDate() + delta);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function daysBetween(a, b) {
    const d1 = parseYmd(a);
    const d2 = parseYmd(b);
    return Math.round((d2 - d1) / 86400000);
  }

  function formatDayPretty(ymd) {
    const d = parseYmd(ymd);
    return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignora cuota llena.
    }
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- Datos demo (solo antes de conectar Apps Script) ---
  function buildDemoData() {
    const t = todayYmd();
    return {
      today: t,
      calendars: [
        { id: 'demo_mm', name: 'Multimedia', color: '#e53935', isTarget: true, canWrite: true },
        { id: 'demo_fam', name: 'Familia', color: '#46d6db', isTarget: false, canWrite: false },
        { id: 'demo_ayto', name: 'Ayto El Viso', color: '#fbd75b', isTarget: false, canWrite: false },
      ],
      eventColors: DEFAULT_COLORS,
      events: [
        {
          id: 'ev_demo_past',
          calendarId: 'demo_mm',
          calendarName: 'Multimedia',
          calendarColor: '#e53935',
          displayColor: '#e53935',
          isTarget: true,
          canEdit: true,
          title: 'Revision audio y entrega',
          description: 'Evento de ejemplo pasado (se muestra mas oscuro).',
          location: 'Estudio',
          allDay: false,
          startDate: addDays(t, -2),
          endDate: addDays(t, -2),
          startTime: '17:00',
          endTime: '18:30',
          colorId: '',
          transparency: 'opaque',
          visibility: 'default',
          useDefaultReminders: true,
          reminderMinutes: [],
        },
        {
          id: 'ev_demo_today',
          calendarId: 'demo_mm',
          calendarName: 'Multimedia',
          calendarColor: '#e53935',
          displayColor: '#51b749',
          isTarget: true,
          canEdit: true,
          title: 'Grabacion ejemplo cliente',
          description: 'Pulsa para editar o pulsa + en cualquier día vacio.',
          location: 'Pozoblanco',
          allDay: false,
          startDate: t,
          endDate: t,
          startTime: '10:30',
          endTime: '12:30',
          colorId: '10',
          transparency: 'opaque',
          visibility: 'default',
          useDefaultReminders: false,
          reminderMinutes: [30],
        },
        {
          id: 'ev_demo_fam',
          calendarId: 'demo_fam',
          calendarName: 'Familia',
          calendarColor: '#46d6db',
          displayColor: '#46d6db',
          isTarget: false,
          canEdit: false,
          title: 'Evento familiar de referencia',
          description: 'Calendario secundario en letra más pequeña y solo lectura.',
          location: '',
          allDay: false,
          startDate: t,
          endDate: t,
          startTime: '17:30',
          endTime: '18:30',
        },
        {
          id: 'ev_demo_ayto',
          calendarId: 'demo_ayto',
          calendarName: 'Ayto El Viso',
          calendarColor: '#fbd75b',
          displayColor: '#fbd75b',
          isTarget: false,
          canEdit: false,
          title: 'Recordatorio publicacion redes',
          description: '',
          location: '',
          allDay: false,
          startDate: addDays(t, 3),
          endDate: addDays(t, 3),
          startTime: '20:00',
          endTime: '20:30',
        },
      ],
      taskLists: [{ id: 'demo_list', title: 'General' }],
      tasksByList: {
        demo_list: [
          { id: 't1', taskListId: 'demo_list', title: 'Desplegar Code.gs en Apps Script', notes: 'Configurar APP_TOKEN en Propiedades', due: t, completed: false },
          { id: 't2', taskListId: 'demo_list', title: 'Subir la carpeta web a GitHub Pages', notes: '', due: addDays(t, 1), completed: false },
        ],
      },
      notes: [
        {
          id: 'n_demo_1',
          icono: '📝',
          titulo: 'Modo demo activo',
          subtitulo: 'Conecta tu URL de Apps Script en Ajustes',
          cuerpo_md: 'Estas viendo datos de ejemplo. Las notas admiten **Markdown**, *cursiva*, `codigo` y casillas:\n\n- [x] Probar el aspecto negro y rojo\n- [ ] Pegar URL y PIN en Ajustes\n- [ ] Sincronizar con Google Sheets',
          etiquetas: ['guia'],
          fijada: true,
          archivada: false,
          creada_en: new Date().toISOString(),
          actualizada_en: new Date().toISOString(),
        },
      ],
    };
  }

  // --- API client (POST text/plain para evitar preflight CORS en GAS) ---
  // Errores que se pueden reintentar solos (red, tiempo agotado, Google ocupado).
  const TRANSIENT_RE = /could not obtain lock|lock|timed? ?out|too many|try again|quota|rate limit|temporar|unavailable|backend error|internal error|service invoked|exceeded maximum|server error|service error/i;

  function makeError(message, transient) {
    const err = new Error(message);
    err.transient = Boolean(transient);
    return err;
  }

  async function apiCall(action, payload = {}) {
    if (!state.config.apiUrl || !state.config.token) {
      throw makeError('Configura la URL y la clave en Ajustes.', false);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    let res;
    try {
      res = await fetch(state.config.apiUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          token: state.config.token.trim(),
          action,
          payload,
        }),
        signal: controller.signal,
      });
    } catch (err) {
      throw makeError(err && err.name === 'AbortError' ? 'Tiempo de espera agotado.' : 'Sin conexión con el servidor.', true);
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      throw makeError(`Error HTTP ${res.status}`, res.status >= 500 || res.status === 429);
    }
    let json;
    try {
      json = await res.json();
    } catch (err) {
      throw makeError('Respuesta no valida del servidor.', true);
    }
    if (!json.ok) {
      const msg = json.error || 'Error desconocido en Apps Script';
      throw makeError(msg, TRANSIENT_RE.test(msg));
    }
    return json.data;
  }

  // ===============================================================
  // COLA DE GUARDADO (outbox)
  // ===============================================================
  // Todo lo que se crea, edita o borra pasa por aqui:
  //  1. El cambio se ve al instante en pantalla (guardado optimista).
  //  2. Se apunta en esta cola, que vive en el dispositivo (localStorage).
  //  3. Un unico "cartero" envia las operaciones de una en una, en orden.
  //  4. Cada alta lleva un request_id: si se reenvia (doble toque, corte de red,
  //     respuesta perdida) el servidor no la duplica.
  //  5. Si no hay red o Google tarda, se reintenta solo. Si el servidor la rechaza,
  //     queda marcada en rojo para reintentar o descartar a mano.
  const STORAGE_OUTBOX = 'agenda_mm_outbox_v1';
  const RETRY_DELAYS_MS = [4000, 12000, 30000, 60000, 120000];
  const CREATE_ACTION = { event: 'createEvent', task: 'createTask', note: 'createNote' };
  const DELETE_ACTION = { event: 'deleteEvent', task: 'deleteTask', note: 'deleteNote' };
  const ACTION_LABEL = {
    createEvent: 'Crear evento', updateEvent: 'Editar evento', deleteEvent: 'Eliminar evento',
    createTask: 'Crear tarea', updateTask: 'Editar tarea', toggleTask: 'Completar tarea', deleteTask: 'Eliminar tarea',
    createNote: 'Crear nota', updateNote: 'Editar nota', toggleNoteCheckbox: 'Casilla de nota', deleteNote: 'Eliminar nota',
  };

  const outbox = {
    ops: loadJson(STORAGE_OUTBOX, []),
    inflightOpId: null,
    runPromise: null,
    retryTimer: null,
    retryCount: 0,
    epoch: 0,            // sube cada vez que una operacion termina o se cancela
    refreshEvents: false,
  };
  if (!Array.isArray(outbox.ops)) outbox.ops = [];

  function clone(obj) { return obj == null ? obj : JSON.parse(JSON.stringify(obj)); }
  function randomPart() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function newTempId() { return 'tmp_' + randomPart(); }
  function newRequestId() { return 'r' + randomPart(); }
  // Mismo formato que valida Code.gs: n_ + 6-32 letras/numeros.
  function newNoteId() { return 'n_' + (Math.random().toString(36).slice(2) + randomPart()).replace(/[^a-z0-9]/g, '').slice(0, 12); }
  function isTempId(id) { return String(id || '').indexOf('tmp_') === 0; }
  function saveOutbox() { saveJson(STORAGE_OUTBOX, outbox.ops); }

  // --- Acceso a las colecciones locales ---
  function collFor(kind, listId) {
    if (kind === 'event') { if (!Array.isArray(state.data.events)) state.data.events = []; return state.data.events; }
    if (kind === 'note') { if (!Array.isArray(state.data.notes)) state.data.notes = []; return state.data.notes; }
    if (!state.data.tasksByList) state.data.tasksByList = {};
    if (!Array.isArray(state.data.tasksByList[listId])) state.data.tasksByList[listId] = [];
    return state.data.tasksByList[listId];
  }
  function setColl(kind, listId, arr) {
    if (kind === 'event') state.data.events = arr;
    else if (kind === 'note') state.data.notes = arr;
    else { if (!state.data.tasksByList) state.data.tasksByList = {}; state.data.tasksByList[listId] = arr; }
  }
  function sortNotes() {
    state.data.notes.sort((a, b) => (a.archivada !== b.archivada
      ? (a.archivada ? 1 : -1)
      : (a.fijada !== b.fijada ? (a.fijada ? -1 : 1) : String(b.actualizada_en || '').localeCompare(String(a.actualizada_en || '')))));
  }
  function putLocal(kind, listId, item) {
    const arr = collFor(kind, listId);
    const i = arr.findIndex((x) => x.id === item.id);
    if (i >= 0) arr[i] = item;
    else if (kind === 'event') arr.push(item);
    else arr.unshift(item);
    if (kind === 'note') sortNotes();
  }
  function dropLocal(kind, listId, id) {
    setColl(kind, listId, collFor(kind, listId).filter((x) => x.id !== id));
  }
  function renderKind(kind) {
    if (kind === 'event') renderAgenda();
    else if (kind === 'task') renderActive();
    else renderNotes();
  }
  function applyCheckbox(md, lineIndex, checked) {
    const lines = String(md || '').split(/\r?\n/);
    if (lineIndex < 0 || lineIndex >= lines.length) return String(md || '');
    lines[lineIndex] = lines[lineIndex].replace(/^(\s*[-*]\s*)\[[ xX]\]/, `$1[${checked ? 'x' : ' '}]`);
    return lines.join('\n');
  }

  // Puntito junto al titulo: ambar = guardando, rojo = sin guardar.
  function syncMark(kind, id) {
    let pending = false;
    for (const o of outbox.ops) {
      if (o.kind !== kind || o.itemId !== id) continue;
      if (o.status === 'failed') return '<span class="sync-mark is-failed" title="Sin guardar"></span>';
      pending = true;
    }
    return pending ? '<span class="sync-mark is-pending" title="Guardando..."></span>' : '';
  }

  // --- Alta de operaciones (lo que llaman los formularios) ---
  function enqueue(op) {
    op.opId = 'op_' + randomPart();
    op.status = 'pending';
    op.attempts = 0;
    op.lastError = '';
    op.createdAt = Date.now();
    outbox.ops.push(op);
    saveOutbox();
    saveJson(STORAGE_CACHE, state.data);
    renderKind(op.kind);
    updateStatus();
    processOutbox().catch(() => {});
  }

  function queueCreate(kind, listId, local, payload) {
    putLocal(kind, listId, local);
    enqueue({
      kind, listId, action: CREATE_ACTION[kind], itemId: local.id,
      payload: clone(payload), local: clone(local), before: null, requestId: newRequestId(),
    });
  }

  function queueUpdate(kind, listId, local, before, action, payload) {
    putLocal(kind, listId, local);
    enqueue({
      kind, listId, action, itemId: local.id,
      payload: clone(payload), local: clone(local), before: clone(before), requestId: '',
    });
  }

  function queueDelete(kind, listId, before, payload) {
    const id = before.id;
    dropLocal(kind, listId, id);
    // Si el alta todavia no salio hacia Google, basta con cancelarla (y todo lo suyo).
    const createOp = outbox.ops.find((o) => o.itemId === id && o.action.indexOf('create') === 0);
    if (createOp && createOp.opId !== outbox.inflightOpId) {
      outbox.ops = outbox.ops.filter((o) => o.itemId !== id);
      outbox.epoch++;
      saveOutbox();
      saveJson(STORAGE_CACHE, state.data);
      renderKind(kind);
      updateStatus();
      return;
    }
    enqueue({
      kind, listId, action: DELETE_ACTION[kind], itemId: id,
      payload: clone(payload), local: null, before: clone(before), requestId: '',
    });
  }

  // --- El cartero ---
  function processOutbox() {
    if (outbox.runPromise) return outbox.runPromise;
    outbox.runPromise = runOutbox().finally(() => { outbox.runPromise = null; });
    return outbox.runPromise;
  }

  async function runOutbox() {
    if (state.isDemo || !state.config.apiUrl || !state.config.token) return;
    clearTimeout(outbox.retryTimer);
    try {
      for (;;) {
        const op = outbox.ops.find((o) => o.status === 'pending');
        if (!op) break;
        outbox.inflightOpId = op.opId;
        op.attempts += 1;
        updateStatus();
        let saved;
        try {
          saved = await sendOp(op);
        } catch (err) {
          outbox.inflightOpId = null;
          op.lastError = err.message || 'Error';
          if (err.transient) {            // sin red / Google ocupado: se reintenta solo
            saveOutbox();
            scheduleRetry();
            return;
          }
          op.status = 'failed';           // rechazado por el servidor: lo decide el usuario
          if (op.action.indexOf('delete') === 0 && op.before) putLocal(op.kind, op.listId, clone(op.before));
          saveOutbox();
          saveJson(STORAGE_CACHE, state.data);
          renderKind(op.kind);
          toast('No se pudo guardar: ' + op.lastError, true);
          continue;
        }
        outbox.inflightOpId = null;
        finishOp(op, saved);
      }
      outbox.retryCount = 0;
      if (outbox.refreshEvents && !outbox.ops.some((o) => o.kind === 'event')) {
        outbox.refreshEvents = false;
        refreshEventsOnly();
      }
    } finally {
      outbox.inflightOpId = null;
      updateStatus();
    }
  }

  function scheduleRetry() {
    clearTimeout(outbox.retryTimer);
    const delay = RETRY_DELAYS_MS[Math.min(outbox.retryCount, RETRY_DELAYS_MS.length - 1)];
    outbox.retryCount += 1;
    outbox.retryTimer = setTimeout(() => { processOutbox().catch(() => {}); }, delay);
  }

  async function sendOp(op) {
    const payload = Object.assign({}, op.payload);
    if (op.action.indexOf('create') === 0) {
      payload.request_id = op.requestId;
      if (op.kind === 'note') payload.id = op.itemId;   // el movil decide el id de la nota
      else delete payload.id;
    } else if (isTempId(payload.id)) {
      throw makeError('Depende de un guardado anterior que no se completo.', false);
    }
    return apiCall(op.action, payload);
  }

  function finishOp(op, saved) {
    outbox.ops = outbox.ops.filter((o) => o.opId !== op.opId);
    outbox.epoch++;
    const { kind, listId } = op;
    const oldId = op.itemId;
    const othersForItem = outbox.ops.some((o) => o.itemId === oldId);

    if (op.action.indexOf('create') === 0 && saved && saved.id) {
      // El servidor puede devolver otro id (Google lo asigna): se reescribe en todo lo que quede en cola.
      outbox.ops.forEach((o) => {
        if (o.itemId === oldId) o.itemId = saved.id;
        if (o.payload && o.payload.id === oldId) o.payload.id = saved.id;
        if (o.local && o.local.id === oldId) o.local.id = saved.id;
        if (o.before && o.before.id === oldId) o.before.id = saved.id;
      });
      const arr = collFor(kind, listId);
      const iOld = arr.findIndex((x) => x.id === oldId);
      const iReal = oldId === saved.id ? -1 : arr.findIndex((x) => x.id === saved.id);
      if (iOld >= 0) {
        if (iReal >= 0) {
          arr.splice(iOld, 1);                              // el servidor ya lo habia traido: sin duplicado
          if (!othersForItem) arr[arr.findIndex((x) => x.id === saved.id)] = saved;
        } else if (!othersForItem) {
          arr[iOld] = saved;
        } else {
          arr[iOld].id = saved.id;                          // hay cambios nuevos en cola: se conserva lo local
        }
        if (kind === 'note') sortNotes();
      }
      if (kind === 'event' && op.payload && op.payload.recurrence) outbox.refreshEvents = true;
    } else if (op.action.indexOf('delete') !== 0 && saved && saved.id && !othersForItem) {
      const arr = collFor(kind, listId);
      const i = arr.findIndex((x) => x.id === saved.id);
      if (i >= 0) { arr[i] = saved; if (kind === 'note') sortNotes(); }
    }

    saveOutbox();
    saveJson(STORAGE_CACHE, state.data);
    renderKind(kind);
    updateStatus();
  }

  // Tras bajar datos nuevos del servidor, se vuelve a poner encima lo que aun no se ha guardado.
  function applyOpLocal(op) {
    const { kind, listId, action } = op;
    if (action.indexOf('delete') === 0) {
      if (op.status !== 'failed') dropLocal(kind, listId, op.itemId);   // un borrado rechazado deja el elemento a la vista
      return;
    }
    if (action === 'toggleNoteCheckbox') {
      const n = collFor('note').find((x) => x.id === op.itemId);
      if (n) n.cuerpo_md = applyCheckbox(n.cuerpo_md, op.payload.lineIndex, op.payload.checked);
      return;
    }
    if (action === 'toggleTask') {
      const t = collFor('task', listId).find((x) => x.id === op.itemId);
      if (t) { t.completed = Boolean(op.payload.completed); t.status = t.completed ? 'completed' : 'needsAction'; }
      return;
    }
    if (op.local) putLocal(kind, listId, clone(op.local));
  }
  function reapplyOutbox() { outbox.ops.forEach(applyOpLocal); }

  // --- Pendientes: ventana para reintentar o descartar ---
  function opTitle(op) {
    const it = op.local || op.before || op.payload || {};
    return it.title || it.titulo || '(sin titulo)';
  }

  function discardOp(opId) {
    const op = outbox.ops.find((o) => o.opId === opId);
    if (!op) return;
    if (op.action.indexOf('create') === 0) {
      dropLocal(op.kind, op.listId, op.itemId);
      outbox.ops = outbox.ops.filter((o) => o.itemId !== op.itemId);
    } else {
      if (op.before) putLocal(op.kind, op.listId, clone(op.before));
      outbox.ops = outbox.ops.filter((o) => o.opId !== opId);
    }
    outbox.epoch++;
    saveOutbox();
    saveJson(STORAGE_CACHE, state.data);
    renderKind(op.kind);
    updateStatus();
  }

  function retryFailedOps() {
    outbox.ops.forEach((o) => {
      if (o.status !== 'failed') return;
      o.status = 'pending';
      o.lastError = '';
      if (o.action.indexOf('delete') === 0) { dropLocal(o.kind, o.listId, o.itemId); renderKind(o.kind); }
    });
    outbox.retryCount = 0;
    saveOutbox();
    saveJson(STORAGE_CACHE, state.data);
    updateStatus();
    processOutbox().catch(() => {});
  }

  function openOutboxModal() {
    if (!outbox.ops.length) return;
    const rows = outbox.ops.map((o) => {
      const state2 = o.status === 'failed' ? `Sin guardar: ${esc(o.lastError || 'error')}` : (o.opId === outbox.inflightOpId ? 'Guardando...' : 'En espera');
      return `
        <div class="outbox-row ${o.status === 'failed' ? 'is-failed' : ''}">
          <div class="outbox-row-main">
            <div class="outbox-row-title">${esc(ACTION_LABEL[o.action] || o.action)} · ${esc(opTitle(o))}</div>
            <div class="outbox-row-state">${state2}</div>
          </div>
          <button class="btn-secondary" data-discard-op="${esc(o.opId)}">Descartar</button>
        </div>`;
    }).join('');
    const hasFailed = outbox.ops.some((o) => o.status === 'failed');
    openModal(`
      <div class="sheet-header">
        <h2 class="sheet-title">Cambios sin guardar</h2>
        <button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button>
      </div>
      <div class="sheet-body">
        ${rows}
      </div>
      <div class="sheet-footer">
        <div></div>
        <div style="display:flex;gap:8px">
          <button class="btn-secondary" data-close-modal>Cerrar</button>
          ${hasFailed ? '<button class="btn-primary" id="btnRetryOps">Reintentar</button>' : ''}
        </div>
      </div>`);
    document.querySelectorAll('[data-discard-op]').forEach((b) => {
      b.addEventListener('click', () => { discardOp(b.dataset.discardOp); closeModal(); if (outbox.ops.length) openOutboxModal(); });
    });
    const retry = document.getElementById('btnRetryOps');
    if (retry) retry.addEventListener('click', () => { retryFailedOps(); closeModal(); });
  }

  // --- Sincronizacion ---
  async function syncAll(showMsg = false) {
    if (!state.config.apiUrl || !state.config.token) {
      state.isDemo = true;
      state.data = buildDemoData();
      updateStatus();
      renderActive();
      return;
    }

    state.isDemo = false;
    state.isSyncing = true;
    syncColors();
    updateStatus();
    try {
      // Lo pendiente de guardar sale primero (si hay conexión).
      if (outbox.ops.some((o) => o.status === 'pending')) await processOutbox();
      const epoch = outbox.epoch;
      const data = await apiCall('bootstrap', {
        startDate: state.rangeStart,
        endDate: state.rangeEnd,
      });
      // Si mientras tanto se guardo algo, estos datos pueden estar desfasados: se descartan y se repite.
      if (epoch !== outbox.epoch || outbox.inflightOpId) {
        state._syncRetries = (state._syncRetries || 0) + 1;
        if (state._syncRetries <= 2) setTimeout(() => syncAll(false), 800);
        return;
      }
      state._syncRetries = 0;
      state.data = data;
      reapplyOutbox();
      const realIds = new Set(data.calendars.map((c) => c.id));
      const hasValidSaved = Array.isArray(state.visibleCalIds) && state.visibleCalIds.some((id) => realIds.has(id));
      if (!hasValidSaved) {
        state.visibleCalIds = data.calendars.map((c) => c.id);
        saveJson(STORAGE_CALS, state.visibleCalIds);
      } else {
        // Mantiene solo IDs existentes y asegura que Multimedia siempre sea visible.
        state.visibleCalIds = state.visibleCalIds.filter((id) => realIds.has(id));
        const target = data.calendars.find((c) => c.isTarget);
        if (target && !state.visibleCalIds.includes(target.id)) {
          state.visibleCalIds.push(target.id);
        }
        saveJson(STORAGE_CALS, state.visibleCalIds);
      }
      saveJson(STORAGE_CACHE, state.data);
      if (showMsg) toast('Sincronizado');
    } catch (err) {
      toast(err.message, true);
    } finally {
      state.isSyncing = false;
      updateStatus();
      renderActive();
      if (!state._scrolledOnce && (state.tab === 'agenda' || wide.matches)) {
        state._scrolledOnce = true;
        setTimeout(() => {
          const el = document.getElementById(`day-${todayYmd()}`);
          if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
        }, 60);
      }
    }
  }

  async function refreshEventsOnly() {
    if (state.isDemo) {
      renderAgenda();
      return;
    }
    state.isSyncing = true;
    updateStatus();
    try {
      const epoch = outbox.epoch;
      const events = await apiCall('listEvents', {
        startDate: state.rangeStart,
        endDate: state.rangeEnd,
      });
      if (epoch !== outbox.epoch || outbox.inflightOpId) {
        state._evRetries = (state._evRetries || 0) + 1;
        if (state._evRetries <= 2) setTimeout(refreshEventsOnly, 800);
        return;
      }
      state._evRetries = 0;
      state.data.events = events;
      outbox.ops.filter((o) => o.kind === 'event').forEach(applyOpLocal);
      saveJson(STORAGE_CACHE, state.data);
      renderAgenda();
    } catch (err) {
      toast(err.message, true);
    } finally {
      state.isSyncing = false;
      updateStatus();
    }
  }

  function updateStatus() {
    const pill = document.getElementById('statusPill');
    pill.className = 'status-pill';
    const failed = outbox.ops.filter((o) => o.status === 'failed').length;
    const queued = outbox.ops.length - failed;
    pill.classList.toggle('is-clickable', outbox.ops.length > 0);
    if (state.isDemo) {
      pill.textContent = 'Modo demo';
      pill.classList.add('is-demo');
    } else if (failed) {
      pill.textContent = failed === 1 ? '1 sin guardar' : `${failed} sin guardar`;
      pill.classList.add('is-error');
    } else if (outbox.inflightOpId) {
      pill.textContent = 'Guardando...';
      pill.classList.add('is-syncing');
    } else if (queued) {
      pill.textContent = queued === 1 ? '1 pendiente' : `${queued} pendientes`;
      pill.classList.add('is-syncing');
    } else if (state.isSyncing) {
      pill.textContent = 'Sincronizando...';
      pill.classList.add('is-syncing');
    } else {
      pill.textContent = 'Multimedia';
      pill.classList.add('is-online');
    }
  }

  function showUndo(msg, undo) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast has-action';
    const btn = document.createElement('button');
    btn.textContent = 'Deshacer';
    btn.addEventListener('click', () => { el.classList.add('hidden'); undo(); });
    el.appendChild(btn);
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 6000);
  }

  function openAddChooser(date) {
    openEventModal({ startDate: date });
  }

  // 3. buscador unico: eventos cargados, tareas y notas (sin distinguir tildes).
  const plain = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function openSearchModal() {
    openModal(`
      <div class="sheet-header"><input id="globalSearch" class="search-input" type="search" placeholder="Buscar en todo…" aria-label="Buscar en todo" autocomplete="off" /><button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button></div>
      <div class="sheet-body" id="searchResults"></div>`);
    const input = document.getElementById('globalSearch');
    const box = document.getElementById('searchResults');
    input.addEventListener('input', () => {
      const q = plain(input.value.trim());
      if (q.length < 2) { box.innerHTML = ''; return; }
      const has = (...f) => plain(f.join(' ')).includes(q);
      const lists = state.data.taskLists || [];
      const groups = [
        ['Eventos', (state.data.events || []).filter((e) => has(e.title, e.location, e.description, e.calendarName))
          .sort((a, b) => a.startDate.localeCompare(b.startDate))
          .map((e) => ({ title: e.title, meta: [formatDayPretty(e.startDate), e.location].filter(Boolean).join(' · '), open: () => (e.isTarget ? openEventModal(e) : openReadOnlyEventModal(e)) }))],
        ['Tareas', lists.flatMap((l) => (state.data.tasksByList[l.id] || []).filter((t) => has(t.title, t.notes, l.title))
          .map((t) => ({ title: t.title, meta: [l.title, t.due && formatDayPretty(t.due), t.completed && 'completada'].filter(Boolean).join(' · '), open: () => openTaskModal(Object.assign(t, { taskListId: l.id })) })))],
        ['Notas', (state.data.notes || []).filter((n) => has(n.titulo, n.subtitulo, n.cuerpo_md, (n.etiquetas || []).join(' ')))
          .map((n) => ({ title: n.titulo, meta: n.archivada ? 'archivada' : (n.etiquetas || []).join(', '), open: () => openNoteViewModal(n) }))],
      ];
      const hits = [];
      box.innerHTML = groups.filter(([, rows]) => rows.length).map(([name, rows]) => `<div class="task-section-title">${name}</div>` + rows.map((r) => {
        hits.push(r);
        return `<button class="search-hit" data-hit="${hits.length - 1}"><span>${esc(r.title)}</span><small>${esc(r.meta)}</small></button>`;
      }).join('')).join('') || '<div class="empty-state">Sin resultados.</div>';
      box.querySelectorAll('[data-hit]').forEach((b) => b.addEventListener('click', () => hits[b.dataset.hit].open()));
    });
    input.focus();
  }

  function toast(msg, isError = false) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast' + (isError ? ' is-error' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  // --- Navegacion ---
  // Pantalla ancha (tablet en horizontal o PC): agenda fija y módulo a la derecha.
  const wide = window.matchMedia('(min-width:900px)');
  const withMouse = window.matchMedia('(hover:hover) and (pointer:fine)').matches; // PC con ratón
  const MODULES = { tasks: 'Tareas', notes: 'Notas', time: 'Tiempo' };

  function applyLayout() {
    const main = document.getElementById('viewAgenda').parentNode;
    let col = document.getElementById('rightCol');
    if (!col) {
      col = document.createElement('div');
      col.id = 'rightCol';
      col.innerHTML = `<aside id="agendaSide"></aside><div id="modCard"><div id="modTabs">${Object.entries(MODULES).map(([k, v]) => `<button type="button" data-mod="${k}">${v}</button>`).join('')}<button type="button" id="modAdd" aria-label="Añadir">+</button></div><div id="modBody"></div></div>`;
      main.appendChild(col);
      col.querySelector('#modTabs').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.mod) switchTab(b.dataset.mod);
        else if (state.tab === 'tasks') openTaskModal();
        else if (state.tab === 'time') window.Tiempo.newJob();
        else openNoteEditModal();
      });
      bindSide(col.querySelector('#agendaSide'));
    }
    const host = wide.matches ? col.querySelector('#modBody') : main;
    ['viewTasks', 'viewNotes', 'viewTime'].forEach((id) => host.appendChild(document.getElementById(id)));
    document.body.classList.toggle('is-wide', wide.matches);
  }

  // Móvil: la pantalla nueva entra por el lado que le toca según el menú de abajo.
  const tabOrder = () => Array.from(document.querySelectorAll('.nav-item[data-tab]')).map((b) => b.dataset.tab);
  function slideIn(from, to) {
    if (wide.matches || from === to) return;
    const order = tabOrder();
    const id = { agenda: 'viewAgenda', tasks: 'viewTasks', time: 'viewTime', notes: 'viewNotes' }[to];
    const view = document.getElementById(id);
    const cls = order.indexOf(to) > order.indexOf(from) ? 'slide-next' : 'slide-prev';
    view.classList.remove('slide-next', 'slide-prev');
    void view.offsetWidth;
    view.classList.add(cls);
    view.addEventListener('animationend', () => view.classList.remove(cls), { once: true });
  }

  function setupSwipe() {
    let start = null;
    document.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      const blocked = wide.matches || e.touches.length > 1 || modalIsOpen() || askCancel || isSelecting()
        || e.target.closest(`${ROWS}, input, textarea, select, pre, .week-strip, .bottom-nav, .app-header`);
      start = blocked ? null : { x: t.clientX, y: t.clientY, at: Date.now() };
    }, { passive: true });
    document.addEventListener('touchend', (e) => {
      if (!start || isSelecting() || modalIsOpen()) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      const quick = Date.now() - start.at < 600;
      start = null;
      if (!quick || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
      const order = tabOrder();
      const next = order[order.indexOf(state.tab) + (dx < 0 ? 1 : -1)];
      if (next) document.querySelector(`.nav-item[data-tab="${next}"]`).click();
    }, { passive: true });
  }

  function switchTab(tab) {
    const previous = state.tab;
    if (wide.matches) {
      if (tab === 'agenda') tab = state.module || 'tasks';
      state.module = tab;
    }
    state.tab = tab;
    requestAnimationFrame(() => slideIn(previous, tab));
    clearSelection();
    const titles = { agenda: 'Agenda', tasks: 'Tareas', notes: 'Notas', time: 'Tiempo' };
    document.getElementById('headerTitle').textContent = titles[tab] || 'Agenda';

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === tab);
    });
    document.querySelectorAll('.view-panel').forEach((panel) => {
      panel.classList.remove('is-active');
    });
    const map = { agenda: 'viewAgenda', tasks: 'viewTasks', notes: 'viewNotes', time: 'viewTime' };
    document.getElementById(map[tab]).classList.add('is-active');
    if (wide.matches) {
      document.getElementById('viewAgenda').classList.add('is-active');
      document.querySelectorAll('#modTabs [data-mod]').forEach((b) => b.classList.toggle('is-active', b.dataset.mod === tab));
      document.getElementById('modAdd').hidden = false;
    }
    movePill();
    window.Tiempo.show();
    renderActive();
    if (wide.matches) requestAnimationFrame(markViewing);
    else if (tab === 'agenda') { state.viewDate = null; scrollToToday('auto'); }
    else window.scrollTo(0, 0);
    armBack();
  }

  function renderActive() {
    if (wide.matches) renderAgenda();
    if (state.tab === 'time') window.Tiempo.render();
    else if (state.tab === 'agenda') { if (!wide.matches) renderAgenda(); }
    else if (state.tab === 'tasks') renderTasks();
    else renderNotes();
  }

  // Columna izquierda en pantallas anchas: calendario del mes y tareas pendientes.
  function renderSide() {
    const side = document.getElementById('agendaSide');
    if (!side) return;
    const today = todayYmd();
    if (!state.sideMonth) state.sideMonth = `${today.slice(0, 7)}-01`;
    const first = parseYmd(state.sideMonth);
    const total = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const month = first.toLocaleDateString('es-ES', { month: 'long' });
    const name = `${month[0].toUpperCase()}${month.slice(1)} ${first.getFullYear()}`;
    let cells = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<span>${d}</span>`).join('');
    cells += '<i></i>'.repeat((first.getDay() + 6) % 7);
    const busy = new Set([
      ...((state.data && state.data.events) || []).map((ev) => ev.startDate),
      ...Object.values((state.data && state.data.tasksByList) || {}).flat().filter((t) => !t.completed && t.due).map((t) => t.due),
    ]);
    for (let n = 1; n <= total; n++) {
      const d = `${state.sideMonth.slice(0, 8)}${String(n).padStart(2, '0')}`;
      cells += `<button type="button" data-day="${d}" class="${d === today ? 'is-today' : ''}${busy.has(d) ? ' has' : ''}">${n}</button>`;
    }
    side.innerHTML = `<div class="side-card"><div class="side-month"><button type="button" data-month="-1" aria-label="Mes anterior">‹</button><strong>${name}</strong><button type="button" data-month="1" aria-label="Mes siguiente">›</button></div><div class="side-grid">${cells}</div></div>`;
    side.querySelector(`[data-day="${state.viewDate || today}"]`)?.classList.add('is-view');
  }

  async function goToDay(date) {
    let block = document.getElementById(`day-${date}`);
    if (!block) {
      if (date < state.rangeStart) state.rangeStart = addDays(date, -7);
      if (date > state.rangeEnd) state.rangeEnd = addDays(date, 14);
      await refreshEventsOnly();
      block = document.getElementById(`day-${date}`);
    }
    if (block) block.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Degradado arriba y abajo cuando queda contenido por ver (página y zonas con scroll propio).
  const COLUMNS = '#modBody, .sheet-body, .side-tasks';
  function fadeEdges() {
    let top = document.getElementById('fadeTop');
    if (!top) {
      top = document.createElement('div');
      top.id = 'fadeTop';
      const low = document.createElement('div');
      low.id = 'fadeBottom';
      document.body.append(top, low);
    }
    const low = document.getElementById('fadeBottom');
    const header = document.querySelector('.app-header').getBoundingClientRect().bottom;
    const strip = document.querySelector('#viewAgenda.is-active .week-strip');
    top.style.top = `${strip && strip.offsetParent ? strip.getBoundingClientRect().bottom : header}px`;
    top.hidden = window.scrollY < 4;
    const nav = document.querySelector('.bottom-nav');
    const navTop = nav && nav.offsetParent !== null && getComputedStyle(nav).display !== 'none' && !wide.matches ? nav.getBoundingClientRect().top : window.innerHeight;
    low.style.bottom = `${window.innerHeight - navTop}px`;
    low.hidden = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
    document.querySelectorAll(COLUMNS).forEach((el) => {
      const max = el.scrollHeight - el.clientHeight;
      el.classList.toggle('fade-t', el.scrollTop > 2);
      el.classList.toggle('fade-b', max > 2 && el.scrollTop < max - 2);
    });
  }

  // Filas deslizantes: degradado en el borde donde queda contenido, y rueda del ratón.
  const ROWS = '.chip-row, .color-dots, .md-toolbar, .run-actions';
  function fadeRows() {
    document.querySelectorAll(ROWS).forEach((row) => {
      const max = row.scrollWidth - row.clientWidth;
      row.classList.toggle('fade-l', row.scrollLeft > 2);
      row.classList.toggle('fade-r', max > 2 && row.scrollLeft < max - 2);
    });
  }
  function setupDesktop() {
    let queued = false;
    const later = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; fadeRows(); fadeEdges(); });
    };
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('scroll', later, true);
    window.addEventListener('scroll', later, { passive: true });
    document.addEventListener('click', later, true);
    window.addEventListener('resize', later);
    if (document.fonts) document.fonts.ready.then(later);
    later();
    document.addEventListener('wheel', (e) => {
      const row = e.target.closest && e.target.closest(ROWS);
      if (!row || row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      row.scrollLeft += e.deltaY;
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (askCancel) askCancel();
        else if (modalIsOpen()) document.querySelector('#modalSheet [data-close-modal]')?.click();
        return;
      }
      if (modalIsOpen() || askCancel || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
      const key = e.key.toLowerCase();
      if (key === 'n') { e.preventDefault(); document.getElementById('fabAdd').click(); }
      else if (key === 'h') { state.viewDate = null; scrollToToday(); }
      else if (key === '/') { e.preventDefault(); document.getElementById('btnSearch').click(); }
    });
  }

  function bindSide(side) {
    side.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.month) {
        const m = parseYmd(state.sideMonth);
        m.setMonth(m.getMonth() + Number(b.dataset.month), 1);
        state.sideMonth = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-01`;
        renderSide();
      } else if (b.dataset.day) {
        goToDay(b.dataset.day);
      }
    });
  }

  // --- Render AGENDA ---
  function renderAgenda() {
    renderSide();
    const container = document.getElementById('dayList');
    const today = todayYmd();
    const visibleSet = new Set(
      Array.isArray(state.visibleCalIds)
        ? state.visibleCalIds
        : state.data.calendars.map((c) => c.id)
    );

    // Agrupa eventos por cada dia que ocupan dentro del rango.
    const byDay = {};
    (state.data.events || []).forEach((ev) => {
      if (!ev.isTarget && !visibleSet.has(ev.calendarId)) return;
      const totalDays = daysBetween(ev.startDate, ev.endDate) + 1;
      const from = ev.startDate < state.rangeStart ? state.rangeStart : ev.startDate;
      const to = ev.endDate > state.rangeEnd ? state.rangeEnd : ev.endDate;
      for (let d = from; d <= to; d = addDays(d, 1)) {
        if (!byDay[d]) byDay[d] = [];
        const dayIndex = daysBetween(ev.startDate, d) + 1;
        byDay[d].push({ ev, dayIndex, totalDays });
      }
    });

    const tasksByDay = {};
    Object.entries(state.data.tasksByList || {}).forEach(([listId, arr]) => arr.forEach((t) => {
      if (t.due && !t.completed) (tasksByDay[t.due] = tasksByDay[t.due] || []).push(Object.assign(t, { taskListId: listId }));
    }));

    const parts = [];
    for (let d = state.rangeStart; d <= state.rangeEnd; d = addDays(d, 1)) {
      const dateObj = parseYmd(d);
      const weekday = WEEKDAYS[dateObj.getDay()];
      const list = byDay[d] || [];
      const isToday = d === today;
      const isPast = d < today;
      const dayTasks = tasksByDay[d] || [];
      const isEmpty = !list.length && !dayTasks.length;

      // Ordena dentro del dia: Multimedia arriba, luego secundarios.
      list.sort((a, b) => {
        if (a.ev.isTarget !== b.ev.isTarget) return a.ev.isTarget ? -1 : 1;
        if (a.ev.allDay !== b.ev.allDay) return a.ev.allDay ? -1 : 1;
        return (a.ev.startTime || '').localeCompare(b.ev.startTime || '');
      });

      const renderEv = ({ ev, dayIndex, totalDays }) => {
        const multiChip = totalDays > 1 ? ` <span class="multiday-chip">Día ${dayIndex}/${totalDays}</span>` : '';
        const timeStr = ev.allDay
          ? ''
          : (ev.startTime && ev.endTime ? `${ev.startTime} - ${ev.endTime}` : ev.startTime || '');

        if (ev.isTarget) {
          return `
            <button class="event-card" style="--ev-color:${esc(ev.displayColor || ev.calendarColor || '#e53935')}" data-event-id="${esc(ev.id)}">
              <div class="event-top">
                <span class="event-title">${esc(ev.title)}${multiChip}${syncMark('event', ev.id)}</span>
                <span class="event-time">${esc(timeStr)}</span>
              </div>
              ${ev.location ? `<div class="event-meta"><span><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-1px;margin-right:4px" aria-hidden="true"><path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2"/></svg>${esc(ev.location)}</span></div>` : ''}
            </button>`;
        }

        return `
          <button class="event-ref" style="--ev-color:${esc(calColor(ev) || '#666')}" data-event-id="${esc(ev.id)}">
            <span class="event-ref-dot"></span>
            <span class="event-ref-title">${esc(ev.title)}${totalDays > 1 ? ` (${dayIndex}/${totalDays})` : ''}</span>
            <span class="event-ref-time">${esc(ev.allDay ? '' : ev.startTime)}</span>
          </button>`;
      };
      // Todo el día y notas arriba; despues manana (antes de las 14:00) y tarde.
      const half = (x) => (x.ev.allDay || (x.dayIndex > 1) ? 0 : ((x.ev.startTime || '') < '14:00' ? 1 : 2));
      const part = (h) => list.filter((x) => half(x) === h).map(renderEv).join('');
      const tasksHtml = dayTasks.map((t) => `<div class="day-task" draggable="${withMouse}" style="--list:${listColor(t.taskListId)}"><button class="task-check" data-agenda-check="${esc(t.id)}" aria-label="Completar"></button><button class="day-task-title" data-agenda-task="${esc(t.id)}">${esc(t.title)}${syncMark('task', t.id)}</button></div>`).join('');
      const alt = Math.abs(daysBetween('2026-01-01', d)) % 2 ? 'is-alt' : '';

      const dt = parseYmd(d);
      const halfRow = (i, html, pm) => `<div class="day-half ${pm ? 'is-pm' : ''}"><span class="half-icon">${i}</span>${html ? `<div class="day-events">${html}</div>` : ''}</div>`;
      const body = isEmpty
        ? `<div class="free-halves">${halfRow('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/></svg>', '')}${halfRow('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/></svg>', '', true)}</div>`
        : `<div class="day-events">${part(0)}${tasksHtml}</div>${halfRow('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/></svg>', part(1))}${halfRow('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/></svg>', part(2), true)}`;
      parts.push(`
        <div class="day-block ${isToday ? 'is-today' : ''} ${isPast ? 'is-past' : ''}" id="day-${d}">
          <button class="day-gutter" data-add-date="${d}" aria-label="Añadir evento el ${formatDayPretty(d)}">
            <span class="day-weekday">${weekday}</span><span class="day-date">${dt.getDate()}</span>${dt.getDate() === 1 ? `<span class="day-weekday">${MONTHS[dt.getMonth()]}</span>` : ''}
          </button>
          <div class="day-body">${body}</div>
        </div>`);
    }

    container.innerHTML = parts.join('');
    renderWeekStrip((d) => Boolean((byDay[d] || []).length || (tasksByDay[d] || []).length));
    container.querySelectorAll('[data-add-date]').forEach((btn) => {
      btn.addEventListener('click', () => openAddChooser(btn.dataset.addDate));
    });
    container.querySelectorAll('[data-agenda-check]').forEach((btn) => {
      btn.addEventListener('click', () => toggleTask(btn.dataset.agendaCheck));
    });
    container.querySelectorAll('[data-agenda-task]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = Object.values(state.data.tasksByList).flat().find((x) => x.id === btn.dataset.agendaTask);
        if (t) openTaskModal(t);
      });
    });
    container.querySelectorAll('[data-event-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ev = (state.data.events || []).find((x) => x.id === btn.dataset.eventId);
        if (!ev) return;
        if (ev.isTarget) openEventModal(ev);
        else openReadOnlyEventModal(ev);
      });
    });
  }

  // El recuadro de la tira sigue al dia que se esta viendo en la agenda.
  // "hoy" solo asoma en Agenda cuando se está viendo otro día.
  function syncMonth() {
    if (!wide.matches) return;
    const date = state.viewDate || todayYmd();
    if (state.sideSeen !== date) {
      state.sideSeen = date;
      if (`${date.slice(0, 7)}-01` !== state.sideMonth) { state.sideMonth = `${date.slice(0, 7)}-01`; renderSide(); }
    }
    document.querySelectorAll('#agendaSide [data-day]').forEach((b) => b.classList.toggle('is-view', b.dataset.day === date));
  }

  function syncToday() {
    syncMonth();
    const away = (state.tab === 'agenda' || wide.matches) && !!state.viewDate && state.viewDate !== todayYmd();
    document.getElementById('btnToday').classList.toggle('is-away', away);
  }

  function markViewing() {
    if (state.tab !== 'agenda' && !wide.matches) return;
    const strip = document.getElementById('weekStrip');
    // En pantallas anchas la tira está oculta: cuenta desde debajo de la cabecera.
    const limit = strip.offsetParent ? strip.getBoundingClientRect().bottom + 20 : 100;
    const block = Array.from(document.querySelectorAll('#dayList .day-block')).find((el) => el.getBoundingClientRect().bottom > limit);
    if (!block) return;
    const date = block.id.slice(4);
    document.getElementById('headerTitle').textContent = MONTHS_FULL[parseYmd(date).getMonth()];
    let current = null;
    strip.querySelectorAll('[data-week-date]').forEach((b) => {
      const on = b.dataset.weekDate === date;
      b.classList.toggle('is-viewing', on);
      if (on) current = b;
    });
    if (!current) return;
    state.viewDate = date;
    // La semana (lunes a domingo) del día marcado siempre a la vista.
    const left = Array.from(strip.children).indexOf(current.parentNode) * strip.clientWidth;
    if (Math.abs(strip.scrollLeft - left) > 1) strip.scrollLeft = left;
  }

  const mondayOf = (d) => addDays(d, -((parseYmd(d).getDay() + 6) % 7));

  function renderWeekStrip(hasItems) {
    const strip = document.getElementById('weekStrip');
    const today = todayYmd();
    let html = '';
    for (let monday = mondayOf(state.rangeStart); monday <= state.rangeEnd; monday = addDays(monday, 7)) {
      html += '<div class="week-page">';
      for (let n = 0; n < 7; n++) {
        const d = addDays(monday, n);
        const date = parseYmd(d);
        const top = date.getDate() === 1 ? MONTHS[date.getMonth()] : 'DLMXJVS'[date.getDay()];
        html += `<button class="week-day ${d === today ? 'is-today' : ''}" data-week-date="${d}" aria-label="Ir al ${formatDayPretty(d)}"><span>${top}</span><b>${date.getDate()}</b><i class="${hasItems(d) ? 'has' : ''}"></i></button>`;
      }
      html += '</div>';
    }
    strip.innerHTML = html;
    const shown = state.viewDate && state.viewDate >= state.rangeStart ? state.viewDate : today;
    strip.scrollLeft = (daysBetween(mondayOf(state.rangeStart), mondayOf(shown)) / 7) * strip.clientWidth;
    strip.querySelectorAll('[data-week-date]').forEach((b) => b.addEventListener('click', () => {
      const block = document.getElementById(`day-${b.dataset.weekDate}`);
      if (block) block.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
    markViewing();
  }

  function scrollToToday(behavior) {
    const el = document.getElementById(`day-${todayYmd()}`);
    if (el) el.scrollIntoView({ behavior: behavior === 'auto' ? 'auto' : 'smooth', block: 'start' });
  }

  // --- Modal Evento (crear/editar en Multimedia) ---
  function openEventModal(existingOrPreset = {}) {
    const isEdit = Boolean(existingOrPreset.id);
    const today = todayYmd();
    const ev = {
      id: existingOrPreset.id || '',
      title: existingOrPreset.title || '',
      allDay: Boolean(existingOrPreset.allDay),
      startDate: existingOrPreset.startDate || today,
      endDate: existingOrPreset.endDate || existingOrPreset.startDate || today,
      startTime: existingOrPreset.startTime || '10:00',
      endTime: existingOrPreset.endTime || '11:00',
      location: existingOrPreset.location || '',
      description: existingOrPreset.description || '',
      colorId: existingOrPreset.colorId || '',
      transparency: existingOrPreset.transparency || 'opaque',
      visibility: existingOrPreset.visibility || 'default',
      useDefaultReminders: existingOrPreset.useDefaultReminders !== false,
      reminderMinutes: existingOrPreset.reminderMinutes || [30],
      recurringEventId: existingOrPreset.recurringEventId || null,
    };
    const colors = state.data.eventColors && state.data.eventColors.length ? state.data.eventColors : DEFAULT_COLORS;
    const remVal = ev.useDefaultReminders ? 'default' : (ev.reminderMinutes.length ? String(ev.reminderMinutes[0]) : 'none');

    openModal(`
      <div class="sheet-header">
        <h2 class="sheet-title">${isEdit ? 'Editar evento' : 'Nuevo evento'}</h2>
        <button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button>
      </div>
      <div class="sheet-body">
        ${ev.recurringEventId ? '<p class="helper-note">Este evento forma parte de una serie recurrente: al guardar se actualizara solo esta ocurrencia.</p>' : ''}
        <div class="field">
          <label for="evTitle">Título</label>
          <input id="evTitle" type="text" placeholder="Ej. Grabación en Dos Torres" value="${esc(ev.title)}" />
        </div>
        <label class="toggle-row">
          <span>Todo el día</span>
          <input id="evAllDay" type="checkbox" ${ev.allDay ? 'checked' : ''} />
        </label>
        <div class="field-row">
          <div class="field">
            <label for="evStartDate">Inicio</label>
            <input id="evStartDate" type="date" value="${esc(ev.startDate)}" />
          </div>
          <div class="field" id="evStartTimeWrap">
            <label for="evStartTime">Hora inicio</label>
            <input id="evStartTime" type="time" value="${esc(ev.startTime)}" />
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="evEndDate">Fin</label>
            <input id="evEndDate" type="date" value="${esc(ev.endDate)}" />
          </div>
          <div class="field" id="evEndTimeWrap">
            <label for="evEndTime">Hora fin</label>
            <input id="evEndTime" type="time" value="${esc(ev.endTime)}" />
          </div>
        </div>
        <div class="field">
          <label for="evLocation">Ubicación</label>
          <input id="evLocation" type="text" placeholder="Lugar o dirección" value="${esc(ev.location)}" />
        </div>
        <div class="field">
          <label for="evDescription">Descripción</label>
          <textarea id="evDescription" placeholder="Detalles del trabajo, contacto, notas...">${esc(ev.description)}</textarea>
        </div>
        <div class="field">
          <label>Color</label>
          <div class="color-dots" id="evColorDots">
            <button type="button" class="color-dot-btn ${!ev.colorId ? 'is-selected' : ''}" style="--dot-color:${esc((((state.data && state.data.calendars) || []).find((c) => c.isTarget) || {}).color || '#E53935')}" data-color-id="" title="Por defecto"></button>
            ${colors.map((c) => `
              <button type="button" class="color-dot-btn ${ev.colorId === c.id ? 'is-selected' : ''}" style="--dot-color:${esc(c.hex)}" data-color-id="${esc(c.id)}" title="${esc(c.name)}"></button>
            `).join('')}
          </div>
        </div>
        <details class="details-box">
          <summary>Más opciones</summary>
          <div class="details-content">
            <div class="field">
              <label for="evReminder">Recordatorio</label>
              <select id="evReminder">
                <option value="default" ${remVal === 'default' ? 'selected' : ''}>Predeterminado del calendario</option>
                <option value="none" ${remVal === 'none' ? 'selected' : ''}>Sin recordatorio</option>
                <option value="10" ${remVal === '10' ? 'selected' : ''}>10 minutos antes</option>
                <option value="30" ${remVal === '30' ? 'selected' : ''}>30 minutos antes</option>
                <option value="60" ${remVal === '60' ? 'selected' : ''}>1 hora antes</option>
                <option value="1440" ${remVal === '1440' ? 'selected' : ''}>1 día antes</option>
              </select>
            </div>
            ${!isEdit ? `
              <div class="field">
                <label for="evRecurrence">Repetición</label>
                <select id="evRecurrence">
                  <option value="">No repetir</option>
                  <option value="daily">Diaria</option>
                  <option value="weekly">Semanal</option>
                  <option value="monthly">Mensual</option>
                  <option value="yearly">Anual</option>
                </select>
              </div>
            ` : ''}
            <div class="field-row">
              <div class="field">
                <label for="evTransparency">Disponibilidad</label>
                <select id="evTransparency">
                  <option value="opaque" ${ev.transparency === 'opaque' ? 'selected' : ''}>Ocupado</option>
                  <option value="transparent" ${ev.transparency === 'transparent' ? 'selected' : ''}>Disponible</option>
                </select>
              </div>
              <div class="field">
                <label for="evVisibility">Visibilidad</label>
                <select id="evVisibility">
                  <option value="default" ${ev.visibility === 'default' ? 'selected' : ''}>Predeterminada</option>
                  <option value="public" ${ev.visibility === 'public' ? 'selected' : ''}>Publica</option>
                  <option value="private" ${ev.visibility === 'private' ? 'selected' : ''}>Privada</option>
                </select>
              </div>
            </div>
          </div>
        </details>
      </div>
      <div class="sheet-footer">
        <div>${isEdit ? '<button class="btn-danger" id="btnDeleteEv">Eliminar</button>' : ''}</div>
        <div style="display:flex;gap:8px">
          <button class="btn-secondary" data-close-modal>Cancelar</button>
          <button class="btn-primary" id="btnSaveEv">Guardar</button>
        </div>
      </div>
    `);

    let selectedColorId = ev.colorId;
    const toggleTimes = () => {
      const checked = document.getElementById('evAllDay').checked;
      document.getElementById('evStartTimeWrap').classList.toggle('hidden', checked);
      document.getElementById('evEndTimeWrap').classList.toggle('hidden', checked);
    };
    toggleTimes();
    document.getElementById('evAllDay').addEventListener('change', toggleTimes);
    document.getElementById('evStartDate').addEventListener('change', (e) => {
      const endInput = document.getElementById('evEndDate');
      if (endInput.value < e.target.value) endInput.value = e.target.value;
    });
    const evField = (id) => document.getElementById(id);
    const minutes = (v) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
    let autoEnd = !isEdit || (ev.startDate === ev.endDate && minutes(ev.endTime) - minutes(ev.startTime) === 60);
    ['evEndDate', 'evEndTime'].forEach((id) => evField(id).addEventListener('input', () => { autoEnd = false; }));
    const followStart = () => {
      const day = evField('evStartDate').value, time = evField('evStartTime').value;
      if (!day || !time || evField('evAllDay').checked) return;
      if (!autoEnd && `${evField('evEndDate').value}T${evField('evEndTime').value}` > `${day}T${time}`) return;
      const end = minutes(time) + 60;
      evField('evEndDate').value = addDays(day, Math.floor(end / 1440));
      evField('evEndTime').value = `${String(Math.floor(end / 60) % 24).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
    };
    ['evStartDate', 'evStartTime'].forEach((id) => ['input', 'change'].forEach((type) => evField(id).addEventListener(type, followStart)));
    document.querySelectorAll('#evColorDots [data-color-id]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedColorId = b.dataset.colorId;
        document.querySelectorAll('#evColorDots .color-dot-btn').forEach((x) => x.classList.remove('is-selected'));
        b.classList.add('is-selected');
      });
    });

    document.getElementById('btnSaveEv').addEventListener('click', (clickEvent) => {
      const saveBtn = clickEvent.currentTarget;
      if (saveBtn.disabled) return;
      const title = document.getElementById('evTitle').value.trim();
      if (!title) { toast('Escribe un titulo.', true); return; }
      saveBtn.disabled = true;   // bloqueado en el primer toque: un segundo toque no puede entrar
      const remChoice = document.getElementById('evReminder').value;
      const payload = {
        id: ev.id || undefined,
        title,
        allDay: document.getElementById('evAllDay').checked,
        startDate: document.getElementById('evStartDate').value,
        endDate: document.getElementById('evEndDate').value,
        startTime: document.getElementById('evStartTime').value,
        endTime: document.getElementById('evEndTime').value,
        location: document.getElementById('evLocation').value.trim(),
        description: document.getElementById('evDescription').value,
        colorId: selectedColorId,
        transparency: document.getElementById('evTransparency').value,
        visibility: document.getElementById('evVisibility').value,
        useDefaultReminders: remChoice === 'default',
        reminderMinutes: remChoice === 'default' || remChoice === 'none' ? [] : [Number(remChoice)],
      };
      const recEl = document.getElementById('evRecurrence');
      if (recEl) payload.recurrence = recEl.value;

      if (state.isDemo) {
        const col = colors.find((c) => c.id === payload.colorId);
        const demoEv = Object.assign({}, ev, payload, {
          id: isEdit ? ev.id : 'ev_demo_' + Date.now(),
          calendarId: 'demo_mm',
          calendarName: 'Multimedia',
          calendarColor: '#e53935',
          displayColor: col ? col.hex : '#e53935',
          isTarget: true,
          canEdit: true,
        });
        state.data.events = isEdit
          ? state.data.events.map((x) => (x.id === ev.id ? demoEv : x))
          : [...state.data.events, demoEv];
        closeModal();
        renderAgenda();
        toast('Guardado (modo demo)');
        return;
      }

      // Guardado optimista: se ve ya en la agenda y se envia a Google en segundo plano.
      const target = (state.data.calendars || []).find((c) => c.isTarget);
      const col = colors.find((c) => c.id === payload.colorId);
      const current = isEdit ? (state.data.events || []).find((x) => x.id === ev.id) : null;
      const base = current || ev;
      const fields = Object.assign({}, payload);
      delete fields.recurrence;
      delete fields.id;
      const local = Object.assign({}, base, fields, {
        id: isEdit ? ev.id : newTempId(),
        calendarId: base.calendarId || (target && target.id) || '',
        calendarName: base.calendarName || (target && target.name) || 'Multimedia',
        calendarColor: base.calendarColor || (target && target.color) || '#e53935',
        displayColor: col ? col.hex : (base.calendarColor || (target && target.color) || '#e53935'),
        isTarget: true,
        canEdit: true,
      });
      if (isEdit) queueUpdate('event', null, local, current || ev, 'updateEvent', payload);
      else queueCreate('event', null, local, payload);
      closeModal();
    });

    if (isEdit) {
      window.Tiempo.attach({ tipo: 'event', id: ev.id, titulo: ev.title });
      document.getElementById('btnDeleteEv').addEventListener('click', async () => {
        if (!(await ask('Eliminar este evento de Multimedia?'))) return;
        if (state.isDemo) {
          state.data.events = state.data.events.filter((x) => x.id !== ev.id);
          closeModal();
          renderAgenda();
          toast('Eliminado (modo demo)');
          return;
        }
        const current = (state.data.events || []).find((x) => x.id === ev.id) || ev;
        queueDelete('event', null, clone(current), { id: ev.id });
        closeModal();
      });
    }
  }

  function openReadOnlyEventModal(ev) {
    const timeStr = ev.allDay ? 'Todo el día' : `${ev.startTime} - ${ev.endTime}`;
    openModal(`
      <div class="sheet-header">
        <h2 class="sheet-title">${esc(ev.calendarName)}</h2>
        <button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button>
      </div>
      <div class="sheet-body">
        <div style="border-left:3px solid ${esc(calColor(ev))};padding-left:12px">
          <div style="font-size:17px;font-weight:600">${esc(ev.title)}</div>
          <div style="color:var(--text-muted);font-size:13px;margin-top:4px">${esc(ev.startDate)}${ev.endDate > ev.startDate ? ' -> ' + esc(ev.endDate) : ''} · ${esc(timeStr)}</div>
        </div>
        ${ev.location ? `<div class="field"><label>Ubicación</label><div>${esc(ev.location)}</div></div>` : ''}
        ${ev.description ? `<div class="field"><label>Descripción</label><div style="white-space:pre-wrap;color:var(--text-muted);font-size:13.5px">${esc(ev.description)}</div></div>` : ''}
      </div>
      <div class="sheet-footer">
        <div>${ev.htmlLink ? `<a class="btn-secondary" style="text-decoration:none" href="${esc(ev.htmlLink)}" target="_blank" rel="noopener noreferrer">Abrir en Google Calendar</a>` : ''}</div>
        <button class="btn-primary" data-close-modal>Cerrar</button>
      </div>
    `);
  }

  const LIST_COLORS = ['#e5706b', '#6fa8dc', '#8fbf7f', '#d9a441', '#b294d6'];
  const PALETTE = ['#d50000', '#e67c73', '#f4511e', '#f6bf26', '#33b679', '#0b8043', '#039be5', '#3f51b5', '#7986cb', '#8e24aa', '#ad1457', '#616161'];
  const colorPref = (key) => (loadJson(STORAGE_COLORS, {}) || {})[key];
  const calColor = (ev) => colorPref(`cal:${ev.calendarId}`) || ev.calendarColor;

  // Los colores se comparten entre dispositivos a través de Apps Script.
  async function syncColors() {
    if (!state.config.apiUrl || !state.config.token) return;
    const sent = loadJson(STORAGE_COLORS_PENDING, {}) || {};
    const payload = { changes: sent };
    // La primera vez, lo elegido aquí solo rellena lo que no esté ya guardado.
    if (!localStorage.getItem(STORAGE_COLORS_SYNCED)) payload.defaults = loadJson(STORAGE_COLORS, {}) || {};
    try {
      const map = (await apiCall('colors', payload)) || {};
      const pending = loadJson(STORAGE_COLORS_PENDING, {}) || {};
      Object.keys(sent).forEach((k) => { if (pending[k] === sent[k]) delete pending[k]; });
      Object.keys(pending).forEach((k) => { if (pending[k]) map[k] = pending[k]; else delete map[k]; });
      const changed = localStorage.getItem(STORAGE_COLORS) !== JSON.stringify(map);
      localStorage.setItem(STORAGE_COLORS_PENDING, JSON.stringify(pending));
      localStorage.setItem(STORAGE_COLORS, JSON.stringify(map));
      localStorage.setItem(STORAGE_COLORS_SYNCED, '1');
      if (changed) renderActive();
    } catch (err) {
      // Sin conexión o con el Code.gs anterior: se quedan aquí y se reintenta al sincronizar.
    }
  }

  // Apartado "Colores" de Ajustes: calendarios de referencia y listas de tareas.
  function colorSettings(body) {
    const items = [
      ...((state.data && state.data.calendars) || []).filter((c) => !c.isTarget)
        .map((c) => ({ key: `cal:${c.id}`, name: c.name, color: () => colorPref(`cal:${c.id}`) || c.color })),
      ...((state.data && state.data.taskLists) || [])
        .map((l) => ({ key: `list:${l.id}`, name: l.title, color: () => listColor(l.id) })),
    ];
    if (!items.length) return;
    const box = document.createElement('div');
    box.className = 'color-prefs';
    box.innerHTML = '<p>Colores</p>';
    items.forEach((item) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'color-item';
      row.innerHTML = `<i></i><span>${esc(item.name)}</span><small>${item.key.startsWith('cal:') ? 'Calendario' : 'Lista'}</small>`;
      const dots = document.createElement('div');
      dots.className = 'color-dots';
      dots.hidden = true;
      const paint = () => { row.querySelector('i').style.background = item.color(); };
      const pick = (hex) => {
        const prefs = loadJson(STORAGE_COLORS, {}) || {};
        if (hex) prefs[item.key] = hex; else delete prefs[item.key];
        localStorage.setItem(STORAGE_COLORS, JSON.stringify(prefs));
        const pending = loadJson(STORAGE_COLORS_PENDING, {}) || {};
        pending[item.key] = hex;
        localStorage.setItem(STORAGE_COLORS_PENDING, JSON.stringify(pending));
        paint();
        dots.hidden = true;
        renderActive();
        syncColors();
      };
      PALETTE.forEach((hex) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'color-dot-btn';
        b.style.background = hex;
        b.setAttribute('aria-label', `Color ${hex}`);
        b.onclick = () => pick(hex);
        dots.appendChild(b);
      });
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'chip';
      reset.textContent = 'Original';
      reset.onclick = () => pick('');
      dots.appendChild(reset);
      row.onclick = () => { dots.hidden = !dots.hidden; };
      paint();
      box.append(row, dots);
    });
    body.appendChild(box);
  }

  function listColor(listId) {
    const chosen = colorPref(`list:${listId}`);
    if (chosen) return chosen;
    const i = (state.data.taskLists || []).findIndex((l) => l.id === listId);
    return LIST_COLORS[Math.max(i, 0) % LIST_COLORS.length];
  }

  // --- Render TAREAS (Google Tasks) ---
  function renderTasks() {
    const chips = document.getElementById('taskListChips');
    const container = document.getElementById('tasksContainer');
    const lists = state.data.taskLists || [];

    if (!lists.length) {
      chips.innerHTML = '';
      container.innerHTML = '<div class="empty-state">No hay listas de tareas disponibles.</div>';
      return;
    }

    if (!lists.some((l) => l.id === state.selectedTaskListId)) state.selectedTaskListId = null;

    chips.innerHTML = `<button class="chip ${state.selectedTaskListId ? '' : 'is-active'}" data-list-id="">Todas</button>` + lists.map((l) => `
      <button class="chip ${l.id === state.selectedTaskListId ? 'is-active' : ''}" data-list-id="${esc(l.id)}"><span class="list-dot" style="background:${listColor(l.id)}"></span>${esc(l.title)}</button>
    `).join('');

    chips.querySelectorAll('[data-list-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedTaskListId = btn.dataset.listId || null;
        renderTasks();
      });
    });

    const today = todayYmd();
    const tasks = lists
      .filter((l) => !state.selectedTaskListId || l.id === state.selectedTaskListId)
      .flatMap((l) => (state.data.tasksByList[l.id] || []).map((t) => Object.assign(t, { taskListId: l.id })));
    const pending = tasks.filter((t) => !t.completed);
    const completed = tasks.filter((t) => t.completed);

    const byDate = pending.slice().sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.position || '').localeCompare(b.position || ''));
    const groups = new Map();
    byDate.forEach((t) => {
      const key = t.due || '';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    });
    const gutter = (due) => {
      if (!due) return '';
      const dt = parseYmd(due);
      return `<span class="day-weekday">${WEEKDAYS[dt.getDay()].toLowerCase()}</span><span class="day-date">${dt.getDate()}</span><span class="day-weekday">${MONTHS[dt.getMonth()]}</span>`;
    };

    const renderRow = (t) => `
      <div draggable="${withMouse}" class="task-item ${t.completed ? 'is-completed' : ''}" data-id="${esc(t.id)}" style="--list:${listColor(t.taskListId)}">
        <button class="task-check ${t.completed ? 'is-checked' : ''}" data-toggle-task="${esc(t.id)}" aria-label="Completar">
          ${t.completed ? '✓' : ''}
        </button>
        <button class="task-body" data-edit-task="${esc(t.id)}">
          <div class="task-title">${esc(t.title)}${syncMark('task', t.id)}</div>
          <div class="task-meta">
            ${t.due && (t.completed || t.due < today) ? `<span class="${!t.completed && t.due < today ? 'task-due-overdue' : ''}">${t.due === today ? 'Hoy' : esc(formatDayPretty(t.due))}</span>` : ''}
            ${!state.selectedTaskListId ? `<span class="task-list-name">${esc((lists.find((l) => l.id === t.taskListId) || {}).title || '')}</span>` : ''}
            ${t.notes ? `<span>${esc(t.notes.slice(0, 60))}</span>` : ''}
          </div>
        </button>
      </div>
    `;

    let html = '';
    if (!pending.length && !completed.length) {
      html = '<div class="empty-state">Esta lista está vacía. Pulsa + para añadir una tarea.</div>';
    } else {
      groups.forEach((rows, due) => {
        html += rows.map((t) => `<div class="day-block task-day ${due && due < today ? 'is-overdue' : ''} ${due === today ? 'is-today' : ''}"><div class="day-gutter">${gutter(due)}</div><div class="day-body">${renderRow(t)}</div></div>`).join('');
      });
      if (completed.length) {
        html += `<button class="collapse-btn" id="btnToggleCompleted"><span>Completadas (${completed.length})</span><span>${state.showCompletedTasks ? '▲' : '▼'}</span></button>`;
        if (state.showCompletedTasks) {
          html += `<div class="task-list">${completed.map(renderRow).join('')}</div>`;
        }
      }
    }

    container.innerHTML = html;

    const togComp = document.getElementById('btnToggleCompleted');
    if (togComp) {
      togComp.addEventListener('click', () => {
        state.showCompletedTasks = !state.showCompletedTasks;
        renderTasks();
      });
    }

    container.querySelectorAll('[data-toggle-task]').forEach((btn) => {
      btn.addEventListener('click', () => toggleTask(btn.dataset.toggleTask));
    });
    container.querySelectorAll('[data-edit-task]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const task = tasks.find((x) => x.id === btn.dataset.editTask);
        if (task) openTaskModal(task);
      });
    });
  }

  function toggleTask(taskId) {
    const listId = Object.keys(state.data.tasksByList).find((k) => state.data.tasksByList[k].some((t) => t.id === taskId));
    const target = listId && state.data.tasksByList[listId].find((t) => t.id === taskId);
    if (!target) return;
    if (!target.completed) showUndo('Tarea completada', () => toggleTask(taskId));
    const nextVal = !target.completed;

    if (state.isDemo) {
      target.completed = nextVal;
      renderActive();
      return;
    }
    // Se marca al instante y se guarda en segundo plano.
    const before = clone(target);
    target.completed = nextVal;
    target.status = nextVal ? 'completed' : 'needsAction';
    queueUpdate('task', listId, target, before, 'toggleTask', { id: taskId, taskListId: listId, completed: nextVal });
  }

  function openTaskModal(existing = null) {
    const isEdit = Boolean(existing && existing.id);
    const lists = state.data.taskLists || [];
    let listId = (existing && existing.taskListId) || state.selectedTaskListId || (lists[0] && lists[0].id);
    const task = existing || { title: '', notes: '', due: '' };

    openModal(`
      <div class="sheet-header">
        <h2 class="sheet-title">${isEdit ? 'Editar tarea' : 'Nueva tarea'}</h2>
        <button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button>
      </div>
      <div class="sheet-body">
        ${!isEdit ? `<div class="field"><label for="tkList">Lista</label><select id="tkList">${lists.map((l) => `<option value="${esc(l.id)}" ${l.id === listId ? 'selected' : ''}>${esc(l.title)}</option>`).join('')}</select></div>` : ''}
        <div class="field">
          <label for="tkTitle">Título</label>
          <input id="tkTitle" type="text" placeholder="Que hay que hacer" value="${esc(task.title)}" />
        </div>
        <div class="field">
          <label for="tkDue">Fecha (opcional)</label>
          <input id="tkDue" type="date" value="${esc(task.due || '')}" />
        </div>
        <div class="field">
          <label for="tkNotes">Notas</label>
          <textarea id="tkNotes" placeholder="Detalles adicionales...">${esc(task.notes || '')}</textarea>
        </div>
      </div>
      <div class="sheet-footer">
        <div>${isEdit ? '<button class="btn-danger" id="btnDeleteTask">Eliminar</button>' : ''}</div>
        <div style="display:flex;gap:8px">
          <button class="btn-secondary" data-close-modal>Cancelar</button>
          <button class="btn-primary" id="btnSaveTask">Guardar</button>
        </div>
      </div>
    `);

    document.getElementById('btnSaveTask').addEventListener('click', (clickEvent) => {
      const saveBtn = clickEvent.currentTarget;
      if (saveBtn.disabled) return;
      const title = document.getElementById('tkTitle').value.trim();
      if (!title) { toast('Escribe un titulo.', true); return; }
      saveBtn.disabled = true;   // bloqueado en el primer toque
      if (!isEdit) listId = document.getElementById('tkList').value;
      const payload = {
        id: isEdit ? task.id : undefined,
        taskListId: listId,
        title,
        due: document.getElementById('tkDue').value,
        notes: document.getElementById('tkNotes').value,
      };
      if (state.isDemo) {
        const demoTask = Object.assign({}, task, payload, {
          id: isEdit ? task.id : 'tk_demo_' + Date.now(),
          completed: Boolean(task.completed),
        });
        const list = state.data.tasksByList[listId] || [];
        state.data.tasksByList[listId] = isEdit ? list.map((x) => (x.id === task.id ? demoTask : x)) : [...list, demoTask];
        closeModal();
        renderActive();
        toast('Guardado (modo demo)');
        return;
      }
      // Guardado optimista: aparece ya en la lista y se envia a Google en segundo plano.
      const current = isEdit ? (state.data.tasksByList[listId] || []).find((x) => x.id === task.id) : null;
      if (isEdit) {
        const local = Object.assign({}, current || task, { title, due: payload.due, notes: payload.notes });
        queueUpdate('task', listId, local, current || task, 'updateTask', payload);
      } else {
        const local = {
          id: newTempId(), taskListId: listId, title, notes: payload.notes, due: payload.due,
          status: 'needsAction', completed: false, completedAt: '', parent: '', position: '', updated: '',
        };
        queueCreate('task', listId, local, payload);
      }
      closeModal();
    });

    if (isEdit) {
      window.Tiempo.attach({ tipo: 'task', id: existing.id, titulo: existing.title });
      document.getElementById('btnDeleteTask').addEventListener('click', async () => {
        if (!(await ask('Eliminar esta tarea?'))) return;
        if (state.isDemo) {
          state.data.tasksByList[listId] = (state.data.tasksByList[listId] || []).filter((x) => x.id !== task.id);
          closeModal();
          renderActive();
          return;
        }
        const current = (state.data.tasksByList[listId] || []).find((x) => x.id === task.id) || task;
        queueDelete('task', listId, clone(current), { id: task.id, taskListId: listId });
        closeModal();
      });
    }
  }

  // --- Render NOTAS (Google Sheets + Markdown + Checkboxes) ---
  function countChecks(md) {
    const lines = String(md || '').split(/\r?\n/);
    let total = 0;
    let done = 0;
    lines.forEach((l) => {
      const m = l.match(/^\s*[-*]\s*\[([ xX])\]\s*/);
      if (m) {
        total++;
        if (m[1].toLowerCase() === 'x') done++;
      }
    });
    return { total, done };
  }

  function renderInlineMd(raw) {
    let s = esc(raw);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/__([^_]+)__/g, '<u>$1</u>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s;
  }

  function renderMarkdown(md) {
    const lines = String(md || '').split(/\r?\n/);
    const out = [];
    let inCode = false;
    let codeBuf = [];
    let inUl = false;

    const closeUl = () => {
      if (inUl) { out.push('</ul>'); inUl = false; }
    };

    lines.forEach((line, idx) => {
      if (/^```/.test(line.trim())) {
        closeUl();
        if (inCode) {
          out.push('<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>');
          codeBuf = [];
          inCode = false;
        } else {
          inCode = true;
        }
        return;
      }
      if (inCode) { codeBuf.push(line); return; }

      const chk = line.match(/^\s*[-*]\s*\[([ xX])\]\s*(.*)$/);
      if (chk) {
        closeUl();
        const checked = chk[1].toLowerCase() === 'x';
        out.push(`
          <div class="md-check-row ${checked ? 'is-checked' : ''}" data-md-line="${idx}" data-md-checked="${checked ? '1' : '0'}">
            <span class="md-check-box">${checked ? '✓' : ''}</span>
            <span class="md-check-text">${renderInlineMd(chk[2])}</span>
          </div>
        `);
        return;
      }

      const h = line.match(/^(#{1,3})\s+(.*)$/);
      if (h) {
        closeUl();
        const lvl = h[1].length;
        out.push(`<h${lvl}>${renderInlineMd(h[2])}</h${lvl}>`);
        return;
      }

      const bq = line.match(/^>\s+(.*)$/);
      if (bq) {
        closeUl();
        out.push(`<blockquote>${renderInlineMd(bq[1])}</blockquote>`);
        return;
      }

      const ol = line.match(/^\s*(\d+)\.\s+(.*)$/);
      if (ol) {
        closeUl();
        out.push(`<p class="md-ol">${ol[1]}. ${renderInlineMd(ol[2])}</p>`);
        return;
      }

      const ul = line.match(/^\s*[-*]\s+(.*)$/);
      if (ul) {
        if (!inUl) { out.push('<ul>'); inUl = true; }
        out.push(`<li>${renderInlineMd(ul[1])}</li>`);
        return;
      }

      closeUl();
      if (!line.trim()) {
        out.push('<div style="height:6px"></div>');
      } else {
        out.push(`<p>${renderInlineMd(line)}</p>`);
      }
    });

    closeUl();
    if (inCode) out.push('<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>');
    return out.join('');
  }

  function renderNotes() {
    const container = document.getElementById('notesContainer');
    const q = state.notesQuery.trim().toLowerCase();
    const archBtn = document.getElementById('btnToggleArchived');
    archBtn.style.borderColor = state.showArchivedNotes ? 'var(--accent)' : '';
    archBtn.style.color = state.showArchivedNotes ? 'var(--accent-text)' : '';

    const tagNames = allTags();
    if (!tagNames.includes(state.tagFilter)) state.tagFilter = '';
    const tagRow = document.getElementById('noteTagChips');
    tagRow.innerHTML = ['', ...tagNames].map((t) => `<button class="chip ${t === state.tagFilter ? 'is-active' : ''}" data-filter-tag="${esc(t)}">${t ? '#' + esc(t) : 'Todas'}</button>`).join('');
    document.getElementById('btnToggleArchived').classList.toggle('is-active', Boolean(state.showArchivedNotes));
    tagRow.querySelectorAll('[data-filter-tag]').forEach((b) => b.addEventListener('click', () => {
      state.tagFilter = b.dataset.filterTag;
      renderNotes();
    }));

    const notes = (state.data.notes || []).filter((n) => {
      if (state.tagFilter && !(n.etiquetas || []).includes(state.tagFilter)) return false;
      if (!state.showArchivedNotes && n.archivada) return false;
      if (!q) return true;
      const hay = [n.titulo, n.subtitulo, n.cuerpo_md, ...(n.etiquetas || [])].join(' ').toLowerCase();
      return hay.includes(q);
    });

    if (!notes.length) {
      container.innerHTML = '<div class="empty-state">No hay notas para mostrar.</div>';
      return;
    }

    container.innerHTML = notes.map((n) => {
      const ck = countChecks(n.cuerpo_md);
      const tags = (n.etiquetas || []).map((t) => `<span class="tag-badge">#${esc(t)}</span>`).join('');
      return `
        <button class="note-card ${n.fijada ? 'is-pinned' : ''} ${n.archivada ? 'is-archived' : ''}" data-note-id="${esc(n.id)}">
          <span class="note-emoji">${esc(n.icono || '📝')}</span>
          <div class="note-card-main">
            <div class="note-card-title-row">
              <span class="note-card-title">${esc(n.titulo || 'Sin titulo')}${syncMark('note', n.id)}</span>
              ${n.fijada ? '<span class="pin-mark">Fijada</span>' : ''}
            </div>
            ${n.subtitulo ? `<div class="note-card-sub">${esc(n.subtitulo)}</div>` : ''}
            ${n.cuerpo_md ? `<div class="note-preview">${esc(n.cuerpo_md.replace(/^\s*([-*] \[[ xX]\]|[-*]|#{1,3}|>|\d+\.)\s+/gm, '').replace(/\*\*|__|~~|`|\*/g, '').replace(/\s+/g, ' ').slice(0, 160))}</div>` : ''}
            ${(ck.total || tags || n.archivada) ? `
              <div class="note-card-foot">
                ${ck.total ? `<span class="check-progress">✓ ${ck.done}/${ck.total}</span>` : ''}
                ${n.archivada ? '<span class="tag-badge">Archivada</span>' : ''}
                ${tags}
              </div>` : ''}
          </div>
        </button>`;
    }).join('');

    container.querySelectorAll('[data-note-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const note = (state.data.notes || []).find((x) => x.id === btn.dataset.noteId);
        if (note) openNoteViewModal(note);
      });
    });
  }

  function openNoteViewModal(note) {
    openModal(`
      <div class="sheet-header">
        <div style="display:flex;align-items:center;gap:10px;min-width:0">
          <span style="font-size:22px">${esc(note.icono || '📝')}</span>
          <div style="min-width:0">
            <h2 class="sheet-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(note.titulo)}</h2>
            ${note.subtitulo ? `<div style="font-size:12px;color:var(--text-muted)">${esc(note.subtitulo)}</div>` : ''}
          </div>
        </div>
        <button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button>
      </div>
      <div class="sheet-body">
        <div class="md-body" id="mdViewBody">${renderMarkdown(note.cuerpo_md)}</div>
      </div>
      <div class="sheet-footer">
        <div style="display:flex;gap:6px;flex-wrap:wrap">${(note.etiquetas || []).map((t) => `<span class="tag-badge">#${esc(t)}</span>`).join('')}</div>
        <div style="display:flex;gap:8px"><button class="btn-danger" id="btnViewDelete">Eliminar</button><button class="btn-primary" id="btnEditNote">Editar</button></div>
      </div>
    `);

    document.getElementById('btnEditNote').addEventListener('click', () => openNoteEditModal(note));
    document.getElementById('btnViewDelete').addEventListener('click', () => deleteNote(note));
    bindCheckboxes(note);
  }

  function bindCheckboxes(note) {
    document.querySelectorAll('#mdViewBody [data-md-line]').forEach((row) => {
      row.addEventListener('click', () => {
        // La nota en pantalla puede haberse renovado tras sincronizar: se busca la vigente por su id.
        const cur = (state.data.notes || []).find((n) => n.id === note.id) || note;
        const lineIndex = Number(row.dataset.mdLine);
        const nextChecked = row.dataset.mdChecked !== '1';
        const before = clone(cur);
        cur.cuerpo_md = applyCheckbox(cur.cuerpo_md, lineIndex, nextChecked);
        document.getElementById('mdViewBody').innerHTML = renderMarkdown(cur.cuerpo_md);
        bindCheckboxes(cur);
        if (state.isDemo) { renderNotes(); return; }
        // Se marca al instante y se guarda en segundo plano.
        queueUpdate('note', null, cur, before, 'toggleNoteCheckbox', { id: cur.id, lineIndex, checked: nextChecked });
      });
    });
  }

  function openNoteEditModal(existing = null) {
    const isEdit = Boolean(existing && existing.id);
    const note = existing || {
      icono: '📝',
      titulo: '',
      subtitulo: '',
      cuerpo_md: '',
      etiquetas: [],
      fijada: false,
      archivada: false,
    };

    openModal(`
      <div class="sheet-header">
        <h2 class="sheet-title">${isEdit ? 'Editar nota' : 'Nueva nota'}</h2>
        <button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button>
      </div>
      <div class="sheet-body">
        <div class="field">
          <label>Icono</label>
          <div style="display:flex;gap:8px;align-items:center">
            <input id="ntEmoji" type="text" value="${esc(note.icono || '📝')}" style="width:58px;text-align:center;font-size:20px" />
          </div>
        </div>
        <div class="field">
          <label for="ntTitle">Título</label>
          <input id="ntTitle" type="text" placeholder="Título de la nota" value="${esc(note.titulo)}" />
        </div>
        <div class="field">
          <label for="ntSub">Subtítulo</label>
          <input id="ntSub" type="text" placeholder="Resumen breve opcional" value="${esc(note.subtitulo)}" />
        </div>
        <div class="field">
          <label for="ntBody">Texto</label>
          <div class="md-toolbar">
            ${[['w','**','<b>N</b>','Negrita'],['w','*','<i>C</i>','Cursiva'],['w','__','<u>S</u>','Subrayado'],['w','~~','<s>T</s>','Tachado'],['p','# ','N1','Título 1'],['p','## ','N2','Título 2'],['p','### ','N3','Título 3'],['p','- [ ] ','☐','Casilla'],['p','- ','•','Lista'],['p','1. ','1.','Lista numerada'],['p','> ','❝','Cita'],['w','`','&lt;/&gt;','Código'],['l','','<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 14l4-4M9 7l2-2a4 4 0 0 1 6 6l-2 2M15 17l-2 2a4 4 0 0 1-6-6l2-2"/></svg>','Enlace']]
              .map(([k, v, label, title]) => `<button type="button" class="md-tool-btn" data-md="${k}" data-val="${v}" title="${title}" aria-label="${title}">${label}</button>`).join('')}
          </div>
          <textarea id="ntBody" rows="7" placeholder="Escribe texto o usa - [ ] para casillas...">${esc(note.cuerpo_md)}</textarea>
        </div>
        <div class="field">
          <label for="ntTags">Etiquetas</label>
          <input id="ntTags" type="text" placeholder="trabajo, vídeo, ideas" value="${esc((note.etiquetas || []).join(', '))}" />
        </div>
        <div class="field-row">
          <label class="toggle-row"><span>Fijada</span><input id="ntPin" type="checkbox" ${note.fijada ? 'checked' : ''} /></label>
          <label class="toggle-row"><span>Archivada</span><input id="ntArch" type="checkbox" ${note.archivada ? 'checked' : ''} /></label>
        </div>
      </div>
      <div class="sheet-footer">
        <div>${isEdit ? '<button class="btn-danger" id="btnDeleteNote">Eliminar</button>' : ''}</div>
        <div style="display:flex;gap:8px">
          <button class="btn-secondary" data-close-modal>Cancelar</button>
          <button class="btn-primary" id="btnSaveNote">Guardar</button>
        </div>
      </div>
    `);

    document.querySelectorAll('[data-emoji]').forEach((b) => {
      b.addEventListener('click', () => {
        document.getElementById('ntEmoji').value = b.dataset.emoji;
        document.querySelectorAll('.emoji-btn').forEach((x) => x.classList.remove('is-selected'));
        b.classList.add('is-selected');
      });
    });

    const bodyEl = document.getElementById('ntBody');
    bindMarkdownEditor(bodyEl);
    bindTagPicker();

    document.getElementById('btnSaveNote').addEventListener('click', (clickEvent) => {
      const saveBtn = clickEvent.currentTarget;
      if (saveBtn.disabled) return;
      saveBtn.disabled = true;   // bloqueado en el primer toque: no se pueden crear dos notas
      const payload = {
        id: isEdit ? note.id : undefined,
        icono: document.getElementById('ntEmoji').value.trim() || '📝',
        titulo: document.getElementById('ntTitle').value.trim() || 'Nota sin titulo',
        subtitulo: document.getElementById('ntSub').value.trim(),
        cuerpo_md: bodyEl.value,
        etiquetas: document.getElementById('ntTags').value,
        fijada: document.getElementById('ntPin').checked,
        archivada: document.getElementById('ntArch').checked,
      };
      if (state.isDemo) {
        const saved = Object.assign({}, note, payload, {
          id: isEdit ? note.id : 'n_demo_' + Date.now(),
          etiquetas: String(payload.etiquetas).split(',').map((t) => t.trim()).filter(Boolean),
          actualizada_en: new Date().toISOString(),
        });
        state.data.notes = isEdit ? state.data.notes.map((n) => (n.id === saved.id ? saved : n)) : [saved, ...state.data.notes];
        closeModal();
        renderNotes();
        toast('Guardado (modo demo)');
        return;
      }
      // Guardado optimista: la nota aparece ya y se envia a Google Sheets en segundo plano.
      const current = isEdit ? (state.data.notes || []).find((n) => n.id === note.id) : null;
      const now = new Date().toISOString();
      const local = Object.assign({}, current || note, payload, {
        id: isEdit ? note.id : newNoteId(),
        etiquetas: String(payload.etiquetas).split(',').map((t) => t.trim()).filter(Boolean),
        actualizada_en: now,
        creada_en: isEdit ? ((current || note).creada_en || now) : now,
      });
      if (isEdit) queueUpdate('note', null, local, current || note, 'updateNote', payload);
      else queueCreate('note', null, local, payload);
      closeModal();
    });

    if (isEdit) {
      document.getElementById('btnDeleteNote').addEventListener('click', async () => {
        if (!(await ask('Eliminar esta nota de Google Sheets?'))) return;
        if (state.isDemo) {
          state.data.notes = state.data.notes.filter((n) => n.id !== note.id);
          closeModal();
          renderNotes();
          return;
        }
        const current = (state.data.notes || []).find((n) => n.id === note.id) || note;
        queueDelete('note', null, clone(current), { id: note.id });
        closeModal();
      });
    }
  }

  // --- Seleccion multiple en Tareas y Notas (pulsacion larga) ---
  const selection = new Set();
  const selectedTasks = () => (state.data.taskLists || []).flatMap((l) => (state.data.tasksByList[l.id] || [])
    .filter((t) => selection.has(t.id)).map((t) => ({ t, listId: l.id })));
  const selectedNotes = () => (state.data.notes || []).filter((n) => selection.has(n.id));

  function clearSelection() {
    selection.clear();
    paintSelection();
  }

  function paintSelection() {
    document.querySelectorAll('.task-item[data-id], .note-card[data-note-id]').forEach((el) => {
      el.classList.toggle('is-picked', selection.has(el.dataset.id || el.dataset.noteId));
    });
    document.body.classList.toggle('is-selecting', selection.size > 0);
    let actions = null;
    if (selection.size && state.tab === 'tasks') {
      actions = [['done', selectedTasks().every((x) => x.t.completed) ? 'Reabrir' : 'Completar'], ['date', 'Fecha'], ['delete', 'Borrar']];
    } else if (selection.size && state.tab === 'notes') {
      const notes = selectedNotes();
      actions = [['tag', 'Etiquetar'], ['pin', notes.every((n) => n.fijada) ? 'Desfijar' : 'Fijar'],
        ['archive', notes.every((n) => n.archivada) ? 'Recuperar' : 'Archivar'], ['delete', 'Borrar']];
    }
    // casilla marcada en cada elemento mientras se selecciona
    document.querySelectorAll('.task-item[data-id], .note-card[data-note-id]').forEach((el) => {
      let box = el.querySelector(':scope > .sel-box');
      if (!selection.size) { if (box) box.remove(); return; }
      if (!box) {
        box = document.createElement('input');
        box.type = 'checkbox';
        box.className = 'sel-box';
        box.tabIndex = -1;
        el.prepend(box);
      }
      box.checked = el.classList.contains('is-picked');
    });
    if (state.tab !== 'time') selBar(selection.size, actions);
  }

  function selBar(count, actions) {
    let bar = document.getElementById('selBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'selBar';
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-batch]');
        if (!b) return;
        if (state.tab === 'time') window.Tiempo.batch(b.dataset.batch);
        else runBatch(b.dataset.batch);
      });
      document.body.appendChild(bar);
    }
    document.body.classList.toggle('is-selecting', Boolean(actions));
    bar.innerHTML = actions ? `<button data-batch="cancel" aria-label="Cancelar selección">✕</button><b>${count}</b>`
      + actions.map(([k, label]) => `<button data-batch="${k}">${label}</button>`).join('') : '';
  }

  function bindSelection() {
    ['tasksContainer', 'notesContainer'].forEach((id) => {
      const box = document.getElementById(id);
      const itemOf = (e) => e.target.closest('.task-item[data-id], .note-card[data-note-id]');
      const flip = (el) => {
        const key = el.dataset.id || el.dataset.noteId;
        if (!selection.delete(key)) selection.add(key);
        paintSelection();
        armBack();
      };
      box.addEventListener('contextmenu', (e) => { const el = itemOf(e); if (el) { e.preventDefault(); flip(el); } });
      box.addEventListener('click', (e) => {
        const el = itemOf(e);
        if (!selection.size || !el) return;
        e.preventDefault();
        e.stopPropagation();
        flip(el);
      }, true);
      new MutationObserver(() => paintSelection()).observe(box, { childList: true });
    });
  }

  function patchNote(n, changes) {
    const before = clone(n);
    const local = Object.assign({}, n, changes);
    if (state.isDemo) { putLocal('note', null, local); return; }
    const payload = Object.assign({ id: n.id }, changes);
    if (changes.etiquetas) payload.etiquetas = changes.etiquetas.join(',');
    queueUpdate('note', null, local, before, 'updateNote', payload);
  }

  // PC: pulsar en un hueco de un día crea un evento; arrastrar una tarea a un día le pone esa fecha.
  function setupDayActions() {
    const dayOf = (e) => e.target.closest && e.target.closest('#dayList .day-block');
    const clear = () => document.querySelectorAll('.day-block.drop').forEach((d) => d.classList.remove('drop'));
    let dragged = '';
    document.addEventListener('click', (e) => {
      const day = dayOf(e);
      if (!wide.matches || !day || modalIsOpen() || isSelecting()) return;
      if (e.target.closest('button, a, input, .event-card, .event-ref, .day-task')) return;
      openEventModal({ startDate: day.id.slice(4) });
    });
    document.addEventListener('dragstart', (e) => {
      const item = e.target.closest && e.target.closest('.task-item, .day-task');
      if (!item) return;
      dragged = item.dataset.id || item.querySelector('[data-agenda-check]')?.dataset.agendaCheck || '';
      e.dataTransfer.setData('text/plain', dragged);
      e.dataTransfer.effectAllowed = 'move';
    });
    document.addEventListener('dragover', (e) => {
      const day = dragged && dayOf(e);
      if (!day) return;
      e.preventDefault();
      if (!day.classList.contains('drop')) { clear(); day.classList.add('drop'); }
    });
    document.addEventListener('drop', (e) => {
      const day = dragged && dayOf(e);
      if (!day) return;
      e.preventDefault();
      moveTask(dragged, day.id.slice(4));
    });
    document.addEventListener('dragend', () => { dragged = ''; clear(); });
  }

  function moveTask(id, due) {
    const lists = (state.data && state.data.tasksByList) || {};
    const listId = Object.keys(lists).find((k) => lists[k].some((t) => t.id === id));
    const t = listId && lists[listId].find((x) => x.id === id);
    if (!t || t.due === due) return;
    if (state.isDemo) t.due = due;
    else queueUpdate('task', listId, Object.assign({}, t, { due }), clone(t), 'updateTask',
      { id: t.id, taskListId: listId, title: t.title, due, notes: t.notes || '' });
    renderActive();
    const [, m, d] = due.split('-');
    toast(`Tarea movida al ${Number(d)}/${Number(m)}`);
  }

  function setDue(due) {
    selectedTasks().forEach(({ t, listId }) => {
      if (state.isDemo) { t.due = due; return; }
      queueUpdate('task', listId, Object.assign({}, t, { due }), clone(t), 'updateTask',
        { id: t.id, taskListId: listId, title: t.title, due, notes: t.notes || '' });
    });
  }

  function finishBatch() {
    clearSelection();
    renderActive();
  }

  async function runBatch(kind) {
    if (kind === 'cancel') { clearSelection(); return; }
    const isTasks = state.tab === 'tasks';
    const count = selection.size;
    if (kind === 'delete') {
      if (!(await ask(`¿Eliminar ${count} ${isTasks ? 'tareas' : 'notas'}? No se puede deshacer.`))) return;
      if (isTasks) {
        selectedTasks().forEach(({ t, listId }) => {
          if (state.isDemo) state.data.tasksByList[listId] = state.data.tasksByList[listId].filter((x) => x.id !== t.id);
          else queueDelete('task', listId, clone(t), { id: t.id, taskListId: listId });
        });
      } else {
        selectedNotes().forEach((n) => {
          if (state.isDemo) state.data.notes = state.data.notes.filter((x) => x.id !== n.id);
          else queueDelete('note', null, clone(n), { id: n.id });
        });
      }
    } else if (kind === 'done') {
      const chosen = selectedTasks();
      const reopen = chosen.every((x) => x.t.completed);
      const ids = chosen.filter((x) => Boolean(x.t.completed) === reopen).map((x) => x.t.id);
      clearSelection();
      ids.forEach(toggleTask);
      if (!reopen) showUndo(`${ids.length} completadas`, () => ids.forEach(toggleTask));
    } else if (kind === 'pin' || kind === 'archive') {
      const field = kind === 'pin' ? 'fijada' : 'archivada';
      const notes = selectedNotes();
      const value = !notes.every((n) => n[field]);
      notes.forEach((n) => patchNote(n, { [field]: value }));
    } else if (kind === 'date') {
      const today = todayYmd();
      const monday = addDays(today, 7 - ((parseYmd(today).getDay() + 6) % 7));
      openModal(`
        <div class="sheet-header"><h2 class="sheet-title">Cambiar fecha (${count})</h2><button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button></div>
        <div class="sheet-body">
          <div class="batch-row">${[['Hoy', today], ['Mañana', addDays(today, 1)], ['Próximo lunes', monday], ['Sin fecha', '']].map(([l, v]) => `<button class="chip" data-due="${v}">${l}</button>`).join('')}</div>
          <div class="field"><label for="batchDate">Otra fecha</label><input id="batchDate" type="date" /></div>
        </div>`);
      const apply = (due) => { setDue(due); closeModal(); finishBatch(); };
      document.querySelectorAll('[data-due]').forEach((b) => b.addEventListener('click', () => apply(b.dataset.due)));
      document.getElementById('batchDate').addEventListener('change', (e) => { if (e.target.value) apply(e.target.value); });
      return;
    } else if (kind === 'tag') {
      openModal(`
        <div class="sheet-header"><h2 class="sheet-title">Etiquetar (${count})</h2><button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button></div>
        <div class="sheet-body">
          <div class="batch-row">${allTags().map((t) => `<button class="chip" data-add-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div>
          <form class="add-row" id="batchTag"><input class="search-input" id="batchTagName" placeholder="Nueva etiqueta" aria-label="Nueva etiqueta" /><button class="btn-primary">Añadir</button></form>
        </div>`);
      const apply = (tag) => {
        selectedNotes().forEach((n) => patchNote(n, { etiquetas: [...new Set([...(n.etiquetas || []), tag])] }));
        closeModal();
        finishBatch();
      };
      document.querySelectorAll('[data-add-tag]').forEach((b) => b.addEventListener('click', () => apply(b.dataset.addTag)));
      document.getElementById('batchTag').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('batchTagName').value.replace(/,/g, '').trim();
        if (name) apply(name);
      });
      return;
    }
    finishBatch();
  }

  // --- Editor Markdown ---
  function bindMarkdownEditor(el) {
    const apply = (kind, val) => {
      let s = el.selectionStart, e = el.selectionEnd;
      if (kind === 'p') {                       // prefijo en todas las lineas seleccionadas
        s = el.value.lastIndexOf('\n', s - 1) + 1;
        const nl = el.value.indexOf('\n', e);
        e = nl < 0 ? el.value.length : nl;
        const out = el.value.slice(s, e).split('\n')
          .map((l) => val + l.replace(/^(#{1,3} |[-*] \[[ xX]\] |[-*] |\d+\. |> )/, '')).join('\n');
        el.setRangeText(out, s, e, 'end'); el.dispatchEvent(new Event('input'));
      } else {
        const sel = el.value.slice(s, e) || 'texto';
        const open = kind === 'l' ? '[' : val;
        el.setRangeText(open + sel + (kind === 'l' ? '](https://)' : val), s, e, 'end');
        el.setSelectionRange(s + open.length, s + open.length + sel.length);
        el.dispatchEvent(new Event('input'));
      }
      el.focus();
    };
    document.querySelectorAll('[data-md]').forEach((b) => {
      b.addEventListener('pointerdown', (ev) => ev.preventDefault());   // no perder la seleccion
      b.addEventListener('click', () => apply(b.dataset.md, b.dataset.val));
    });
    // Intro continua listas y casillas; en un elemento vacio, sale de la lista.
    el.addEventListener('beforeinput', (ev) => {
      if (ev.inputType !== 'insertLineBreak' && ev.inputType !== 'insertParagraph') return;
      const pos = el.selectionStart;
      if (pos !== el.selectionEnd) return;
      const start = el.value.lastIndexOf('\n', pos - 1) + 1;
      const m = el.value.slice(start, pos).match(/^(\s*)([-*] \[[ xX]\] |[-*] |(\d+)\. )(.*)$/);
      if (!m) return;
      ev.preventDefault();
      if (!m[4].trim()) { el.setRangeText('', start, pos, 'end'); el.dispatchEvent(new Event('input')); return; }
      const next = m[3] ? (Number(m[3]) + 1) + '. ' : m[2].replace(/\[[xX]\]/, '[ ]');
      el.setRangeText('\n' + m[1] + next, pos, pos, 'end'); el.dispatchEvent(new Event('input'));
    });
  }

  // --- Etiquetas ---
  const splitTags = (v) => String(v).split(',').map((t) => t.trim()).filter(Boolean);
  const savedTags = () => { try { return JSON.parse(localStorage.getItem('atrabajar-tags')) || []; } catch (e) { return []; } };
  const saveTags = (tags) => { try { localStorage.setItem('atrabajar-tags', JSON.stringify([...new Set(tags)])); } catch (e) { /* sin almacenamiento */ } };
  const allTags = () => [...new Set([...savedTags(), ...(state.data.notes || []).flatMap((n) => n.etiquetas || [])])].sort((a, b) => a.localeCompare(b, 'es'));

  function bindTagPicker() {
    const input = document.getElementById('ntTags');
    const row = document.createElement('div');
    row.className = 'chip-row';
    input.after(row);
    const draw = () => {
      const cur = splitTags(input.value);
      row.innerHTML = allTags().map((t) => `<button type="button" class="chip ${cur.includes(t) ? 'is-active' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`).join('');
      row.querySelectorAll('[data-tag]').forEach((b) => b.addEventListener('click', () => {
        const t = b.dataset.tag;
        input.value = (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]).join(', ');
        draw();
      }));
    };
    input.addEventListener('input', draw);
    draw();
  }

  // Renombrar (o fusionar) y quitar etiquetas en todas las notas. next = '' la quita.
  function replaceTag(old, next) {
    saveTags(savedTags().map((t) => (t === old ? next : t)).filter(Boolean));
    state.data.notes.filter((n) => (n.etiquetas || []).includes(old)).forEach((n) => {
      const before = clone(n);
      const etiquetas = [...new Set(n.etiquetas.map((t) => (t === old ? next : t)).filter(Boolean))];
      const local = Object.assign({}, n, { etiquetas });
      if (state.isDemo) putLocal('note', null, local);
      else queueUpdate('note', null, local, before, 'updateNote', { id: n.id, etiquetas: etiquetas.join(',') });
    });
    renderNotes();
  }

  function openTagsModal() {
    const rows = allTags().map((t) => `
      <div class="outbox-row">
        <input class="outbox-row-main search-input" data-old="${esc(t)}" value="${esc(t)}" aria-label="Nombre de la etiqueta" />
        <span class="tag-badge">${state.data.notes.filter((n) => (n.etiquetas || []).includes(t)).length}</span>
        <button class="btn-secondary" data-save-tag>Renombrar</button>
        <button class="btn-danger" data-del-tag>Quitar</button>
      </div>`).join('');
    openModal(`
      <div class="sheet-header"><h2 class="sheet-title">Etiquetas</h2><button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button></div>
      <div class="sheet-body"><form class="add-row" id="newTag"><input class="search-input" id="newTagName" placeholder="Nueva etiqueta" aria-label="Nueva etiqueta" /><button class="btn-primary">Crear</button></form>${rows}</div>`);
    document.getElementById('newTag').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('newTagName').value.replace(/,/g, '').trim();
      if (!name) return;
      saveTags([...savedTags(), name]);
      renderNotes();
      openTagsModal();
    });
    document.querySelectorAll('#modalSheet .outbox-row').forEach((r) => {
      const input = r.querySelector('input');
      const old = input.dataset.old;
      r.querySelector('[data-save-tag]').addEventListener('click', () => {
        const next = input.value.replace(/,/g, '').trim();
        if (next && next !== old) { replaceTag(old, next); openTagsModal(); }
      });
      r.querySelector('[data-del-tag]').addEventListener('click', async () => {
        if ((await ask(`¿Quitar la etiqueta "${old}" de todas las notas?`))) { replaceTag(old, ''); openTagsModal(); }
      });
    });
  }

  async function deleteNote(note) {
    if (!(await ask('¿Eliminar esta nota?'))) return;
    if (state.isDemo) state.data.notes = state.data.notes.filter((n) => n.id !== note.id);
    else queueDelete('note', null, clone(state.data.notes.find((n) => n.id === note.id) || note), { id: note.id });
    closeModal();
    renderActive();
  }

  // --- Boton atras de Android: cierra ventana, vuelve a Agenda y despues sale ---
  let backDepth = 0;
  const modalIsOpen = () => !document.getElementById('modalBackdrop').classList.contains('hidden');
  const isSelecting = () => selection.size > 0 || window.Tiempo.selecting();
  function armBack() {
    const want = (state.tab !== 'agenda' && !wide.matches ? 1 : 0) + (modalIsOpen() || isSelecting() || askCancel ? 1 : 0);
    while (backDepth < want) history.pushState({ depth: ++backDepth }, '');
  }
  window.addEventListener('popstate', async () => {
    backDepth = Math.max(0, backDepth - 1);
    if (askCancel) {
      askCancel();
    } else if (modalIsOpen()) {
      if (!document.getElementById('ntBody') || (await ask('¿Cerrar sin guardar los cambios?'))) closeModal();
    } else if (isSelecting()) {
      clearSelection();
      window.Tiempo.batch('cancel');
    } else if (state.tab !== 'agenda' && !wide.matches) switchTab('agenda');
    else { history.back(); return; }
    armBack();
  });

  // --- Ajustes ---
  function openSettingsModal() {
    const visibleSet = new Set(
      Array.isArray(state.visibleCalIds)
        ? state.visibleCalIds
        : state.data.calendars.map((c) => c.id)
    );
    const otherCals = state.isDemo ? [] : (state.data.calendars || []).filter((c) => !c.isTarget);

    openModal(`
      <div class="sheet-header">
        <h2 class="sheet-title">Ajustes</h2>
        <button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button>
      </div>
      <div class="sheet-body">
        <div class="field">
          <label for="cfgTheme">Apariencia</label>
          <select id="cfgTheme">${[['light', 'Claro'], ['dark', 'Oscuro'], ['auto', 'Automático']].map(([v, l]) => `<option value="${v}" ${v === themePref() ? 'selected' : ''}>${l}</option>`).join('')}</select>
        </div>
        <div class="field">
          <label for="cfgAccent">Color de énfasis</label>
          <select id="cfgAccent">${['Rojo', 'Azul', 'Verde', 'Naranja', 'Morado', 'Amarillo'].map((l) => `<option value="${l.toLowerCase()}" ${l.toLowerCase() === document.documentElement.dataset.accent ? 'selected' : ''}>${l}</option>`).join('')}</select>
        </div>
        <div class="field">
          <label for="cfgUrl">URL de la Web App de Apps Script</label>
          <input id="cfgUrl" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(state.config.apiUrl || '')}" />
        </div>
        <div class="field">
          <label for="cfgToken">Clave / PIN (APP_TOKEN)</label>
          <input id="cfgToken" type="password" placeholder="Tu clave secreta" value="${esc(state.config.token || '')}" />
        </div>
        ${otherCals.length ? `
          <div class="field">
            <label>Calendarios de referencia</label>
            <div style="display:flex;flex-direction:column;gap:6px">
              ${otherCals.map((c) => `
                <label class="cal-filter-item">
                  <span class="cal-filter-left">
                    <span class="event-ref-dot" style="--ev-color:${esc(c.color)};width:10px;height:10px"></span>
                    <span>${esc(c.name)}</span>
                  </span>
                  <input type="checkbox" data-cal-toggle="${esc(c.id)}" ${visibleSet.has(c.id) ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--accent)" />
                </label>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
      <div class="sheet-footer">
        <button class="btn-secondary" id="btnClearCache">Limpiar caché</button>
        <div style="display:flex;gap:8px">
          <button class="btn-secondary" data-close-modal>Cerrar</button>
          <button class="btn-primary" id="btnSaveCfg">Guardar y sincronizar</button>
        </div>
      </div>
    `);

    document.getElementById('btnSaveCfg').addEventListener('click', async () => {
      state.config = {
        apiUrl: document.getElementById('cfgUrl').value.trim(),
        token: document.getElementById('cfgToken').value.trim(),
      };
      saveJson(STORAGE_CONFIG, state.config);

      const toggles = document.querySelectorAll('[data-cal-toggle]');
      if (!state.isDemo && toggles.length) {
        const target = state.data.calendars.find((c) => c.isTarget);
        const ids = target ? [target.id] : [];
        toggles.forEach((chk) => { if (chk.checked) ids.push(chk.dataset.calToggle); });
        state.visibleCalIds = ids;
        saveJson(STORAGE_CALS, ids);
      }

      closeModal();
      await syncAll(true);
    });

    document.getElementById('btnClearCache').addEventListener('click', () => {
      localStorage.removeItem(STORAGE_CACHE);
      toast('Cache local borrada');
    });
  }

  // --- Modal helpers ---
  // Aviso de confirmación propio (sustituye al del navegador).
  let askCancel = null; // cierra el aviso abierto (lo usa el botón atrás)
  function ask(text) {
    return new Promise((done) => {
      const box = document.createElement('div');
      box.className = 'ask';
      box.innerHTML = '<div role="alertdialog" aria-modal="true"><p></p><div><button class="btn-secondary">Cancelar</button><button class="btn-primary">Aceptar</button></div></div>';
      box.querySelector('p').textContent = text;
      const [no, yes] = box.querySelectorAll('button');
      const end = (v) => { askCancel = null; box.remove(); done(v); };
      askCancel = () => end(false);
      no.onclick = () => end(false);
      yes.onclick = () => end(true);
      document.body.appendChild(box);
      no.focus();
      armBack();
    });
  }

  // Cerrar a la izquierda; papelera y Guardar arriba; desplegables como botones.
  function tidySheet(sheet) {
    const header = sheet.querySelector('.sheet-header');
    const footer = sheet.querySelector('.sheet-footer');
    if (header && footer) {
      const close = header.querySelector('[data-close-modal]');
      if (close) header.prepend(close);
      footer.querySelectorAll('[data-close-modal]').forEach((b) => b.remove());
      const del = footer.querySelector('.btn-danger');
      if (del) {
        del.className = 'icon-btn hdr-del';
        del.setAttribute('aria-label', 'Eliminar');
        del.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>';
        header.appendChild(del);
      }
      const main = footer.querySelector(sheet.querySelector('#cfgUrl') ? '.btn-primary' : '#btnSaveEv, #btnSaveTask, #btnSaveNote, #btnEditNote, #trSave, #tmGo');
      if (main) {
        if (sheet.querySelector('#cfgUrl')) main.textContent = 'Guardar';
        header.appendChild(main);
      }
      if (!footer.querySelector('button')) footer.remove();
    }
    if (sheet.querySelector('#cfgUrl')) colorSettings(sheet.querySelector('.sheet-body'));
    const more = sheet.querySelector('details.details-box');
    if (more) {
      // Sin quitar el foco: así el teclado no se cierra y el toque no se pierde.
      more.querySelector('summary').addEventListener('mousedown', (e) => e.preventDefault());
      more.addEventListener('toggle', () => { if (more.open) more.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    }
    const due = sheet.querySelector('#tkDue');
    if (due) {
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'chip clear-due';
      clear.textContent = 'Quitar fecha';
      clear.onclick = () => { due.value = ''; due.dispatchEvent(new Event('input', { bubbles: true })); due.dispatchEvent(new Event('change', { bubbles: true })); };
      due.after(clear);
    }
    const emoji = sheet.querySelector('#ntEmoji');
    const title = sheet.querySelector('#ntTitle');
    if (emoji && title) {
      const head = document.createElement('div');
      head.className = 'note-head';
      const first = emoji.closest('.field');
      first.before(head);
      head.append(first, title.closest('.field'));
    }
    ['cfgTheme', 'cfgAccent', 'tkList', 'trFase'].forEach((id) => {
      const sel = sheet.querySelector('#' + id);
      if (!sel) return;
      const row = document.createElement('div');
      row.className = 'chip-row pick-row';
      Array.from(sel.options).forEach((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (o.selected ? ' is-active' : '');
        b.textContent = o.textContent;
        if (id === 'cfgAccent') {
          const hex = { rojo: '#ac403b', azul: '#2f5d8a', verde: '#356b48', naranja: '#9c521b', morado: '#6b4f93', amarillo: '#755d00' }[o.value.toLowerCase()];
          if (hex) {
            b.textContent = '';
            b.className = 'color-dot-btn' + (o.selected ? ' is-selected' : '');
            b.style.setProperty('--dot-color', hex);
            b.style.background = hex;
            b.setAttribute('aria-label', o.textContent);
          }
        }
        b.onclick = () => {
          sel.value = o.value;
          Array.from(row.children).forEach((x) => { x.classList.toggle('is-active', x === b); x.classList.toggle('is-selected', x === b); });
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        };
        row.appendChild(b);
      });
      sel.style.display = 'none';
      sel.after(row);
    });
  }

  function openModal(html) {
    const backdrop = document.getElementById('modalBackdrop');
    const sheet = document.getElementById('modalSheet');
    sheet.innerHTML = html;
    backdrop.classList.remove('hidden');
    armBack();
    sheet.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    addTextUndo(sheet);
    tidySheet(sheet);
  }

  // Boton "deshacer" en las ventanas con texto (notas, tareas y eventos).
  function addTextUndo(sheet) {
    const fields = Array.from(sheet.querySelectorAll('textarea, input[type="text"], input:not([type])'));
    const header = sheet.querySelector('.sheet-header');
    if (!fields.length || !header) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-btn undo-btn';
    btn.textContent = '↶';
    btn.title = 'Deshacer';
    btn.setAttribute('aria-label', 'Deshacer');
    btn.disabled = true;
    header.insertBefore(btn, header.querySelector('[data-close-modal]'));
    const stack = [];
    let undoing = false, lastAt = 0, lastKind = '', lastEl = null;
    fields.forEach((el) => {
      let prev = el.value;
      // el valor puede rellenarse despues de abrir la ventana
      el.addEventListener('focus', () => { prev = el.value; });
      el.addEventListener('input', (ev) => {
        if (undoing) { prev = el.value; return; }
        const kind = (ev.inputType || 'format').replace(/(Backward|Forward)$/, '');
        const now = Date.now();
        if (el !== lastEl || kind !== lastKind || kind === 'format' || now - lastAt > 900) stack.push([el, prev]);
        lastEl = el; lastKind = kind; lastAt = now; prev = el.value;
        btn.disabled = false;
      });
    });
    btn.addEventListener('pointerdown', (ev) => ev.preventDefault());
    btn.addEventListener('click', () => {
      const step = stack.pop();
      if (!step) return;
      undoing = true;
      step[0].value = step[1];
      step[0].dispatchEvent(new Event('input'));
      undoing = false;
      lastEl = null;
      btn.disabled = !stack.length;
    });
  }

  function closeModal() {
    const back = document.getElementById('modalBackdrop');
    if (wide.matches && !back.classList.contains('hidden') && !back.querySelector('#globalSearch')) {
      const ghost = back.cloneNode(true);
      ghost.removeAttribute('id');
      ghost.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      ghost.classList.add('ghost');
      document.body.appendChild(ghost);
      setTimeout(() => ghost.remove(), 220);
    }
    document.getElementById('modalBackdrop').classList.add('hidden');
    document.getElementById('modalSheet').innerHTML = '';
  }

  // --- Arranque ---
  const MONTHS_FULL = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  function themePref() {
    try { return localStorage.getItem('atrabajar-theme') || 'light'; } catch (e) { return 'light'; }
  }

  function movePill() {
    const nav = document.querySelector('.bottom-nav');
    const item = nav && nav.querySelector('.nav-item.is-active');
    if (!item) return;
    // abarca icono y texto
    const range = document.createRange();
    range.selectNodeContents(item);
    const a = range.getBoundingClientRect ? range.getBoundingClientRect() : item.getBoundingClientRect();
    const b = nav.getBoundingClientRect();
    let pill = nav.querySelector('.nav-pill');
    if (!pill) { pill = document.createElement('span'); pill.className = 'nav-pill'; nav.prepend(pill); }
    pill.style.transform = `translate(${a.left - b.left + a.width / 2 - 36}px, ${a.top - b.top + a.height / 2 - 24}px)`;
  }

  function init() {
    window.addEventListener('resize', movePill);
    requestAnimationFrame(movePill);
    bindSelection();
    window.Tiempo.init({ ask, selBar, armBack, state, esc, openModal, closeModal, apiCall, toast, showUndo, toggleTask, switchTab, todayYmd, formatDayPretty, addDays, WEEKDAYS });
    document.addEventListener('change', (e) => {
      const key = { cfgTheme: 'atrabajar-theme', cfgAccent: 'atrabajar-accent' }[e.target.id];
      if (!key) return;
      try { localStorage.setItem(key, e.target.value); } catch (err) { /* sin almacenamiento */ }
      window.applyTheme && window.applyTheme();
    });
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const toAgenda = btn.dataset.tab === 'agenda' && state.tab !== 'agenda';
        if (toAgenda) state.viewDate = null;
        switchTab(btn.dataset.tab);
        if (toAgenda) scrollToToday();
        syncToday();
      });
    });

    document.getElementById('btnToday').addEventListener('click', () => {
      if (state.tab !== 'agenda' && !wide.matches) { switchTab('agenda'); return; }
      state.viewDate = null;
      scrollToToday();
      syncToday();
    });
    document.getElementById('btnRefresh').addEventListener('click', () => syncAll(true));
    document.getElementById('btnSettings').addEventListener('click', openSettingsModal);

    document.getElementById('btnSearch').addEventListener('click', openSearchModal);
    document.getElementById('fabAdd').addEventListener('click', () => {
      if (state.tab === 'agenda' || wide.matches) openAddChooser(state.viewDate || todayYmd());
      else if (state.tab === 'tasks') openTaskModal();
      else if (state.tab === 'time') window.Tiempo.newJob();
      else openNoteEditModal();
    });

    document.getElementById('btnLoadEarlier').addEventListener('click', () => {
      state.rangeStart = addDays(state.rangeStart, -14);
      refreshEventsOnly();
    });
    document.getElementById('btnLoadLater').addEventListener('click', () => {
      state.rangeEnd = addDays(state.rangeEnd, 30);
      refreshEventsOnly();
    });

    window.addEventListener('scroll', () => requestAnimationFrame(() => { markViewing(); syncToday(); }), { passive: true });
    document.getElementById('btnTags').addEventListener('click', openTagsModal);
    document.getElementById('btnToggleArchived').addEventListener('click', () => {
      state.showArchivedNotes = !state.showArchivedNotes;
      renderNotes();
    });

    document.getElementById('modalBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    });

    // Pastilla de estado: si hay cambios pendientes o sin guardar, al tocarla se ven y se pueden reintentar o descartar.
    document.getElementById('statusPill').addEventListener('click', () => {
      if (outbox.ops.length && !isAppBusy()) openOutboxModal();
    });
    // Al volver la conexion o la app, se reintenta lo pendiente.
    window.addEventListener('online', () => { outbox.retryCount = 0; processOutbox().catch(() => {}); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && outbox.ops.some((o) => o.status === 'pending')) {
        processOutbox().catch(() => {});
      }
    });

    // Carga instantanea desde cache local (si existe) y sincroniza detras.
    const cached = loadJson(STORAGE_CACHE, null);
    if (cached && state.config.apiUrl && state.config.token) {
      state.data = cached;
      renderActive();
      scrollToToday('auto');
      // La fuente propia recoloca la lista al llegar: volver a hoy cuando ya está.
      if (document.fonts) document.fonts.ready.then(() => setTimeout(() => { if (state.tab === 'agenda') { scrollToToday('auto'); state.viewDate = null; } }, 150));
    }

    setupDesktop();
    setupDayActions();
    setupSwipe();
    applyLayout();
    const relayout = () => {
      applyLayout();
      switchTab(wide.matches ? state.module || 'tasks' : 'agenda');
    };
    wide.addEventListener('change', relayout);
    if (wide.matches) {
      relayout();
      // Se repite cuando la fuente ya está puesta, para que hoy quede justo arriba.
      const toToday = () => { scrollToToday('auto'); state.viewDate = null; syncToday(); };
      toToday();
      if (document.fonts) document.fonts.ready.then(() => setTimeout(toToday, 300));
    }

    // Accesos directos del icono (manifest.json): abren la ventana pedida.
    const accion = new URLSearchParams(location.search).get('accion');
    if (accion) {
      history.replaceState(history.state, '', location.pathname); // que recargar no la repita
      if (accion === 'evento') openAddChooser(todayYmd());
      else if (accion === 'tarea') { switchTab('tasks'); openTaskModal(); }
      else if (accion === 'nota') { switchTab('notes'); openNoteEditModal(); }
      else if (accion === 'tiempo') { switchTab('time'); window.Tiempo.newJob(); }
      armBack();
    }

    registerServiceWorker();

    syncAll(false);
  }

  // ---------------------------------------------------------------
  // Service worker y actualización automática
  // ---------------------------------------------------------------
  // Cuando se publica una versión nueva (VERSION de sw.js), el SW nuevo
  // toma el control y la página se recarga UNA vez para usar los archivos
  // nuevos. No se recarga en la primera instalación (no había SW antes) y,
  // si hay una ventana abierta o un guardado en curso, espera a que acaben
  // para no perder lo que se está escribiendo.
  function isAppBusy() {
    const backdrop = document.getElementById('modalBackdrop');
    const modalOpen = backdrop && !backdrop.classList.contains('hidden');
    // Con la cola persistente un guardado pendiente no se pierde al recargar; solo se espera si hay una peticion en vuelo.
    return modalOpen || Boolean(outbox.inflightOpId);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      const tryReload = () => {
        if (isAppBusy()) { setTimeout(tryReload, 1500); return; }
        location.reload();
      };
      tryReload();
    });

    navigator.serviceWorker.register('./sw.js').then((reg) => {
      // Buscar versión nueva al volver a la app (la PWA instalada casi nunca se cierra del todo).
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch(() => {});
  }

  document.addEventListener('DOMContentLoaded', init);
})();

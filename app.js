(() => {
  'use strict';

  const STORAGE_CONFIG = 'agenda_mm_config_v1';
  const STORAGE_CACHE = 'agenda_mm_cache_v1';
  const STORAGE_CALS = 'agenda_mm_visible_cals_v1';

  const WEEKDAYS = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'];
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
          description: 'Pulsa para editar o pulsa + en cualquier dia vacio.',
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
          description: 'Calendario secundario en letra mas pequena y solo lectura.',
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
  async function apiCall(action, payload = {}) {
    if (!state.config.apiUrl || !state.config.token) {
      throw new Error('Configura la URL y la clave en Ajustes.');
    }
    const res = await fetch(state.config.apiUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        token: state.config.token.trim(),
        action,
        payload,
      }),
    });
    if (!res.ok) {
      throw new Error(`Error HTTP ${res.status}`);
    }
    const json = await res.json();
    if (!json.ok) {
      throw new Error(json.error || 'Error desconocido en Apps Script');
    }
    return json.data;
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
    updateStatus();
    try {
      const data = await apiCall('bootstrap', {
        startDate: state.rangeStart,
        endDate: state.rangeEnd,
      });
      state.data = data;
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
      if (!state.selectedTaskListId && data.taskLists.length) {
        state.selectedTaskListId = data.taskLists[0].id;
      }
      saveJson(STORAGE_CACHE, state.data);
      if (showMsg) toast('Sincronizado');
    } catch (err) {
      toast(err.message, true);
    } finally {
      state.isSyncing = false;
      updateStatus();
      renderActive();
      if (!state._scrolledOnce && state.tab === 'agenda') {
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
      const events = await apiCall('listEvents', {
        startDate: state.rangeStart,
        endDate: state.rangeEnd,
      });
      state.data.events = events;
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
    if (state.isDemo) {
      pill.textContent = 'Modo demo';
      pill.classList.add('is-demo');
    } else if (state.isSyncing) {
      pill.textContent = 'Sincronizando...';
      pill.classList.add('is-syncing');
    } else {
      pill.textContent = 'Multimedia';
    }
  }

  function toast(msg, isError = false) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast' + (isError ? ' is-error' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  // --- Navegacion ---
  function switchTab(tab) {
    state.tab = tab;
    const titles = { agenda: 'Agenda', tasks: 'Tareas', notes: 'Notas' };
    document.getElementById('headerTitle').textContent = titles[tab] || 'Agenda';
    document.getElementById('btnToday').classList.toggle('hidden', tab !== 'agenda');

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === tab);
    });
    document.querySelectorAll('.view-panel').forEach((panel) => {
      panel.classList.remove('is-active');
    });
    const map = { agenda: 'viewAgenda', tasks: 'viewTasks', notes: 'viewNotes' };
    document.getElementById(map[tab]).classList.add('is-active');
    renderActive();
  }

  function renderActive() {
    if (state.tab === 'agenda') renderAgenda();
    else if (state.tab === 'tasks') renderTasks();
    else renderNotes();
  }

  // --- Render AGENDA ---
  function renderAgenda() {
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

    const parts = [];
    for (let d = state.rangeStart; d <= state.rangeEnd; d = addDays(d, 1)) {
      const dateObj = parseYmd(d);
      const weekday = WEEKDAYS[dateObj.getDay()];
      const list = byDay[d] || [];
      const isToday = d === today;
      const isPast = d < today;
      const isEmpty = list.length === 0;

      // Ordena dentro del dia: Multimedia arriba, luego secundarios.
      list.sort((a, b) => {
        if (a.ev.isTarget !== b.ev.isTarget) return a.ev.isTarget ? -1 : 1;
        if (a.ev.allDay !== b.ev.allDay) return a.ev.allDay ? -1 : 1;
        return (a.ev.startTime || '').localeCompare(b.ev.startTime || '');
      });

      const eventsHtml = list.map(({ ev, dayIndex, totalDays }) => {
        const multiChip = totalDays > 1 ? ` <span class="multiday-chip">Dia ${dayIndex}/${totalDays}</span>` : '';
        const timeStr = ev.allDay
          ? 'Todo el dia'
          : (ev.startTime && ev.endTime ? `${ev.startTime} - ${ev.endTime}` : ev.startTime || '');

        if (ev.isTarget) {
          return `
            <button class="event-card" style="--ev-color:${esc(ev.displayColor || ev.calendarColor || '#e53935')}" data-event-id="${esc(ev.id)}">
              <div class="event-top">
                <span class="event-title">${esc(ev.title)}${multiChip}</span>
                <span class="event-time">${esc(timeStr)}</span>
              </div>
              ${ev.location ? `<div class="event-meta"><span>📍 ${esc(ev.location)}</span></div>` : ''}
            </button>`;
        }

        return `
          <button class="event-ref" style="--ev-color:${esc(ev.displayColor || ev.calendarColor || '#666')}" data-event-id="${esc(ev.id)}">
            <span class="event-ref-dot"></span>
            <span class="event-ref-title">${esc(ev.title)}${totalDays > 1 ? ` (${dayIndex}/${totalDays})` : ''}</span>
            <span class="event-ref-time">${esc(ev.allDay ? 'Dia' : ev.startTime)}</span>
            <span class="event-ref-cal">${esc(ev.calendarName)}</span>
          </button>`;
      }).join('');

      parts.push(`
        <div class="day-block ${isToday ? 'is-today' : ''} ${isPast ? 'is-past' : ''} ${isEmpty ? 'is-empty' : ''}" id="day-${d}">
          <div class="day-row-header">
            <div class="day-label-wrap">
              <span class="day-weekday">${weekday}</span>
              <span class="day-date">${formatDayPretty(d)}</span>
              ${isToday ? '<span class="today-badge">Hoy</span>' : ''}
            </div>
            <button class="day-add-btn" data-add-date="${d}" title="Anadir evento el ${d}" aria-label="Anadir evento">+</button>
          </div>
          ${eventsHtml ? `<div class="day-events">${eventsHtml}</div>` : ''}
        </div>
      `);
    }

    container.innerHTML = parts.join('');
    container.querySelectorAll('[data-add-date]').forEach((btn) => {
      btn.addEventListener('click', () => openEventModal({ startDate: btn.dataset.addDate }));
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

  function scrollToToday() {
    const el = document.getElementById(`day-${todayYmd()}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
        <span class="target-badge"><span class="target-dot"></span>Se guarda en <strong>Multimedia</strong></span>
        ${ev.recurringEventId ? '<p class="helper-note">Este evento forma parte de una serie recurrente: al guardar se actualizara solo esta ocurrencia.</p>' : ''}
        <div class="field">
          <label for="evTitle">Titulo</label>
          <input id="evTitle" type="text" placeholder="Ej. Grabacion en Dos Torres" value="${esc(ev.title)}" />
        </div>
        <label class="toggle-row">
          <span>Todo el dia</span>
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
          <label for="evLocation">Ubicacion</label>
          <input id="evLocation" type="text" placeholder="Lugar o direccion" value="${esc(ev.location)}" />
        </div>
        <div class="field">
          <label for="evDescription">Descripcion</label>
          <textarea id="evDescription" placeholder="Detalles del trabajo, contacto, notas...">${esc(ev.description)}</textarea>
        </div>
        <div class="field">
          <label>Color</label>
          <div class="color-dots" id="evColorDots">
            <button type="button" class="color-dot-btn ${!ev.colorId ? 'is-selected' : ''}" style="--dot-color:#2c2c2e" data-color-id="" title="Por defecto">•</button>
            ${colors.map((c) => `
              <button type="button" class="color-dot-btn ${ev.colorId === c.id ? 'is-selected' : ''}" style="--dot-color:${esc(c.hex)}" data-color-id="${esc(c.id)}" title="${esc(c.name)}"></button>
            `).join('')}
          </div>
        </div>
        <details class="details-box">
          <summary>Mas opciones</summary>
          <div class="details-content">
            <div class="field">
              <label for="evReminder">Recordatorio</label>
              <select id="evReminder">
                <option value="default" ${remVal === 'default' ? 'selected' : ''}>Predeterminado del calendario</option>
                <option value="none" ${remVal === 'none' ? 'selected' : ''}>Sin recordatorio</option>
                <option value="10" ${remVal === '10' ? 'selected' : ''}>10 minutos antes</option>
                <option value="30" ${remVal === '30' ? 'selected' : ''}>30 minutos antes</option>
                <option value="60" ${remVal === '60' ? 'selected' : ''}>1 hora antes</option>
                <option value="1440" ${remVal === '1440' ? 'selected' : ''}>1 dia antes</option>
              </select>
            </div>
            ${!isEdit ? `
              <div class="field">
                <label for="evRecurrence">Repeticion</label>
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
    document.querySelectorAll('#evColorDots [data-color-id]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedColorId = b.dataset.colorId;
        document.querySelectorAll('#evColorDots .color-dot-btn').forEach((x) => x.classList.remove('is-selected'));
        b.classList.add('is-selected');
      });
    });

    document.getElementById('btnSaveEv').addEventListener('click', async () => {
      const title = document.getElementById('evTitle').value.trim();
      if (!title) { toast('Escribe un titulo.', true); return; }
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

      try {
        await apiCall(isEdit ? 'updateEvent' : 'createEvent', payload);
        closeModal();
        toast(isEdit ? 'Evento actualizado' : 'Evento creado');
        await refreshEventsOnly();
      } catch (err) {
        toast(err.message, true);
      }
    });

    if (isEdit) {
      document.getElementById('btnDeleteEv').addEventListener('click', async () => {
        if (!confirm('Eliminar este evento de Multimedia?')) return;
        if (state.isDemo) {
          state.data.events = state.data.events.filter((x) => x.id !== ev.id);
          closeModal();
          renderAgenda();
          toast('Eliminado (modo demo)');
          return;
        }
        try {
          await apiCall('deleteEvent', { id: ev.id });
          closeModal();
          toast('Evento eliminado');
          await refreshEventsOnly();
        } catch (err) {
          toast(err.message, true);
        }
      });
    }
  }

  function openReadOnlyEventModal(ev) {
    const timeStr = ev.allDay ? 'Todo el dia' : `${ev.startTime} - ${ev.endTime}`;
    openModal(`
      <div class="sheet-header">
        <h2 class="sheet-title">${esc(ev.calendarName)}</h2>
        <button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button>
      </div>
      <div class="sheet-body">
        <div style="border-left:3px solid ${esc(ev.displayColor || ev.calendarColor)};padding-left:12px">
          <div style="font-size:17px;font-weight:600">${esc(ev.title)}</div>
          <div style="color:var(--text-muted);font-size:13px;margin-top:4px">${esc(ev.startDate)}${ev.endDate > ev.startDate ? ' -> ' + esc(ev.endDate) : ''} · ${esc(timeStr)}</div>
        </div>
        ${ev.location ? `<div class="field"><label>Ubicacion</label><div>${esc(ev.location)}</div></div>` : ''}
        ${ev.description ? `<div class="field"><label>Descripcion</label><div style="white-space:pre-wrap;color:var(--text-muted);font-size:13.5px">${esc(ev.description)}</div></div>` : ''}
        <p class="helper-note">Solo lectura (calendario de referencia para comprobar disponibilidad).</p>
      </div>
      <div class="sheet-footer">
        <div>${ev.htmlLink ? `<a class="btn-secondary" style="text-decoration:none" href="${esc(ev.htmlLink)}" target="_blank" rel="noopener noreferrer">Abrir en Google Calendar</a>` : ''}</div>
        <button class="btn-primary" data-close-modal>Cerrar</button>
      </div>
    `);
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

    if (!state.selectedTaskListId || !lists.some((l) => l.id === state.selectedTaskListId)) {
      state.selectedTaskListId = lists[0].id;
    }

    chips.innerHTML = lists.map((l) => `
      <button class="chip ${l.id === state.selectedTaskListId ? 'is-active' : ''}" data-list-id="${esc(l.id)}">${esc(l.title)}</button>
    `).join('');

    chips.querySelectorAll('[data-list-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedTaskListId = btn.dataset.listId;
        renderTasks();
      });
    });

    const today = todayYmd();
    const tasks = state.data.tasksByList[state.selectedTaskListId] || [];
    const pending = tasks.filter((t) => !t.completed);
    const completed = tasks.filter((t) => t.completed);

    const overdue = pending.filter((t) => t.due && t.due < today).sort((a, b) => a.due.localeCompare(b.due));
    const upcoming = pending.filter((t) => !t.due || t.due >= today).sort((a, b) => {
      if (a.due && b.due) return a.due.localeCompare(b.due);
      if (a.due) return -1;
      if (b.due) return 1;
      return (a.position || '').localeCompare(b.position || '');
    });

    const renderRow = (t) => `
      <div class="task-item ${t.completed ? 'is-completed' : ''}">
        <button class="task-check ${t.completed ? 'is-checked' : ''}" data-toggle-task="${esc(t.id)}" aria-label="Completar">
          ${t.completed ? '✓' : ''}
        </button>
        <button class="task-body" data-edit-task="${esc(t.id)}">
          <div class="task-title">${esc(t.title)}</div>
          <div class="task-meta">
            ${t.due ? `<span class="${!t.completed && t.due < today ? 'task-due-overdue' : ''}">${t.due === today ? 'Hoy' : esc(formatDayPretty(t.due))}</span>` : ''}
            ${t.notes ? `<span>${esc(t.notes.slice(0, 60))}</span>` : ''}
          </div>
        </button>
      </div>
    `;

    let html = '';
    if (!pending.length && !completed.length) {
      html = '<div class="empty-state">Esta lista esta vacia. Pulsa + para anadir una tarea.</div>';
    } else {
      if (overdue.length) {
        html += `<div class="task-section-title is-overdue">Atrasadas (${overdue.length})</div>`;
        html += `<div class="task-list">${overdue.map(renderRow).join('')}</div>`;
      }
      if (upcoming.length) {
        html += `<div class="task-section-title">Pendientes (${upcoming.length})</div>`;
        html += `<div class="task-list">${upcoming.map(renderRow).join('')}</div>`;
      }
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

  async function toggleTask(taskId) {
    const listId = state.selectedTaskListId;
    const arr = state.data.tasksByList[listId] || [];
    const target = arr.find((t) => t.id === taskId);
    if (!target) return;
    const nextVal = !target.completed;
    target.completed = nextVal;
    renderTasks();

    if (state.isDemo) return;
    try {
      await apiCall('toggleTask', { id: taskId, taskListId: listId, completed: nextVal });
      saveJson(STORAGE_CACHE, state.data);
    } catch (err) {
      target.completed = !nextVal;
      renderTasks();
      toast(err.message, true);
    }
  }

  function openTaskModal(existing = null) {
    const isEdit = Boolean(existing && existing.id);
    const listId = (existing && existing.taskListId) || state.selectedTaskListId;
    const task = existing || { title: '', notes: '', due: '' };

    openModal(`
      <div class="sheet-header">
        <h2 class="sheet-title">${isEdit ? 'Editar tarea' : 'Nueva tarea'}</h2>
        <button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button>
      </div>
      <div class="sheet-body">
        <div class="field">
          <label for="tkTitle">Titulo</label>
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

    document.getElementById('btnSaveTask').addEventListener('click', async () => {
      const title = document.getElementById('tkTitle').value.trim();
      if (!title) { toast('Escribe un titulo.', true); return; }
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
        renderTasks();
        toast('Guardado (modo demo)');
        return;
      }
      try {
        const saved = await apiCall(isEdit ? 'updateTask' : 'createTask', payload);
        const list = state.data.tasksByList[listId] || [];
        state.data.tasksByList[listId] = isEdit ? list.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...list];
        saveJson(STORAGE_CACHE, state.data);
        closeModal();
        renderTasks();
        toast(isEdit ? 'Tarea actualizada' : 'Tarea creada');
      } catch (err) {
        toast(err.message, true);
      }
    });

    if (isEdit) {
      document.getElementById('btnDeleteTask').addEventListener('click', async () => {
        if (!confirm('Eliminar esta tarea?')) return;
        if (state.isDemo) {
          state.data.tasksByList[listId] = (state.data.tasksByList[listId] || []).filter((x) => x.id !== task.id);
          closeModal();
          renderTasks();
          return;
        }
        try {
          await apiCall('deleteTask', { id: task.id, taskListId: listId });
          state.data.tasksByList[listId] = (state.data.tasksByList[listId] || []).filter((x) => x.id !== task.id);
          saveJson(STORAGE_CACHE, state.data);
          closeModal();
          renderTasks();
          toast('Tarea eliminada');
        } catch (err) {
          toast(err.message, true);
        }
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

    const notes = (state.data.notes || []).filter((n) => {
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
              <span class="note-card-title">${esc(n.titulo || 'Sin titulo')}</span>
              ${n.fijada ? '<span class="pin-mark">Fijada</span>' : ''}
            </div>
            ${n.subtitulo ? `<div class="note-card-sub">${esc(n.subtitulo)}</div>` : ''}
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
        <button class="btn-primary" id="btnEditNote">Editar</button>
      </div>
    `);

    document.getElementById('btnEditNote').addEventListener('click', () => openNoteEditModal(note));
    bindCheckboxes(note);
  }

  function bindCheckboxes(note) {
    document.querySelectorAll('#mdViewBody [data-md-line]').forEach((row) => {
      row.addEventListener('click', async () => {
        const lineIndex = Number(row.dataset.mdLine);
        const nextChecked = row.dataset.mdChecked !== '1';
        const lines = note.cuerpo_md.split(/\r?\n/);
        lines[lineIndex] = lines[lineIndex].replace(/^(\s*[-*]\s*)\[[ xX]\]/, `$1[${nextChecked ? 'x' : ' '}]`);
        note.cuerpo_md = lines.join('\n');
        document.getElementById('mdViewBody').innerHTML = renderMarkdown(note.cuerpo_md);
        bindCheckboxes(note);
        renderNotes();

        if (state.isDemo) return;
        try {
          const updated = await apiCall('toggleNoteCheckbox', { id: note.id, lineIndex, checked: nextChecked });
          state.data.notes = state.data.notes.map((n) => (n.id === updated.id ? updated : n));
          saveJson(STORAGE_CACHE, state.data);
        } catch (err) {
          toast(err.message, true);
        }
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
          <label>Icono (emoji)</label>
          <div style="display:flex;gap:8px;align-items:center">
            <input id="ntEmoji" type="text" value="${esc(note.icono || '📝')}" style="width:58px;text-align:center;font-size:20px" />
            <div class="emoji-row">
              ${EMOJI_PRESETS.map((em) => `<button type="button" class="emoji-btn ${note.icono === em ? 'is-selected' : ''}" data-emoji="${em}">${em}</button>`).join('')}
            </div>
          </div>
        </div>
        <div class="field">
          <label for="ntTitle">Titulo</label>
          <input id="ntTitle" type="text" placeholder="Titulo de la nota" value="${esc(note.titulo)}" />
        </div>
        <div class="field">
          <label for="ntSub">Subtitulo</label>
          <input id="ntSub" type="text" placeholder="Resumen breve opcional" value="${esc(note.subtitulo)}" />
        </div>
        <div class="field">
          <label for="ntBody">Cuerpo (Markdown y casillas - [ ])</label>
          <div class="md-toolbar">
            <button type="button" class="md-tool-btn" data-md-ins="- [ ] ">☐ Casilla</button>
            <button type="button" class="md-tool-btn" data-md-wrap="**">N</button>
            <button type="button" class="md-tool-btn" data-md-wrap="*">C</button>
            <button type="button" class="md-tool-btn" data-md-ins="## ">H2</button>
            <button type="button" class="md-tool-btn" data-md-ins="- ">• Lista</button>
            <button type="button" class="md-tool-btn" data-md-ins="[texto](https://)">Enlace</button>
          </div>
          <textarea id="ntBody" rows="7" placeholder="Escribe texto o usa - [ ] para casillas...">${esc(note.cuerpo_md)}</textarea>
        </div>
        <div class="field">
          <label for="ntTags">Etiquetas (separadas por coma)</label>
          <input id="ntTags" type="text" placeholder="trabajo, video, ideas" value="${esc((note.etiquetas || []).join(', '))}" />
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
    document.querySelectorAll('[data-md-ins]').forEach((b) => {
      b.addEventListener('click', () => {
        const s = bodyEl.selectionStart || 0;
        const e = bodyEl.selectionEnd || 0;
        const ins = b.dataset.mdIns;
        const prefix = s > 0 && bodyEl.value[s - 1] !== '\n' && ins.startsWith('-') ? '\n' : '';
        bodyEl.setRangeText(prefix + ins, s, e, 'end');
        bodyEl.focus();
      });
    });
    document.querySelectorAll('[data-md-wrap]').forEach((b) => {
      b.addEventListener('click', () => {
        const s = bodyEl.selectionStart || 0;
        const e = bodyEl.selectionEnd || 0;
        const w = b.dataset.mdWrap;
        const sel = bodyEl.value.slice(s, e) || 'texto';
        bodyEl.setRangeText(`${w}${sel}${w}`, s, e, 'end');
        bodyEl.focus();
      });
    });

    document.getElementById('btnSaveNote').addEventListener('click', async () => {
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
      try {
        const saved = await apiCall(isEdit ? 'updateNote' : 'createNote', payload);
        state.data.notes = isEdit ? state.data.notes.map((n) => (n.id === saved.id ? saved : n)) : [saved, ...state.data.notes];
        state.data.notes.sort((a, b) => (a.archivada !== b.archivada ? (a.archivada ? 1 : -1) : (a.fijada !== b.fijada ? (a.fijada ? -1 : 1) : b.actualizada_en.localeCompare(a.actualizada_en))));
        saveJson(STORAGE_CACHE, state.data);
        closeModal();
        renderNotes();
        toast(isEdit ? 'Nota actualizada' : 'Nota creada');
      } catch (err) {
        toast(err.message, true);
      }
    });

    if (isEdit) {
      document.getElementById('btnDeleteNote').addEventListener('click', async () => {
        if (!confirm('Eliminar esta nota de Google Sheets?')) return;
        if (state.isDemo) {
          state.data.notes = state.data.notes.filter((n) => n.id !== note.id);
          closeModal();
          renderNotes();
          return;
        }
        try {
          await apiCall('deleteNote', { id: note.id });
          state.data.notes = state.data.notes.filter((n) => n.id !== note.id);
          saveJson(STORAGE_CACHE, state.data);
          closeModal();
          renderNotes();
          toast('Nota eliminada');
        } catch (err) {
          toast(err.message, true);
        }
      });
    }
  }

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
        <h2 class="sheet-title">Ajustes y conexion Google</h2>
        <button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button>
      </div>
      <div class="sheet-body">
        <div class="field">
          <label for="cfgUrl">URL de la Web App de Apps Script</label>
          <input id="cfgUrl" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(state.config.apiUrl || '')}" />
        </div>
        <div class="field">
          <label for="cfgToken">Clave / PIN (APP_TOKEN)</label>
          <input id="cfgToken" type="password" placeholder="Tu clave secreta" value="${esc(state.config.token || '')}" />
        </div>
        <p class="helper-note">Estas credenciales se guardan solo en este navegador (localStorage) y nunca van en GitHub.</p>
        ${otherCals.length ? `
          <div class="field">
            <label>Calendarios de referencia (solo lectura, letra pequena)</label>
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
        <button class="btn-secondary" id="btnClearCache">Limpiar cache</button>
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
  function openModal(html) {
    const backdrop = document.getElementById('modalBackdrop');
    const sheet = document.getElementById('modalSheet');
    sheet.innerHTML = html;
    backdrop.classList.remove('hidden');
    sheet.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
    document.getElementById('modalSheet').innerHTML = '';
  }

  // --- Arranque ---
  function init() {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.getElementById('btnToday').addEventListener('click', scrollToToday);
    document.getElementById('btnRefresh').addEventListener('click', () => syncAll(true));
    document.getElementById('btnSettings').addEventListener('click', openSettingsModal);

    document.getElementById('fabAdd').addEventListener('click', () => {
      if (state.tab === 'agenda') openEventModal({ startDate: todayYmd() });
      else if (state.tab === 'tasks') openTaskModal();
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

    document.getElementById('notesSearch').addEventListener('input', (e) => {
      state.notesQuery = e.target.value;
      renderNotes();
    });
    document.getElementById('btnToggleArchived').addEventListener('click', () => {
      state.showArchivedNotes = !state.showArchivedNotes;
      renderNotes();
    });

    document.getElementById('modalBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    });

    // Carga instantanea desde cache local (si existe) y sincroniza detras.
    const cached = loadJson(STORAGE_CACHE, null);
    if (cached && state.config.apiUrl && state.config.token) {
      state.data = cached;
      if (cached.taskLists && cached.taskLists.length) {
        state.selectedTaskListId = cached.taskLists[0].id;
      }
      renderActive();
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
    return modalOpen || (state.savingCount || 0) > 0;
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

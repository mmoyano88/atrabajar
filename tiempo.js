/* Control de tiempo: trabajos, tramos cronometrados y pendientes de cerrar. */
(function () {
  'use strict';
  const FASES = { 'Grabación': '#ac403b', 'Edición': '#2f5d8a', 'Revisiones': '#7a5aa6', 'Desplazamiento': '#8a6d1f', 'Otros': '#6b6d74' };
  const KEY = 'atrabajar-tiempo', OPS = 'atrabajar-tiempo-ops', PAUSA = 'atrabajar-pausa';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };

  let A, D = read(KEY, { trabajos: [], tramos: [], cerrados: [], desde: '' }), Q = read(OPS, []);
  let view = '', events = [], busy = false, loadedAt = 0, problem = '';

  const $ = (id) => document.getElementById(id);
  const esc = (v) => A.esc(v);
  const persist = () => { write(KEY, D); write(OPS, Q); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const now = () => new Date().toISOString();
  const job = (id) => D.trabajos.find((j) => j.id === id);
  const running = () => D.tramos.find((t) => !t.fin);
  const links = (j) => { try { return JSON.parse(j.vinculos || '[]'); } catch (e) { return []; } };
  const tramosOf = (id) => D.tramos.filter((t) => t.trabajoId === id).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const ms = (t) => Math.max(0, (t.fin ? Date.parse(t.fin) : Date.now()) - Date.parse(t.inicio));
  const total = (list) => list.reduce((s, t) => s + ms(t), 0);
  const dur = (v) => { const m = Math.round(v / 60000); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
  const clock = (v) => { const s = Math.floor(v / 1000); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n, i) => (i ? String(n).padStart(2, '0') : n)).join(':'); };
  const hm = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const local = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

  // --- Guardado: primero en el movil, despues en el Sheets ---
  function apply(data, op) {
    const list = data[op.t];
    const id = op.del || op.row.id;
    const i = list.findIndex((x) => x.id === id);
    if (op.del) { if (i >= 0) list.splice(i, 1); } else if (i >= 0) list[i] = op.row; else list.push(op.row);
  }
  function commit(op) { apply(D, op); Q.push(op); persist(); flush(); }
  const save = (t, row) => commit({ t, row: Object.assign({}, row) });
  const remove = (t, id) => commit({ t, del: id });

  async function flush() {
    if (busy || !Q.length) return;
    if (A.state.isDemo) { Q = []; persist(); return; }
    busy = true;
    try {
      while (Q.length) {
        const batch = Q.slice(0, 50);
        await A.apiCall('timeSave', { ops: batch });
        Q.splice(0, batch.length);
        persist();
      }
      problem = '';
    } catch (e) { problem = e.message; }
    busy = false;
  }

  async function load() {
    loadedAt = Date.now();
    const today = A.todayYmd();
    if (A.state.isDemo) { D.desde = D.desde || A.addDays(today, -7); return; }
    try {
      await flush();
      const data = await A.apiCall('timeData');
      Q.forEach((op) => apply(data, op));
      D = data;
      persist();
      events = await A.apiCall('listEvents', { startDate: D.desde, endDate: today });
      problem = '';
    } catch (e) { problem = e.message; }
    refresh();
  }

  function refresh() {
    bar();
    if (A.state.tab === 'time') render();
  }

  // --- Cronometro ---
  function stop(keepPause) {
    const t = running();
    if (t) save('tramos', Object.assign({}, t, { fin: now() }));
    write(PAUSA, keepPause && t ? { trabajoId: t.trabajoId, fase: t.fase } : null);
  }
  function start(trabajoId, fase) {
    stop();
    save('tramos', { id: uid(), trabajoId, fase, inicio: now(), fin: '' });
    refresh();
  }

  // --- Pendientes: eventos y tareas pasados sin cerrar ---
  function pending() {
    const today = A.todayYmd(), time = new Date().toTimeString().slice(0, 5);
    const closed = new Set(D.cerrados.map((c) => c.id));
    const seen = new Map();
    events.concat(A.state.data.events || []).forEach((e) => {
      const end = e.endDate || e.startDate;
      const past = end < today || (end === today && !e.allDay && e.endTime <= time);
      if (e.isTarget && past && end >= (D.desde || today) && !closed.has(e.id)) {
        seen.set(e.id, { tipo: 'event', id: e.id, titulo: e.title, date: end, sub: e.allDay ? 'Todo el día' : `${e.startTime} - ${e.endTime}` });
      }
    });
    (A.state.data.taskLists || []).forEach((l) => (A.state.data.tasksByList[l.id] || []).forEach((t) => {
      if (!t.completed && t.due && t.due < today && !closed.has(t.id)) {
        seen.set(t.id, { tipo: 'task', id: t.id, titulo: t.title, date: t.due, sub: `Tarea · ${l.title}` });
      }
    }));
    return [...seen.values()].sort((a, b) => b.date.localeCompare(a.date));
  }

  function close(item, estado) {
    if (estado === 'completado' && item.tipo === 'task') { A.toggleTask(item.id); refresh(); return; }
    save('cerrados', { id: item.id, estado, fecha: A.todayYmd(), titulo: item.titulo });
    refresh();
    A.showUndo(estado === 'completado' ? 'Evento completado' : 'Descartado', () => { remove('cerrados', item.id); refresh(); });
  }

  // --- Pintado ---
  const phaseBar = (list) => `<div class="phase-bar">${Object.keys(FASES).map((f) => {
    const v = total(list.filter((t) => t.fase === f));
    return v ? `<i style="flex:${v};background:${FASES[f]}"></i>` : '';
  }).join('')}</div>`;
  const chips = (names, on, attr) => names.map((n) => `<button type="button" class="chip ${n === on ? 'is-active' : ''}" data-${attr}="${n}">${n}</button>`).join('');

  function runCard() {
    const t = running();
    const p = t || read(PAUSA, null);
    const j = p && job(p.trabajoId);
    if (!j) return '';
    const long = t && ms(t) > 8 * 3600000;
    return `<div class="run-card">
      <small>${t ? 'En marcha' : 'En pausa'} · ${p.fase}${long ? ' · ¿Se te ha olvidado pararlo?' : ''}</small>
      <div class="run-head"><button data-open="${j.id}">${esc(j.titulo)}</button><b data-run>${clock(total(tramosOf(j.id)))}</b></div>
      <div class="run-actions"><button class="btn-primary" data-act="${t ? 'pause' : 'resume'}">${t ? 'Pausar' : 'Reanudar'}</button>
      ${t ? '<button class="btn-secondary" data-act="phase">Cambiar fase</button>' : ''}<button class="btn-secondary" data-act="stop">Parar</button></div>
    </div>`;
  }

  function jobRow(j) {
    const list = tramosOf(j.id);
    return `<button class="job-row" data-open="${j.id}"><span><strong>${esc(j.titulo)}</strong><b>${dur(total(list))}</b></span>
      <small>${links(j).length} vinculado${links(j).length === 1 ? '' : 's'}${j.terminado ? ` · terminado el ${A.formatDayPretty(j.terminado)}` : ''}</small>${phaseBar(list)}</button>`;
  }

  function pendingRow(x, i) {
    const d = new Date(x.date + 'T12:00:00');
    const inJob = D.trabajos.find((j) => links(j).some((l) => l.id === x.id));
    return `<div class="day-block"><div class="day-gutter"><span class="day-weekday">${A.WEEKDAYS[d.getDay()].toLowerCase()}</span><span class="day-date">${d.getDate()}</span></div>
      <div class="day-body"><strong>${esc(x.titulo)}</strong><br><small>${esc(x.sub)}${inJob ? ` · en ${esc(inJob.titulo)}` : ''}</small>
      <div class="run-actions"><button class="btn-primary" data-start="${i}">Cronometrar</button><button class="btn-secondary" data-done="${i}">Completar</button><button class="btn-secondary" data-skip="${i}">Descartar</button></div></div></div>`;
  }

  function render() {
    const box = $('viewTime');
    const list = pending();
    if (!view) view = running() || !list.length ? 'En curso' : 'Por cerrar';
    const jobs = D.trabajos.filter((j) => (j.estado === 'terminado') === (view === 'Terminados'));
    const month = A.todayYmd().slice(0, 7);
    const monthTotal = total(D.tramos.filter((t) => local(t.inicio).startsWith(month)));
    let body;
    if (view === 'Por cerrar') body = list.map(pendingRow).join('') || '<div class="empty-state">Nada pendiente de cerrar.</div>';
    else body = jobs.map(jobRow).join('') || `<div class="empty-state">${view === 'En curso' ? 'Pulsa + para crear un trabajo.' : 'Aún no hay trabajos terminados.'}</div>`;
    box.innerHTML = `${runCard()}<div class="chip-row">${chips(['Por cerrar', 'En curso', 'Terminados'], view, 'view')}</div>
      ${problem ? `<p class="time-problem">Sin sincronizar: ${esc(problem)}</p>` : ''}
      ${view === 'Terminados' ? `<p class="time-problem">Este mes: ${dur(monthTotal)}</p>` : ''}${body}`;
    box.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; render(); }));
    box.querySelectorAll('[data-start]').forEach((b) => b.addEventListener('click', () => openStart(list[b.dataset.start])));
    box.querySelectorAll('[data-done]').forEach((b) => b.addEventListener('click', () => close(list[b.dataset.done], 'completado')));
    box.querySelectorAll('[data-skip]').forEach((b) => b.addEventListener('click', () => close(list[b.dataset.skip], 'descartado')));
    bind(box);
  }

  function bind(root) {
    root.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => openJob(b.dataset.open)));
    root.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      const act = b.dataset.act;
      const t = running(), p = read(PAUSA, null);
      if (act === 'pause') stop(true);
      else if (act === 'stop') stop(false);
      else if (act === 'resume' && p) start(p.trabajoId, p.fase);
      else if (act === 'phase' && t) openStart(null, t.trabajoId);
      refresh();
    }));
  }

  // Barra visible en el resto de la app mientras corre el cronometro.
  function bar() {
    const el = $('runBar');
    const t = running();
    const j = t && job(t.trabajoId);
    el.classList.toggle('hidden', !j || A.state.tab === 'time');
    if (j) el.innerHTML = `<span>● ${esc(j.titulo)} · ${t.fase}</span><b data-run>${clock(total(tramosOf(j.id)))}</b>`;
  }

  const head = (title) => `<div class="sheet-header"><h2 class="sheet-title">${title}</h2><button class="icon-btn" data-close-modal aria-label="Cerrar">✕</button></div>`;

  // --- Ventanas ---
  function openStart(item, jobId) {
    const open = D.trabajos.filter((j) => j.estado !== 'terminado');
    const linked = item && open.find((j) => links(j).some((l) => l.id === item.id));
    const chosen = jobId || (linked && linked.id) || '';
    let fase = (running() && running().fase) || (item && item.tipo === 'task' ? 'Edición' : 'Grabación');
    A.openModal(`${head(item ? 'Añadir a un trabajo' : 'Cronómetro')}
      <div class="sheet-body">
        <div class="field"><label for="tmJob">Trabajo</label><select id="tmJob"><option value="">Nuevo trabajo</option>${open.map((j) => `<option value="${j.id}" ${j.id === chosen ? 'selected' : ''}>${esc(j.titulo)}</option>`).join('')}</select></div>
        <div class="field" id="tmNameField"><label for="tmName">Nombre</label><input id="tmName" type="text" value="${esc(item ? item.titulo : '')}" /></div>
        <div class="run-actions">${chips(Object.keys(FASES), fase, 'fase')}</div>
      </div>
      <div class="sheet-footer"><button class="btn-secondary" id="tmAdd">Solo guardar</button><button class="btn-primary" id="tmGo">Empezar</button></div>`);
    const sel = $('tmJob');
    const toggle = () => $('tmNameField').classList.toggle('hidden', Boolean(sel.value));
    sel.addEventListener('change', toggle);
    toggle();
    document.querySelectorAll('[data-fase]').forEach((b) => b.addEventListener('click', () => {
      fase = b.dataset.fase;
      document.querySelectorAll('[data-fase]').forEach((x) => x.classList.toggle('is-active', x === b));
    }));
    const ensure = () => {
      let j = job(sel.value);
      const name = $('tmName').value.trim();
      if (!j && !name) { A.toast('Ponle nombre al trabajo.', true); return null; }
      if (!j) j = { id: uid(), titulo: name, estado: 'abierto', creado: A.todayYmd(), terminado: '', vinculos: '[]' };
      const l = links(j);
      if (item && !l.some((x) => x.id === item.id)) l.push({ tipo: item.tipo, id: item.id, titulo: item.titulo });
      j = Object.assign({}, j, { vinculos: JSON.stringify(l) });
      save('trabajos', j);
      return j;
    };
    $('tmAdd').addEventListener('click', () => { if (ensure()) { A.closeModal(); refresh(); A.toast('Guardado'); } });
    $('tmGo').addEventListener('click', () => { const j = ensure(); if (j) { view = 'En curso'; A.closeModal(); start(j.id, fase); } });
  }

  function openJob(id) {
    const j = job(id);
    if (!j) return;
    const list = tramosOf(id), done = j.estado === 'terminado';
    A.openModal(`${head('Trabajo')}
      <div class="sheet-body">
        <div class="field"><label for="tmTitle">Nombre</label><input id="tmTitle" type="text" value="${esc(j.titulo)}" /></div>
        <p class="time-total">${dur(total(list))}</p>${phaseBar(list)}
        ${Object.keys(FASES).map((f) => { const v = total(list.filter((t) => t.fase === f)); return v ? `<p class="legend"><i style="background:${FASES[f]}"></i><span>${f}</span><b>${dur(v)}</b></p>` : ''; }).join('')}
        <div class="run-head"><strong>Tramos</strong><button class="chip" id="tmNewTramo">+ Añadir</button></div>
        ${list.map((t) => `<button class="tramo" data-tramo="${t.id}"><i style="background:${FASES[t.fase]}"></i><span>${A.formatDayPretty(local(t.inicio).slice(0, 10))} · ${hm(t.inicio)} - ${t.fin ? hm(t.fin) : 'en marcha'}<small>${t.fase}</small></span><b>${dur(ms(t))}</b></button>`).join('') || '<p><small>Sin tramos.</small></p>'}
        <strong>Vinculado</strong>
        ${links(j).map((l) => `<p class="legend"><span>${l.tipo === 'task' ? '○' : '▌'} ${esc(l.titulo)}</span><button data-unlink="${l.id}" aria-label="Desvincular">✕</button></p>`).join('') || '<p><small>Nada vinculado. Añádelo desde un evento o una tarea.</small></p>'}
      </div>
      <div class="sheet-footer"><button class="btn-danger" id="tmDelete">Eliminar</button>
        ${done ? '' : '<button class="btn-secondary" id="tmStart">Cronometrar</button>'}<button class="btn-primary" id="tmToggle">${done ? 'Reabrir' : 'Completar'}</button></div>`);
    $('tmTitle').addEventListener('change', (e) => { const v = e.target.value.trim(); if (v) { save('trabajos', Object.assign({}, job(id), { titulo: v })); refresh(); } });
    $('tmNewTramo').addEventListener('click', () => openTramo(id));
    document.querySelectorAll('[data-tramo]').forEach((b) => b.addEventListener('click', () => openTramo(id, D.tramos.find((t) => t.id === b.dataset.tramo))));
    document.querySelectorAll('[data-unlink]').forEach((b) => b.addEventListener('click', () => {
      save('trabajos', Object.assign({}, job(id), { vinculos: JSON.stringify(links(job(id)).filter((l) => l.id !== b.dataset.unlink)) }));
      openJob(id);
    }));
    if ($('tmStart')) $('tmStart').addEventListener('click', () => openStart(null, id));
    $('tmDelete').addEventListener('click', () => {
      if (!confirm('¿Eliminar este trabajo y todos sus tramos?')) return;
      tramosOf(id).forEach((t) => remove('tramos', t.id));
      remove('trabajos', id);
      A.closeModal(); refresh();
    });
    $('tmToggle').addEventListener('click', () => {
      if (!done && !confirm('¿Completar el trabajo? Sus tareas y eventos vinculados quedarán completados.')) return;
      if (!done) {
        if (running() && running().trabajoId === id) stop();
        if ((read(PAUSA, null) || {}).trabajoId === id) write(PAUSA, null);
        links(j).forEach((l) => {
          if (l.tipo === 'event') save('cerrados', { id: l.id, estado: 'completado', fecha: A.todayYmd(), titulo: l.titulo });
          else {
            const task = Object.values(A.state.data.tasksByList).flat().find((t) => t.id === l.id);
            if (task && !task.completed) A.toggleTask(l.id);
          }
        });
      }
      save('trabajos', Object.assign({}, job(id), { estado: done ? 'abierto' : 'terminado', terminado: done ? '' : A.todayYmd() }));
      view = done ? 'En curso' : 'Terminados';
      A.closeModal(); refresh();
    });
  }

  function openTramo(jobId, tramo) {
    const t = tramo || { id: uid(), trabajoId: jobId, fase: 'Grabación', inicio: new Date(Date.now() - 3600000).toISOString(), fin: now() };
    A.openModal(`${head(tramo ? 'Editar tramo' : 'Nuevo tramo')}
      <div class="sheet-body">
        <div class="field"><label for="trFase">Fase</label><select id="trFase">${Object.keys(FASES).map((f) => `<option ${f === t.fase ? 'selected' : ''}>${f}</option>`).join('')}</select></div>
        <div class="field"><label for="trIni">Inicio</label><input id="trIni" type="datetime-local" value="${local(t.inicio)}" /></div>
        <div class="field"><label for="trFin">Fin</label><input id="trFin" type="datetime-local" value="${local(t.fin)}" /></div>
      </div>
      <div class="sheet-footer">${tramo ? '<button class="btn-danger" id="trDel">Eliminar</button>' : ''}<button class="btn-primary" id="trSave">Guardar</button></div>`);
    $('trSave').addEventListener('click', () => {
      const a = $('trIni').value, b = $('trFin').value;
      const stillRunning = tramo && !tramo.fin && !b;
      if (!a || (!b && !stillRunning) || (b && new Date(b) <= new Date(a))) { A.toast('Revisa el inicio y el fin.', true); return; }
      save('tramos', Object.assign({}, t, {
        fase: $('trFase').value,
        inicio: a === local(t.inicio) ? t.inicio : new Date(a).toISOString(),
        fin: !b ? '' : (b === local(t.fin) ? t.fin : new Date(b).toISOString()),
      }));
      refresh(); openJob(jobId);
    });
    if ($('trDel')) $('trDel').addEventListener('click', () => { if (confirm('¿Eliminar este tramo?')) { remove('tramos', t.id); refresh(); openJob(jobId); } });
  }

  window.Tiempo = {
    init(app) {
      A = app;
      $('runBar').addEventListener('click', () => A.switchTab('time'));
      setInterval(() => {
        const t = running();
        if (t) document.querySelectorAll('[data-run]').forEach((el) => { el.textContent = clock(total(tramosOf(t.trabajoId))); });
      }, 1000);
      window.addEventListener('online', flush);
      document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - loadedAt > 30000) load(); });
      setTimeout(load, 1500);
    },
    show() {
      bar();
      if (A.state.tab !== 'time') return;
      view = '';
      if (Date.now() - loadedAt > 30000) load();
    },
    render,
    newJob: () => openStart(null),
    // boton "Anadir a un trabajo" en las fichas de evento y tarea
    attach(item) {
      const body = document.querySelector('#modalSheet .sheet-body');
      if (!body) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-secondary attach-job';
      b.textContent = '⏱ Añadir a un trabajo';
      b.addEventListener('click', () => openStart(item));
      body.appendChild(b);
    },
  };
})();

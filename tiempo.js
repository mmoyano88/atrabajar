/* Control de tiempo: proyectos (eventos y tareas) y tramos cronometrados. */
(function () {
  'use strict';
  const FASES = { 'Grabación': '#ac403b', 'Edición': '#2f5d8a', 'Revisiones': '#7a5aa6', 'Desplazamiento': '#8a6d1f', 'Otros': '#6b6d74' };
  const KEY = 'atrabajar-tiempo', OPS = 'atrabajar-tiempo-ops', PAUSA = 'atrabajar-pausa';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };

  let A, D = read(KEY, { trabajos: [], tramos: [], cerrados: [], desde: '' }), Q = read(OPS, []);
  let view = '', events = [], busy = false, loadedAt = 0, problem = '', selecting = false;
  const picked = new Set();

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
      events = await A.apiCall('listEvents', { startDate: D.desde, endDate: A.addDays(today, 365) });
      problem = '';
    } catch (e) { problem = e.message; }
    refresh();
  }

  function refresh() {
    bar();
    if (A.state.tab === 'time') render();
  }

  // --- Partes de un proyecto unido ---
  const partsOf = (jobId) => { const j = job(jobId); const l = j ? links(j) : []; return l.length > 1 ? l : []; };
  const partOf = (t) => partsOf(t.trabajoId).find((l) => (l.tramos || []).includes(t.id));
  function assign(jobId, tramoId, itemId) {
    const j = job(jobId);
    if (!partsOf(jobId).length) return;
    const l = links(j).map((x) => {
      const ids = (x.tramos || []).filter((id) => id !== tramoId);
      if (x.id === itemId) ids.push(tramoId);
      return Object.assign({}, x, { tramos: ids });
    });
    save('trabajos', Object.assign({}, j, { vinculos: JSON.stringify(l) }));
  }

  // --- Cronometro ---
  function stop(keepPause) {
    const t = running();
    if (t) save('tramos', Object.assign({}, t, { fin: now() }));
    write(PAUSA, keepPause && t ? { trabajoId: t.trabajoId, fase: t.fase, parte: (partOf(t) || {}).id } : null);
  }
  function start(trabajoId, fase, parte) {
    stop();
    const id = uid();
    save('tramos', { id, trabajoId, fase, inicio: now(), fin: '' });
    if (parte) assign(trabajoId, id, parte);
    refresh();
  }

  // --- Proyectos: cada evento o tarea de trabajo es uno ---
  function items() {
    const map = new Map();
    events.concat(A.state.data.events || []).forEach((e) => {
      if (e.isTarget) map.set(e.id, { tipo: 'event', id: e.id, titulo: e.title, date: e.startDate, end: e.endDate || e.startDate, time: e.allDay ? '' : e.startTime, endTime: e.allDay ? '' : e.endTime });
    });
    (A.state.data.taskLists || []).forEach((l) => (A.state.data.tasksByList[l.id] || []).forEach((t) => {
      map.set(t.id, { tipo: 'task', id: t.id, titulo: t.title, date: t.due || '', end: t.due || '', completed: t.completed });
    }));
    return map;
  }

  function projects() {
    const today = A.todayYmd(), hour = new Date().toTimeString().slice(0, 5), desde = D.desde || today;
    const all = items(), used = new Set(), mark = {};
    D.cerrados.forEach((c) => { mark[c.id] = c.estado; });
    const build = (j, its) => {
      const it = its.reduce((x, y) => (((y.date || '') > (x.date || '')) ? y : x), its[0]);
      const tramos = j ? tramosOf(j.id) : [];
      const isPast = (x) => Boolean(x.end && (x.end < today || (x.end === today && x.endTime && x.endTime <= hour)));
      const past = its.length > 0 && its.every(isPast);
      const done = (j && j.estado === 'terminado') || (its.length > 0 && its.every((x) => x.completed || mark[x.id] === 'completado'));
      return {
        key: j ? j.id : it.id, job: j, items: its, tramos, done,
        title: j ? j.titulo : it.titulo, date: it ? it.date || '' : '', time: it ? it.time || '' : '',
        view: done ? 'Completados' : tramos.length ? 'En curso' : past ? 'Completados' : 'Proyectos',
      };
    };
    const out = D.trabajos.map((j) => {
      const its = links(j).map((l) => { used.add(l.id); return all.get(l.id) || { tipo: l.tipo, id: l.id, titulo: l.titulo }; });
      return build(j, its);
    });
    all.forEach((it) => {
      if (used.has(it.id) || mark[it.id] === 'descartado') return;
      // lo anterior al estreno de la seccion no se lista
      if (it.end ? it.end < desde : it.completed) return;
      out.push(build(null, [it]));
    });
    return out;
  }

  const find = (key) => projects().find((p) => p.key === key || p.items.some((x) => x.id === key));

  // Guarda el proyecto la primera vez que se hace algo con el.
  function ensure(p) {
    if (p.job) return job(p.job.id) || p.job;
    const j = { id: uid(), titulo: p.title, estado: 'abierto', creado: A.todayYmd(), terminado: '',
      vinculos: JSON.stringify(p.items.map((x) => ({ tipo: x.tipo, id: x.id, titulo: x.titulo }))) };
    p.items.forEach((x) => { if (D.cerrados.some((c) => c.id === x.id && c.estado === 'descartado')) remove('cerrados', x.id); });
    save('trabajos', j);
    p.job = j;
    return j;
  }

  // Borra solo el control de tiempo: el evento o la tarea no se tocan.
  function erase(p) {
    if (p.job) {
      if (running() && running().trabajoId === p.job.id) stop();
      if ((read(PAUSA, null) || {}).trabajoId === p.job.id) write(PAUSA, null);
      tramosOf(p.job.id).forEach((t) => remove('tramos', t.id));
      remove('trabajos', p.job.id);
    }
    p.items.forEach((x) => save('cerrados', { id: x.id, estado: 'descartado', fecha: A.todayYmd(), titulo: x.titulo }));
  }

  function setDone(p, done) {
    const j = ensure(p);
    if (done && running() && running().trabajoId === j.id) stop();
    if (done && (read(PAUSA, null) || {}).trabajoId === j.id) write(PAUSA, null);
    save('trabajos', Object.assign({}, job(j.id), { estado: done ? 'terminado' : 'abierto', terminado: done ? A.todayYmd() : '' }));
    p.items.forEach((x) => {
      if (x.tipo === 'event') {
        if (done) save('cerrados', { id: x.id, estado: 'completado', fecha: A.todayYmd(), titulo: x.titulo });
        else if (D.cerrados.some((c) => c.id === x.id)) remove('cerrados', x.id);
      } else {
        const task = Object.values(A.state.data.tasksByList).flat().find((t) => t.id === x.id);
        if (task && Boolean(task.completed) !== done) A.toggleTask(x.id);
      }
    });
  }

  // --- Unir y separar ---
  // Cada vinculo recuerda los tramos que aporto, para poder separarlo despues.
  const linksWithTime = (p) => {
    const saved = p.job ? links(p.job) : p.items.map((x) => ({ tipo: x.tipo, id: x.id, titulo: x.titulo }));
    return saved.map((l) => (saved.length === 1 ? Object.assign({}, l, { tramos: p.tramos.map((t) => t.id) }) : l));
  };

  function merge(list) {
    const base = list.slice().sort((a, b) => b.tramos.length - a.tramos.length)[0];
    const all = list.flatMap(linksWithTime);
    const j = ensure(base);
    list.filter((p) => p !== base).forEach((p) => {
      p.tramos.forEach((t) => save('tramos', Object.assign({}, t, { trabajoId: j.id })));
      if (!p.job) return;
      const pause = read(PAUSA, null);
      if (pause && pause.trabajoId === p.job.id) write(PAUSA, Object.assign(pause, { trabajoId: j.id }));
      remove('trabajos', p.job.id);
    });
    const allDone = list.every((p) => p.done);
    save('trabajos', Object.assign({}, job(j.id), { vinculos: JSON.stringify(all), estado: allDone ? 'terminado' : 'abierto', terminado: allDone ? A.todayYmd() : '' }));
  }

  function split(p, itemId) {
    const all = links(job(p.job.id));
    const out = all.find((l) => l.id === itemId);
    const rest = all.filter((l) => l.id !== itemId);
    if (!out || !rest.length) return;
    const own = tramosOf(p.job.id).filter((t) => (out.tramos || []).includes(t.id));
    if (own.length) {
      const nj = ensure({ title: out.titulo, items: [out] });
      own.forEach((t) => save('tramos', Object.assign({}, t, { trabajoId: nj.id })));
    }
    const j = job(p.job.id);
    save('trabajos', Object.assign({}, j, { vinculos: JSON.stringify(rest), titulo: j.titulo === out.titulo ? rest[0].titulo : j.titulo }));
  }

  // --- Pintado ---
  const phaseBar = (list) => (list.length ? `<span class="phase-bar">${Object.keys(FASES).map((f) => {
    const v = total(list.filter((t) => t.fase === f));
    return v ? `<i style="flex:${v};background:${FASES[f]}"></i>` : '';
  }).join('')}</span>` : '');
  const chips = (names, on, attr) => names.map((n) => `<button type="button" class="chip ${n === on ? 'is-active' : ''}" data-${attr}="${n}">${n}</button>`).join('');
  const when = (p) => (p.date ? `${A.WEEKDAYS[new Date(p.date + 'T12:00:00').getDay()].toLowerCase()} ${A.formatDayPretty(p.date)}${p.time ? ` · ${p.time}` : ''}` : 'Sin fecha');

  function runCard() {
    const t = running();
    const p = t || read(PAUSA, null);
    const j = p && job(p.trabajoId);
    if (!j) return '';
    const long = t && ms(t) > 8 * 3600000;
    return `<div class="run-card">
      <small>${t ? 'En marcha' : 'En pausa'} · ${p.fase}${(() => { const x = partsOf(j.id).find((l) => l.id === (t ? (partOf(t) || {}).id : p.parte)); return x ? ` · ${esc(x.titulo)}` : ''; })()}${long ? ' · ¿Se te ha olvidado pararlo?' : ''}</small>
      <div class="run-head"><button data-open="${j.id}">${esc(j.titulo)}</button><b data-run>${clock(total(tramosOf(j.id)))}</b></div>
      <div class="run-actions"><button class="btn-primary" data-act="${t ? 'pause' : 'resume'}">${t ? 'Pausar' : 'Reanudar'}</button>
      ${t ? '<button class="btn-secondary" data-act="phase">Cambiar fase</button>' : ''}<button class="btn-secondary" data-act="stop">Parar</button></div>
    </div>`;
  }

  const dateCol = (p) => {
    if (!p.date) return '';
    const d = new Date(p.date + 'T12:00:00');
    return `<span class="day-weekday">${A.WEEKDAYS[d.getDay()].toLowerCase()}</span><span class="day-date">${d.getDate()}</span><span class="day-weekday">${d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}</span>`;
  };

  function card(p) {
    const on = running() && p.job && running().trabajoId === p.job.id;
    return `<div class="proj ${picked.has(p.key) ? 'is-picked' : ''}">
      ${selecting ? `<input type="checkbox" class="sel-box" tabindex="-1" ${picked.has(p.key) ? 'checked' : ''} aria-label="Seleccionar" />` : ''}
      <span class="proj-date">${dateCol(p)}</span>
      <button class="proj-main" data-open="${esc(p.key)}"><strong>${esc(p.title)}</strong><small>${p.date ? p.time || '' : 'Sin fecha'}</small>${phaseBar(p.tramos)}</button>
      <b>${p.tramos.length ? dur(total(p.tramos)) : ''}</b>
      ${selecting ? '' : `<button class="proj-play" data-play="${esc(p.key)}" aria-label="${on ? 'Pausar' : 'Cronometrar'}">${on ? '❚❚' : '▶'}</button>`}
    </div>`;
  }

  function render() {
    const box = $('viewTime');
    if (!view) view = running() ? 'En curso' : 'Proyectos';
    const list = projects().filter((p) => p.view === view).sort((a, b) => (view === 'Proyectos'
      ? (a.date || '9999').localeCompare(b.date || '9999') : (b.date || '').localeCompare(a.date || '')));
    const month = A.todayYmd().slice(0, 7);
    const monthTotal = total(D.tramos.filter((t) => local(t.inicio).startsWith(month)));
    const empty = { Proyectos: 'No hay eventos ni tareas por medir.', 'En curso': 'Nada en curso. Pulsa ▶ en un proyecto.', Completados: 'Aún no hay proyectos completados.' };
    const limit = A.addDays(A.todayYmd(), -7);
    const old = view === 'Completados' ? list.filter((x) => !x.done && !x.tramos.length && x.date && x.date < limit) : [];
    const tools = old.length && !selecting ? `<button class="chip" data-tool="clean">Limpiar antiguos (${old.length})</button>` : '';
    box.innerHTML = `${runCard()}<div class="proj-bar"><div class="chip-row">${chips(['Proyectos', 'En curso', 'Completados'], view, 'view')}</div></div>
      ${problem ? `<p class="time-problem">Sin sincronizar: ${esc(problem)}</p>` : ''}
      ${tools || view === 'Completados' ? `<div class="proj-tools"><span>${view === 'Completados' ? `Este mes: ${dur(monthTotal)}` : ''}</span>${tools}</div>` : ''}
      ${list.map(card).join('') || `<div class="empty-state">${empty[view]}</div>`}`;
    // pulsacion larga (o clic derecho) para empezar a seleccionar
    box.querySelectorAll('.proj').forEach((el) => el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      selecting = true;
      toggle(el);
      A.armBack();
    }));
    if (selecting) box.querySelectorAll('.proj').forEach((el) => el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggle(el);
    }, true));
    A.selBar(picked.size, selecting ? [['all', 'Todos'], ...(picked.size > 1 ? [['merge', 'Unir']] : []), ['erase', 'Borrar']] : null);
    box.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; render(); }));
    box.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => {
      const p = find(b.dataset.play);
      if (running() && p.job && running().trabajoId === p.job.id) { stop(true); refresh(); } else openStart(p.key);
    }));
    box.querySelectorAll('[data-tool="clean"]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await A.ask(`¿Borrar ${old.length} proyectos pasados hace más de una semana y sin tiempo? No se borran del calendario ni de Tasks.`))) return;
      old.forEach(erase);
      refresh();
    }));
    bind(box);
  }

  function toggle(el) {
    const key = el.querySelector('[data-open]').dataset.open;
    if (!picked.delete(key)) picked.add(key);
    if (!picked.size) selecting = false;
    render();
  }

  async function batch(tool) {
    if (!selecting) return;
    const chosen = projects().filter((p) => picked.has(p.key));
    if (tool === 'all') { projects().filter((p) => p.view === view).forEach((p) => picked.add(p.key)); render(); return; }
    if (tool === 'merge') {
      if (!(await A.ask(`¿Unir ${chosen.length} proyectos en una sola tarjeta?`))) return;
      merge(chosen);
    }
    if (tool === 'erase') {
      if (!(await A.ask(`¿Borrar ${chosen.length} del control de tiempo? No se borran del calendario ni de Tasks.`))) return;
      chosen.forEach(erase);
    }
    selecting = false;
    picked.clear();
    refresh();
  }

  function bind(root) {
    root.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
      if (selecting) { const k = b.dataset.open; if (!picked.delete(k)) picked.add(k); render(); } else openJob(b.dataset.open);
    }));
    root.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      const act = b.dataset.act;
      const t = running(), p = read(PAUSA, null);
      if (act === 'pause') stop(true);
      else if (act === 'stop') stop(false);
      else if (act === 'resume' && p) start(p.trabajoId, p.fase, p.parte);
      else if (act === 'phase' && t) openStart(t.trabajoId);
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
  const partField = (parts, chosen) => (parts.length ? `<div class="field"><label for="tmPart">Parte</label><select id="tmPart"><option value="">Todo el proyecto</option>${parts.map((l) => `<option value="${esc(l.id)}" ${l.id === chosen ? 'selected' : ''}>${esc(l.titulo)}</option>`).join('')}</select></div>` : '');

  function openStart(key, parte) {
    const p = key ? find(key) : null;
    const parts = p && p.job ? partsOf(p.job.id) : [];
    const current = running();
    const chosen = parte || (current && p && p.job && current.trabajoId === p.job.id ? (partOf(current) || {}).id : '');
    let fase = (running() && running().fase) || (p && p.items[0] && p.items[0].tipo === 'task' ? 'Edición' : 'Grabación');
    A.openModal(`${head('Cronometrar')}
      <div class="sheet-body">
        ${p ? `<p><strong>${esc(p.title)}</strong><br><small>${when(p)}</small></p>` : '<div class="field"><label for="tmName">Nombre del proyecto</label><input id="tmName" type="text" /></div>'}
        ${partField(parts, chosen)}
        <div class="run-actions">${chips(Object.keys(FASES), fase, 'fase')}</div>
      </div>
      <div class="sheet-footer">${p ? '' : '<button class="btn-secondary" id="tmAdd">Solo guardar</button>'}<button class="btn-primary" id="tmGo">Empezar</button></div>`);
    document.querySelectorAll('[data-fase]').forEach((b) => b.addEventListener('click', () => {
      fase = b.dataset.fase;
      document.querySelectorAll('[data-fase]').forEach((x) => x.classList.toggle('is-active', x === b));
    }));
    const make = () => {
      if (p) {
        if (p.done) setDone(p, false);
        return ensure(p);
      }
      const name = $('tmName').value.trim();
      if (!name) { A.toast('Ponle nombre al proyecto.', true); return null; }
      return ensure({ title: name, items: [] });
    };
    if ($('tmAdd')) $('tmAdd').addEventListener('click', () => { if (make()) { view = 'Proyectos'; A.closeModal(); refresh(); } });
    $('tmGo').addEventListener('click', () => { const part = $('tmPart') ? $('tmPart').value : ''; const j = make(); if (j) { view = 'En curso'; A.closeModal(); start(j.id, fase, part); } });
  }

  function openJob(key) {
    const p = find(key);
    if (!p) return;
    const list = p.tramos;
    A.openModal(`${head('Proyecto')}
      <div class="sheet-body">
        <div class="field"><label for="tmTitle">Nombre</label><input id="tmTitle" type="text" value="${esc(p.title)}" /></div>
        <small>${when(p)}</small>
        <p class="time-total">${dur(total(list))}</p>${phaseBar(list)}
        ${Object.keys(FASES).map((f) => { const v = total(list.filter((t) => t.fase === f)); return v ? `<p class="legend"><i style="background:${FASES[f]}"></i><span>${f}</span><b>${dur(v)}</b></p>` : ''; }).join('')}
        ${p.items.length > 1 ? `<strong>Partes</strong>${p.items.map((x) => `<div class="legend"><span>${esc(x.titulo)}<small class="part-time">${dur(total(list.filter((t) => (partOf(t) || {}).id === x.id)))}</small></span><button class="proj-play" data-part="${esc(x.id)}" aria-label="Cronometrar ${esc(x.titulo)}">▶</button><button class="chip" data-split="${esc(x.id)}">Separar</button></div>`).join('')}` : ''}
        <div class="run-head"><strong>Tramos</strong><button class="chip" id="tmNewTramo">+ Añadir</button></div>
        ${list.map((t) => `<button class="tramo" data-tramo="${t.id}"><i style="background:${FASES[t.fase]}"></i><span>${A.formatDayPretty(local(t.inicio).slice(0, 10))} · ${hm(t.inicio)} - ${t.fin ? hm(t.fin) : 'en marcha'}<small>${t.fase}${partOf(t) ? ` · ${esc(partOf(t).titulo)}` : ''}</small></span><b>${dur(ms(t))}</b></button>`).join('') || '<p><small>Sin tiempo registrado.</small></p>'}
      </div>
      <div class="sheet-footer"><button class="btn-danger" id="tmDelete">Borrar</button><button class="btn-secondary" id="tmStart">Cronometrar</button><button class="btn-primary" id="tmToggle">${p.done ? 'Reabrir' : 'Completar'}</button></div>`);
    $('tmTitle').addEventListener('change', (e) => { const v = e.target.value.trim(); if (v) { const j = ensure(p); save('trabajos', Object.assign({}, job(j.id), { titulo: v })); refresh(); } });
    $('tmNewTramo').addEventListener('click', () => openTramo(ensure(p).id));
    document.querySelectorAll('[data-tramo]').forEach((b) => b.addEventListener('click', () => openTramo(p.job.id, D.tramos.find((t) => t.id === b.dataset.tramo))));
    document.querySelectorAll('[data-split]').forEach((b) => b.addEventListener('click', () => { split(p, b.dataset.split); refresh(); openJob(p.job.id); }));
    $('tmStart').addEventListener('click', () => openStart(p.key));
    document.querySelectorAll('[data-part]').forEach((b) => b.addEventListener('click', () => openStart(p.key, b.dataset.part)));
    $('tmDelete').addEventListener('click', async () => {
      if (!(await A.ask('¿Borrar este proyecto y sus tiempos? El evento o la tarea no se borran.'))) return;
      erase(p); A.closeModal(); refresh();
    });
    $('tmToggle').addEventListener('click', async () => {
      if (!p.done && !(await A.ask('¿Completar el proyecto?'))) return;
      setDone(p, !p.done);
      view = p.done ? 'En curso' : 'Completados';
      A.closeModal(); refresh();
    });
  }

  function openTramo(jobId, tramo) {
    const t = tramo || { id: uid(), trabajoId: jobId, fase: 'Grabación', inicio: new Date(Date.now() - 3600000).toISOString(), fin: now() };
    A.openModal(`${head(tramo ? 'Editar tramo' : 'Nuevo tramo')}
      <div class="sheet-body">
        <div class="field"><label for="trFase">Fase</label><select id="trFase">${Object.keys(FASES).map((f) => `<option ${f === t.fase ? 'selected' : ''}>${f}</option>`).join('')}</select></div>
        ${partField(partsOf(jobId), (partOf(t) || {}).id)}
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
      if ($('tmPart')) assign(jobId, t.id, $('tmPart').value);
      refresh(); openJob(jobId);
    });
    if ($('trDel')) $('trDel').addEventListener('click', async () => { if ((await A.ask('¿Eliminar este tramo?'))) { remove('tramos', t.id); refresh(); openJob(jobId); } });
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
      selecting = false;
      picked.clear();
      if (Date.now() - loadedAt > 30000) load();
    },
    render,
    batch,
    selecting: () => selecting,
    newJob: () => openStart(null),
    // boton "Anadir a un trabajo" en las fichas de evento y tarea
    attach(item) {
      const body = document.querySelector('#modalSheet .sheet-body');
      if (!body) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-secondary attach-job';
      b.textContent = '⏱ Cronometrar';
      b.addEventListener('click', () => {
        // si se habia borrado del control de tiempo, vuelve
        if (D.cerrados.some((c) => c.id === item.id && c.estado === 'descartado')) remove('cerrados', item.id);
        openStart(item.id);
      });
      body.appendChild(b);
    },
  };
})();

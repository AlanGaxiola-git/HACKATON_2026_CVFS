// Sesión, comunicación con la API y utilidades compartidas
const Sesion = {
  obtener() {
    try { return JSON.parse(sessionStorage.getItem('sesion') || 'null'); } catch (_) { return null; }
  },
  guardar(s) {
    sessionStorage.setItem('sesion', JSON.stringify(s));
  },
  cerrar() {
    try { sessionStorage.removeItem('sesion'); } catch (_) {}
    location.href = 'login.html';
  },
};

async function api(ruta, opciones = {}) {
  const s = Sesion.obtener() || {};
  const headers = { 'Content-Type': 'application/json' };
  if (s.token) headers.Authorization = `Bearer ${s.token}`;
  else if (s.rol) { headers['X-Rol'] = s.rol; headers['X-Usuario'] = encodeURIComponent(s.nombre || ''); }
  const resp = await fetch('/api' + ruta, {
    method: opciones.method || 'GET',
    headers,
    body: opciones.body ? JSON.stringify(opciones.body) : undefined,
  });
  let json = {};
  try { json = await resp.json(); } catch (_) {}
  if (!resp.ok) {
    if (resp.status === 401 && s.token) {
      alert('Tu sesión expiró. Vuelve a iniciar sesión.');
      Sesion.cerrar();
    }
    const err = new Error(json.error || `Error ${resp.status}`);
    err.status = resp.status;
    throw err;
  }
  return json.data;
}

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function toast(mensaje, tipo = 'ok') {
  let cont = document.getElementById('toasts');
  if (!cont) {
    cont = document.createElement('div');
    cont.id = 'toasts';
    cont.className = 'toasts';
    cont.setAttribute('aria-live', 'polite');
    document.body.appendChild(cont);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${tipo}`;
  el.textContent = mensaje;
  cont.appendChild(el);
  setTimeout(() => {
    el.classList.add('saliendo');
    setTimeout(() => el.remove(), sinMovimiento() ? 0 : 300);
  }, 4500);
}

// ---------- Animaciones ----------
const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Entrada escalonada de los hijos de un contenedor recién pintado
function animarHijos(el, retrasoMax = 14) {
  if (!el) return;
  el.classList.remove('anim');
  void el.offsetWidth; // reinicia la animación si el contenedor se vuelve a pintar
  [...el.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, retrasoMax)));
  el.classList.add('anim');
}

// Cuenta de 0 al valor final en los elementos [data-cuenta]
function animarConteos(raiz = document) {
  raiz.querySelectorAll('[data-cuenta]').forEach((el) => {
    const final = Number(el.dataset.cuenta);
    const ancho = el.dataset.ancho ? Number(el.dataset.ancho) : 0;
    const formato = (n) => String(Math.round(n)).padStart(ancho, '0');
    if (sinMovimiento() || !final) { el.textContent = formato(final); return; }
    const inicio = performance.now();
    const dur = 900;
    const paso = (t) => {
      const p = Math.min((t - inicio) / dur, 1);
      el.textContent = formato(final * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
    // Si el navegador pausa la animación (pestaña en segundo plano), igual termina en el valor real
    setTimeout(() => { el.textContent = formato(final); }, dur + 100);
  });
}

const ETIQUETAS = {
  REACTIVO: 'Reactivo', CONSUMIBLE: 'Consumible', EQUIPO: 'Equipo',
  OPERATIVO: 'Operativo', EN_MANTENIMIENTO: 'Mantenimiento', FUERA_DE_SERVICIO: 'Fuera de servicio',
  DISPONIBLE: 'Disponible', STOCK_BAJO: 'Stock bajo', AGOTADO: 'Agotado', CADUCADO: 'Caducado', POR_CADUCAR: 'Caduca pronto',
  SIN_DISPONIBLES: 'Sin unidades', MANTENIMIENTO_VENCIDO: 'Mantenimiento vencido', MANTENIMIENTO_PROXIMO: 'Mantenimiento próximo',
  ENTRADA: 'Entrada', SALIDA: 'Salida',
  COMPRA: 'Compra', DONACION: 'Donación', DEVOLUCION: 'Devolución', AJUSTE: 'Ajuste de inventario',
  PRACTICA: 'Uso en laboratorio', CADUCIDAD: 'Caducidad', DANO: 'Daño',
  DEVOLUCION_PRESTAMO: 'Devolución de préstamo', REGRESO_MANTENIMIENTO: 'Regreso de mantenimiento',
  PRESTAMO: 'Préstamo', MANTENIMIENTO: 'Mantenimiento', BAJA: 'Baja',
  BUENA: 'Buena', CON_DETALLES: 'Con detalles', DANADO: 'Dañado',
  profesor: 'Profesor', administrador: 'Coordinación', laboratorio: 'Laboratorio', estudiante: 'Estudiante',
  MATERIAL: 'Material',
  PENDIENTE_ESTUDIANTE: 'Por aceptar', PENDIENTE_LABORATORIO: 'En revisión del laboratorio',
  ACEPTADO: 'Aceptado', CERRADO: 'Práctica cerrada',
  SOLICITADA: 'Solicitada', ENTREGADA: 'Entregada', DEVUELTA: 'Devuelta', RECHAZADA: 'Rechazada',
};
const et = (k) => ETIQUETAS[k] || k;

// Color de insignia del diseño: mint (bien), orange (atención), violet (mantenimiento)
const COLOR_ESTADO = {
  DISPONIBLE: 'mint', OPERATIVO: 'mint',
  STOCK_BAJO: 'orange', POR_CADUCAR: 'orange', AGOTADO: 'orange', CADUCADO: 'orange', FUERA_DE_SERVICIO: 'orange',
  EN_MANTENIMIENTO: 'violet',
  PENDIENTE_ESTUDIANTE: 'violet', PENDIENTE_LABORATORIO: 'violet', ACEPTADO: 'mint', CERRADO: 'mint',
  SOLICITADA: 'violet', ENTREGADA: 'mint', DEVUELTA: 'mint', RECHAZADA: 'orange',
};
const badgeEstado = (e) => `<span class="badge ${COLOR_ESTADO[e] || 'mint'}">${esc(et(e))}</span>`;

const MESES = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sep.', 'oct.', 'nov.', 'dic.'];
function fechaCorta(s, conHora = false) {
  if (!s) return '—';
  const [f, h] = String(s).split(' ');
  const [a, m, d] = f.split('-');
  return `${d} ${MESES[Number(m) - 1]} ${a}${conHora && h ? ' · ' + h.slice(0, 5) : ''}`;
}

function numero(n) {
  return Number(n).toLocaleString('es-MX', { maximumFractionDigits: 2 });
}

// Íconos del diseño (mismos trazos que el sidebar)
const ICONOS = {
  caja: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z M3 8v9l9 5 9-5V8 M12 13v9 M7 5l9 5"/></svg>',
  matraz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6 M10 3v7L4 20q0 1 2 1h12q2 0 2-1l-6-10V3 M7 15h10"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/></svg>',
  mas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z M20 14v.01 M14 20h.01 M17 20h4v-3"/></svg>',
  alerta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20L12 3Z M12 10v4 M12 17v.01"/></svg>',
  formulario: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v2h6V3 M9 10h6 M9 14h6 M9 18h3"/></svg>',
  bata: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3 6 4.5 3 12l3 1V21h12v-8l3-1-3-7.5L15 3 12 9 9 3Z M12 9v12 M15.5 15h1"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
  candado: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  salir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3 M10 17l5-5-5-5 M15 12H4"/></svg>',
};

// Ícono y color según categoría
function iconoCategoria(cat, estado) {
  if (estado === 'EN_MANTENIMIENTO') return `<span class="material-icon violet">${ICONOS.caja}</span>`;
  return cat === 'REACTIVO'
    ? `<span class="material-icon orange">${ICONOS.matraz}</span>`
    : `<span class="material-icon mint">${ICONOS.caja}</span>`;
}

// Normaliza materiales y equipos a una sola forma para tablas y fichas
function comoArticulo(item, clase) {
  if (clase === 'material') {
    return {
      clase, id: item.id, codigo: item.codigo, nombre: item.nombre, categoria: item.tipo,
      estado: item.estado, existencia: item.stock, unidad: item.unidad,
      detalle: `${et(item.tipo)} · mínimo ${numero(item.stock_minimo)} ${item.unidad}`,
      avisos: item.avisos, raw: item,
    };
  }
  return {
    clase, id: item.id, codigo: item.codigo, nombre: item.nombre, categoria: 'EQUIPO',
    estado: item.estado, existencia: item.cantidad, unidad: item.cantidad === 1 ? 'unidad' : 'unidades',
    detalle: [item.marca, item.modelo].filter(Boolean).join(' ') || 'Equipo',
    avisos: item.avisos, raw: item,
  };
}

async function cargarArticulos() {
  const [mats, eqs] = await Promise.all([api('/inventario/materiales'), api('/inventario/equipos')]);
  return [...eqs.map((e) => comoArticulo(e, 'equipo')), ...mats.map((m) => comoArticulo(m, 'material'))];
}

function filaArticulo(a) {
  return `<tr class="item ${a.categoria.toLowerCase()}">
    <td><div class="material">${iconoCategoria(a.categoria, a.estado)}<span><strong>${esc(a.nombre)}</strong><small>${esc(a.detalle)}</small></span></div></td>
    <td><code>${esc(a.codigo)}</code></td>
    <td>${esc(et(a.categoria))}</td>
    <td><strong>${numero(a.existencia)}</strong> <span class="muted">${esc(a.unidad)}</span></td>
    <td>${badgeEstado(a.estado)}</td>
    <td><a class="text-link" href="inventario.html#ficha-${encodeURIComponent(a.codigo)}">Ver ficha ↗</a></td>
  </tr>`;
}

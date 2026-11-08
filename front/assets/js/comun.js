// Común a todas las pantallas: sesión, menú por rol, perfil, avatar y avisos
const sesion = Sesion.obtener();
// Todas las sesiones llevan token (usuario y contraseña); las viejas de "solo nombre" vuelven al login
if (!sesion || !sesion.rol || !sesion.nombre || !sesion.token) {
  Sesion.cerrar();
  throw new Error('Sin sesión');
}
const rol = sesion.rol;
// Laboratorio y coordinación administran el inventario (coordinación puede todo lo del laboratorio)
const esLab = ['laboratorio', 'administrador'].includes(rol);

const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const NAV_ICONOS = {
  inicio: P('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  caja: P('<path d="m12 3 9 5-9 5-9-5 9-5Z M3 8v9l9 5 9-5V8 M12 13v9 M7 5l9 5"/>'),
  flechas: P('<path d="M4 7h16m-4-4 4 4-4 4 M20 17H4m4-4-4 4 4 4"/>'),
  qr: P('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z M20 14v.01 M14 20h.01 M17 20h4v-3"/>'),
  alerta: P('<path d="M12 3 2 20h20L12 3Z M12 10v4 M12 17v.01"/>'),
  matraz: P('<path d="M9 3h6 M10 3v7L4 20q0 1 2 1h12q2 0 2-1l-6-10V3 M7 15h10"/>'),
  mas: P('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18 M12 14v4m-2-2h4"/>'),
  calendario: P('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 5h2m4 0h2"/>'),
  vale: P('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1 M9 10h6 M9 14h6 M9 18h3"/>'),
  bata: P('<path d="M9 3 4 6v15h5 M15 3l5 3v15h-5 M9 3l3 4 3-4 M9 3v18h6V3 M12 7v14"/>'),
  grupos: P('<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m2-17a3 3 0 0 1 0 6m1 4a6 6 0 0 1 3 5"/>'),
  equipo: P('<circle cx="12" cy="8" r="3"/><circle cx="5" cy="10" r="2"/><circle cx="19" cy="10" r="2"/><path d="M7 20v-2a5 5 0 0 1 10 0v2 M2 19v-1a3 3 0 0 1 4-3 M22 19v-1a3 3 0 0 0-4-3"/>'),
  medalla: P('<circle cx="12" cy="9" r="6"/><path d="M8.2 13.9 7 22l5-3 5 3-1.2-8.1 M12 6.5l.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.2z"/>'),
  reloj: P('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2 M9 2h6"/>'),
  escuela: P('<path d="M3 10 12 4l9 6 M5 10v9h14v-9 M9 19v-5h6v5 M3 19h18"/>'),
  libro: P('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z M4 19a2 2 0 0 1 2-2h13 M8 7h7"/>'),
  campana: P('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4"/>'),
  info: P('<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>'),
};

// Menú por rol: cada quien solo ve (y solo puede abrir) sus módulos
const TODOS = ['profesor', 'administrador', 'laboratorio', 'alumno'];
const LAB = ['laboratorio', 'administrador'];
const MENU = [
  { href: 'index.html', texto: 'Vista general', icono: 'inicio', roles: ['profesor', 'administrador', 'laboratorio'] },
  { href: 'inventario.html', texto: 'Inventario', icono: 'caja', roles: ['profesor', 'administrador', 'laboratorio'] },
  { href: 'movimientos.html', texto: 'Entradas y salidas', icono: 'flechas', roles: LAB },
  { href: 'etiquetas.html', texto: 'Etiquetas QR', icono: 'qr', roles: LAB },
  { href: 'alertas.html', texto: 'Alertas', icono: 'alerta', roles: LAB, contador: true },
  { href: 'practicas.html', texto: (r) => ({ profesor: 'Mis prácticas', alumno: 'Prácticas de mi grupo' }[r] || 'Solicitudes y prácticas'), icono: 'matraz', roles: TODOS },
  { href: 'nueva-practica.html', texto: 'Solicitar laboratorio', icono: 'mas', roles: ['profesor'] },
  { href: 'calendario.html', texto: 'Calendario', icono: 'calendario', roles: ['profesor', 'administrador', 'laboratorio'] },
  { href: 'vales.html', texto: 'Vales de material', icono: 'vale', roles: LAB },
  { href: 'batas.html', texto: (r) => (r === 'alumno' ? 'Renta de bata' : 'Renta de batas'), icono: 'bata', roles: ['alumno', ...LAB] },
  { href: 'grupos.html', texto: (r) => (r === 'profesor' ? 'Mis grupos y equipos' : 'Grupos y equipos'), icono: 'grupos', roles: ['profesor', 'administrador'] },
  { href: 'mi-equipo.html', texto: 'Mi equipo', icono: 'equipo', roles: ['alumno'] },
  { href: 'avatares.html', texto: 'Buena conducta', icono: 'medalla', roles: ['profesor', 'alumno'] },
  { href: 'semestre.html', texto: 'Resúmenes y mantenimiento', icono: 'reloj', roles: LAB },
  { href: 'escuela.html', texto: 'Usuarios y catálogos', icono: 'escuela', roles: ['administrador'] },
  { href: 'manuales.html', texto: 'Manuales', icono: 'libro', roles: TODOS },
];
const ACCESO = Object.fromEntries(MENU.map((m) => [m.href, m.roles]));
ACCESO['avisos.html'] = TODOS;
ACCESO['roles.html'] = TODOS;
const INICIO = { alumno: 'practicas.html' };
const inicio = INICIO[rol] || 'index.html';

const pagina = location.pathname.split('/').pop() || 'index.html';
// Módulo que no le toca a este rol: no se muestra nada y vuelve a su inicio
const sinAcceso = !ACCESO[pagina] || !ACCESO[pagina].includes(rol);
if (sinAcceso) {
  document.documentElement.style.visibility = 'hidden';
  location.replace(inicio);
}
// Las páginas no piden datos si se van a redirigir
const _api = api;
api = (...args) => (sinAcceso ? new Promise(() => {}) : _api(...args));

// Avatares (mismos niveles y puntos que el servidor)
const TIENE_CONDUCTA = ['profesor', 'alumno'];
const PUNTOS_AVATAR = [0, 5, 10, 20, 35];
const nivelPorPuntos = (p) => PUNTOS_AVATAR.filter((min) => p >= min).length || 1;

// Cambia las iniciales del perfil (barra lateral y superior) por la imagen del avatar
function ponerAvatar(nivel) {
  document.querySelectorAll('.sidebar .profile .avatar, .topbar .avatar').forEach((el) => {
    el.classList.add('con-imagen');
    el.innerHTML = `<img src="assets/avatares/nivel-${Number(nivel)}.svg" alt="">`;
  });
}

function iniciales(nombre) {
  const partes = nombre.replace(/^(dr|dra|mtro|mtra|ing|lic)\.?\s+/i, '').split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] || '') + (partes[1]?.[0] || '')).toUpperCase() || 'US';
}

document.addEventListener('DOMContentLoaded', () => {
  // Menú lateral generado según el rol
  const nav = document.querySelector('.sidebar nav');
  if (nav) {
    nav.innerHTML = MENU.filter((m) => m.roles.includes(rol)).map((m) => {
      const texto = typeof m.texto === 'function' ? m.texto(rol) : m.texto;
      return `<a href="${m.href}"${m.href === pagina ? ' aria-current="page"' : ''}>${NAV_ICONOS[m.icono]}<span>${esc(texto)}</span>${m.contador ? '<span class="nav-count" hidden>00</span>' : ''}</a>`;
    }).join('');
  }
  document.querySelectorAll('.sidebar a.brand').forEach((a) => { a.href = inicio; });
  // Abajo del menú solo queda "Roles y alcance"
  const abajo = document.querySelector('.sidebar-bottom');
  if (abajo) {
    abajo.querySelectorAll('a.secondary-link').forEach((a) => a.remove());
    abajo.insertAdjacentHTML('afterbegin', `<a class="secondary-link" href="roles.html"${pagina === 'roles.html' ? ' aria-current="page"' : ''}>${NAV_ICONOS.info} Roles y alcance</a>`);
  }
  // Enlaces del pie que el rol no puede abrir
  document.querySelectorAll('footer a[href]').forEach((a) => {
    const permitido = ACCESO[a.getAttribute('href').split('#')[0]];
    if (!permitido || !permitido.includes(rol)) a.remove();
  });
  // Sin separadores "·" repetidos o sueltos después de quitar enlaces
  document.querySelectorAll('footer i').forEach((sep) => {
    const antes = sep.previousElementSibling;
    if (!antes || antes.tagName === 'I') sep.remove();
  });
  document.querySelectorAll('[data-roles]').forEach((el) => {
    if (!el.dataset.roles.split(' ').includes(rol)) el.remove();
  });

  // Perfil del usuario
  const ini = iniciales(sesion.nombre);
  const perfil = document.querySelector('.sidebar .profile');
  if (perfil) {
    perfil.href = TIENE_CONDUCTA.includes(rol) ? 'avatares.html' : 'roles.html';
    perfil.innerHTML = `<span class="avatar">${esc(ini)}</span><span>${esc(sesion.nombre)}<small>${esc(et(rol))}</small></span><span>↗</span>`;
    const salir = document.createElement('button');
    salir.type = 'button';
    salir.className = 'secondary-link logout';
    salir.innerHTML = `${ICONOS.salir} Cerrar sesión`;
    salir.addEventListener('click', () => Sesion.cerrar());
    perfil.before(salir);
  }
  // Cambio de colores oscuros/claros (tema.js aplica el tema guardado antes de pintar)
  const campanaTopbar = document.querySelector('.topbar a.icon-button');
  if (campanaTopbar && window.Tema) campanaTopbar.before(Tema.boton('icon-button tema-toggle'));

  const avatar = document.querySelector('.topbar .avatar');
  if (avatar) {
    avatar.textContent = ini;
    avatar.setAttribute('aria-label', `${sesion.nombre} · ${et(rol)}`);
    if (avatar.tagName === 'A') avatar.href = TIENE_CONDUCTA.includes(rol) ? 'avatares.html' : 'roles.html';
  }

  // Profesores y alumnos usan como foto de perfil el avatar que desbloquearon
  if (TIENE_CONDUCTA.includes(rol)) {
    if (sesion.avatar) ponerAvatar(sesion.avatar);
    api('/auth/yo').then((yo) => {
      sesion.avatar = Math.min(yo.avatar, nivelPorPuntos(yo.puntos_conducta));
      Sesion.guardar(sesion);
      ponerAvatar(sesion.avatar);
    }).catch(() => {});
  }

  // Indicador de datos en vivo
  const pill = document.querySelector('.demo-pill');
  if (pill) pill.innerHTML = '<span class="live-dot"></span> Datos en vivo';

  // La campana abre los avisos personales (solicitudes, decisiones, fin de semestre…)
  const campana = document.querySelector('.topbar a.icon-button');
  if (campana) {
    campana.href = 'avisos.html';
    fetch('/api/notificaciones?no_leidas=1', { headers: { Authorization: `Bearer ${sesion.token}` } })
      .then((r) => r.json()).then((j) => {
        const n = j.no_leidas || 0;
        campana.setAttribute('aria-label', n ? `${n} aviso(s) sin leer` : 'Avisos');
        campana.querySelector('.notification-dot')?.toggleAttribute('hidden', !n);
      }).catch(() => {});
  }

  // Contador de alertas de inventario (laboratorio y coordinación)
  if (LAB.includes(rol)) {
    api('/inventario/alertas').then((alertas) => {
      const n = String(alertas.length).padStart(2, '0');
      document.querySelectorAll('.nav-count').forEach((el) => { el.textContent = n; el.hidden = !alertas.length; });
    }).catch(() => {});
  }
});

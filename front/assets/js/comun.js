// Común a todas las pantallas: sesión, menú por rol, perfil y contador de alertas
const sesion = Sesion.obtener();
if (!sesion || !sesion.rol || !sesion.nombre || (sesion.rol === 'laboratorio' && !sesion.token)) {
  location.replace('login.html');
  throw new Error('Sin sesión');
}
const esLab = sesion.rol === 'laboratorio';

// Qué secciones ve cada rol
const ACCESO = {
  'index.html': ['profesor', 'administrador', 'laboratorio'],
  'inventario.html': ['profesor', 'administrador', 'laboratorio'],
  'movimientos.html': ['administrador', 'laboratorio'],
  'etiquetas.html': ['administrador', 'laboratorio'],
  'practicas.html': ['profesor', 'administrador'],
  'nueva-practica.html': ['profesor', 'administrador'],
  'calendario.html': ['profesor', 'administrador'],
  'alertas.html': ['profesor', 'administrador', 'laboratorio'],
  'accesos.html': ['administrador'],
  'roles.html': ['profesor', 'administrador', 'laboratorio'],
  'avatares.html': ['profesor', 'administrador', 'laboratorio'],
};
const pagina = location.pathname.split('/').pop() || 'index.html';
if (ACCESO[pagina] && !ACCESO[pagina].includes(sesion.rol)) location.replace('index.html');

function iniciales(nombre) {
  const partes = nombre.replace(/^(dr|dra|mtro|mtra|ing|lic)\.?\s+/i, '').split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] || '') + (partes[1]?.[0] || '')).toUpperCase() || 'US';
}

document.addEventListener('DOMContentLoaded', () => {
  const nav = document.querySelector('.sidebar nav');

  // Enlace a Etiquetas QR (no viene en el diseño original)
  if (nav && !nav.querySelector('a[href="etiquetas.html"]')) {
    const a = document.createElement('a');
    a.href = 'etiquetas.html';
    if (pagina === 'etiquetas.html') a.setAttribute('aria-current', 'page');
    a.innerHTML = `${ICONOS.qr}<span>Etiquetas QR</span>`;
    nav.querySelector('a[href="movimientos.html"]')?.after(a);
  }

  // Ocultar enlaces y elementos que el rol no usa
  document.querySelectorAll('.sidebar a[href], footer a[href]').forEach((a) => {
    const permitido = ACCESO[a.getAttribute('href').split('#')[0]];
    if (permitido && !permitido.includes(sesion.rol)) a.hidden = true;
  });
  document.querySelectorAll('[data-roles]').forEach((el) => {
    if (!el.dataset.roles.split(' ').includes(sesion.rol)) el.remove();
  });

  // Perfil del usuario
  const ini = iniciales(sesion.nombre);
  const perfil = document.querySelector('.sidebar .profile');
  if (perfil) {
    perfil.innerHTML = `<span class="avatar">${esc(ini)}</span><span>${esc(sesion.nombre)}<small>${esc(et(sesion.rol))}</small></span><span>↗</span>`;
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
  if (avatar) { avatar.textContent = ini; avatar.setAttribute('aria-label', `${sesion.nombre} · ${et(sesion.rol)}`); }

  // Indicador de datos: en vivo o vista previa (Nivel 2)
  const pill = document.querySelector('.demo-pill');
  if (pill) {
    const previa = document.body.dataset.previa === 'true';
    pill.innerHTML = previa ? `${ICONOS.info} Vista previa · Nivel 2` : '<span class="live-dot"></span> Datos en vivo';
  }

  // Contador de alertas real
  api('/inventario/alertas').then((alertas) => {
    const n = String(alertas.length).padStart(2, '0');
    document.querySelectorAll('.nav-count').forEach((el) => { el.textContent = n; el.hidden = !alertas.length; });
    const campana = document.querySelector('.topbar a.icon-button');
    if (campana) {
      campana.setAttribute('aria-label', `Ver ${alertas.length} alertas`);
      campana.querySelector('.notification-dot')?.toggleAttribute('hidden', !alertas.length);
    }
  }).catch(() => {});
});

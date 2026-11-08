// Formularios de materiales de práctica.
// Profesor y coordinación: crean y envían el formulario al estudiante.
// Laboratorio: acepta los formularios enviados, cierra la práctica (con o sin incidente) y sube fotos.
const puedeCrear = ['profesor', 'administrador'].includes(sesion.rol);
let articulos = [];

// ---------- Nuevo formulario ----------
function opcionesArticulos() {
  const grupo = (clase, titulo) => `<optgroup label="${titulo}">${articulos.filter((a) => a.clase === clase)
    .map((a) => `<option value="${a.clase}:${a.id}">${esc(a.codigo)} · ${esc(a.nombre)} (${esc(a.unidad)})</option>`).join('')}</optgroup>`;
  return '<option value="">Elige un material o equipo</option>' + grupo('EQUIPO', 'Equipos') + grupo('MATERIAL', 'Materiales');
}

function agregarFila() {
  const fila = document.createElement('div');
  fila.className = 'fila-articulo';
  fila.innerHTML = `<label>Artículo<select name="articulo" required>${opcionesArticulos()}</select></label>
    <label>Cantidad<input name="cantidad" type="number" min="0.01" step="any" value="1" required></label>
    <button class="button peligro" type="button" data-quitar aria-label="Quitar artículo">Quitar</button>`;
  document.getElementById('filas-articulos').append(fila);
}

async function prepararNuevo() {
  const [estudiantes, mats, eqs] = await Promise.all([
    api('/estudiantes'), api('/inventario/materiales'), api('/inventario/equipos'),
  ]);
  articulos = [
    ...eqs.map((e) => ({ clase: 'EQUIPO', id: e.id, codigo: e.codigo, nombre: e.nombre, unidad: 'unidades' })),
    ...mats.map((m) => ({ clase: 'MATERIAL', id: m.id, codigo: m.codigo, nombre: m.nombre, unidad: m.unidad })),
  ];
  const $est = document.getElementById('estudiante');
  $est.innerHTML = estudiantes.length
    ? '<option value="">Elige un estudiante</option>' + estudiantes.map((e) => `<option value="${e.id}">${esc(e.nombre)} (${esc(e.usuario)})</option>`).join('')
    : '<option value="">No hay estudiantes registrados</option>';
  agregarFila();
}

document.getElementById('agregar-articulo')?.addEventListener('click', agregarFila);
document.getElementById('filas-articulos')?.addEventListener('click', (e) => {
  if (!e.target.closest('[data-quitar]')) return;
  const filas = document.querySelectorAll('.fila-articulo');
  if (filas.length > 1) e.target.closest('.fila-articulo').remove();
});

document.getElementById('form-nuevo')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const $f = e.target;
  const $err = $f.querySelector('.form-error');
  $err.hidden = true;
  const lista = [...$f.querySelectorAll('.fila-articulo')].map((fila) => {
    const [clase, id] = fila.querySelector('select').value.split(':');
    return { clase, articulo_id: Number(id), cantidad: Number(fila.querySelector('input').value) };
  });
  if (lista.some((a) => !a.clase)) { $err.textContent = 'Elige el artículo de cada fila o quita las filas vacías.'; $err.hidden = false; return; }
  const btn = $f.querySelector('button[type="submit"]');
  btn.disabled = true;
  try {
    await api('/formularios', { method: 'POST', body: {
      practica: $f.practica.value, fecha: $f.fecha.value || null, estudiante_id: Number($f.estudiante.value),
      notas: $f.notas.value, articulos: lista,
    } });
    toast('Formulario enviado al estudiante.');
    $f.reset();
    document.getElementById('filas-articulos').innerHTML = '';
    agregarFila();
    await cargarLista();
  } catch (err) {
    $err.textContent = err.message;
    $err.hidden = false;
  } finally {
    btn.disabled = false;
  }
});

// ---------- Lista por estado ----------
const SECCIONES = [
  { estado: 'PENDIENTE_LABORATORIO', titulo: 'Por aceptar del laboratorio', vacio: 'No hay formularios esperando al laboratorio.' },
  { estado: 'ACEPTADO', titulo: 'Prácticas en curso', vacio: 'No hay prácticas en curso.' },
  { estado: 'PENDIENTE_ESTUDIANTE', titulo: 'Esperando al estudiante', vacio: 'No hay formularios esperando al estudiante.' },
  { estado: 'CERRADO', titulo: 'Prácticas cerradas', vacio: 'Todavía no hay prácticas cerradas.' },
];

function accionesLab(f) {
  if (!esLab) return '';
  if (f.estado === 'PENDIENTE_LABORATORIO') return `<button class="button primary" type="button" data-aceptar="${f.id}">${ICONOS.check}Aceptar formulario</button>`;
  if (f.estado === 'ACEPTADO') return `<button class="button primary" type="button" data-cerrar="${f.id}">Cerrar práctica</button>`;
  if (f.estado === 'CERRADO' && f.fotos.length < 6) return `<button class="button" type="button" data-fotos="${f.id}">Agregar fotos</button>`;
  return '';
}

async function cargarLista() {
  const lista = await api('/formularios');
  document.getElementById('listas').innerHTML = SECCIONES.map((s) => {
    const items = lista.filter((f) => f.estado === s.estado);
    return `<section class="panel section-gap"><div class="panel-heading"><div><h2>${s.titulo}</h2></div>
      <span class="badge ${COLOR_ESTADO[s.estado] || 'mint'}">${String(items.length).padStart(2, '0')}</span></div>
      <div class="panel-body">${items.length ? `<div class="form-grid-cards">${items.map((f) => tarjetaFormulario(f, { acciones: accionesLab(f) })).join('')}</div>` : vacioTexto(s.vacio)}</div></section>`;
  }).join('');
}

// ---------- Acciones del laboratorio ----------
const $dlg = document.getElementById('dialogo-cierre');
let formularioActual = null;

function abrirDialogo(id, soloFotos) {
  formularioActual = { id, soloFotos };
  const $f = $dlg.querySelector('form');
  $f.reset();
  $dlg.querySelector('.form-error').hidden = true;
  $dlg.querySelector('#bloque-incidente').hidden = soloFotos;
  $dlg.querySelector('#titulo-cierre').textContent = soloFotos ? 'Agregar fotos de la práctica' : 'Cerrar práctica';
  $dlg.querySelector('#detalle-incidente').hidden = true;
  $dlg.showModal();
}

document.getElementById('listas').addEventListener('click', async (e) => {
  const aceptar = e.target.closest('[data-aceptar]');
  if (aceptar) {
    aceptar.disabled = true;
    try {
      await api(`/formularios/${aceptar.dataset.aceptar}/aceptar`, { method: 'POST' });
      toast('Formulario aceptado. El equipo quedó asignado al estudiante.');
      await cargarLista();
    } catch (err) { toast(err.message, 'error'); aceptar.disabled = false; }
    return;
  }
  const cerrar = e.target.closest('[data-cerrar]');
  if (cerrar) return abrirDialogo(cerrar.dataset.cerrar, false);
  const fotos = e.target.closest('[data-fotos]');
  if (fotos) abrirDialogo(fotos.dataset.fotos, true);
});

$dlg?.addEventListener('change', (e) => {
  if (e.target.name === 'incidente') $dlg.querySelector('#detalle-incidente').hidden = e.target.value !== 'si';
});
$dlg?.querySelector('[data-cerrar-dialogo]').addEventListener('click', () => $dlg.close());

$dlg?.querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const $f = e.target;
  const $err = $f.querySelector('.form-error');
  const btn = $f.querySelector('button[type="submit"]');
  $err.hidden = true;
  const { id, soloFotos } = formularioActual;
  const incidente = $f.incidente.value;
  if (!soloFotos && !incidente) { $err.textContent = 'Indica si hubo un incidente.'; $err.hidden = false; return; }
  const archivos = [...$f.fotos.files];
  if (soloFotos && !archivos.length) { $err.textContent = 'Elige al menos una foto.'; $err.hidden = false; return; }
  btn.disabled = true;
  try {
    for (const [i, archivo] of archivos.entries()) {
      btn.textContent = `Subiendo foto ${i + 1} de ${archivos.length}…`;
      await api(`/formularios/${id}/fotos`, { method: 'POST', body: { imagen: await imagenADataURL(archivo) } });
    }
    if (!soloFotos) {
      await api(`/formularios/${id}/cerrar`, { method: 'POST', body: { incidente: incidente === 'si', detalle: $f.detalle.value } });
    }
    $dlg.close();
    toast(soloFotos ? 'Fotos agregadas.' : 'Práctica cerrada.');
    await cargarLista();
  } catch (err) {
    $err.textContent = err.message;
    $err.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Guardar';
  }
});

// ---------- Inicio ----------
(async () => {
  try {
    if (puedeCrear) await prepararNuevo();
    await cargarLista();
  } catch (e) {
    document.getElementById('listas').innerHTML = `<div class="notice warning">${ICONOS.info}<p>No se pudieron cargar los formularios: ${esc(e.message)}</p></div>`;
  }
})();

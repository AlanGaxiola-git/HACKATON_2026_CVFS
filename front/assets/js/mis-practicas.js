// Mis prácticas (estudiante): resumen, formularios por aceptar, equipo asignado e historial con fotos
async function cargar() {
  const [r, formularios] = await Promise.all([api('/estudiante/resumen'), api('/formularios')]);
  const nivel = r.niveles.find((n) => n.nivel === r.avatar);
  const siguiente = r.niveles.find((n) => !n.desbloqueado);

  const $resumen = document.getElementById('resumen');
  $resumen.innerHTML = `
    <article class="stat"><div><span>Prácticas sin incidentes</span>${ICONOS.check}</div>
      <strong>${r.sin_incidentes}<span>prácticas</span></strong>
      <p>${siguiente ? `Te faltan <span class="mint-text">${siguiente.requiere - r.sin_incidentes}</span> para el nivel ${siguiente.nivel}` : 'Desbloqueaste todos los avatares'}</p></article>
    <article class="stat"><div><span>Con incidente</span>${ICONOS.alerta}</div>
      <strong>${r.con_incidentes}<span>prácticas</span></strong><p>No cuentan para desbloquear avatares</p></article>
    <article class="stat"><div><span>Por aceptar</span>${ICONOS.formulario}</div>
      <strong>${r.por_aceptar}<span>formularios</span></strong><p>Enviados por tu profesor</p></article>
    <article class="stat stat-avatar"><div><span>Tu avatar</span></div>
      <img src="assets/avatares/nivel-${r.avatar}.svg" alt="Avatar de nivel ${r.avatar}, ${esc(nivel?.nombre || '')}" width="72" height="77">
      <p>Nivel ${r.avatar} · ${esc(nivel?.nombre || '')}</p>
      <a class="stat-link" href="avatares.html">Cambiar avatar <span>↗</span></a></article>`;
  animarHijos($resumen);

  const porAceptar = formularios.filter((f) => f.estado === 'PENDIENTE_ESTUDIANTE');
  document.getElementById('n-pendientes').textContent = String(porAceptar.length).padStart(2, '0');
  document.getElementById('pendientes').innerHTML = porAceptar.length
    ? `<div class="form-grid-cards">${porAceptar.map((f) => tarjetaFormulario(f, {
      mostrarEstudiante: false,
      acciones: `<button class="button primary" type="button" data-enviar="${f.id}">${ICONOS.check}Aceptar y enviar al laboratorio</button>`,
    })).join('')}</div>`
    : vacioTexto('No tienes formularios por aceptar.');

  document.getElementById('equipo').innerHTML = r.equipo_asignado.length
    ? r.equipo_asignado.map((e) => `<tr>
        <td><div class="material">${iconoCategoria('EQUIPO', 'OPERATIVO')}<span><strong>${esc(e.nombre)}</strong><small>${esc([e.marca, e.modelo].filter(Boolean).join(' ') || 'Equipo')}</small></span></div></td>
        <td><code>${esc(e.codigo)}</code></td><td><strong>${numero(e.cantidad)}</strong></td>
        <td>${esc(e.practica)}<br><small class="muted">${e.fecha ? fechaCorta(e.fecha) : ''}</small></td></tr>`).join('')
    : '<tr><td colspan="4" class="muted">No tienes equipo asignado. Se asigna cuando el laboratorio acepta tu formulario.</td></tr>';

  const enviados = formularios.filter((f) => ['PENDIENTE_LABORATORIO', 'ACEPTADO'].includes(f.estado));
  document.getElementById('enviados').innerHTML = enviados.length
    ? enviados.map((f) => tarjetaFormulario(f, { mostrarEstudiante: false })).join('')
    : vacioTexto('No hay formularios en revisión ni prácticas en curso.');

  const cerradas = formularios.filter((f) => f.estado === 'CERRADO');
  document.getElementById('historial').innerHTML = cerradas.length
    ? `<div class="form-grid-cards">${cerradas.map((f) => tarjetaFormulario(f, { mostrarEstudiante: false })).join('')}</div>`
    : vacioTexto('Todavía no tienes prácticas cerradas. Aquí verás cada práctica con sus fotos.');

  ['pendientes', 'enviados', 'historial'].forEach((id) => animarHijos(document.getElementById(id)));
}

document.getElementById('pendientes').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-enviar]');
  if (!btn) return;
  btn.disabled = true;
  try {
    await api(`/formularios/${btn.dataset.enviar}/enviar`, { method: 'POST' });
    toast('Formulario aceptado y enviado al laboratorio.');
    await cargar();
  } catch (err) {
    toast(err.message, 'error');
    btn.disabled = false;
  }
});

cargar().catch((e) => {
  document.getElementById('resumen').innerHTML = `<div class="notice warning">${ICONOS.info}<p>No se pudieron cargar tus prácticas: ${esc(e.message)}</p></div>`;
});

// Avatares: requisito de cada nivel y, para el estudiante, sus niveles desbloqueados y su foto de perfil.
const plural = (n, una, varias) => `${n} ${n === 1 ? una : varias}`;

function pintarRequisitos(niveles) {
  niveles.forEach((n) => {
    const card = document.querySelector(`.nivel-${n.nivel}`);
    if (!card || card.querySelector('.nivel-req')) return;
    const req = document.createElement('p');
    req.className = 'nivel-req';
    req.textContent = n.requiere ? `Se desbloquea con ${plural(n.requiere, 'práctica', 'prácticas')} sin incidentes` : 'Disponible desde el inicio';
    card.querySelector('.nivel-barra').before(req);
  });
}

async function pintarEstudiante() {
  const r = await api('/estudiante/resumen');
  const siguiente = r.niveles.find((n) => !n.desbloqueado);
  document.getElementById('progreso').hidden = false;
  document.getElementById('progreso').innerHTML = `
    <img src="assets/avatares/nivel-${r.avatar}.svg" alt="Tu avatar actual, nivel ${r.avatar}" width="84" height="90">
    <div><h2>Llevas ${plural(r.sin_incidentes, 'práctica', 'prácticas')} sin incidentes</h2>
      <p class="muted">${siguiente
        ? `Te ${siguiente.requiere - r.sin_incidentes === 1 ? 'falta' : 'faltan'} ${plural(siguiente.requiere - r.sin_incidentes, 'práctica', 'prácticas')} sin incidentes para desbloquear el nivel ${siguiente.nivel}, ${esc(siguiente.nombre)}.`
        : 'Desbloqueaste los cinco avatares.'}
      ${r.con_incidentes ? ` Las ${plural(r.con_incidentes, 'práctica', 'prácticas')} con incidente no cuentan.` : ''}</p></div>`;

  r.niveles.forEach((n) => {
    const card = document.querySelector(`.nivel-${n.nivel}`);
    if (!card) return;
    card.classList.toggle('bloqueado', !n.desbloqueado);
    card.classList.toggle('actual', n.nivel === r.avatar);
    card.querySelector('.nivel-accion')?.remove();
    const acc = document.createElement('div');
    acc.className = 'nivel-accion';
    if (n.nivel === r.avatar) acc.innerHTML = `<span class="badge mint">${ICONOS.check} Tu foto de perfil</span>`;
    else if (n.desbloqueado) acc.innerHTML = `<button class="button" type="button" data-usar="${n.nivel}">Usar como foto de perfil</button>`;
    else acc.innerHTML = `<span class="badge violet">${ICONOS.candado} Bloqueado</span>`;
    card.append(acc);
  });
}

document.querySelector('.niveles').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-usar]');
  if (!btn) return;
  btn.disabled = true;
  try {
    const { avatar } = await api('/estudiante/avatar', { method: 'PUT', body: { nivel: Number(btn.dataset.usar) } });
    ponerAvatar(avatar);
    toast('Foto de perfil actualizada.');
    await pintarEstudiante();
  } catch (err) {
    toast(err.message, 'error');
    btn.disabled = false;
  }
});

(async () => {
  try {
    pintarRequisitos(await api('/avatares/niveles'));
    if (esEstudiante) await pintarEstudiante();
  } catch (e) {
    toast(`No se pudieron cargar los niveles: ${e.message}`, 'error');
  }
})();

// Renta de bata. El estudiante la solicita; el laboratorio la entrega, registra la devolución o la rechaza.
const TALLAS = { CH: 'Chica', M: 'Mediana', G: 'Grande', XG: 'Extra grande' };

function accionesBata(b) {
  if (!esLab) return '';
  if (b.estado === 'SOLICITADA') {
    return `<button class="button primary" type="button" data-bata="${b.id}" data-estado="ENTREGADA">Entregar</button>
      <button class="button peligro" type="button" data-bata="${b.id}" data-estado="RECHAZADA">Rechazar</button>`;
  }
  if (b.estado === 'ENTREGADA') return `<button class="button" type="button" data-bata="${b.id}" data-estado="DEVUELTA">Registrar devolución</button>`;
  return '';
}

async function cargar() {
  const batas = await api('/batas');
  const conEstudiante = !esEstudiante;
  document.getElementById('cabecera-batas').innerHTML = `<tr>${conEstudiante ? '<th>Estudiante</th>' : ''}<th>Talla</th><th>Fecha de uso</th><th>Práctica</th><th>Estado</th><th>Solicitada</th>${esLab ? '<th>Acción</th>' : ''}</tr>`;
  const cols = 5 + (conEstudiante ? 1 : 0) + (esLab ? 1 : 0);
  const $t = document.getElementById('batas');
  $t.innerHTML = batas.length
    ? batas.map((b) => `<tr>
        ${conEstudiante ? `<td><strong>${esc(b.estudiante)}</strong></td>` : ''}
        <td>${esc(TALLAS[b.talla] || b.talla)} <span class="muted">(${esc(b.talla)})</span></td>
        <td>${b.fecha_uso ? fechaCorta(b.fecha_uso) : '—'}</td>
        <td>${esc(b.practica || '—')}${b.notas ? `<br><small class="muted">${esc(b.notas)}</small>` : ''}</td>
        <td>${badgeEstado(b.estado)}${b.atendido_por ? `<br><small class="muted">por ${esc(b.atendido_por)}</small>` : ''}</td>
        <td>${fechaCorta(b.solicitado, true)}</td>
        ${esLab ? `<td><div class="ficha-acciones">${accionesBata(b)}</div></td>` : ''}</tr>`).join('')
    : `<tr><td colspan="${cols}" class="muted">${esEstudiante ? 'Todavía no has solicitado una bata.' : 'No hay solicitudes de bata.'}</td></tr>`;
  animarHijos($t);
}

document.getElementById('form-bata')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const $f = e.target;
  const $err = $f.querySelector('.form-error');
  $err.hidden = true;
  const btn = $f.querySelector('button[type="submit"]');
  btn.disabled = true;
  try {
    await api('/batas', { method: 'POST', body: {
      talla: $f.talla.value, fecha_uso: $f.fecha_uso.value || null, practica: $f.practica.value, notas: $f.notas.value,
    } });
    toast('Solicitud de bata enviada al laboratorio.');
    $f.reset();
    await cargar();
  } catch (err) {
    $err.textContent = err.message;
    $err.hidden = false;
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('batas').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-bata]');
  if (!btn) return;
  btn.disabled = true;
  try {
    await api(`/batas/${btn.dataset.bata}/estado`, { method: 'POST', body: { estado: btn.dataset.estado } });
    toast(`Renta marcada como ${et(btn.dataset.estado).toLowerCase()}.`);
    await cargar();
  } catch (err) {
    toast(err.message, 'error');
    btn.disabled = false;
  }
});

cargar().catch((e) => {
  document.getElementById('batas').innerHTML = `<tr><td colspan="7" class="muted">No se pudieron cargar las solicitudes: ${esc(e.message)}</td></tr>`;
});

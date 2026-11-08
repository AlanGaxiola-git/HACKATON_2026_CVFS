// Piezas compartidas de formularios de práctica: tarjeta, artículos, fotos y carga de imágenes.

function fechaPractica(f) {
  return f.fecha ? fechaCorta(f.fecha) : 'Sin fecha';
}

function listaArticulos(articulos) {
  return `<ul class="form-articulos">${articulos.map((a) => `<li>
    <span><code>${esc(a.codigo)}</code> ${esc(a.nombre)} <small class="muted">${esc(et(a.clase))}</small></span>
    <strong>${numero(a.cantidad)} ${esc(a.unidad)}</strong></li>`).join('')}</ul>`;
}

function galeriaFotos(fotos, practica) {
  if (!fotos.length) return '';
  return `<div class="galeria-fotos">${fotos.map((url, i) => `<a href="${esc(url)}" target="_blank" rel="noopener">
    <img src="${esc(url)}" alt="Foto ${i + 1} de la práctica ${esc(practica)}" loading="lazy"></a>`).join('')}</div>`;
}

function resultadoPractica(f) {
  if (f.estado !== 'CERRADO') return '';
  return f.incidente
    ? `<div class="notice warning resultado">${ICONOS.alerta}<p><strong>Práctica con incidente.</strong> ${esc(f.incidente_detalle || '')}</p></div>`
    : `<p class="resultado-ok">${ICONOS.check} Práctica cerrada sin incidentes · ${fechaCorta(f.cerrado, true)}</p>`;
}

// Tarjeta de formulario. `acciones` es HTML con los botones que corresponden al rol.
function tarjetaFormulario(f, { acciones = '', mostrarEstudiante = true } = {}) {
  const quien = [`Profesor: ${esc(f.profesor)}`, mostrarEstudiante ? `Estudiante: ${esc(f.estudiante)}` : ''].filter(Boolean).join(' · ');
  return `<article class="form-card" data-id="${f.id}">
    <div class="card-top"><span class="overline">Formulario ${f.id} · ${fechaPractica(f)}</span>${badgeEstado(f.estado)}</div>
    <h3>${esc(f.practica)}</h3>
    <p class="muted">${quien}</p>
    ${listaArticulos(f.articulos)}
    ${f.notas ? `<p class="form-notas">${esc(f.notas)}</p>` : ''}
    ${resultadoPractica(f)}
    ${galeriaFotos(f.fotos, f.practica)}
    ${acciones ? `<div class="ficha-acciones">${acciones}</div>` : ''}
  </article>`;
}

function vacioTexto(t) {
  return `<p class="muted vacio">${esc(t)}</p>`;
}

// Reduce la foto a 1600 px y la convierte a JPEG antes de subirla (menos de 4 MB)
function imagenADataURL(archivo, maximo = 1600) {
  return new Promise((resolve, reject) => {
    if (!/^image\//.test(archivo.type)) return reject(new Error(`«${archivo.name}» no es una imagen`));
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, maximo / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * escala);
      c.height = Math.round(img.height * escala);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`No se pudo leer «${archivo.name}»`)); };
    img.src = url;
  });
}

// Rol Estudiante: formularios de materiales de práctica, equipo asignado, historial con fotos,
// avatares por prácticas sin incidentes y renta de bata.
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const express = require('express');
const db = require('../db');
const { HttpError } = require('../errors');
const { requiereRol, requiereSesion } = require('../auth');
const { texto, textoRequerido, fecha, opcion } = require('../validacion');
const { NIVELES, nivelesDesbloqueados } = require('../niveles');

const router = express.Router();
const DIR_FOTOS = path.join(__dirname, '..', '..', 'uploads', 'practicas');
const MAX_FOTOS = 6;
const MAX_BYTES_FOTO = 4 * 1024 * 1024;

const nombreDe = (req) => req.usuario.nombre;

// ---------- Estudiantes ----------
router.get('/estudiantes', requiereSesion('profesor', 'administrador', 'laboratorio'), async (_req, res) => {
  const [rows] = await db.query(
    "SELECT id, usuario, nombre FROM usuarios WHERE rol = 'ESTUDIANTE' AND activo = 1 ORDER BY nombre",
  );
  res.json({ data: rows });
});

// ---------- Formularios de materiales ----------
// Carga los artículos y fotos de una lista de formularios
async function completar(formularios) {
  if (!formularios.length) return formularios;
  const ids = formularios.map((f) => f.id);
  const [arts] = await db.query(
    `SELECT fa.formulario_id, fa.clase, fa.articulo_id, fa.cantidad,
            COALESCE(m.codigo, e.codigo) AS codigo, COALESCE(m.nombre, e.nombre) AS nombre,
            IF(fa.clase = 'MATERIAL', m.unidad, IF(fa.cantidad = 1, 'unidad', 'unidades')) AS unidad
       FROM formulario_articulos fa
       LEFT JOIN materiales m ON fa.clase = 'MATERIAL' AND m.id = fa.articulo_id
       LEFT JOIN equipos e ON fa.clase = 'EQUIPO' AND e.id = fa.articulo_id
      WHERE fa.formulario_id IN (?) ORDER BY fa.clase DESC, codigo`,
    [ids],
  );
  const [fotos] = await db.query(
    'SELECT formulario_id, archivo FROM practica_fotos WHERE formulario_id IN (?) ORDER BY id',
    [ids],
  );
  return formularios.map((f) => ({
    ...f,
    incidente: f.incidente === null ? null : Boolean(f.incidente),
    articulos: arts.filter((a) => a.formulario_id === f.id).map(({ formulario_id, ...a }) => a),
    fotos: fotos.filter((x) => x.formulario_id === f.id).map((x) => `/fotos-practica/${x.archivo}`),
  }));
}

const SELECT_FORM = `SELECT f.id, f.practica, f.fecha, f.profesor, f.estudiante_id, u.nombre AS estudiante,
    f.notas, f.estado, f.enviado_laboratorio, f.aceptado, f.aceptado_por, f.cerrado, f.incidente,
    f.incidente_detalle, f.creado
  FROM formularios_practica f JOIN usuarios u ON u.id = f.estudiante_id`;

router.get('/formularios', requiereSesion('estudiante', 'profesor', 'laboratorio', 'administrador'), async (req, res) => {
  const where = [];
  const params = [];
  if (req.usuario.rol === 'estudiante') { where.push('f.estudiante_id = ?'); params.push(req.usuario.id); }
  if (req.usuario.rol === 'profesor') { where.push('f.profesor = ?'); params.push(nombreDe(req)); }
  if (req.query.estado) {
    where.push('f.estado = ?');
    params.push(opcion(req.query.estado, ['PENDIENTE_ESTUDIANTE', 'PENDIENTE_LABORATORIO', 'ACEPTADO', 'CERRADO'], 'Estado'));
  }
  const sql = SELECT_FORM + (where.length ? ` WHERE ${where.join(' AND ')}` : '') + ' ORDER BY f.creado DESC, f.id DESC';
  const [rows] = await db.query(sql, params);
  res.json({ data: await completar(rows) });
});

async function obtenerFormulario(id) {
  const [rows] = await db.query(SELECT_FORM + ' WHERE f.id = ?', [Number(id) || 0]);
  if (!rows.length) throw new HttpError(404, 'El formulario no existe');
  return rows[0];
}

// El profesor (o coordinación) envía el formulario de materiales al estudiante
router.post('/formularios', requiereSesion('profesor', 'administrador'), async (req, res) => {
  const b = req.body || {};
  const practica = textoRequerido(b.practica, 150, 'La práctica');
  const fechaPractica = fecha(b.fecha, false, 'La fecha de la práctica');
  const notas = texto(b.notas, 500, 'Las notas');
  const [est] = await db.query(
    "SELECT id FROM usuarios WHERE id = ? AND rol = 'ESTUDIANTE' AND activo = 1",
    [Number(b.estudiante_id) || 0],
  );
  if (!est.length) throw new HttpError(400, 'Elige un estudiante válido');
  const articulos = Array.isArray(b.articulos) ? b.articulos : [];
  if (!articulos.length) throw new HttpError(400, 'Agrega al menos un material o equipo');
  if (articulos.length > 30) throw new HttpError(400, 'Máximo 30 artículos por formulario');

  const limpios = [];
  for (const a of articulos) {
    const clase = opcion(a.clase, ['MATERIAL', 'EQUIPO'], 'El tipo de artículo');
    const cantidad = Number(a.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) throw new HttpError(400, 'Cada cantidad debe ser mayor a 0');
    if (clase === 'EQUIPO' && !Number.isInteger(cantidad)) throw new HttpError(400, 'Los equipos se piden en unidades enteras');
    const tabla = clase === 'MATERIAL' ? 'materiales' : 'equipos';
    const [r] = await db.query(`SELECT id FROM ${tabla} WHERE id = ? AND activo = 1`, [Number(a.articulo_id) || 0]);
    if (!r.length) throw new HttpError(400, 'Uno de los artículos no existe o está dado de baja');
    limpios.push([clase, r[0].id, cantidad]);
  }

  const con = await db.getConnection();
  try {
    await con.beginTransaction();
    const [r] = await con.query(
      'INSERT INTO formularios_practica (practica, fecha, profesor, estudiante_id, notas) VALUES (?, ?, ?, ?, ?)',
      [practica, fechaPractica, nombreDe(req), est[0].id, notas],
    );
    await con.query(
      'INSERT INTO formulario_articulos (formulario_id, clase, articulo_id, cantidad) VALUES ?',
      [limpios.map((a) => [r.insertId, ...a])],
    );
    await con.commit();
    const [creado] = await completar([await obtenerFormulario(r.insertId)]);
    res.status(201).json({ data: creado });
  } catch (e) {
    await con.rollback();
    throw e;
  } finally {
    con.release();
  }
});

// Cambia el estado verificando el estado actual (evita dobles clics y carreras)
async function avanzar(id, desde, sets, params) {
  const [r] = await db.query(
    `UPDATE formularios_practica SET ${sets} WHERE id = ? AND estado = ?`,
    [...params, id, desde],
  );
  if (!r.affectedRows) throw new HttpError(409, 'El formulario ya cambió de estado. Actualiza la página.');
  const [f] = await completar([await obtenerFormulario(id)]);
  return f;
}

// El estudiante acepta el formulario y lo envía al laboratorio
router.post('/formularios/:id/enviar', requiereRol('estudiante'), async (req, res) => {
  const f = await obtenerFormulario(req.params.id);
  if (f.estudiante_id !== req.usuario.id) throw new HttpError(403, 'Este formulario es de otro estudiante');
  if (f.estado !== 'PENDIENTE_ESTUDIANTE') throw new HttpError(409, 'Este formulario ya fue enviado');
  res.json({ data: await avanzar(f.id, 'PENDIENTE_ESTUDIANTE', "estado = 'PENDIENTE_LABORATORIO', enviado_laboratorio = NOW()", []) });
});

// La laboratorista acepta el formulario: el equipo queda asignado al estudiante
router.post('/formularios/:id/aceptar', requiereRol('laboratorio'), async (req, res) => {
  const f = await obtenerFormulario(req.params.id);
  if (f.estado !== 'PENDIENTE_LABORATORIO') throw new HttpError(409, 'Solo se aceptan formularios enviados por el estudiante');
  res.json({ data: await avanzar(f.id, 'PENDIENTE_LABORATORIO', "estado = 'ACEPTADO', aceptado = NOW(), aceptado_por = ?", [nombreDe(req)]) });
});

// La laboratorista cierra la práctica: con o sin incidente
router.post('/formularios/:id/cerrar', requiereRol('laboratorio'), async (req, res) => {
  const f = await obtenerFormulario(req.params.id);
  if (f.estado !== 'ACEPTADO') throw new HttpError(409, 'Solo se cierran prácticas con formulario aceptado');
  if (typeof req.body?.incidente !== 'boolean') throw new HttpError(400, 'Indica si hubo un incidente');
  const incidente = req.body.incidente;
  const detalle = incidente ? textoRequerido(req.body.detalle, 500, 'La descripción del incidente') : null;
  res.json({ data: await avanzar(f.id, 'ACEPTADO', "estado = 'CERRADO', cerrado = NOW(), incidente = ?, incidente_detalle = ?", [incidente ? 1 : 0, detalle]) });
});

// Fotos de la práctica (una por petición, como data URL). Se guardan con nombre aleatorio.
const FIRMAS = [
  { ext: 'jpg', ok: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', ok: (b) => b.slice(0, 4).toString('hex') === '89504e47' },
  { ext: 'webp', ok: (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' },
];
router.post('/formularios/:id/fotos', requiereRol('laboratorio'), async (req, res) => {
  const f = await obtenerFormulario(req.params.id);
  if (!['ACEPTADO', 'CERRADO'].includes(f.estado)) throw new HttpError(409, 'Las fotos se agregan a prácticas aceptadas o cerradas');
  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM practica_fotos WHERE formulario_id = ?', [f.id]);
  if (n >= MAX_FOTOS) throw new HttpError(409, `Máximo ${MAX_FOTOS} fotos por práctica`);
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.imagen || ''));
  if (!m) throw new HttpError(400, 'La foto debe ser JPG, PNG o WEBP');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_BYTES_FOTO) throw new HttpError(413, 'Cada foto debe pesar menos de 4 MB');
  const tipo = FIRMAS.find((t) => t.ok(buf));
  if (!tipo) throw new HttpError(400, 'El archivo no es una imagen válida');
  const archivo = `${crypto.randomBytes(16).toString('hex')}.${tipo.ext}`;
  await fs.mkdir(DIR_FOTOS, { recursive: true });
  await fs.writeFile(path.join(DIR_FOTOS, archivo), buf);
  await db.query('INSERT INTO practica_fotos (formulario_id, archivo) VALUES (?, ?)', [f.id, archivo]);
  const [act] = await completar([await obtenerFormulario(f.id)]);
  res.status(201).json({ data: act });
});

// ---------- Resumen del estudiante y avatar ----------
router.get('/avatares/niveles', (_req, res) => res.json({ data: NIVELES }));

router.get('/estudiante/resumen', requiereRol('estudiante'), async (req, res) => {
  const id = req.usuario.id;
  const [[conteo]] = await db.query(
    `SELECT SUM(estado = 'CERRADO' AND incidente = 0) AS sin_incidentes,
            SUM(estado = 'CERRADO' AND incidente = 1) AS con_incidentes,
            SUM(estado = 'PENDIENTE_ESTUDIANTE') AS por_aceptar
       FROM formularios_practica WHERE estudiante_id = ?`,
    [id],
  );
  const [[u]] = await db.query('SELECT avatar FROM usuarios WHERE id = ?', [id]);
  const sin = Number(conteo.sin_incidentes) || 0;
  const desbloqueados = nivelesDesbloqueados(sin);
  const [equipo] = await db.query(
    `SELECT e.codigo, e.nombre, e.marca, e.modelo, fa.cantidad, f.practica, f.fecha, f.id AS formulario_id
       FROM formularios_practica f
       JOIN formulario_articulos fa ON fa.formulario_id = f.id AND fa.clase = 'EQUIPO'
       JOIN equipos e ON e.id = fa.articulo_id
      WHERE f.estudiante_id = ? AND f.estado = 'ACEPTADO'
      ORDER BY f.fecha, e.codigo`,
    [id],
  );
  res.json({
    data: {
      sin_incidentes: sin,
      con_incidentes: Number(conteo.con_incidentes) || 0,
      por_aceptar: Number(conteo.por_aceptar) || 0,
      avatar: desbloqueados.includes(u.avatar) ? u.avatar : 1,
      niveles: NIVELES.map((n) => ({ ...n, desbloqueado: desbloqueados.includes(n.nivel) })),
      equipo_asignado: equipo,
    },
  });
});

router.put('/estudiante/avatar', requiereRol('estudiante'), async (req, res) => {
  const nivel = Number(req.body?.nivel);
  if (!NIVELES.some((n) => n.nivel === nivel)) throw new HttpError(400, 'Nivel de avatar inválido');
  const [[conteo]] = await db.query(
    "SELECT COUNT(*) AS n FROM formularios_practica WHERE estudiante_id = ? AND estado = 'CERRADO' AND incidente = 0",
    [req.usuario.id],
  );
  if (!nivelesDesbloqueados(Number(conteo.n)).includes(nivel)) throw new HttpError(403, 'Ese avatar todavía está bloqueado');
  await db.query('UPDATE usuarios SET avatar = ? WHERE id = ?', [nivel, req.usuario.id]);
  res.json({ data: { avatar: nivel } });
});

// ---------- Renta de bata ----------
router.get('/batas', requiereSesion('estudiante', 'laboratorio', 'administrador'), async (req, res) => {
  let sql = `SELECT b.id, b.estudiante_id, u.nombre AS estudiante, b.talla, b.fecha_uso, b.practica, b.notas,
                    b.estado, b.solicitado, b.actualizado, b.atendido_por
               FROM rentas_bata b JOIN usuarios u ON u.id = b.estudiante_id`;
  const params = [];
  if (req.usuario.rol === 'estudiante') { sql += ' WHERE b.estudiante_id = ?'; params.push(req.usuario.id); }
  const [rows] = await db.query(sql + ' ORDER BY b.solicitado DESC, b.id DESC', params);
  res.json({ data: rows });
});

router.post('/batas', requiereRol('estudiante'), async (req, res) => {
  const b = req.body || {};
  const talla = opcion(b.talla, ['CH', 'M', 'G', 'XG'], 'La talla');
  const fechaUso = fecha(b.fecha_uso, false, 'La fecha de uso');
  const practica = texto(b.practica, 150, 'La práctica');
  const notas = texto(b.notas, 300, 'Las notas');
  const [[abiertas]] = await db.query(
    "SELECT COUNT(*) AS n FROM rentas_bata WHERE estudiante_id = ? AND estado IN ('SOLICITADA', 'ENTREGADA')",
    [req.usuario.id],
  );
  if (abiertas.n >= 2) throw new HttpError(409, 'Ya tienes dos rentas de bata abiertas. Devuelve una antes de pedir otra.');
  const [r] = await db.query(
    'INSERT INTO rentas_bata (estudiante_id, talla, fecha_uso, practica, notas) VALUES (?, ?, ?, ?, ?)',
    [req.usuario.id, talla, fechaUso, practica, notas],
  );
  res.status(201).json({ data: { id: r.insertId } });
});

// Transiciones permitidas de la renta
const TRANSICIONES = { SOLICITADA: ['ENTREGADA', 'RECHAZADA'], ENTREGADA: ['DEVUELTA'] };
router.post('/batas/:id/estado', requiereRol('laboratorio'), async (req, res) => {
  const nuevo = opcion(req.body?.estado, ['ENTREGADA', 'DEVUELTA', 'RECHAZADA'], 'El estado');
  const [rows] = await db.query('SELECT estado FROM rentas_bata WHERE id = ?', [Number(req.params.id) || 0]);
  if (!rows.length) throw new HttpError(404, 'La solicitud no existe');
  const actual = rows[0].estado;
  if (!(TRANSICIONES[actual] || []).includes(nuevo)) throw new HttpError(409, `Una renta ${actual.toLowerCase()} no puede pasar a ${nuevo.toLowerCase()}`);
  const [r] = await db.query(
    'UPDATE rentas_bata SET estado = ?, actualizado = NOW(), atendido_por = ? WHERE id = ? AND estado = ?',
    [nuevo, nombreDe(req), Number(req.params.id), actual],
  );
  if (!r.affectedRows) throw new HttpError(409, 'La solicitud ya cambió de estado. Actualiza la página.');
  res.json({ data: { id: Number(req.params.id), estado: nuevo } });
});

module.exports = router;

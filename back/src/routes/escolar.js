// Catálogos escolares, cuentas, alumnos y equipos de trabajo de alumnos
const crypto = require('crypto');
const express = require('express');
const db = require('../db');
const { HttpError } = require('../errors');
const { requiereRol, requiereSesion, cifrarPassword } = require('../auth');
const { textoRequerido, texto, opcion } = require('../validacion');
const { idParam, transaccion } = require('../comun');

const router = express.Router();
const soloAdmin = requiereRol('administrador');
const gestores = requiereRol('profesor', 'administrador');
const consultores = requiereRol('profesor', 'administrador', 'laboratorio');

// El profesor solo administra alumnos y equipos de los grupos a los que da clase
async function validarGrupo(usuario, grupoId, conn = db) {
  const [[g]] = await conn.query('SELECT id, nombre FROM grupos WHERE id = ? AND activo = 1', [grupoId]);
  if (!g) throw new HttpError(404, 'El grupo no existe');
  if (usuario.rol === 'profesor') {
    const [[c]] = await conn.query('SELECT 1 AS ok FROM clases WHERE profesor_id = ? AND grupo_id = ? LIMIT 1', [usuario.id, grupoId]);
    if (!c) throw new HttpError(403, 'Solo puedes administrar los grupos a los que das clase');
  }
  return g;
}

function validarUsuarioNuevo(u) {
  if (!/^[a-z0-9._-]{3,40}$/.test(u)) throw new HttpError(400, 'El usuario debe tener 3 a 40 caracteres: letras, números, punto, guion o guion bajo');
  return u;
}

// ---------- Grupos, materias y clases ----------
router.get('/grupos', requiereSesion, async (_req, res) => {
  const [rows] = await db.query('SELECT id, nombre, turno FROM grupos WHERE activo = 1 ORDER BY nombre');
  res.json({ data: rows });
});

router.post('/grupos', soloAdmin, async (req, res) => {
  const nombre = textoRequerido(req.body?.nombre, 30, 'El nombre del grupo');
  const turno = opcion(req.body?.turno, ['MATUTINO', 'VESPERTINO'], 'Turno');
  const [r] = await db.query('INSERT INTO grupos (nombre, turno) VALUES (?, ?)', [nombre, turno]);
  res.status(201).json({ data: { id: r.insertId, nombre, turno } });
});

router.get('/materias', requiereSesion, async (_req, res) => {
  const [rows] = await db.query('SELECT id, nombre FROM materias WHERE activo = 1 ORDER BY nombre');
  res.json({ data: rows });
});

router.post('/materias', soloAdmin, async (req, res) => {
  const nombre = textoRequerido(req.body?.nombre, 120, 'El nombre de la materia');
  const [r] = await db.query('INSERT INTO materias (nombre) VALUES (?)', [nombre]);
  res.status(201).json({ data: { id: r.insertId, nombre } });
});

// El profesor ve sus clases (para elegir grupo y materia en la solicitud); el admin, todas
router.get('/clases', consultores, async (req, res) => {
  const params = [];
  let filtro = '';
  if (req.usuario.rol === 'profesor') { filtro = 'WHERE c.profesor_id = ?'; params.push(req.usuario.id); }
  const [rows] = await db.query(
    `SELECT c.id, c.profesor_id, u.nombre AS profesor, c.grupo_id, g.nombre AS grupo, g.turno, c.materia_id, m.nombre AS materia
       FROM clases c JOIN usuarios u ON u.id = c.profesor_id JOIN grupos g ON g.id = c.grupo_id JOIN materias m ON m.id = c.materia_id
       ${filtro} ORDER BY g.nombre, m.nombre`,
    params,
  );
  res.json({ data: rows });
});

router.post('/clases', soloAdmin, async (req, res) => {
  const profesorId = idParam(req.body?.profesor_id, 'profesor_id');
  const [[p]] = await db.query("SELECT id FROM usuarios WHERE id = ? AND rol = 'PROFESOR' AND activo = 1", [profesorId]);
  if (!p) throw new HttpError(404, 'El profesor no existe');
  const [r] = await db.query(
    'INSERT INTO clases (profesor_id, grupo_id, materia_id) VALUES (?, ?, ?)',
    [profesorId, idParam(req.body?.grupo_id, 'grupo_id'), idParam(req.body?.materia_id, 'materia_id')],
  );
  res.status(201).json({ data: { id: r.insertId } });
});

router.delete('/clases/:id', soloAdmin, async (req, res) => {
  const [r] = await db.query('DELETE FROM clases WHERE id = ?', [idParam(req.params.id)]);
  if (!r.affectedRows) throw new HttpError(404, 'La clase no existe');
  res.json({ data: { ok: true } });
});

// ---------- Cuentas de personal (solo administrador) ----------
router.get('/usuarios', soloAdmin, async (req, res) => {
  const params = [];
  let filtro = '';
  if (req.query.rol) { filtro = 'WHERE rol = ?'; params.push(opcion(req.query.rol, ['PROFESOR', 'ADMINISTRADOR', 'LABORATORIO', 'ALUMNO'], 'Rol')); }
  const [rows] = await db.query(
    `SELECT id, usuario, nombre, LOWER(rol) AS rol, activo, puntos_conducta, ultimo_acceso, creado FROM usuarios ${filtro} ORDER BY rol, nombre`,
    params,
  );
  res.json({ data: rows });
});

router.post('/usuarios', soloAdmin, async (req, res) => {
  const b = req.body || {};
  const usuario = validarUsuarioNuevo(String(b.usuario || '').trim().toLowerCase());
  const nombre = textoRequerido(b.nombre, 100, 'El nombre');
  const rol = opcion(b.rol, ['PROFESOR', 'ADMINISTRADOR', 'LABORATORIO'], 'Rol (los alumnos se dan de alta en /alumnos)');
  const password = String(b.password || '');
  if (password.length < 8) throw new HttpError(400, 'La contraseña debe tener al menos 8 caracteres');
  const [r] = await db.query(
    'INSERT INTO usuarios (usuario, nombre, password_hash, rol) VALUES (?, ?, ?, ?)',
    [usuario, nombre, cifrarPassword(password), rol],
  );
  res.status(201).json({ data: { id: r.insertId, usuario, nombre, rol: rol.toLowerCase() } });
});

router.patch('/usuarios/:id', soloAdmin, async (req, res) => {
  const id = idParam(req.params.id);
  if (id === req.usuario.id) throw new HttpError(409, 'No puedes desactivar tu propia cuenta');
  const activo = req.body?.activo ? 1 : 0;
  const [r] = await db.query('UPDATE usuarios SET activo = ? WHERE id = ?', [activo, id]);
  if (!r.affectedRows) throw new HttpError(404, 'El usuario no existe');
  res.json({ data: { id, activo } });
});

// ---------- Alumnos (alta por profesor o administrador) ----------
const SQL_ALUMNOS = `SELECT u.id, u.usuario, u.nombre, u.activo, u.puntos_conducta, u.avatar, a.matricula,
       a.grupo_id, g.nombre AS grupo, a.equipo_trabajo_id, et.nombre AS equipo_trabajo
  FROM alumnos a JOIN usuarios u ON u.id = a.usuario_id
  LEFT JOIN grupos g ON g.id = a.grupo_id
  LEFT JOIN equipos_trabajo et ON et.id = a.equipo_trabajo_id`;

router.get('/grupos/:id/alumnos', consultores, async (req, res) => {
  const grupoId = idParam(req.params.id);
  if (req.usuario.rol !== 'laboratorio') await validarGrupo(req.usuario, grupoId);
  const [rows] = await db.query(`${SQL_ALUMNOS} WHERE a.grupo_id = ? ORDER BY u.nombre`, [grupoId]);
  res.json({ data: rows });
});

router.post('/alumnos', gestores, async (req, res) => {
  const b = req.body || {};
  const matricula = String(b.matricula || '').trim().toLowerCase();
  if (!/^[a-z0-9-]{3,20}$/.test(matricula)) throw new HttpError(400, 'La matrícula debe tener 3 a 20 letras, números o guiones');
  const nombre = textoRequerido(b.nombre, 100, 'El nombre del alumno');
  const grupoId = idParam(b.grupo_id, 'grupo_id');
  await validarGrupo(req.usuario, grupoId);
  // Si no se da contraseña se genera una temporal (se muestra solo esta vez)
  let password = String(b.password || '');
  const generada = !password;
  if (generada) password = crypto.randomBytes(6).toString('base64url');
  if (password.length < 8) throw new HttpError(400, 'La contraseña debe tener al menos 8 caracteres');

  const id = await transaccion(async (conn) => {
    const [r] = await conn.query(
      "INSERT INTO usuarios (usuario, nombre, password_hash, rol) VALUES (?, ?, ?, 'ALUMNO')",
      [matricula, nombre, cifrarPassword(password)],
    );
    await conn.query('INSERT INTO alumnos (usuario_id, matricula, grupo_id) VALUES (?, ?, ?)', [r.insertId, matricula, grupoId]);
    return r.insertId;
  });
  res.status(201).json({ data: { id, usuario: matricula, matricula, nombre, grupo_id: grupoId, password_temporal: generada ? password : undefined } });
});

// Cambiar nombre o grupo (al cambiar de grupo sale de su equipo)
router.patch('/alumnos/:id', gestores, async (req, res) => {
  const id = idParam(req.params.id);
  const [[al]] = await db.query('SELECT usuario_id, grupo_id FROM alumnos WHERE usuario_id = ?', [id]);
  if (!al) throw new HttpError(404, 'El alumno no existe');
  if (al.grupo_id) await validarGrupo(req.usuario, al.grupo_id);
  const b = req.body || {};
  await transaccion(async (conn) => {
    if (b.nombre !== undefined) await conn.query('UPDATE usuarios SET nombre = ? WHERE id = ?', [textoRequerido(b.nombre, 100, 'El nombre'), id]);
    if (b.grupo_id !== undefined) {
      const grupoId = idParam(b.grupo_id, 'grupo_id');
      await validarGrupo(req.usuario, grupoId, conn);
      if (grupoId !== al.grupo_id) await conn.query('UPDATE alumnos SET grupo_id = ?, equipo_trabajo_id = NULL WHERE usuario_id = ?', [grupoId, id]);
    }
  });
  const [[fila]] = await db.query(`${SQL_ALUMNOS} WHERE a.usuario_id = ?`, [id]);
  res.json({ data: fila });
});

// ---------- Equipos de trabajo de alumnos ----------
async function equiposConMiembros(where, params) {
  const [equipos] = await db.query(
    `SELECT et.id, et.nombre, et.grupo_id, g.nombre AS grupo, et.creado
       FROM equipos_trabajo et JOIN grupos g ON g.id = et.grupo_id WHERE ${where} ORDER BY g.nombre, et.nombre`,
    params,
  );
  if (!equipos.length) return [];
  const [miembros] = await db.query(
    `SELECT a.equipo_trabajo_id, u.id, u.nombre, a.matricula, u.puntos_conducta, u.avatar
       FROM alumnos a JOIN usuarios u ON u.id = a.usuario_id
      WHERE a.equipo_trabajo_id IN (?) ORDER BY u.nombre`,
    [equipos.map((e) => e.id)],
  );
  return equipos.map((e) => ({ ...e, miembros: miembros.filter((m) => m.equipo_trabajo_id === e.id).map(({ equipo_trabajo_id, ...m }) => m) }));
}

async function obtenerEquipo(usuario, id) {
  const [[et]] = await db.query('SELECT id, grupo_id, nombre FROM equipos_trabajo WHERE id = ?', [id]);
  if (!et) throw new HttpError(404, 'El equipo no existe');
  await validarGrupo(usuario, et.grupo_id);
  return et;
}

router.get('/equipos-trabajo', consultores, async (req, res) => {
  const grupoId = idParam(req.query.grupo_id, 'grupo_id');
  if (req.usuario.rol !== 'laboratorio') await validarGrupo(req.usuario, grupoId);
  res.json({ data: await equiposConMiembros('et.grupo_id = ?', [grupoId]) });
});

// El alumno ve su equipo y sus compañeros
router.get('/mi-equipo', requiereRol('alumno'), async (req, res) => {
  const [[a]] = await db.query('SELECT equipo_trabajo_id FROM alumnos WHERE usuario_id = ?', [req.usuario.id]);
  if (!a?.equipo_trabajo_id) return res.json({ data: null });
  const [equipo] = await equiposConMiembros('et.id = ?', [a.equipo_trabajo_id]);
  res.json({ data: equipo || null });
});

router.post('/equipos-trabajo', gestores, async (req, res) => {
  const grupoId = idParam(req.body?.grupo_id, 'grupo_id');
  await validarGrupo(req.usuario, grupoId);
  const nombre = textoRequerido(req.body?.nombre, 40, 'El nombre del equipo');
  const [r] = await db.query('INSERT INTO equipos_trabajo (grupo_id, nombre, creado_por) VALUES (?, ?, ?)', [grupoId, nombre, req.usuario.id]);
  res.status(201).json({ data: { id: r.insertId, grupo_id: grupoId, nombre, miembros: [] } });
});

router.put('/equipos-trabajo/:id', gestores, async (req, res) => {
  const et = await obtenerEquipo(req.usuario, idParam(req.params.id));
  const nombre = textoRequerido(req.body?.nombre, 40, 'El nombre del equipo');
  await db.query('UPDATE equipos_trabajo SET nombre = ? WHERE id = ?', [nombre, et.id]);
  res.json({ data: { ...et, nombre } });
});

router.delete('/equipos-trabajo/:id', gestores, async (req, res) => {
  const et = await obtenerEquipo(req.usuario, idParam(req.params.id));
  const [[v]] = await db.query('SELECT COUNT(*) AS n FROM vales_material WHERE equipo_trabajo_id = ?', [et.id]);
  if (v.n) throw new HttpError(409, 'Este equipo ya tiene vales de material registrados; no se puede borrar. Puedes quitar a sus alumnos.');
  await db.query('DELETE FROM equipos_trabajo WHERE id = ?', [et.id]); // los alumnos quedan sin equipo (ON DELETE SET NULL)
  res.json({ data: { ok: true } });
});

router.post('/equipos-trabajo/:id/alumnos', gestores, async (req, res) => {
  const et = await obtenerEquipo(req.usuario, idParam(req.params.id));
  const alumnoId = idParam(req.body?.alumno_id, 'alumno_id');
  const [[al]] = await db.query('SELECT grupo_id FROM alumnos WHERE usuario_id = ?', [alumnoId]);
  if (!al) throw new HttpError(404, 'El alumno no existe');
  if (al.grupo_id !== et.grupo_id) throw new HttpError(409, 'El alumno pertenece a otro grupo');
  await db.query('UPDATE alumnos SET equipo_trabajo_id = ? WHERE usuario_id = ?', [et.id, alumnoId]);
  const [equipo] = await equiposConMiembros('et.id = ?', [et.id]);
  res.json({ data: equipo });
});

router.delete('/equipos-trabajo/:id/alumnos/:alumnoId', gestores, async (req, res) => {
  const et = await obtenerEquipo(req.usuario, idParam(req.params.id));
  const [r] = await db.query(
    'UPDATE alumnos SET equipo_trabajo_id = NULL WHERE usuario_id = ? AND equipo_trabajo_id = ?',
    [idParam(req.params.alumnoId, 'alumno'), et.id],
  );
  if (!r.affectedRows) throw new HttpError(404, 'El alumno no está en este equipo');
  const [equipo] = await equiposConMiembros('et.id = ?', [et.id]);
  res.json({ data: equipo });
});

module.exports = router;

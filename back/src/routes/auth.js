const express = require('express');
const db = require('../db');
const { HttpError } = require('../errors');
const { verificarPassword, firmarToken } = require('../auth');

const router = express.Router();

// Bloqueo simple contra fuerza bruta: 5 intentos fallidos => 5 minutos de espera por usuario
const MAX_INTENTOS = 5;
const BLOQUEO_MS = 5 * 60 * 1000;
const intentos = new Map(); // usuario -> { fallos, hasta }

router.post('/login', async (req, res) => {
  const usuario = String(req.body?.usuario || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!usuario || !password) throw new HttpError(400, 'Escribe tu usuario y contraseña');

  const reg = intentos.get(usuario);
  if (reg?.hasta > Date.now()) {
    const min = Math.ceil((reg.hasta - Date.now()) / 60000);
    throw new HttpError(429, `Demasiados intentos. Espera ${min} minuto(s).`);
  }

  const [rows] = await db.query(
    'SELECT id, usuario, nombre, password_hash, rol, activo FROM usuarios WHERE usuario = ?',
    [usuario],
  );
  const u = rows[0];
  // Mismo mensaje si el usuario no existe o la contraseña es incorrecta
  if (!u || !u.activo || !verificarPassword(password, u.password_hash)) {
    const fallos = (reg?.fallos || 0) + 1;
    intentos.set(usuario, fallos >= MAX_INTENTOS ? { fallos: 0, hasta: Date.now() + BLOQUEO_MS } : { fallos });
    throw new HttpError(401, 'Usuario o contraseña incorrectos');
  }
  intentos.delete(usuario);

  const datos = { id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol.toLowerCase() };
  await db.query('UPDATE usuarios SET ultimo_acceso = NOW() WHERE id = ?', [u.id]);
  res.json({ data: { token: firmarToken(datos), usuario: datos } });
});

router.get('/yo', (req, res) => {
  if (!req.usuario?.verificado) throw new HttpError(401, 'Sin sesión');
  const { id, usuario, nombre, rol } = req.usuario;
  res.json({ data: { id, usuario, nombre, rol } });
});

module.exports = router;

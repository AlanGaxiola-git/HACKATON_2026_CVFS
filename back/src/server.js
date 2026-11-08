require('dotenv').config({ quiet: true });
const path = require('path');
const express = require('express');
const db = require('./db');
const { errorHandler, HttpError } = require('./errors');
const { leerUsuario } = require('./auth');
const inventario = require('./routes/inventario');
const movimientos = require('./routes/movimientos');

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(leerUsuario);

app.get('/api/health', async (_req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', nivel: 1, db: 'conectada' });
  } catch (e) {
    res.status(503).json({ status: 'error', nivel: 1, db: 'sin conexión', detalle: e.code });
  }
});
app.use('/api/auth', require('./routes/auth'));
app.use('/api/inventario', inventario.router);
app.use('/api/inventario', require('./routes/articulos'));
app.use('/api/movimientos', movimientos);
app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Ruta no encontrada')));

// Front (HTML, CSS y JS sin compilación)
app.use(express.static(path.join(__dirname, '..', '..', 'front')));

app.use(errorHandler);

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => console.log(`Servidor listo en http://localhost:${PORT}`));

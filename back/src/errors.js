class HttpError extends Error {
  constructor(status, message, detalles) {
    super(message);
    this.status = status;
    this.detalles = detalles;
  }
}

// Convierte errores de MySQL (triggers, CHECK, FK) en respuestas entendibles
function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, detalles: err.detalles });
  }
  if (err.sqlState === '45000') {
    // SIGNAL de los triggers: "STOCK INSUFICIENTE: ...", "EQUIPO NO DISPONIBLE: ..."
    return res.status(409).json({ error: err.sqlMessage });
  }
  if (err.code === 'ER_CHECK_CONSTRAINT_VIOLATED' || err.errno === 4025) {
    return res.status(400).json({ error: 'Los datos no cumplen las reglas de la base de datos', detalles: err.sqlMessage });
  }
  if (err.code === 'ECONNREFUSED' || err.code === 'ER_BAD_DB_ERROR' || err.code === 'ER_ACCESS_DENIED_ERROR') {
    console.error('[db]', err.code, err.message);
    return res.status(503).json({ error: 'No hay conexión con la base de datos. Revisa que MySQL esté encendido y el archivo .env.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
}

module.exports = { HttpError, errorHandler };

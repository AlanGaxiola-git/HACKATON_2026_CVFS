# LabControl · HACKATON_2026_CVFS

Página web para gestionar el uso de laboratorios, materiales y equipos.
Equipo de desarrollo para Hackatón 2026 LincesCode.

## Estado: Nivel 1 (control de inventario)

Hecho con la base de datos de [`docs/base de datos.sql`](docs/base%20de%20datos.sql) (`almacen_lab`), más la tabla de usuarios de [`docs/usuarios.sql`](docs/usuarios.sql).

| Función | Quién la usa |
|---|---|
| Inicio de sesión: **Laboratorio** con usuario y contraseña; **Profesor** y **Administrador** solo con su nombre (de consulta) | Todos |
| Panel con resumen y alertas (stock bajo, caducidad, mantenimiento vencido, equipos no operativos) | Todos |
| Inventario de materiales y equipos con su estado, búsqueda y filtros | Todos |
| **Alta, edición y baja** de materiales y equipos; al dar de alta se genera el código y su QR | Laboratorio |
| Registrar **entradas y salidas** escaneando el **QR** (cámara, lector USB o código escrito) | Laboratorio |
| Historial de movimientos | Administrador, Laboratorio |
| Etiquetas QR imprimibles para cada material y equipo | Administrador, Laboratorio |
| Laboratorios: fechas, solicitudes y autorización | Profesor, Administrador (pantalla preparada para el Nivel 2) |

Reglas que se respetan:
- La existencia solo cambia por movimientos. La actualizan los **triggers** del `.sql`. Editar un artículo no cambia su existencia.
- La existencia inicial de un artículo nuevo se registra como una **entrada (ajuste)**, así queda en el historial.
- No hay salidas mayores al stock, y solo se prestan equipos `OPERATIVO`. El trigger lo bloquea y la API responde `409` con el mensaje.
- Los motivos permitidos por tipo son los mismos que los `CHECK` de la base de datos.
- Dar de baja oculta el artículo del inventario (`activo = 0`), pero su historial se conserva.
- Cada movimiento guarda como `responsable` el nombre del laboratorista que inició sesión.

### Seguridad
- Contraseñas cifradas con `scrypt` (nunca en texto plano).
- Al entrar, el servidor entrega un token firmado (HMAC) que dura `SESION_HORAS`. Todo lo que modifica datos exige ese token y el rol laboratorio.
- Después de 5 intentos fallidos, ese usuario queda bloqueado 5 minutos.
- La sesión se guarda en `sessionStorage`: se cierra al cerrar la pestaña.

## Requisitos
- Node.js 18 o superior
- MySQL o MariaDB (XAMPP sirve)

## Cómo correrlo

1. Importa la base de datos y la tabla de usuarios (en ese orden). Puedes usar phpMyAdmin o la terminal:
   ```bash
   mysql -uroot --default-character-set=utf8mb4 < "docs/base de datos.sql"
   ```
   ```bash
   mysql -uroot --default-character-set=utf8mb4 < docs/usuarios.sql
   ```
2. Instala y configura el servidor:
   ```bash
   cd back
   npm install
   cp .env.example .env
   ```
   En `.env` ajusta el usuario y la contraseña de MySQL y pon un `SESSION_SECRET` largo y aleatorio.
3. Crea un usuario de laboratorio (mínimo 8 caracteres de contraseña):
   ```bash
   npm run usuario:crear -- laboratorio laboratorio "Nombre Completo" TuContraseñaSegura
   ```
   El formato es `<usuario> <rol> "<Nombre>" <contraseña>`. Si el usuario ya existe, se actualizan su nombre y contraseña.
4. Arranca el servidor:
   ```bash
   npm start
   ```
5. Abre http://localhost:3000. Para escanear con la cámara entra por `localhost` (o HTTPS). El navegador solo da acceso a la cámara en esos casos.

Prueba rápida: `http://localhost:3000/api/health` debe responder `"db": "conectada"`.

## Estructura
```
docs/base de datos.sql   Base de datos (tablas, datos de ejemplo y triggers)
docs/usuarios.sql        Tabla de usuarios para el login con contraseña
back/                    API Node.js + Express (también sirve el front)
  src/server.js          Arranque y rutas
  src/db.js              Conexión a MySQL (mysql2)
  src/auth.js            Contraseñas, tokens y permisos por rol
  src/validacion.js      Validación de datos de entrada
  src/estado.js          Estados y alertas (stock, caducidad, mantenimiento)
  src/routes/            auth.js · inventario.js · articulos.js · movimientos.js
  scripts/crear-usuario.js
front/                   Diseño UAdeO «Materia viva» (HTML, CSS y JS sin compilación)
  login.html             Inicio de sesión
  index.html             Vista general (indicadores, últimos movimientos, alertas)
  inventario.html        Inventario, fichas, alta y edición
  movimientos.html       Entradas y salidas con QR, bitácora e historial
  alertas.html           Alertas en vivo
  etiquetas.html         Etiquetas QR imprimibles
  practicas.html, nueva-practica.html, calendario.html, accesos.html, roles.html
                         Vista previa del Nivel 2 (datos de ejemplo, sin conexión)
  assets/interface.css   Estilos del diseño original (tokens y componentes)
  assets/app.css         Estilos añadidos para la versión conectada
  assets/js/             api.js y comun.js (sesión, menú por rol) + un script por pantalla
```

## API
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/health` | Estado del servidor y la BD |
| POST | `/api/auth/login` | `{ usuario, password }` → `{ token, usuario }` |
| GET | `/api/auth/yo` | Usuario de la sesión actual |
| GET | `/api/inventario/materiales?buscar=&tipo=` | Materiales con estado y avisos |
| GET | `/api/inventario/equipos?buscar=&estado=` | Equipos con estado y avisos |
| POST | `/api/inventario/materiales` | Alta de material (`stock_inicial` opcional) 🔒 |
| PUT | `/api/inventario/materiales/:id` | Editar material (no cambia existencia) 🔒 |
| POST | `/api/inventario/materiales/:id/baja` | Dar de baja 🔒 |
| POST | `/api/inventario/equipos` | Alta de equipo (`cantidad_inicial` opcional) 🔒 |
| PUT | `/api/inventario/equipos/:id` | Editar equipo 🔒 |
| POST | `/api/inventario/equipos/:id/baja` | Dar de baja 🔒 |
| GET | `/api/inventario/codigo/:codigo` | Busca el artículo leído del QR |
| GET | `/api/inventario/qr/:codigo` | Imagen PNG del QR |
| GET | `/api/inventario/alertas` | Alertas activas |
| GET | `/api/inventario/resumen` | Totales para el panel |
| GET | `/api/movimientos?clase=&tipo=&limite=` | Historial combinado |
| GET | `/api/movimientos/motivos` | Motivos válidos por tipo |
| POST | `/api/movimientos/materiales` | Entrada o salida de material 🔒 |
| POST | `/api/movimientos/equipos` | Entrada o salida de equipo 🔒 |

🔒 = requiere `Authorization: Bearer <token>` de un usuario con rol laboratorio. El front lo envía solo.

## Siguiente: Nivel 2
- Contraseña también para profesor y administrador (la tabla `usuarios` ya tiene esos roles).
- Laboratorios y calendario de disponibilidad. El profesor solicita una fecha y llena el formulario de materiales y equipos.
- El administrador (coordinador) autoriza o rechaza.

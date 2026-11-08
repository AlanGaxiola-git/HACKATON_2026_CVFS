/*
  Rol Estudiante: formularios de materiales de práctica, equipo asignado,
  historial con fotos, prácticas sin incidentes (avatares) y renta de bata.
  Se ejecuta DESPUÉS de "base de datos.sql" y "usuarios.sql". No borra datos.

  Flujo del formulario:
    PENDIENTE_ESTUDIANTE  el profesor lo envía al estudiante
    PENDIENTE_LABORATORIO el estudiante lo acepta y lo envía al laboratorio
    ACEPTADO              la laboratorista lo acepta; el equipo queda asignado al estudiante
    CERRADO               la práctica terminó: se registra si hubo incidente y se suben fotos
*/
USE `almacen_lab`;

ALTER TABLE `usuarios`
  MODIFY `rol` enum('PROFESOR','ADMINISTRADOR','LABORATORIO','ESTUDIANTE') NOT NULL;
ALTER TABLE `usuarios`
  ADD COLUMN IF NOT EXISTS `avatar` tinyint(4) NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS `formularios_practica` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `practica` varchar(150) NOT NULL,
  `fecha` date DEFAULT NULL,
  `profesor` varchar(100) NOT NULL,
  `estudiante_id` int(11) NOT NULL,
  `notas` varchar(500) DEFAULT NULL,
  `estado` enum('PENDIENTE_ESTUDIANTE','PENDIENTE_LABORATORIO','ACEPTADO','CERRADO') NOT NULL DEFAULT 'PENDIENTE_ESTUDIANTE',
  `enviado_laboratorio` datetime DEFAULT NULL,
  `aceptado` datetime DEFAULT NULL,
  `aceptado_por` varchar(100) DEFAULT NULL,
  `cerrado` datetime DEFAULT NULL,
  `incidente` tinyint(1) DEFAULT NULL,
  `incidente_detalle` varchar(500) DEFAULT NULL,
  `creado` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `ix_form_estudiante` (`estudiante_id`, `estado`),
  CONSTRAINT `fk_form_estudiante` FOREIGN KEY (`estudiante_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `formulario_articulos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `formulario_id` int(11) NOT NULL,
  `clase` enum('MATERIAL','EQUIPO') NOT NULL,
  `articulo_id` int(11) NOT NULL,
  `cantidad` double NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_art_formulario` (`formulario_id`),
  CONSTRAINT `fk_art_formulario` FOREIGN KEY (`formulario_id`) REFERENCES `formularios_practica` (`id`) ON DELETE CASCADE,
  CONSTRAINT `ck_art_cantidad` CHECK (`cantidad` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `practica_fotos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `formulario_id` int(11) NOT NULL,
  `archivo` varchar(80) NOT NULL,
  `subido` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `ix_foto_formulario` (`formulario_id`),
  CONSTRAINT `fk_foto_formulario` FOREIGN KEY (`formulario_id`) REFERENCES `formularios_practica` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `rentas_bata` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `estudiante_id` int(11) NOT NULL,
  `talla` enum('CH','M','G','XG') NOT NULL,
  `fecha_uso` date DEFAULT NULL,
  `practica` varchar(150) DEFAULT NULL,
  `notas` varchar(300) DEFAULT NULL,
  `estado` enum('SOLICITADA','ENTREGADA','DEVUELTA','RECHAZADA') NOT NULL DEFAULT 'SOLICITADA',
  `solicitado` datetime NOT NULL DEFAULT current_timestamp(),
  `actualizado` datetime DEFAULT NULL,
  `atendido_por` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_bata_estudiante` (`estudiante_id`),
  CONSTRAINT `fk_bata_estudiante` FOREIGN KEY (`estudiante_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

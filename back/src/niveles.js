// Niveles de avatar del estudiante: prácticas sin incidentes necesarias para desbloquear cada uno.
// Propuesta inicial; el equipo puede ajustar los umbrales aquí sin tocar nada más.
const NIVELES = [
  { nivel: 1, nombre: 'Aprendiz', metal: 'Bronce', requiere: 0 },
  { nivel: 2, nombre: 'Asistente', metal: 'Plata', requiere: 1 },
  { nivel: 3, nombre: 'Técnico', metal: 'Oro', requiere: 3 },
  { nivel: 4, nombre: 'Investigador', metal: 'Rubí', requiere: 6 },
  { nivel: 5, nombre: 'Director de laboratorio', metal: 'Platino', requiere: 10 },
];

const nivelesDesbloqueados = (sinIncidentes) => NIVELES.filter((n) => sinIncidentes >= n.requiere).map((n) => n.nivel);

module.exports = { NIVELES, nivelesDesbloqueados };

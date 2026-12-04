# Organizador de Estudio

Aplicación web minimalista (y empaquetable como app de escritorio con Electron) para organizar el tiempo de estudio diario, la rutina semanal fija, las tareas diarias por prioridad y las fechas de exámenes.

Construida con **HTML, CSS y JavaScript vanilla** en un único archivo autocontenido (`index.html`), sin frameworks ni dependencias externas en el navegador.

---

## Características

- **Calendario mensual compacto**
  - Semana empezando en lunes (`L M X J V S D`), navegación por meses y botón **Hoy**.
  - Mini anillos SVG por día que muestran el progreso acumulado respecto al objetivo diario.
  - Resaltado visual en color coral para los días con examen y resumen de estudio del día seleccionado.
- **Temporizador circular de estudio y modo enfoque**
  - Objetivo diario configurable (por defecto `2h`), con acumulación de varias sesiones en el mismo día.
  - Al pulsar el círculo se activa el **modo enfoque a pantalla completa**: una escena SVG/CSS de pradera cuyo cielo y colinas cambian de forma continua desde el amanecer hasta el atardecer mientras el sol recorre un arco con el tiempo restante (`H:MM:SS`) en su interior.
  - Clic en el sol para pausar/reanudar, salida segura con confirmación (`Esc` o botón discreto en esquina superior), cálculo basado en timestamps (`Date.now()`) y recuperación automática al recargar.
  - Al completar el objetivo, transición a cielo nocturno con estrellas, luna creciente y campanilla suave generada con Web Audio API.
- **Rutina semanal fija (lateral izquierdo)**
  - Selector de día de la semana (`L–D`) y línea de tiempo vertical por horas (`06:00–23:00`) con indicador de hora actual.
  - Bloques proporcionales según hora de inicio y fin opcional, con soporte para bloques solapados y marcado diario independiente por fecha.
- **Tareas diarias y exámenes (lateral derecho)**
  - Alta rápida con `Enter`, edición inline con doble clic y reordenación arrastrando (HTML5 Drag & Drop).
  - La posición define la prioridad con un degradado de color automático (coral → ámbar → salvia).
  - Barra de progreso diaria y botón discreto **Traer pendientes de ayer** cuando quedaron tareas sin completar el día anterior.
  - Gestión de exámenes propios (añadir, editar y eliminar) con **cuenta atrás de días y acceso directo (`→`)** al próximo examen en el calendario.
- **Persistencia 100 % local y privada**
  - En navegador: guarda automáticamente en `localStorage` usando fechas locales (`YYYY-MM-DD`).
  - En escritorio (Electron): guarda de forma atómica en `datos.json` dentro de la carpeta de datos de usuario del sistema, con instancia única y bloqueo de suspensión de pantalla durante el modo enfoque.

---

## Cómo usar

### Opción 1: Directamente en el navegador (sin instalar nada)

Abre `index.html` con doble clic en cualquier navegador moderno (Chrome, Edge, Firefox, Safari). No requiere servidor ni dependencias.

> **Consejo (Windows / Edge o Chrome en modo app):** puedes crear un acceso directo apuntando a `msedge.exe` o `chrome.exe` con `--app="file:///RUTA/index.html" --user-data-dir="RUTA/datos_app"` para abrirlo en una ventana limpia de escritorio con datos aislados.

### Opción 2: Aplicación de escritorio con Electron

Requiere [Node.js](https://nodejs.org/) (v18 o superior).

```bash
# 1. Instalar dependencias
npm install

# 2. Ejecutar la aplicación de escritorio
npm start

# 3. Generar ejecutable portable para Windows (.exe)
npm run build
```

El ejecutable portable generado se guardará en `release/`.

---

## Estructura del proyecto

```text
organizador_estudio/
├── index.html              # Interfaz completa (HTML, CSS y JS vanilla embebidos)
├── main.js                 # Proceso principal de Electron (ventana, IPC, datos.json)
├── preload.js              # Puente seguro contextBridge para Electron
├── package.json            # Configuración de scripts y empaquetado Electron
├── assets/
│   ├── icon.png            # Icono de la aplicación (256×256)
│   └── icon.ico            # Icono multi-resolución para Windows (16–256 px)
├── scripts/
│   ├── generate-icon.js    # Generador procedural de icon.png e icon.ico
│   ├── afterPack.js        # Hook para incrustar icono y metadatos en el .exe
│   └── build-win.js        # Compilación portable en directorio temporal
├── .gitignore
├── LICENSE
└── README.md
```

---

## Atajos útiles

- **`Enter`**: añadir nueva tarea diaria o confirmar edición inline.
- **Doble clic** sobre una tarea diaria: editar el texto.
- **Clic en el sol** (modo enfoque): pausar / reanudar la sesión.
- **`Esc`**: cerrar modales o abrir confirmación de salida en modo enfoque.
- **`Alt`** (en modo Electron): mostrar la barra de menú (**Archivo**, **Ver**, **Ayuda**).

---

## Licencia

Distribuido bajo licencia [MIT](LICENSE).

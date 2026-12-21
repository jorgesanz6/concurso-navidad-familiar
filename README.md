# Concurso de Navidad Familiar — Trivial Trilingüe & Pasapalabra Final

Aplicación web local (**localhost**) pensada para jugar en familia conectando el portátil a una televisión por **HDMI** (en modo *Extender pantalla*):

- **Panel de Moderador (`/admin`)**: en la pantalla del portátil. Solo el moderador ve las preguntas, respuestas y controles (incluye botón de **Reglamento TV** con cambio de idioma en directo).
- **Visor de Concurso (`/tv`)**: en la pantalla de la televisión. Estética de plató navideño sin spoilers, marcadores en vivo, moneda de sorteo 3D, ruleta de categorías, reloj circular y Rosco de 5 vocales.
- **Pulsadores en Móvil (`/pulsador`)**: conecta dos móviles por Wi-Fi escaneando el **código QR** desde el panel de moderador (sin instalar apps), con medición exacta de tiempos de reacción en milisegundos y comparativa en la TV.

> Para explicar las normas a los jugadores antes de empezar, consulta la [Guía para Participantes](GUIA_PARTICIPANTES.md).

---

## Características principales

- **Personalizable para cualquier familia**:
  - Cambia el **nombre de la familia / concurso** directamente desde el panel de moderador.
  - Añade **N equipos** y **N participantes** de uno en uno.
- **Fase 1 — Trivial con Ruleta (500 preguntas en PT · ES · EN · dificultad 6,5–7,5/10)**:
  - **5 categorías**: Cultura, Deportes, Geografía, Historia y Ciencias (85 preguntas de texto + 15 preguntas con imagen local por categoría = 100 preguntas por categoría).
  - **Ruleta equilibrada**: selección aleatoria por categoría con garantía anti-sequía (~1 de cada 4 preguntas con foto de media y máximo 4 preguntas de texto seguidas).
  - **Banderas reales (Brasil, España, Reino Unido)** con los 3 idiomas en igualdad de tamaño y fuente.
  - **Moneda de desempate 3D (cuando nadie contesta)**: si ningún equipo pulsa en los 30s iniciales (o nadie va a responder), se lanza automáticamente una moneda de dos caras en la TV para decidir qué equipo debe contestar la pregunta.
  - **Dinámica y tiempos**:
    - **30s** de pulsador abierto (si nadie pulsa, la moneda asigna el turno durante **30s**).
    - **30s** para responder tras pulsar → **5s de tensión naranja** → Acierto **+10 pts** / Fallo o tiempo agotado **-5 pts**.
    - **Rebote automático de 10s** para el otro equipo (**+5 pts** si acierta).
  - **Descanso automático a los 50 puntos**: pausa de 5 minutos con sonido de inicio/fin y música navideña de fondo configurable.
  - **Meta de 100 puntos**: pantalla de Equipo Ganador del Trivial con confeti.
- **Fase 2 — El Pasapalabra Final (100 preguntas · 20 por vocal)**:
  - Portada previa sin spoilers, cuenta atrás **3, 2, 1** y reloj independiente de **60 segundos**.
  - Cada integrante del equipo ganador elige su idioma (**PT / ES / EN**) para su rosco de 5 vocales (`A, E, I, O, U`), contabilizando tanto aciertos como **tiempo empleado (`s`)**.
- **Podio Final**:
  - Clasificación automática del Pasapalabra (`1º`, `2º`, `3º`) ordenada por **mayor número de aciertos (`/5`)** y, en caso de empate, por **menor tiempo empleado (`s`)**.
  - Estadísticas completas de la gala por equipo (aciertos, fallos, rebotes robados y mejor racha).
- **Audio y Música**:
  - Efectos de sonido en `.mp3` locales (`data/sonidos/`) + música de fondo y de descanso mediante enlaces de YouTube configurables por el moderador.
- **Atajos de teclado para el moderador**:
  - `←` / `→`: seleccionar Equipo 1 / Equipo 2 (o corregir equipo).
  - `1`–`4` o `A`–`D`: confirmar opción elegida.
  - `Espacio`: girar la ruleta para la siguiente pregunta.
- **Modo Test, Rondas y Reset Total**: selector en la barra superior (`Modo Test` no guarda historial; `Ronda 1..10` bloquea las preguntas ya salidas en rondas posteriores). `Reiniciar ronda` prepara una nueva ronda sin repetir preguntas, y `Reset Total` abajo del todo borra todo el historial para reutilizar el concurso.

---

## Instalación y uso rápido

Requisitos: **Node.js 18+**

```bash
npm install
npm run build
```

### En Windows (un clic)
- **Concurso real**: doble clic en `iniciar-concurso.bat`
- **Modo prueba (sin spoilers, ideal si tú también juegas)**: doble clic en `probar-concurso-demo.bat`

### En cualquier sistema (terminal)
```bash
# Modo concurso real
npm start

# Modo prueba sin spoilers
node server.js --demo
```

Abre en tu navegador:
- Inicio: `http://localhost:3000`
- Moderador: `http://localhost:3000/admin`
- TV (HDMI): `http://localhost:3000/tv` (pulsa `F11` para pantalla completa)

---

## Personalizar preguntas y sonidos

- **Preguntas**: desde el panel de moderador puedes descargar la plantilla Excel (`plantilla_preguntas.xlsx`) y cargar tu propio archivo `.xlsx` con hojas `Trivial` y `Pasapalabra`. Para preguntas con imagen local, coloca las fotos en `data/imagenes/` y pon el nombre del archivo en la columna `imagen`.
- **Sonidos**: sustituye cualquier `.mp3` en `data/sonidos/` (`ruleta.mp3`, `categoria.mp3`, `pulsador.mp3`, `tension.mp3`, `acierto.mp3`, `fallo.mp3`, `rebote.mp3`, `tiempo_agotado.mp3`, `victoria.mp3`, `descanso.mp3`).

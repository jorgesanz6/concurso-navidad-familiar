# Concurso de Navidad Familiar — Trivial Trilingüe & Pasapalabra Final

Aplicación web local (**localhost**) pensada para jugar en familia conectando el portátil a una televisión por **HDMI** (pantalla extendida):

- **Panel de Moderador (`/admin`)**: en la pantalla del portátil. Solo el moderador ve las preguntas, respuestas y controles.
- **Visor de Concurso (`/tv`)**: en la pantalla de la televisión. Estética de plató navideño sin spoilers, marcadores en vivo, ruleta de categorías, reloj circular y Rosco de 5 vocales.

---

## Características principales

- **Personalizable para cualquier familia**:
  - Cambia el **nombre de la familia / concurso** directamente desde el panel de moderador.
  - Añade **N equipos** y **N participantes** de uno en uno.
- **Fase 1 — Trivial con Ruleta (325 preguntas en PT · ES · EN)**:
  - **5 categorías**: Cultura, Deportes, Geografía, Historia y Ciencias (50 preguntas de texto + 15 preguntas con imagen local por categoría, saliendo aleatoriamente con la ruleta).
  - **Banderas reales (Brasil, España, Reino Unido)** con los 3 idiomas en igualdad de tamaño y fuente.
  - **Dinámica ágil**: 30s para pulsar → 30s para responder → **5s de tensión naranja** → Acierto **+10 pts** / Fallo **-5 pts** → **Rebote automático de 10s** (**+5 pts**).
  - **Descanso automático a los 50 puntos**: pausa de 5 minutos con música configurable.
  - **Meta de 100 puntos**: pantalla de Equipo Ganador del Trivial con confeti.
- **Fase 2 — El Pasapalabra Final (5 vocales)**:
  - Portada previa sin spoilers, cuenta atrás **3, 2, 1** y reloj independiente de **60 segundos**.
  - Cada jugador del equipo ganador elige su idioma (**PT / ES / EN**) para su rosco de 5 vocales (`A, E, I, O, U`).
- **Podio Final**:
  - Clasificación, resultados del Pasapalabra y estadísticas de la gala (aciertos, fallos, rebotes robados y mejor racha).
- **Audio y Música**:
  - Efectos de sonido en `.mp3` locales (`data/sonidos/`) + música de fondo de YouTube con pausa y reanudación automática.
- **Atajos de teclado para el moderador**:
  - `←` / `→`: seleccionar Equipo 1 / Equipo 2 (o corregir equipo).
  - `1`–`4` o `A`–`D`: confirmar opción elegida.
  - `Espacio`: girar la ruleta para la siguiente pregunta.
- **Guardado automático** en disco (`data/game-state.json`) por si se cierra o reinicia el servidor.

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
- **Sonidos**: sustituye cualquier `.mp3` en `data/sonidos/` (`ruleta.mp3`, `categoria.mp3`, `pulsador.mp3`, `tension.mp3`, `acierto.mp3`, `fallo.mp3`, `rebote.mp3`, `tiempo_agotado.mp3`, `victoria.mp3`).

# VolleyJump Pro — Control de Salto de Voleibol

Aplicación web responsiva (PC, tablet y celular) hecha con **HTML, CSS y JavaScript estándar** (sin necesidad de compilar ni instalar dependencias).

## Características incluidas

1. **Registro de 3 intentos por sección (solo guarda el mejor valor)**
   - **Altura de alcance parado** (en la ficha de cada jugador y editable en la sesión).
   - **Salto Vertical sin Impulso (SJ)** — 3 intentos.
   - **Salto con Carrera / Ataque (CMJ / Spike)** — 3 intentos.
   - **Altura de Bloqueo** — 3 intentos.
   - Selecciona la **fecha** y el **tipo de salto** (`Ataque` o `Bloqueo`). La app calcula en tiempo real y **guarda únicamente el valor más alto de los 3 intentos**.
   - Si el valor supera el alcance parado, muestra automáticamente el **salto neto sobre el alcance**.

2. **Modo Cancha**
   - Botón superior **Modo Cancha** con fondo negro, alto contraste (amarillo/blanco/cian), textos y campos extragrandes y botones `-1 / +1 / +5` para anotar rápido entre series.

3. **Varios jugadores por equipo**
   - Crea, edita y elimina jugadores (nombre, dorsal, posición, estatura, alcance parado y notas).

4. **Persistencia sin pérdida en cancha (Local + Respaldo)**
   - Guarda automáticamente en **IndexedDB** del navegador (funciona offline con Service Worker).
   - Botones de **Exportar a CSV (Excel)**, **Exportar Excel (.xlsx)**, **Descargar Respaldo (.json)** e **Importar respaldo** (combinar o reemplazar).

5. **Opción en la Nube (multidispositivo real)**
   - Compatible con **Supabase** y **Firebase Firestore** desde la pestaña **Datos y Nube**.
   - Incluye prueba de conexión, subida/bajada manual, sincronización bidireccional y opción de **auto-sincronizar** al guardar.

6. **Libreta visual con Chart.js**
   - Gráfica de líneas con la evolución del mejor salto por **semanas**, **meses** o **sesión**.
   - Métricas clave: **Récord Personal (PR)**, **Promedio semanal**, **Promedio mensual** y **Ganancia total (cm)**.
   - Gráfica comparativa de barras y tabla resumen de todo el equipo.

---

## Cómo configurar la Nube

### Opción A: Supabase (recomendada)
1. Crea un proyecto gratuito en Supabase.
2. Ve a **SQL Editor**, pega el contenido de `supabase-schema.sql` y ejecútalo.
3. En **Project Settings → API**, copia la **Project URL** y la **anon public key**.
4. Pégalas en la app dentro de **Datos y Nube → Supabase**, pulsa **Guardar conexión** y **Probar**.

### Opción B: Firebase Firestore
1. Crea un proyecto gratuito en Firebase y activa **Cloud Firestore**.
2. Crea las colecciones `players` y `jump_records` (se crean automáticamente al subir datos).
3. Copia tu **Project ID** y **Web API Key** y pégalos en **Datos y Nube → Firestore**.

> Opcional: Si quieres que todo tu equipo abra la app ya conectada a tu nube sin escribir credenciales en cada teléfono, puedes rellenar `js/config.js` antes de desplegar.

---

## Cómo desplegar gratis en la web

### Vercel
1. Sube esta carpeta a GitHub o usa `npx vercel` dentro de esta carpeta.
2. Framework preset: **Other** (sitio estático, sin build command).

### Netlify
1. Arrastra esta carpeta en **Netlify Drop** (app.netlify.com/drop) o conéctala desde GitHub.
2. Publish directory: `.` (ya configurado en `netlify.toml`).

### GitHub Pages
1. Sube los archivos a un repositorio de GitHub.
2. Ve a **Settings → Pages → Deploy from a branch (`main`, `/root`)**.
3. Abre la URL `https://tu-usuario.github.io/tu-repo/` en PC, tablet o celular y pulsa **Agregar a pantalla de inicio**.

# Patrones de movilidad de las zonas rurales (Cuenca)

Visor de la encuesta de motivos de viaje en cinco parroquias rurales de Cuenca (Baños, El Valle, Ricaurte, Sinincay y Tarqui; 5 064 personas, 21 comunidades).
React 19 + MapLibre GL + deck.gl + Vite, hoja de estilos MOVIDATA, mapa base OpenStreetMap. Mismo patrón que los visores de población y de área verde.

## Uso
```bash
npm install
npm run dev        # desarrollo
npm run build      # genera dist/ (base "./")
npm run data       # regenera public/data/viajes.json desde ../data/base final.xlsx
node scripts/build_datos.mjs otra/ruta.xlsx   # desde otro Excel con las mismas columnas
```

## Secciones
- **Mapa**: líneas de deseo (comunidad de origen → lugar de destino, grosor = personas, color según modo, motivo, destino, género, tarifa, tiempo o parroquia), destinos (círculos según personas que llegan) y comunidades de origen. Se puede pulsar una parroquia o una comunidad para filtrarla. Debajo: resumen (personas, % de mujeres, modo, destino y motivo principales, hora punta, tiempo medio y tarifa de quienes pagan), gráficos de género, destino, modo, horas de salida y regreso, motivo, tarifa y tiempo (pulsar una barra filtra por ella) y la tabla de las líneas de deseo principales.
- **Tabla**: tabla cruzada de dos variables cualesquiera (parroquia, comunidad, género, edad, destino, modo, motivo, tarifa, tiempo) en personas, % de la fila o % de la columna. Descarga en CSV de la tabla y de los datos filtrados.

Filtros comunes (panel izquierdo, varias opciones a la vez): parroquia, comunidad, género, destino principal, tarifa, modo de transporte principal, hora de salida (rango), motivo principal y tiempo de movilidad.

## Datos
| Archivo | Origen |
|---|---|
| `public/data/viajes.json` | `../data/base final.xlsx` (hoja `Base_Final`), generado con `scripts/build_datos.mjs`. Un registro por persona. |
| `public/data/territorios-poblacion-cuenca.geojson` | Límites parroquiales (copia del visor de área verde). |
| `public/data/limite-cantonal-cuenca.geojson` | Límite cantonal (copia del visor de área verde). |

Campos usados: `Parroquia`, `Comunidad`, `Sexo`, `Destino`, `Tipo_destino`, `Lugar_ubicado`, `Latitud`, `Longitud`, `Ubicable_mapa`, `Total_Precio`, `Transporte utilizado`, `Hora_salida`, `Hora_regreso`, `Mot_Viaje`, `Tiempo maximo`, `Grupo_edad`, `N_tramos`, `Frecuencia`.

## Criterios
- **Origen de las líneas de deseo**: la base no trae coordenadas de la vivienda. Cada comunidad se ubica en su «centro del sector» tal como aparece geocodificado en la propia base (`Lugar_ubicado`), y los centros parroquiales en el destino «Centro parroquial (propio)». Las coordenadas están en `ORIGENES` dentro de `scripts/build_datos.mjs`; si tienes puntos oficiales, cámbialos allí y ejecuta `npm run data`.
- **Cada cosa en su parroquia**: al generar los datos, el script comprueba con `territorios-poblacion-cuenca.geojson` que cada origen caiga dentro de su parroquia; si no, lo mete en el punto más cercano dentro del límite. Lo mismo con los destinos que son referencia de un sector o comunidad (`Tipo_direccion` «Sector / comunidad» o «Intersección») y que la encuesta da como de la propia parroquia (p. ej. Misicata Centro, Unión Baja, El Arenal, Zhucay, Bemaní). Los lugares exactos (escuelas, mercados) que la base da como de la propia parroquia pero caen fuera: si están a ≤ 150 m del límite se meten unos metros (imprecisión del límite, p. ej. U. E. Joel Monroy en Misicata); si están más lejos se dejan donde están y el destino se reclasifica según dónde caen (p. ej. U. E. Carlos Rigoberto Vintimilla, 493 m dentro de Hermano Miguel → Zona Urbana). El script lista cada ajuste; en el CSV quedan marcados en `ubicacion_ajustada` y `destino_reclasificado`. Para fijar un punto a mano usa `MANUAL` en `scripts/build_datos.mjs`. El Excel no se modifica.
- Las 12 personas con comunidad «Sin identificar» cuentan en gráficos y tablas pero no tienen línea de deseo.
- **Destino en el mapa**: solo personas con `Ubicable_mapa = Sí` (4 521). El resto sí cuenta en gráficos y tablas.
- **Destino principal**: se clasifica por la ubicación del lugar (`Tipo_destino`): centro parroquial propio → Centro Parroquial; misma u otra comunidad de la parroquia → Comunidad de la Parroquia; Cuenca urbano → Zona Urbana; Centro Histórico, otra parroquia, otro cantón, otra provincia. Si `Tipo_destino` es «Sin destino fijo», «Destino no encontrado» o «Sin dato» se usa la respuesta de la encuesta (`Destino`). La respuesta original se conserva como `destino_declarado` en el CSV de datos filtrados.
- **Tarifa**: `Total_Precio`, suma de los tramos del viaje. «Sin costo» incluye viajes a pie, en vehículo propio o sin pago declarado.
- **Tiempo de movilidad**: `Tiempo maximo` (límite superior del rango declarado, suma de tramos). Valores mayores a 240 min se tratan como error de digitación (sin dato).
- **Horas**: hora entera de `Hora_salida` y `Hora_regreso` del primer viaje del día.
- Los gráficos cuentan con todos los filtros salvo el suyo (así se ven las otras opciones de esa variable).

---
numero: 0043
titulo: La cartera argentina entra al brief y al mapa de la semana por grupo de tasa, con BYMA como respaldo de precios
estado: Aceptada
fecha: 2026-12-08
codigo: lib/variacionBrief.ts, lib/variacionSemanal.ts, lib/performance.ts, app/api/variacion-semanal/route.ts, components/BriefTab.tsx, components/MapaSemana.tsx, lib/alertas.ts
---

# 0043 — La cartera argentina entra al brief y al mapa de la semana por grupo de tasa, con BYMA como respaldo de precios

## Contexto

El brief semanal (ADR 0040) y su mapa de la semana (ADR 0042) cubrían solo los
activos del plan de renta variable internacional. La renta fija argentina, que
puede ser una parte grande de la cartera, no aparecía: el mapa mostraba cómo se
movió una fracción de la cartera como si fuera toda.

A un bono puntual casi nunca le pasa algo propio en una semana. Lo que mueve a
los bonos CER es la inflación y las licitaciones del Tesoro; a los dólar linked,
el tipo de cambio; a los soberanos en dólares, el riesgo país. Además la sesión
del sábado no tiene acceso al Sheet: no sabe qué bonos hay en cada momento.

Al sumar los bonos apareció otro problema: el histórico de data912
(`/historical/bonds`) no tiene a buena parte de los bonos que se operan hoy
(letras y bonos emitidos en los últimos años, provinciales, ONs). Y para los
bonos en pesos mapeados a su propio símbolo, `calcularVariacionSemanal` tomaba
la serie en pesos como si fuera en dólares: la "variación en USD" del mail era
en realidad la de pesos.

## Alternativas descartadas

- **Una ficha y una celda por bono** — más detalle en el mapa, pero fichas casi
  vacías, el brief pasa el tope de 25 activos y el prompt de la sesión tendría
  que listar los bonos y quedaría viejo cada vez que vence una letra.
- **Mapa por bono y brief por grupo** — el mapa deja de corresponderse con las
  fichas: tocar una celda no lleva a nada propio.
- **Incluir los FCI de liquidez (money market)** — CAFCI no publica su
  variación a 7 días (quedarían grises) y no tienen noticias propias. Armar la
  variación desde la serie diaria del VCP queda para otro momento si hace falta.
- **Un solo mapa con todo mezclado** — un CEDEAR y un bono en pesos lado a
  lado se leen como comparables, y la variación de cada parte no se ve.
- **Calcular el grupo de cada bono en `fetchDashboardData`** — sumaría el
  scraping de bonistas a la carga de cada pantalla del dashboard.
- **Dejar sin precio los bonos que data912 no tiene** — el bloque argentino
  quedaba casi todo gris.

## Decisión

- **Brief:** rol nuevo `ARGENTINA`. La sesión del sábado escribe una ficha por
  grupo con el código del grupo como `ticker`: los grupos de tasa de
  `lib/bondMetrics.ts` (`CER`, `ARS_TASA`, `DOLLAR_LINKED`, `USD`, `BOPREAL`,
  `ONS_USD`, ADR 0004) y `ACCIONES_ARG`. El prompt nombra los grupos que hay en
  la cartera, no los bonos: no cambia cuando se rota un bono, solo cuando entra
  o sale un grupo entero.
- **Qué entra:** la renta fija local que no es un FCI (bonos, letras, ONs) y la
  renta variable local (acciones o fondos de acciones). Los FCI de renta fija
  quedan afuera (`claseArgentina`).
- **Grupo de cada bono:** lo pone el servidor en `/api/variacion-semanal`: el de
  bonistas o el de la hoja `BonosCalculoPropio`; si no está en ninguna, se deduce
  de la columna MONEDA de Activos (CER; ARS/PESO/BAD → tasa en pesos; DL → dólar
  linked; USD → ON si la especie termina en "O", la convención de BYMA, si no
  soberano). El cliente no tiene ese dato; los bonos de un grupo se suman bajo
  él como un vehículo bajo su subyacente, con la variación ponderada por
  tenencia entre los que tienen dato.
- **Mapa:** si hay celdas argentinas se parte en dos bloques, Internacional y
  Argentina, cada uno del ancho de su peso en la cartera (uno abajo del otro en
  el celular) y con su variación ponderada.
- **Precios:** data912 primero; si no tiene la serie de un símbolo, el chart de
  datos abiertos de BYMA (`open.bymadata.com.ar`, cierre diario 24hs en pesos).
  BYMA responde 503 a una parte de los pedidos cuando llegan muchos juntos: se
  le pide de a dos y un 503/429 se reintenta una vez. Un bono mapeado a su
  propio símbolo cotiza en pesos: esa serie es la pata ARS y la USD sale del MEP
  de cada fecha (ADR 0003). Esto también corrige el mail.

## Consecuencias y límites

- **Límite:** el FCI de acciones argentinas no tiene serie de 7 días en CAFCI:
  su celda queda gris con su peso.
- **Límite:** el respaldo por MONEDA depende de que la columna esté bien cargada,
  y distinguir ON de soberano por la "O" final es una convención, no un dato.
- **Límite:** el endpoint de BYMA no está documentado como API pública; si
  cambia o bloquea, esos bonos vuelven a quedar sin dato (gris), sin romper nada.
- **Límite:** hasta que llega la variación, las fichas argentinas no muestran su
  peso: el grupo de cada bono viene con esa respuesta.
- **Revisar si:** data912 suma al histórico los bonos que hoy no tiene, o la
  sesión del sábado pasa a tener acceso a la cartera.

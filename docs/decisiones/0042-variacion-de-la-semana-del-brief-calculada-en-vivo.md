---
numero: 0042
titulo: La variación de la semana de cada brief se calcula en vivo con fecha de corte
estado: Aceptada
fecha: 2026-11-23
codigo: lib/variacionSemanal.ts, app/api/variacion-semanal/route.ts, components/BriefTab.tsx, components/MapaSemana.tsx
---

# 0042 — La variación de la semana de cada brief se calcula en vivo con fecha de corte

## Contexto

La vista Brief suma un mapa de la semana: cada activo del brief que está en
la cartera, del tamaño de su peso y del color de cuánto se movió su precio. El
brief tiene historial (ADR 0041), así que al mirar el de hace tres semanas el
color tiene que ser el de esa semana, no el de la actual: si no, el texto dice
"los bancos subieron" y el mapa los pinta de rojo.

La variación semanal ya se calculaba para el mail del domingo
(`calcularVariacionSemanal`, ADR 0003), pero siempre sobre los últimos 7 días
hasta hoy.

## Alternativas descartadas

- **Que el job del domingo guarde la variación junto al brief en la hoja
  `Briefs`** — es el mismo número que salió en el mail y no consulta ninguna
  fuente al abrir la vista, pero solo existiría para los briefs guardados de acá
  en adelante: el historial que ya está quedaría sin mapa. Además cambia el
  formato de la hoja y ata la vista a que el job haya corrido bien ese domingo.
- **Usar la variación de la semana actual para todos los briefs** — más simple,
  pero el mapa contradiría al texto en cualquier semana que no sea la última.
- **Calcular la variación en el navegador** — las fuentes (Yahoo, data912,
  argentinadatos) no se pueden consultar desde el cliente por CORS, y duplicaría
  la lógica de moneda nativa del ADR 0003.

## Decisión

- `calcularVariacionSemanal` acepta una fecha de corte opcional. Con ella, la
  semana termina en esa fecha: el precio "actual" de cada serie (y el MEP) es el
  último cierre en o antes de ella, y a Yahoo se le pide el mes que termina ahí
  (`period1`/`period2`) en vez de `range=1mo`, que siempre termina hoy. Sin
  fecha de corte el cálculo es idéntico al de antes: el mail no cambia.
- `/api/variacion-semanal` recibe la fecha del brief y las tenencias de sus
  activos, y devuelve solo las variaciones por activo (USD y ARS) y la del MEP;
  los montos no vuelven. La demo tiene un espejo con variaciones inventadas y
  estables.
- El peso de cada activo sale del mes de tenencias de la fecha del brief (el
  último cargado en o antes de ese mes), no del actual.
- La vista pide la variación una vez por semana mirada y la guarda mientras
  dure la sesión.

## Consecuencias y límites

- **Límite:** abrir una semana por primera vez cuesta una consulta por activo a
  las fuentes externas, unos segundos. Si una fuente falla, ese activo queda sin
  dato (gris en el mapa) en vez de tumbar la vista, como en el mail.
- **Límite:** el número puede diferir un poco del que salió en el mail de esa
  semana: el mail mide hasta el domingo en que corre y el brief tiene fecha del
  sábado, y una fuente puede corregir un cierre después.
- **Límite:** los FCI siguen sin variación semanal (la planilla CAFCI no publica
  rendimiento a 7 días, ADR 0003): aparecen en el mapa, en gris.
- **Revisar si:** las fuentes empiezan a limitar las consultas por volumen, o
  si hace falta que el mapa coincida al centavo con el mail: ahí conviene pasar
  a guardar la variación en la hoja desde el job.

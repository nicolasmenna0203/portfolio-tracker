# Decisiones técnicas

Por qué el código es así. Cada archivo documenta una decisión tomada, con las
alternativas que se evaluaron y descartaron, y los límites que arrastra.

Antes de cambiar una constante financiera, una fórmula o una fuente de datos:
buscá el archivo en la columna **Código** y leé el ADR. Varias cosas que parecen
imprecisas o raras son deliberadas, y el motivo no siempre es evidente desde el
código.

Los ADRs **no se editan** cuando cambia la decisión: se escribe uno nuevo y el
viejo pasa a "Reemplazadas". Ver [PLANTILLA.md](PLANTILLA.md) para el flujo completo.

**Próximo número: 0044**

## Renta fija

| # | Decisión | Código |
|---|---|---|
| [0001](0001-tir-duration-propias-bonos-provinciales.md) | TIR y duration propias para los bonos provinciales | `lib/bonosProvinciales.ts` |
| [0004](0004-grupos-de-bono-y-tir-no-comparables.md) | Grupos de bono: las TIR de distinto grupo no son comparables | `lib/bondMetrics.ts` |
| [0005](0005-parsear-cafci-con-zlib-nativo.md) | Parsear la planilla CAFCI con `zlib` nativo, sin librería de xlsx | `lib/fciCafci.ts` |
| [0019](0019-sin-dato-no-es-cero-en-rendimientos-de-fci.md) | Un rendimiento que la fuente no publica es `null`, no 0 | `lib/fciCafci.ts`, `components/FciSection.tsx` |
| [0021](0021-fuente-secundaria-para-12-meses-de-fci-rezagado.md) | Completar el 12 meses de un FCI rezagado con un espejo histórico, no mes ni año | `lib/fciHistorico.ts`, `lib/fciCafci.ts` |
| [0006](0006-sensibilidad-sin-convexidad.md) | Estimar sensibilidad de precio con duration, ignorando convexidad | `lib/performance.ts` |

## Impuestos y moneda

| # | Decisión | Código |
|---|---|---|
| [0002](0002-retenciones-excluir-comision-depositario.md) | Excluir la comisión del depositario del neto de dividendos | `lib/retenciones.ts` |
| [0003](0003-variacion-semanal-por-moneda-nativa.md) | Calcular la variación semanal sobre la moneda nativa de cada activo | `lib/variacionSemanal.ts` |
| [0007](0007-mep-mensual-no-mep-unico.md) | Usar el MEP de cada mes, no un MEP único | `lib/precios.ts`, `lib/sheets.ts` |
| [0024](0024-ajuste-por-inflacion-con-ipc-indec.md) | Ajustar por inflación deflactando los datos en ARS con el IPC del INDEC | `lib/inflacion.ts`, `components/ResumenTab.tsx` |

## Métricas

| # | Decisión | Código |
|---|---|---|
| [0011](0011-xirr-newton-raphson-multi-semilla.md) | XIRR con Newton-Raphson y varias semillas | `lib/finance.ts` |
| [0012](0012-criterio-unico-de-tickers-elegibles.md) | Un solo criterio de tickers elegibles para todos los consumidores | `lib/tickersElegibles.ts` |
| [0020](0020-fuente-de-precio-por-naturaleza-del-instrumento.md) | La fuente de precio se elige por naturaleza del instrumento, sin tocar la clasificación del usuario | `lib/tickersElegibles.ts`, `lib/performanceVariable.ts` |
| [0022](0022-twr-modified-dietz-encadenado.md) | TWR por Modified Dietz encadenado, unificado entre UI y MCP | `lib/twr.ts`, `lib/periodo.ts`, `lib/sheets.ts` |
| [0032](0032-valuacion-fechada-al-cierre-del-mes.md) | Fechar cada valuación al cierre de su mes en la TIR y en el TWR anualizado | `lib/twr.ts`, `lib/sheets.ts`, `lib/periodo.ts`, `lib/demo/dashboardData.ts` |
| [0018](0018-ratios-alineados-por-fecha-e-indicadores-en-el-cliente.md) | Alinear el ratio por fecha y calcular los indicadores en el cliente | `lib/ratios.ts`, `components/RatiosTab.tsx` |
| [0023](0023-tasa-de-cartera-para-proyecciones.md) | Proyectar con el TWR anualizado de la cartera, y medir la inversión como aportes sobre ingresos | `lib/finanzasPersonales.ts`, `components/ProyeccionesTab.tsx` |
| [0025](0025-gastos-con-vigencia-por-mes.md) | Dar a cada gasto una vigencia en meses (desde / hasta) en vez de un catálogo sin fecha | `lib/finanzasPersonales.ts`, `lib/gastosFijos.ts`, `lib/gastosEdicion.ts`, `lib/gastosCategorias.ts` |
| [0028](0028-cuatro-categorias-de-gastos-por-el-fin-del-gasto.md) | Agrupar los gastos en cuatro categorías, sumando las suscripciones a Ocio y personal | `lib/gastosCategorias.ts`, `components/GastoForm.tsx`, `components/GastosSection.tsx`, `components/SugerenciasGastos.tsx` |
| [0027](0027-gastos-con-periodos-agrupados-por-concepto.md) | Mostrar los períodos de un mismo gasto como un solo concepto con su línea de tiempo | `lib/gastosEdicion.ts`, `components/GastosSection.tsx`, `components/GastoForm.tsx` |

## Asistente

| # | Decisión | Código |
|---|---|---|
| [0016](0016-perfil-inversor-como-memoria-del-asesor.md) | Memoria del asesor en un archivo de perfil local, con escritura acotada | `lib/perfilInversor.ts` |
| [0017](0017-objetivos-de-composicion-en-el-sheet.md) | Objetivos de composición en el Sheet, no en localStorage | `lib/objetivos.ts`, `lib/dimensiones.ts`, `components/RebalanceoTab.tsx` |
| [0029](0029-lectura-fallida-no-es-lista-vacia.md) | Tratar una lectura fallida del Sheet como error, no como lista vacía, en las hojas que se reescriben enteras | `lib/sheets.ts`, `lib/gastosFijos.ts`, `lib/objetivos.ts`, `lib/ratiosGuardados.ts`, `components/GastosSection.tsx`, `lib/useObjetivos.ts`, `components/RatiosTab.tsx` |
| [0039](0039-revision-tecnica-semanal-en-el-mail.md) | Revisión técnica semanal en el mail, con niveles en el Sheet y tendencias recalculadas en el código | `lib/revisionTecnica.ts`, `lib/alertas.ts` |
| [0040](0040-brief-de-noticias-y-fundamentales-escrito-por-una-sesion-programada.md) | El brief de noticias y fundamentales lo escribe una sesión programada en una rama privada y el workflow lo manda al job | `lib/briefSemanal.ts`, `lib/alertas.ts`, `lib/revisionTecnica.ts`, `app/api/alertas/semanal/route.ts`, `.github/workflows/alerta-semanal.yml`, `vercel.json` |
| [0041](0041-historial-de-briefs-en-el-sheet.md) | El historial de briefs se guarda en el Sheet desde el job del domingo | `lib/briefsGuardados.ts`, `app/api/alertas/semanal/route.ts`, `app/api/briefs/route.ts`, `components/BriefTab.tsx` |
| [0042](0042-variacion-de-la-semana-del-brief-calculada-en-vivo.md) | La variación de la semana de cada brief se calcula en vivo con fecha de corte | `lib/variacionSemanal.ts`, `app/api/variacion-semanal/route.ts`, `components/BriefTab.tsx`, `components/MapaSemana.tsx` |
| [0043](0043-cartera-argentina-en-el-brief-por-grupo.md) | La cartera argentina entra al brief y al mapa de la semana por grupo de tasa, con BYMA como respaldo de precios | `lib/variacionBrief.ts`, `lib/variacionSemanal.ts`, `lib/performance.ts`, `app/api/variacion-semanal/route.ts`, `components/BriefTab.tsx`, `components/MapaSemana.tsx`, `lib/alertas.ts` |

## Fuentes externas

| # | Decisión | Código |
|---|---|---|
| [0008](0008-yahoo-cookie-crumb-y-yield-desde-chart.md) | Cookie+crumb para Yahoo; el yield se deriva del chart | `lib/yahooCrumb.ts`, `lib/calendario.ts` |
| [0031](0031-pagos-de-bonos-pasados-desde-la-ficha-y-el-sheet.md) | Mostrar los pagos de bonos ya ocurridos con la ficha de bonistas y un registro propio en el Sheet | `lib/bonosArg.ts`, `lib/pagosBonos.ts`, `lib/calendario.ts`, `app/api/alertas/semanal/route.ts` |

## Infraestructura

| # | Decisión | Código |
|---|---|---|
| [0009](0009-dotenv-quiet-en-stdio-mcp.md) | `dotenv` en modo silencioso: stdout es del protocolo MCP | `mcp/server.ts` |
| [0010](0010-webpack-cache-en-memoria-por-onedrive.md) | Cache de webpack en memoria en dev, por OneDrive | `next.config.ts` |
| [0014](0014-hmac-webcrypto-por-edge-runtime.md) | Firmar la sesión con WebCrypto, no con `node:crypto` | `lib/session.ts` |
| [0033](0033-alerta-semanal-con-disparo-de-respaldo-el-domingo.md) | Disparar la alerta semanal dos veces el domingo y mandar un solo mail | `.github/workflows/alerta-semanal.yml`, `app/api/alertas/semanal/route.ts`, `lib/alertas.ts` |
| [0034](0034-espejo-con-historia-curada.md) | Publicar en el espejo la historia del repo privado desde la limpieza, commit por commit | `scripts/publicar-espejo.ts` |
| [0035](0035-bloqueo-con-passkey-en-cada-apertura.md) | Bloquear la app con una passkey en cada apertura, con un desbloqueo corto que renueva un latido | `lib/webauthn.ts`, `lib/session.ts`, `middleware.ts`, `components/BloqueoFaceId.tsx` |
| [0036](0036-bloquear-al-salir-con-una-marca-del-cliente.md) | Bloquear al salir de la app con una marca que pone el cliente, sobre el vencimiento del servidor | `components/BloqueoFaceId.tsx`, `middleware.ts`, `lib/cookiesAuth.ts` |
| [0037](0037-ingreso-solo-con-passkey.md) | En producción se entra solo con passkey; la contraseña queda como recuperación que se prende a mano | `lib/session.ts`, `middleware.ts`, `app/api/auth/login/route.ts`, `lib/avisoSeguridad.ts`, `next.config.ts` |
| [0038](0038-compu-de-confianza.md) | Una compu en la que se entró con passkey puede quedar recordada 30 días, sin bloqueo | `lib/session.ts`, `middleware.ts`, `app/api/auth/passkey/acceso/route.ts`, `app/login/LoginCliente.tsx` |

## Reemplazadas

| # | Decisión | Reemplazada por |
|---|---|---|
| [0013](0013-benchmarks-incluyen-aportes.md) | La serie de la cartera en benchmarks incluye aportes | [0022](0022-twr-modified-dietz-encadenado.md) |
| [0015](0015-cron-semanal-en-github-actions.md) | Disparar la alerta semanal desde GitHub Actions, no Vercel Cron | [0033](0033-alerta-semanal-con-disparo-de-respaldo-el-domingo.md) |
| [0026](0026-lista-cerrada-de-cinco-categorias-de-gastos.md) | Agrupar los gastos en una lista cerrada de cinco categorías, por el fin del gasto | [0028](0028-cuatro-categorias-de-gastos-por-el-fin-del-gasto.md) |
| [0030](0030-repo-privado-y-espejo-publico.md) | Desarrollar en un repo privado y publicar un espejo sin historia, con lo que delata la cartera en el Sheet | [0034](0034-espejo-con-historia-curada.md) |

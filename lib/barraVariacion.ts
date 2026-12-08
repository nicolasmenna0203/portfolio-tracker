// Geometría de la barra de Rebalanceo (`components/RebalanceoTab.tsx`): una
// barra por categoría con su participación actual y un segmento que marca cuánta
// plata se movió contra el mes anterior.
//
// Todo se mide en % del total ACTUAL del grupo, tanto el monto actual como el
// anterior. Así el segmento va del monto anterior al actual y su largo es
// exactamente |delta| / total, la misma plata que dice la etiqueta. Y el borde
// del color sólido es siempre el menor de los dos:
//
//   suba:  sólido 0 → anterior, verde anterior → actual (la barra termina en la
//          participación actual, donde se compara contra la marca del objetivo)
//   baja:  sólido 0 → actual, rojo actual → anterior (un "fantasma" de lo que
//          se fue, por fuera de lo que queda)
//
// Una versión anterior pegaba el verde por fuera del % actual y el rojo por
// dentro: en una suba lo pintado pasaba la participación real y en una baja el
// sólido cortaba en 2·actual − anterior, que no es nada.
//
// El segmento es plata, no participación: una categoría puede perder plata y
// ganar pp si el total cayó más. Las pp van aparte, en el header de la fila
// (alternativa descartada: segmento de pctAnt a pctAct, que dejaba una etiqueta
// en plata roja sobre un segmento verde).
//
// Categorías que aparecen (anterior 0) o desaparecen (actual 0) salen del mismo
// cálculo, sin casos especiales: el segmento arranca en 0.

export interface GeometriaBarra {
  /** Ancho del color sólido, en % de la barra. */
  solido: number;
  /** Inicio del segmento de variación, en %. */
  segInicio: number;
  /** Ancho del segmento de variación, en %; 0 si no hay variación que dibujar. */
  segAncho: number;
  /** `true` si el segmento es suba (verde), `false` si es baja (rojo). */
  suba: boolean;
  /** Centro del segmento, en %, para ubicar la etiqueta debajo. */
  centro: number;
}

const enBarra = (x: number) => Math.min(Math.max(x, 0), 100);

/**
 * @param actual    monto de la categoría en el mes elegido
 * @param anterior  monto de la categoría en el mes anterior
 * @param total     total del grupo en el mes elegido (la escala de la barra)
 * @param hayAnterior sin mes anterior no hay segmento: la barra es solo el % actual
 */
export function geometriaBarra(
  actual: number,
  anterior: number,
  total: number,
  hayAnterior: boolean,
): GeometriaBarra {
  const escala = total > 0 ? 100 / total : 0;
  const wAct = enBarra(actual * escala);
  if (!hayAnterior) {
    return { solido: wAct, segInicio: wAct, segAncho: 0, suba: true, centro: wAct };
  }
  const wAnt = enBarra(anterior * escala);
  const ini = Math.min(wAct, wAnt);
  const fin = Math.max(wAct, wAnt);
  return {
    solido: ini,
    segInicio: ini,
    segAncho: fin - ini,
    suba: actual >= anterior,
    centro: (ini + fin) / 2,
  };
}

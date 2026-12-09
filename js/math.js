(function (global) {
  const PROBLEM = {
    baseAdobes: 40,
    targetAdobes: 300,
    base: { tierra: 8, agua: 12, paja: 2 },
    units: { tierra: 'carretillas', agua: 'baldes', paja: 'atados' },
    labels: { tierra: 'Tierra arcillosa', agua: 'Agua', paja: 'Paja (ichu)' }
  };

  function parseNum(val) {
    const clean = String(val == null ? '' : val).trim().replace(',', '.');
    if (!clean) return 0;
    const n = Number(clean);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  // Analiza el estado visual en tiempo real de la mezcla (a cualquier escala)
  function analyzeMixVisual(tierra, agua, paja) {
    if (tierra <= 0 && agua <= 0 && paja <= 0) {
      return {
        state: 'empty',
        badge: 'Sin mezcla todavía',
        detail: 'Agrega tierra, agua y paja para ver cómo reacciona la mezcla en el molde 3D.',
        wetness: 0,
        dryness: 0,
        crackLevel: 0,
        strawDensity: 0,
        fillRatio: 0.05
      };
    }

    if (tierra <= 0) {
      return {
        state: 'wet',
        badge: 'Falta tierra arcillosa',
        detail: 'Sin tierra arcillosa no hay cuerpo para formar el bloque de adobe.',
        wetness: agua > 0 ? 1 : 0,
        dryness: 0,
        crackLevel: 0,
        strawDensity: Math.min(1, paja / 10),
        fillRatio: 0.18
      };
    }

    const waterRatio = agua / tierra;       // Referencia ideal: 12 / 8 = 1.5
    const strawRatio = paja / tierra;       // Referencia ideal: 2 / 8 = 0.25
    const fillRatio = Math.min(1, 0.25 + (tierra / 60) * 0.75);

    const isDry = waterRatio < 1.15;
    const isWet = waterRatio > 1.85;
    const lowStraw = strawRatio < 0.17;
    const highStraw = strawRatio > 0.38;

    const wetness = Math.max(0, Math.min(1, (waterRatio - 1.5) / 1.4));
    const dryness = Math.max(0, Math.min(1, (1.5 - waterRatio) / 1.2));
    const crackLevel = Math.max(
      dryness * 0.85,
      lowStraw ? Math.min(1, (0.25 - strawRatio) / 0.25) : 0
    );
    const strawDensity = Math.max(0, Math.min(1.4, strawRatio / 0.25));

    if (!isDry && !isWet && !lowStraw && !highStraw) {
      return {
        state: 'ok',
        badge: 'Mezcla equilibrada',
        detail: 'La relación entre tierra, agua y paja (ichu) mantiene una consistencia uniforme y firme.',
        wetness: 0,
        dryness: 0,
        crackLevel: 0,
        strawDensity: 1,
        fillRatio
      };
    }

    if (isDry) {
      return {
        state: 'dry',
        badge: 'Muy seca · falta agua',
        detail: 'Hay demasiada tierra respecto al agua: la masa se reseca, cuesta amasarla y aparecen grietas.',
        wetness: 0,
        dryness,
        crackLevel: Math.max(0.55, crackLevel),
        strawDensity,
        fillRatio
      };
    }

    if (isWet) {
      return {
        state: 'wet',
        badge: 'Muy aguada · sobra agua',
        detail: 'El exceso de agua vuelve la mezcla demasiado líquida: se desparrama y pierde firmeza al desmoldar.',
        wetness: Math.max(0.45, wetness),
        dryness: 0,
        crackLevel: 0,
        strawDensity,
        fillRatio
      };
    }

    if (lowStraw) {
      return {
        state: 'straw',
        badge: 'Falta paja (ichu)',
        detail: 'La humedad está bien, pero falta paja picada para amarrar el barro y evitar rajaduras al secar.',
        wetness: 0,
        dryness: 0.15,
        crackLevel: Math.max(0.65, crackLevel),
        strawDensity,
        fillRatio
      };
    }

    return {
      state: 'straw',
      badge: 'Demasiada paja (ichu)',
      detail: 'El exceso de fibra suelta dificulta compactar el barro dentro de la adobera.',
      wetness: 0,
      dryness: 0.1,
      crackLevel: 0.15,
      strawDensity: 1.35,
      fillRatio
    };
  }

  function classifyFor300(key, val) {
    const baseQty = PROBLEM.base[key];
    const baseAdobes = PROBLEM.baseAdobes;
    const target = PROBLEM.targetAdobes;
    if (!Number.isFinite(val) || val <= 0) return 'invalid';

    const baseRatio = baseQty / baseAdobes;
    const propRatio = val / target;
    if (Math.abs(propRatio - baseRatio) <= 1e-4) return 'correct';

    if (Math.abs(val - (baseQty + (target - baseAdobes))) <= 1.5) return 'additive_error';

    const inverted = (baseAdobes / baseQty) * target;
    if (Math.abs(val - inverted) <= Math.max(2, inverted * 0.02)) return 'inverted_ratio';

    return propRatio < baseRatio ? 'too_low' : 'too_high';
  }

  function validateFor300(tierra, agua, paja) {
    const checks = {
      tierra: classifyFor300('tierra', tierra),
      agua: classifyFor300('agua', agua),
      paja: classifyFor300('paja', paja)
    };
    const arr = [checks.tierra, checks.agua, checks.paja];
    const hasInvalid = arr.some(s => s === 'invalid');
    const allCorrect = arr.every(s => s === 'correct');

    if (hasInvalid) {
      return {
        kind: 'warn',
        allCorrect: false,
        additiveDetected: false,
        title: 'Ingresa cantidades mayores que cero en los tres materiales',
        summary: 'Ajusta tierra (carretillas), agua (baldes) y paja (atados) antes de probar para 300 adobes.',
        items: []
      };
    }

    if (allCorrect) {
      return {
        kind: 'ok',
        allCorrect: true,
        additiveDetected: false,
        title: '¡Exacto! Conservaste la proporción para los 300 adobes',
        summary: 'Tus tres cantidades mantienen exactamente la misma razón que la experiencia inicial de 40 adobes. Ahora explica en tu ficha cómo lo comprobaste.',
        items: [
          'Tierra: conserva la razón respecto a la tanda inicial.',
          'Agua: conserva la razón respecto a la tanda inicial.',
          'Paja (ichu): conserva la razón respecto a la tanda inicial.'
        ]
      };
    }

    // Detectar si las razones internas son exactas pero la escala corresponde a otra cantidad de adobes
    const scaleT = tierra / PROBLEM.base.tierra;
    const scaleA = agua / PROBLEM.base.agua;
    const scaleP = paja / PROBLEM.base.paja;
    const internallyProportional =
      Math.abs(scaleT - scaleA) <= 0.015 && Math.abs(scaleA - scaleP) <= 0.015;

    let additiveDetected = arr.some(s => s === 'additive_error');
    if (!additiveDetected) {
      const dT = tierra - PROBLEM.base.tierra;
      const dA = agua - PROBLEM.base.agua;
      const dP = paja - PROBLEM.base.paja;
      if (dT > 0 && Math.abs(dT - dA) <= 0.5 && Math.abs(dA - dP) <= 0.5) {
        additiveDetected = true;
      }
    }

    if (internallyProportional) {
      const estimatedAdobes = Math.round(scaleT * PROBLEM.baseAdobes);
      return {
        kind: 'warn',
        allCorrect: false,
        additiveDetected: false,
        title: '¡Buena proporción, pero aún no es para 300 adobes!',
        summary:
          'Tu mezcla sí está equilibrada (alcanzaría aproximadamente para ' +
          estimatedAdobes +
          ' adobes), pero la familia necesita producir 300. Revisa cuántas veces cabe 40 en 300.',
        items: []
      };
    }

    const items = ['tierra', 'agua', 'paja'].map(k => {
      const st = checks[k];
      const lbl = PROBLEM.labels[k] + ' (' + PROBLEM.units[k] + ')';
      if (st === 'correct') return '✓ ' + lbl + ': conserva la proporción para 300 adobes.';
      if (st === 'additive_error') return '✕ ' + lbl + ': parece que sumaste la diferencia de adobes en lugar de multiplicar por un factor.';
      if (st === 'inverted_ratio') return '✕ ' + lbl + ': revisa el orden de la división o multiplicación; la cifra es desproporcionadamente alta.';
      if (st === 'too_low') return '✕ ' + lbl + ': cantidad menor a la necesaria para mantener la mezcla inicial.';
      return '✕ ' + lbl + ': cantidad mayor a la necesaria para mantener la mezcla inicial.';
    });

    return {
      kind: 'err',
      allCorrect: false,
      additiveDetected,
      title: additiveDetected
        ? 'Cuidado: sumar la misma cifra rompe la proporción'
        : 'La mezcla todavía no coincide con los 300 adobes',
      summary: additiveDetected
        ? 'Observa el modelo 3D: al sumar la diferencia a cada material, la proporción se desequilibra. En proporcionalidad directa se multiplica cada insumo por el mismo factor.'
        : 'Revisa cada material y, si necesitas una orientación matemática, usa el botón de pista.',
      items
    };
  }

  function getHint(level, additiveDetected) {
    if (level <= 0) return '';
    if (level === 1) {
      return additiveDetected
        ? 'Pista 1: Si quisieras hacer el doble de adobes (80 en lugar de 40), ¿sumarías 40 a cada material o multiplicarías cada uno por 2? Aplica esa misma idea para pasar de 40 a 300.'
        : 'Pista 1: Compara 300 adobes con la tanda conocida de 40 adobes. ¿Cuántas tandas completas de 40 caben en 300, y qué parte de tanda falta?';
    }
    if (level === 2) {
      return 'Pista 2: Calcula el factor de escala dividiendo 300 ÷ 40 (o halla primero los materiales para la mitad de 40, es decir 20 adobes, y combínalos hasta llegar a 300).';
    }
    return 'Pista 3: Multiplica cada cantidad inicial (8 carretillas, 12 baldes y 2 atados) por el mismo factor obtenido de 300 ÷ 40. Luego comprueba que material ÷ 300 sea igual a material inicial ÷ 40.';
  }

  const api = { PROBLEM, parseNum, analyzeMixVisual, validateFor300, getHint };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.AdobeMath = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);

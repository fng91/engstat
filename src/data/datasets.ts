import Papa from 'papaparse';
import { ColumnSummary, DataRow, Dataset, ModelingType } from '../types/eda';
import { computeDescriptiveStats } from '../utils/summaryStats';

export function computeColumnSummaries(
  rows: DataRow[],
  overrides: Record<string, ModelingType> = {}
): ColumnSummary[] {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0]);

  return keys.map((name) => {
    const rawVals = rows.map((r) => r[name]);
    const nonNull = rawVals.filter(
      (v) => v !== null && v !== undefined && v !== '' && !Number.isNaN(v)
    );
    const missingCount = rows.length - nonNull.length;
    const uniqueValues = new Set(nonNull.map((v) => String(v)));

    const numericVals = nonNull
      .map((v) => (typeof v === 'number' ? v : Number(v)))
      .filter((v) => Number.isFinite(v));

    const isNumeric =
      nonNull.length > 0 && numericVals.length === nonNull.length;

    const inferredType: ModelingType =
      overrides[name] ??
      (isNumeric && uniqueValues.size > 6 ? 'continuous' : isNumeric ? 'continuous' : 'categorical');

    if (isNumeric && numericVals.length > 0) {
      const desc = computeDescriptiveStats(numericVals, 0.95, missingCount);

      const counts = new Map<string, number>();
      if (inferredType === 'categorical') {
        nonNull.forEach((v) => {
          const k = String(v);
          counts.set(k, (counts.get(k) ?? 0) + 1);
        });
      }

      return {
        name,
        label: name.replace(/_/g, ' '),
        modelingType: inferredType,
        nonNullCount: nonNull.length,
        missingCount,
        uniqueCount: uniqueValues.size,
        min: desc?.min,
        max: desc?.max,
        mean: desc?.mean,
        sd: desc?.sd,
        se: desc?.se,
        ci95Lower: desc?.ciLower,
        ci95Upper: desc?.ciUpper,
        q25: desc?.q25,
        median: desc?.median,
        q75: desc?.q75,
        topCategories:
          counts.size > 0
            ? Array.from(counts.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 6)
                .map(([value, count]) => ({ value, count }))
            : undefined,
      };
    }

    const counts = new Map<string, number>();
    nonNull.forEach((v) => {
      const k = String(v);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    });

    return {
      name,
      label: name.replace(/_/g, ' '),
      modelingType: overrides[name] ?? 'categorical',
      nonNullCount: nonNull.length,
      missingCount,
      uniqueCount: uniqueValues.size,
      topCategories: Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([value, count]) => ({ value, count })),
    };
  });
}

// Deterministic pseudo-random generator for clean reproducible R sample datasets
function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function normal(rng: () => number, mean: number, sd: number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * sd;
}

function buildPenguinsDataset(): Dataset {
  const rng = createRng(4207);
  const specs = [
    {
      species: 'Adelie',
      islands: ['Torgersen', 'Biscoe', 'Dream'],
      billLen: [38.8, 2.6],
      billDep: [18.3, 1.2],
      flipper: [190, 6.5],
      mass: [3700, 450],
      n: 48,
    },
    {
      species: 'Chinstrap',
      islands: ['Dream'],
      billLen: [48.8, 3.3],
      billDep: [18.4, 1.1],
      flipper: [196, 7.1],
      mass: [3733, 384],
      n: 36,
    },
    {
      species: 'Gentoo',
      islands: ['Biscoe'],
      billLen: [47.5, 3.1],
      billDep: [15.0, 1.0],
      flipper: [217, 6.5],
      mass: [5076, 504],
      n: 44,
    },
  ];

  const rows: DataRow[] = [];
  for (const sp of specs) {
    for (let i = 0; i < sp.n; i++) {
      const sex = i % 2 === 0 ? 'female' : 'male';
      const sexShift = sex === 'male' ? 1 : -1;
      const flipper = Math.round(normal(rng, sp.flipper[0] + sexShift * 3.2, sp.flipper[1]));
      const massBase = sp.mass[0] + (flipper - sp.flipper[0]) * 42 + sexShift * 260;
      const body_mass_g = Math.round(normal(rng, massBase, sp.mass[1] * 0.65) / 25) * 25;
      const bill_length_mm = Number(
        (normal(rng, sp.billLen[0] + sexShift * 1.4, sp.billLen[1] * 0.85) + (flipper - sp.flipper[0]) * 0.14).toFixed(1)
      );
      const bill_depth_mm = Number(
        (normal(rng, sp.billDep[0] + sexShift * 0.55, sp.billDep[1] * 0.85)).toFixed(1)
      );
      const island = sp.islands[i % sp.islands.length];
      const year = 2007 + (i % 3);
      rows.push({
        species: sp.species,
        island,
        bill_length_mm,
        bill_depth_mm,
        flipper_length_mm: flipper,
        body_mass_g,
        sex,
        year,
      });
    }
  }

  return {
    id: 'penguins',
    name: 'palmerpenguins::penguins',
    rObjectName: 'palmerpenguins::penguins',
    sourceLabel: 'Palmer Archipelago LTER',
    description: 'Morphometric measurements for Adelie, Chinstrap, and Gentoo penguins.',
    columns: computeColumnSummaries(rows, { year: 'categorical' }),
    rows,
  };
}

function buildMtcarsDataset(): Dataset {
  const raw: Array<[string, number, number, number, number, number, number, number, number, number, number, number]> = [
    ['Mazda RX4', 21.0, 6, 160.0, 110, 3.90, 2.620, 16.46, 0, 1, 4, 4],
    ['Mazda RX4 Wag', 21.0, 6, 160.0, 110, 3.90, 2.875, 17.02, 0, 1, 4, 4],
    ['Datsun 710', 22.8, 4, 108.0, 93, 3.85, 2.320, 18.61, 1, 1, 4, 1],
    ['Hornet 4 Drive', 21.4, 6, 258.0, 110, 3.08, 3.215, 19.44, 1, 0, 3, 1],
    ['Hornet Sportabout', 18.7, 8, 360.0, 175, 3.15, 3.440, 17.02, 0, 0, 3, 2],
    ['Valiant', 18.1, 6, 225.0, 105, 2.76, 3.460, 20.22, 1, 0, 3, 1],
    ['Duster 360', 14.3, 8, 360.0, 245, 3.21, 3.570, 15.84, 0, 0, 3, 4],
    ['Merc 240D', 24.4, 4, 146.7, 62, 3.69, 3.190, 20.00, 1, 0, 4, 2],
    ['Merc 230', 22.8, 4, 140.8, 95, 3.92, 3.150, 22.90, 1, 0, 4, 2],
    ['Merc 280', 19.2, 6, 167.6, 123, 3.92, 3.440, 18.30, 1, 0, 4, 4],
    ['Merc 280C', 17.8, 6, 167.6, 123, 3.92, 3.440, 18.90, 1, 0, 4, 4],
    ['Merc 450SE', 16.4, 8, 275.8, 180, 3.07, 4.070, 17.40, 0, 0, 3, 3],
    ['Merc 450SL', 17.3, 8, 275.8, 180, 3.07, 3.730, 17.60, 0, 0, 3, 3],
    ['Merc 450SLC', 15.2, 8, 275.8, 180, 3.07, 3.780, 18.00, 0, 0, 3, 3],
    ['Cadillac Fleetwood', 10.4, 8, 472.0, 205, 2.93, 5.250, 17.98, 0, 0, 3, 4],
    ['Lincoln Continental', 10.4, 8, 460.0, 215, 3.00, 5.424, 17.82, 0, 0, 3, 4],
    ['Chrysler Imperial', 14.7, 8, 440.0, 230, 3.23, 5.345, 17.42, 0, 0, 3, 4],
    ['Fiat 128', 32.4, 4, 78.7, 66, 4.08, 2.200, 19.47, 1, 1, 4, 1],
    ['Honda Civic', 30.4, 4, 75.7, 52, 4.93, 1.615, 18.52, 1, 1, 4, 2],
    ['Toyota Corolla', 33.9, 4, 71.1, 65, 4.22, 1.835, 19.90, 1, 1, 4, 1],
    ['Toyota Corona', 21.5, 4, 120.1, 97, 3.70, 2.465, 20.01, 1, 0, 3, 1],
    ['Dodge Challenger', 15.5, 8, 318.0, 150, 2.76, 3.520, 16.87, 0, 0, 3, 2],
    ['AMC Javelin', 15.2, 8, 304.0, 150, 3.15, 3.435, 17.30, 0, 0, 3, 2],
    ['Camaro Z28', 13.3, 8, 350.0, 245, 3.73, 3.840, 15.41, 0, 0, 3, 4],
    ['Pontiac Firebird', 19.2, 8, 400.0, 175, 3.08, 3.845, 17.05, 0, 0, 3, 2],
    ['Fiat X1-9', 27.3, 4, 79.0, 66, 4.08, 1.935, 18.90, 1, 1, 4, 1],
    ['Porsche 914-2', 26.0, 4, 120.3, 91, 4.43, 2.140, 16.70, 0, 1, 5, 2],
    ['Lotus Europa', 30.4, 4, 95.1, 113, 3.77, 1.513, 16.90, 1, 1, 5, 2],
    ['Ford Pantera L', 15.8, 8, 351.0, 264, 4.22, 3.170, 14.50, 0, 1, 5, 4],
    ['Ferrari Dino', 19.7, 6, 145.0, 175, 3.62, 2.770, 15.50, 0, 1, 5, 6],
    ['Maserati Bora', 15.0, 8, 301.0, 335, 3.54, 3.570, 14.60, 0, 1, 5, 8],
    ['Volvo 142E', 21.4, 4, 121.0, 109, 4.11, 2.780, 18.60, 1, 1, 4, 2],
  ];

  const rows: DataRow[] = raw.map((r) => ({
    model: r[0],
    mpg: r[1],
    cyl: `${r[2]} cyl`,
    disp: r[3],
    hp: r[4],
    drat: r[5],
    wt: r[6],
    qsec: r[7],
    engine: r[8] === 1 ? 'Straight' : 'V-shaped',
    transmission: r[9] === 1 ? 'Manual' : 'Automatic',
    gear: `${r[10]} gears`,
    carb: r[11],
  }));

  return {
    id: 'mtcars',
    name: 'datasets::mtcars',
    rObjectName: 'mtcars',
    sourceLabel: 'Motor Trend 1974',
    description: 'Fuel consumption and 10 aspects of automobile design for 32 cars.',
    columns: computeColumnSummaries(rows, {
      cyl: 'categorical',
      engine: 'categorical',
      transmission: 'categorical',
      gear: 'categorical',
    }),
    rows,
  };
}

function buildIrisDataset(): Dataset {
  const rng = createRng(1936);
  const speciesSpecs = [
    { name: 'setosa', sl: [5.01, 0.35], sw: [3.43, 0.38], pl: [1.46, 0.17], pw: [0.25, 0.11] },
    { name: 'versicolor', sl: [5.94, 0.52], sw: [2.77, 0.31], pl: [4.26, 0.47], pw: [1.33, 0.20] },
    { name: 'virginica', sl: [6.59, 0.64], sw: [2.97, 0.32], pl: [5.55, 0.55], pw: [2.03, 0.27] },
  ];

  const rows: DataRow[] = [];
  for (const sp of speciesSpecs) {
    for (let i = 0; i < 50; i++) {
      const z = normal(rng, 0, 1);
      const Sepal_Length = Number((sp.sl[0] + z * sp.sl[1] * 0.6 + normal(rng, 0, sp.sl[1] * 0.65)).toFixed(1));
      const Sepal_Width = Number((sp.sw[0] + z * sp.sw[1] * 0.4 + normal(rng, 0, sp.sw[1] * 0.75)).toFixed(1));
      const Petal_Length = Number(Math.max(1.0, sp.pl[0] + z * sp.pl[1] * 0.75 + normal(rng, 0, sp.pl[1] * 0.5)).toFixed(1));
      const Petal_Width = Number(Math.max(0.1, sp.pw[0] + z * sp.pw[1] * 0.75 + normal(rng, 0, sp.pw[1] * 0.5)).toFixed(1));
      rows.push({
        Sepal_Length,
        Sepal_Width,
        Petal_Length,
        Petal_Width,
        Species: sp.name,
      });
    }
  }

  return {
    id: 'iris',
    name: 'datasets::iris',
    rObjectName: 'iris',
    sourceLabel: 'Edgar Anderson / R.A. Fisher',
    description: 'Sepal and petal dimensions across 150 iris flowers in three species.',
    columns: computeColumnSummaries(rows),
    rows,
  };
}

function buildDiamondsDataset(): Dataset {
  const rng = createRng(2026);
  const cuts = ['Fair', 'Good', 'Very Good', 'Premium', 'Ideal'];
  const colors = ['D', 'E', 'F', 'G', 'H', 'I', 'J'];
  const clarities = ['SI2', 'SI1', 'VS2', 'VS1', 'VVS2', 'IF'];
  const cutMult: Record<string, number> = {
    Fair: 0.85,
    Good: 0.94,
    'Very Good': 1.02,
    Premium: 1.07,
    Ideal: 1.14,
  };

  const rows: DataRow[] = [];
  for (let i = 0; i < 160; i++) {
    const cut = cuts[Math.floor(rng() * cuts.length)];
    const color = colors[Math.floor(rng() * colors.length)];
    const clarity = clarities[Math.floor(rng() * clarities.length)];
    const carat = Number(Math.max(0.22, Math.min(2.4, Math.exp(normal(rng, -0.35, 0.55)))).toFixed(2));
    const depth = Number(normal(rng, 61.7, 1.3).toFixed(1));
    const table = Number(normal(rng, 57.5, 2.1).toFixed(1));
    const basePrice = 3400 * Math.pow(carat, 1.72) * cutMult[cut];
    const clarityMult = 0.88 + clarities.indexOf(clarity) * 0.065;
    const price = Math.round(Math.max(330, normal(rng, basePrice * clarityMult, basePrice * 0.12)));

    rows.push({
      carat,
      cut,
      color,
      clarity,
      depth,
      table,
      price,
    });
  }

  return {
    id: 'diamonds',
    name: 'ggplot2::diamonds (sample)',
    rObjectName: 'ggplot2::diamonds',
    sourceLabel: 'ggplot2 Bundled Sample',
    description: 'Prices and quality attributes of 160 sampled round-cut diamonds.',
    columns: computeColumnSummaries(rows),
    rows,
  };
}

function buildPistonringsDataset(): Dataset {
  const rng = createRng(7400);
  const rows: DataRow[] = [];

  // 40 samples of n = 5 piston ring diameters (Montgomery / qcc::pistonrings)
  // Samples 1..25 (Phase I) centered at 74.001 mm, SD ~ 0.010
  // Samples 26..40 (Phase II) introduce gradual tool wear / shift on samples 35..40
  for (let sample = 1; sample <= 40; sample++) {
    const trial = sample <= 25 ? 'Phase I (TRUE)' : 'Phase II (FALSE)';
    const shift =
      sample >= 37 ? 0.022 : sample >= 34 ? 0.012 : sample === 14 ? -0.008 : 0;

    for (let obs = 1; obs <= 5; obs++) {
      const diameter = Number((74.001 + shift + normal(rng, 0, 0.0098)).toFixed(3));
      rows.push({
        diameter,
        sample,
        trial,
      });
    }
  }

  return {
    id: 'pistonrings',
    name: 'qcc::pistonrings',
    rObjectName: 'pistonrings',
    sourceLabel: 'Montgomery SQC / qcc',
    description: '200 piston ring inside-diameter measurements across 40 subgroups (n = 5).',
    columns: computeColumnSummaries(rows, {
      sample: 'categorical',
      trial: 'categorical',
    }),
    rows,
  };
}

function buildOrangejuiceDataset(): Dataset {
  const rng = createRng(5402);
  const rows: DataRow[] = [];
  // 54 samples of n = 50 juice cans inspected for leaks (qcc::orangejuice)
  for (let sample = 1; sample <= 54; sample++) {
    const trial = sample <= 30 ? 'Phase I (TRUE)' : 'Phase II (FALSE)';
    const pBase =
      sample === 15 || sample === 23
        ? 0.38
        : sample >= 44 && sample <= 48
        ? 0.28
        : 0.11;
    let D = 0;
    const size = 50;
    for (let k = 0; k < size; k++) {
      if (rng() < pBase) D++;
    }
    rows.push({
      sample,
      D,
      size,
      trial,
    });
  }

  return {
    id: 'orangejuice',
    name: 'qcc::orangejuice',
    rObjectName: 'orangejuice',
    sourceLabel: 'Montgomery SQC / qcc',
    description: 'Defective orange juice concentrate cans across 54 batches (n = 50).',
    columns: computeColumnSummaries(rows, {
      sample: 'categorical',
      trial: 'categorical',
    }),
    rows,
  };
}

function buildGageRrDataset(): Dataset {
  const rng = createRng(8810);
  const rows: DataRow[] = [];
  const parts = Array.from({ length: 10 }, (_, i) => `Part_${String(i + 1).padStart(2, '0')}`);
  const partTrueOffsets = [-0.048, -0.029, -0.015, -0.004, 0.006, 0.014, 0.025, 0.038, -0.036, 0.049];
  const operators = [
    { name: 'Op_A', bias: -0.003, repeatSd: 0.0045 },
    { name: 'Op_B', bias: 0.005, repeatSd: 0.0052 },
    { name: 'Op_C', bias: -0.001, repeatSd: 0.0048 },
  ];

  for (let pIdx = 0; pIdx < parts.length; pIdx++) {
    for (let oIdx = 0; oIdx < operators.length; oIdx++) {
      const op = operators[oIdx];
      const interactionOffset = (pIdx % 3 === 0 ? 1 : -1) * (oIdx - 1) * 0.0018;
      for (let rep = 1; rep <= 3; rep++) {
        const diameter_mm = Number(
          (25.0 + partTrueOffsets[pIdx] + op.bias + interactionOffset + normal(rng, 0, op.repeatSd)).toFixed(4)
        );
        rows.push({
          part: parts[pIdx],
          operator: op.name,
          replicate: `Rep_${rep}`,
          diameter_mm,
        });
      }
    }
  }

  return {
    id: 'gage_rr_shaft',
    name: 'SixSigma::gage_rr_shaft',
    rObjectName: 'gage_rr_shaft',
    sourceLabel: 'Precision Machining MSA',
    description: 'Crossed Gage R&R study: 10 machined shafts × 3 operators × 3 replicates (LSL=24.85, USL=25.15 mm).',
    columns: computeColumnSummaries(rows, {
      part: 'categorical',
      operator: 'categorical',
      replicate: 'categorical',
    }),
    rows,
  };
}

function buildAttrInspectionDataset(): Dataset {
  const rng = createRng(9042);
  const rows: DataRow[] = [];
  const appraisers = [
    { name: 'Inspector_1', accuracy: 0.94 },
    { name: 'Inspector_2', accuracy: 0.87 },
    { name: 'Inspector_3', accuracy: 0.91 },
  ];

  for (let p = 1; p <= 30; p++) {
    const part = `Unit_${String(p).padStart(2, '0')}`;
    const reference = p % 4 === 0 || p % 7 === 0 ? 'Fail' : 'Pass';
    // Borderline units create realistic appraiser disagreement
    const isBorderline = p % 5 === 0;
    for (const app of appraisers) {
      for (let trial = 1; trial <= 2; trial++) {
        const pCorrect = isBorderline ? app.accuracy - 0.14 : app.accuracy + 0.04;
        const rating = rng() < pCorrect ? reference : reference === 'Pass' ? 'Fail' : 'Pass';
        rows.push({
          part,
          appraiser: app.name,
          trial: `Trial_${trial}`,
          rating,
          reference,
        });
      }
    }
  }

  return {
    id: 'attr_inspection',
    name: 'engstat::attr_inspection',
    rObjectName: 'attr_inspection',
    sourceLabel: 'Visual Surface Inspection',
    description: 'Attribute Agreement study: 30 solder-joint units × 3 appraisers × 2 trials vs reference standard.',
    columns: computeColumnSummaries(rows, {
      part: 'categorical',
      appraiser: 'categorical',
      trial: 'categorical',
      rating: 'categorical',
      reference: 'categorical',
    }),
    rows,
  };
}

function buildWaferFlatnessDataset(): Dataset {
  const rng = createRng(3318);
  const rows: DataRow[] = [];
  const tools = ['CMP_Tool_1', 'CMP_Tool_2'];

  // Right-skewed Weibull / LogNormal semiconductor wafer flatness (nm) & etch cycle time (s)
  for (let i = 1; i <= 120; i++) {
    const tool = tools[i % 2];
    const u1 = Math.max(1e-6, rng());
    const u2 = Math.max(1e-6, rng());
    // Weibull(shape=1.85, scale=4.2) + offset 1.4 nm for wafer total indicator reading (TIR)
    const weibullVal = 4.2 * Math.pow(-Math.log(u1), 1 / 1.85);
    const flatness_um = Number((1.4 + weibullVal * (tool === 'CMP_Tool_2' ? 1.08 : 0.94)).toFixed(3));
    const cycle_time_s = Number((28 + Math.exp(normal(rng, 2.35, 0.42))).toFixed(2));
    const leakage_ua = Number((0.45 * Math.pow(-Math.log(u2), 1 / 1.35) + 0.12).toFixed(3));
    rows.push({
      wafer_id: i,
      tool,
      flatness_um,
      cycle_time_s,
      leakage_ua,
    });
  }

  return {
    id: 'wafer_flatness',
    name: 'engstat::wafer_flatness',
    rObjectName: 'wafer_flatness',
    sourceLabel: 'Semiconductor Metrology',
    description: 'Skewed manufacturing metrics (wafer flatness μm, cycle time s, leakage μA) for non-normal capability.',
    columns: computeColumnSummaries(rows, {
      wafer_id: 'categorical',
      tool: 'categorical',
    }),
    rows,
  };
}

function buildDoeCcdDataset(): Dataset {
  const rng = createRng(7104);
  const rows: DataRow[] = [];
  // 2^3 Central Composite Design (8 cube + 6 axial alpha=1.682 + 6 center = 20 runs)
  const codedRuns: Array<[number, number, number, string]> = [
    [-1, -1, -1, 'Factorial'],
    [1, -1, -1, 'Factorial'],
    [-1, 1, -1, 'Factorial'],
    [1, 1, -1, 'Factorial'],
    [-1, -1, 1, 'Factorial'],
    [1, -1, 1, 'Factorial'],
    [-1, 1, 1, 'Factorial'],
    [1, 1, 1, 'Factorial'],
    [-1.682, 0, 0, 'Axial'],
    [1.682, 0, 0, 'Axial'],
    [0, -1.682, 0, 'Axial'],
    [0, 1.682, 0, 'Axial'],
    [0, 0, -1.682, 'Axial'],
    [0, 0, 1.682, 'Axial'],
    [0, 0, 0, 'Center'],
    [0, 0, 0, 'Center'],
    [0, 0, 0, 'Center'],
    [0, 0, 0, 'Center'],
    [0, 0, 0, 'Center'],
    [0, 0, 0, 'Center'],
  ];

  codedRuns.forEach(([x1, x2, x3, block], idx) => {
    const temp_c = Number((170 + 15 * x1).toFixed(2));
    const pressure_bar = Number((4.0 + 0.8 * x2).toFixed(2));
    const time_min = Number((40 + 10 * x3).toFixed(2));
    const trueYield =
      91.8 +
      2.4 * x1 +
      1.6 * x2 +
      1.1 * x3 -
      2.1 * x1 * x1 -
      1.7 * x2 * x2 -
      1.2 * x3 * x3 +
      1.35 * x1 * x2 -
      0.65 * x1 * x3;
    rows.push({
      run: idx + 1,
      point_type: block,
      temp_c,
      pressure_bar,
      time_min,
      yield_pct: Number((trueYield + normal(rng, 0, 0.45)).toFixed(2)),
    });
  });

  return {
    id: 'doe_ccd_yield',
    name: 'rsm::doe_ccd_yield',
    rObjectName: 'doe_ccd_yield',
    sourceLabel: 'Chemical Process RSM',
    description: '20-run Central Composite Design (temp_c, pressure_bar, time_min -> yield_pct) for quadratic optimization.',
    columns: computeColumnSummaries(rows, {
      run: 'categorical',
      point_type: 'categorical',
    }),
    rows,
  };
}

function buildDoeFractionalDataset(): Dataset {
  const rng = createRng(7219);
  const rows: DataRow[] = [];
  // 2^(4-1) Resolution IV fractional factorial (D = A*B*C) + 2 center points
  const base = [-1, 1];
  let run = 1;
  for (const a of base) {
    for (const b of base) {
      for (const c of base) {
        const d = a * b * c;
        const ra =
          2.15 -
          0.42 * a +
          0.31 * b -
          0.08 * c +
          0.19 * d +
          0.24 * a * b +
          normal(rng, 0, 0.05);
        rows.push({
          run: run++,
          speed_rpm: 1200 + 300 * a,
          feed_mm: Number((0.18 + 0.06 * b).toFixed(3)),
          coolant_lpm: 8 + 3 * c,
          depth_mm: Number((0.8 + 0.3 * d).toFixed(2)),
          surface_ra_um: Number(Math.max(0.4, ra).toFixed(3)),
        });
      }
    }
  }
  for (let k = 0; k < 2; k++) {
    rows.push({
      run: run++,
      speed_rpm: 1200,
      feed_mm: 0.18,
      coolant_lpm: 8,
      depth_mm: 0.8,
      surface_ra_um: Number((2.12 + normal(rng, 0, 0.05)).toFixed(3)),
    });
  }

  return {
    id: 'doe_fractional',
    name: 'FrF2::cnc_roughness',
    rObjectName: 'cnc_roughness',
    sourceLabel: 'CNC Machining Screening DOE',
    description: '2^(4-1) Resolution IV fractional factorial (D = ABC) screening 4 CNC parameters on surface finish Ra.',
    columns: computeColumnSummaries(rows, {
      run: 'categorical',
    }),
    rows,
  };
}

function buildReliabilityAltDataset(): Dataset {
  const rng = createRng(8421);
  const rows: DataRow[] = [];
  // Capacitor endurance ALT across 3 temperatures (85C, 105C, 125C), Ea = 0.72 eV, Weibull beta = 2.15
  const kB = 8.617333e-5;
  const beta = 2.15;
  const temps = [
    { temp_c: 85, censorTime: 6500, n: 18 },
    { temp_c: 105, censorTime: 2400, n: 18 },
    { temp_c: 125, censorTime: 950, n: 18 },
  ];

  for (const grp of temps) {
    const tempK = grp.temp_c + 273.15;
    // Scale eta calibrated so 125C ~ 420h, 85C ~ 5400h
    const eta = 420 * Math.exp((0.72 / kB) * (1 / tempK - 1 / (125 + 273.15)));
    for (let i = 0; i < grp.n; i++) {
      const u = Math.max(1e-6, rng());
      const rawTime = eta * Math.pow(-Math.log(u), 1 / beta);
      const isCensored = rawTime > grp.censorTime;
      const hours = Number(Math.min(rawTime, grp.censorTime).toFixed(1));
      rows.push({
        unit_id: `CAP_${grp.temp_c}_${String(i + 1).padStart(2, '0')}`,
        temp_c: grp.temp_c,
        stress_label: `${grp.temp_c}°C`,
        hours,
        status: isCensored ? 'Censored' : 'Failed',
        event: isCensored ? 0 : 1,
      });
    }
  }

  return {
    id: 'capacitor_alt',
    name: 'survival::capacitor_alt',
    rObjectName: 'capacitor_alt',
    sourceLabel: 'Arrhenius Life Testing',
    description: 'Right-censored capacitor endurance data at 85°C, 105°C, and 125°C for Weibull & Arrhenius ALT analysis.',
    columns: computeColumnSummaries(rows, {
      unit_id: 'categorical',
      stress_label: 'categorical',
      status: 'categorical',
      event: 'categorical',
    }),
    rows,
  };
}

function buildMultiVariDataset(): Dataset {
  const rng = createRng(9311);
  const rows: DataRow[] = [];
  // Hierarchical nested manufacturing: 4 Lots -> 3 Cavities/Lot -> 3 Parts/Cavity -> 3 Sites/Part (108 obs)
  // Dominant variation engineered in Cavity-to-Cavity (~60%) and Lot-to-Lot (~28%)
  for (let l = 1; l <= 4; l++) {
    const lotOffset = normal(rng, 0, 1.35);
    const lotName = `Lot_${l}`;
    for (let c = 1; c <= 3; c++) {
      const cavityOffset = normal(rng, 0, 2.15);
      const cavityName = `Cav_${c}`;
      for (let p = 1; p <= 3; p++) {
        const partOffset = normal(rng, 0, 0.45);
        const partName = `P${l}_${c}_${p}`;
        for (let s = 1; s <= 3; s++) {
          const thickness_nm = Number(
            (100 + lotOffset + cavityOffset + partOffset + normal(rng, 0, 0.35)).toFixed(3)
          );
          rows.push({
            lot: lotName,
            cavity: cavityName,
            part: partName,
            site: `Site_${s}`,
            thickness_nm,
          });
        }
      }
    }
  }

  return {
    id: 'wafer_multivari',
    name: 'VCA::wafer_multivari',
    rObjectName: 'wafer_multivari',
    sourceLabel: 'Multi-Cavity Molding / Metrology',
    description: 'Hierarchical nested study (Lot -> Cavity -> Part -> Site) for Multi-Vari charts & REML variance decomposition.',
    columns: computeColumnSummaries(rows, {
      lot: 'categorical',
      cavity: 'categorical',
      part: 'categorical',
      site: 'categorical',
    }),
    rows,
  };
}

export const BUILTIN_DATASETS: Dataset[] = [
  buildPenguinsDataset(),
  buildPistonringsDataset(),
  buildOrangejuiceDataset(),
  buildGageRrDataset(),
  buildAttrInspectionDataset(),
  buildWaferFlatnessDataset(),
  buildDoeCcdDataset(),
  buildDoeFractionalDataset(),
  buildReliabilityAltDataset(),
  buildMultiVariDataset(),
  buildMtcarsDataset(),
  buildIrisDataset(),
  buildDiamondsDataset(),
];

export function parseCsvToDataset(fileName: string, csvText: string): Dataset {
  const result = Papa.parse<Record<string, string>>(csvText.trim(), {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: true,
  });

  if (result.errors.length > 0 && result.data.length === 0) {
    throw new Error(result.errors[0].message || 'Could not parse CSV file.');
  }

  const sanitizedRows: DataRow[] = result.data.slice(0, 5000).map((row) => {
    const clean: DataRow = {};
    for (const [key, val] of Object.entries(row)) {
      const safeKey = key.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_.]/g, '') || 'col';
      if (val === undefined || val === '') {
        clean[safeKey] = null;
      } else {
        clean[safeKey] = val as string | number | null;
      }
    }
    return clean;
  });

  if (sanitizedRows.length === 0) {
    throw new Error('The uploaded CSV has no data rows.');
  }

  const baseName = fileName.replace(/\.csv$/i, '').replace(/[^a-zA-Z0-9_]/g, '_') || 'uploaded_data';

  return {
    id: `custom-${Date.now()}`,
    name: fileName,
    rObjectName: baseName,
    sourceLabel: 'Uploaded CSV',
    description: `User-uploaded CSV dataset (${sanitizedRows.length} rows).`,
    columns: computeColumnSummaries(sanitizedRows),
    rows: sanitizedRows,
  };
}

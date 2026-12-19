type Threshold = { amount: number; damage: number };
type DamageOutcome = { damage: number; probability: number };
type DistributionPoint = {
  value: number;
  probability: number;
  bucketLow: number;
  bucketHigh: number;
  bucketLabel: string;
  bucketProbability: number;
};
export const defaultThresholds = `600, 5
700, 6
800, 7
1000, 8
1200, 9
1400, 11
1600, 13`;

const MIN_REWARD = 200;
const MAX_REWARD = 2000;
const DISTRIBUTION_BUCKET_WIDTH = 100;
const DISTRIBUTION_BUCKET_COUNT =
  (MAX_REWARD - MIN_REWARD) / DISTRIBUTION_BUCKET_WIDTH;

function parseNumber(text: string, name: string) {
  const cleaned = text.trim();
  if (!cleaned) throw new Error(`${name}不能为空。`);
  const value = Number(cleaned);
  if (!Number.isFinite(value)) throw new Error(`${name}必须是有效数字。`);
  return value;
}

function parseInteger(text: string, name: string) {
  const value = parseNumber(text, name);
  if (!Number.isSafeInteger(value)) throw new Error(`${name}必须是整数。`);
  return value;
}

export function parseThresholds(text: string) {
  if (text.length > 4096 || text.split(/\n/).length > 64)
    throw Error('扣血规则最多 64 行、4096 字。');
  const thresholds = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const parts = line
        .replaceAll('，', ',')
        .split(',')
        .map((part) => part.trim());
      if (parts.length !== 2)
        throw new Error(`扣血规则第 ${index + 1} 行应为：金额门槛, 扣血量。`);
      const amount = parseNumber(parts[0], `第 ${index + 1} 行金额门槛`);
      const damage = parseInteger(parts[1], `第 ${index + 1} 行扣血量`);
      if (damage < 0) throw new Error(`第 ${index + 1} 行扣血量不能为负数。`);
      return { amount, damage };
    })
    .sort((a, b) => a.amount - b.amount);
  if (!thresholds.length) throw new Error('请至少输入一条金额门槛与扣血规则。');
  if (
    thresholds.some(
      (item, index) =>
        index > 0 && item.amount === thresholds[index - 1].amount,
    )
  )
    throw new Error('金额门槛不能重复。');
  return thresholds;
}

function erfcAbs(value: number) {
  if (value === 0) return 1;
  const x = Math.abs(value);
  const t = 1 / (1 + 0.3275911 * x);
  const polynomial =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
    t;
  return polynomial * Math.exp(-x * x);
}

function normalCdf(value: number, mean: number, standardDeviation: number) {
  const tail = 0.5 * erfcAbs((value - mean) / (standardDeviation * Math.SQRT2));
  return value > mean ? 1 - tail : tail;
}

// Reflect the upper tail to avoid subtracting two CDF values rounded to 1.
function mass(low: number, high: number, mean: number, std: number) {
  if (low >= mean)
    return normalCdf(-low, -mean, std) - normalCdf(-high, -mean, std);
  return normalCdf(high, mean, std) - normalCdf(low, mean, std);
}

function damageDistribution(
  mean: number,
  standardDeviation: number,
  thresholds: Threshold[],
) {
  const lowerCdf = normalCdf(MIN_REWARD, mean, standardDeviation);
  const upperCdf = normalCdf(MAX_REWARD, mean, standardDeviation);
  const normalizer = upperCdf - lowerCdf;
  if (normalizer < 1e-12)
    throw new Error('当前均值和标准差在 200—2000 万内的概率过小。');
  const boundaries = [
    MIN_REWARD,
    ...thresholds
      .map((item) => item.amount)
      .filter((amount) => amount > MIN_REWARD && amount < MAX_REWARD),
    MAX_REWARD,
  ];
  const outcomes: (DamageOutcome & { low: number; high: number })[] = [];
  for (let index = 0; index < boundaries.length - 1; index += 1) {
    const lower = boundaries[index];
    const upper = boundaries[index + 1];
    const midpoint = (lower + upper) / 2;
    const damage =
      thresholds.filter((item) => item.amount <= midpoint).at(-1)?.damage ?? 0;
    const probability =
      mass(lower, upper, mean, standardDeviation) / normalizer;
    outcomes.push({
      low: lower,
      high: upper,
      damage,
      probability: Math.max(0, probability),
    });
  }
  return outcomes;
}

export function bucketBounds(value: number) {
  const bucketIndex = Math.min(
    DISTRIBUTION_BUCKET_COUNT - 1,
    Math.floor((value - MIN_REWARD) / DISTRIBUTION_BUCKET_WIDTH),
  );
  const low = MIN_REWARD + bucketIndex * DISTRIBUTION_BUCKET_WIDTH;
  return { low, high: low + DISTRIBUTION_BUCKET_WIDTH };
}

function distributionPoints(mean: number, standardDeviation: number) {
  const points: DistributionPoint[] = [];
  const normalizer =
    normalCdf(MAX_REWARD, mean, standardDeviation) -
    normalCdf(MIN_REWARD, mean, standardDeviation);
  const step = (MAX_REWARD - MIN_REWARD) / 180;
  for (let index = 0; index <= 180; index += 1) {
    const value = MIN_REWARD + index * step;
    const density =
      Math.exp(-0.5 * ((value - mean) / standardDeviation) ** 2) /
      (standardDeviation * Math.sqrt(2 * Math.PI));
    const { low: bucketLow, high: bucketHigh } = bucketBounds(value);
    const bucketProbability =
      (mass(bucketLow, bucketHigh, mean, standardDeviation) / normalizer) * 100;
    points.push({
      value,
      probability: (density / normalizer) * 100,
      bucketLow,
      bucketHigh,
      bucketLabel: `${bucketLow}–${bucketHigh} 万`,
      bucketProbability,
    });
  }
  return points;
}

function truncatedMean(mean: number, standardDeviation: number) {
  const alpha = (MIN_REWARD - mean) / standardDeviation;
  const beta = (MAX_REWARD - mean) / standardDeviation;
  const normalizer =
    normalCdf(MAX_REWARD, mean, standardDeviation) -
    normalCdf(MIN_REWARD, mean, standardDeviation);
  const density = (value: number) =>
    Math.exp(-0.5 * value * value) / Math.sqrt(2 * Math.PI);
  return (
    mean + (standardDeviation * (density(alpha) - density(beta))) / normalizer
  );
}

function nextHealth(health: number, change: number, maximum: number) {
  return Math.min(maximum, Math.max(0, health + change));
}

export const defaults = {
  initial: '20',
  maximum: '30',
  rate: '30',
  fallback: '0',
  change: '2',
  cost: '62',
  mean: '1000',
  std: '200',
  minutes: '20',
  rules: defaultThresholds,
};
export type Form = typeof defaults;
export const fields = {
  initial: ['初始血量', 0, 200],
  maximum: ['血量上限', 1, 200],
  rate: ['撤离率 (%)', 10, 100],
  fallback: ['失败后兜底率 (%)', 0, 100],
  change: ['失败血量变化', -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  cost: ['每局战备 (万)', 0, Number.MAX_SAFE_INTEGER],
  minutes: ['每局用时 (分钟)', 0.01, 1440],
  mean: ['收益均值 (万)', 200, 2000],
  std: ['标准差 (万)', 20, 600],
} as const;
export type Key = keyof typeof fields;
export const keys = Object.keys(fields) as Key[];
export function validate(f: Form) {
  const errors: Partial<Record<keyof Form, string>> = {};
  const values = {} as Record<Key, number>;
  for (const k of keys) {
    const [name, min, max] = fields[k];
    try {
      const raw = ['rate', 'fallback'].includes(k)
        ? f[k].trim().replace(/[%％]$/, '')
        : f[k];
      const v = ['initial', 'maximum', 'change'].includes(k)
        ? parseInteger(raw, name)
        : parseNumber(raw, name);
      if (v < min || v > max)
        throw Error(
          k === 'cost'
            ? '请输入非负战备值'
            : k === 'change'
              ? '请输入有效整数'
              : min + ' 至 ' + max,
        );
      values[k] = v;
    } catch (e) {
      errors[k] = String((e as Error).message);
    }
  }
  if (values.initial > values.maximum) errors.initial = '不能超过血量上限';
  let thresholds: Threshold[] = [];
  try {
    thresholds = parseThresholds(f.rules);
  } catch (e) {
    errors.rules = (e as Error).message;
  }
  return { errors, values, thresholds };
}
type Values = ReturnType<typeof validate>['values'];
class ModelError extends Error {}
// Eliminate states using outgoing probabilities, keeping absorption at index 0.
// Summing exits directly avoids subtracting near-unit self loops from 1.
function rounds(v: Values, p: number, outcomes: DamageOutcome[]) {
  const { initial, maximum: n, change } = v;
  if (!initial) return 0;
  const failure = (1 - p) * (1 - v.fallback / 100);
  if (
    !outcomes.some((o) => o.damage > 0 && o.probability > 0) &&
    !(failure > 0 && change < 0)
  )
    throw new ModelError('没有可用的扣血途径，订单无法结束');
  const rows = Array.from({ length: n + 1 }, () => new Float64Array(n + 1));
  const time = new Float64Array(n + 1).fill(1);
  time[0] = 0;
  for (let i = 1; i <= n; i++) {
    rows[i][nextHealth(i, change, n)] += failure;
    for (const o of outcomes)
      rows[i][Math.max(0, i - o.damage)] += p * o.probability;
    rows[i][i] = 0;
  }
  for (let i = n; i > 0; i--) {
    const row = rows[i];
    let exit = 0;
    for (let j = 0; j < i; j++) exit += row[j];
    if (!exit) throw new ModelError('扣血概率过小，无法稳定求解');
    time[i] /= exit;
    for (let j = 1; j < i; j++) {
      const incoming = rows[j][i];
      if (!incoming) continue;
      time[j] += incoming * time[i];
      for (let k = 0; k < i; k++)
        if (k !== j) rows[j][k] += incoming * (row[k] / exit);
    }
  }
  for (let i = 1; i <= initial; i++) {
    let exit = 0,
      extra = 0;
    for (let j = 0; j < i; j++) {
      exit += rows[i][j];
      if (rows[i][j]) extra += rows[i][j] * time[j];
    }
    time[i] += extra / exit;
  }
  return time[initial];
}
export function calculate(f: Form) {
  const { errors, values: v, thresholds } = validate(f);
  if (Object.keys(errors).length) throw Error(Object.values(errors)[0]);
  const outcomes = damageDistribution(v.mean, v.std, thresholds);
  const mean = truncatedMean(v.mean, v.std),
    q = v.fallback / 100;
  function point(rate: number) {
    const p = rate / 100,
      per = (p + (1 - p) * q) * mean - v.cost;
    const count = rounds(v, p, outcomes);
    const stats = {
      rate,
      count,
      per,
      total: count * per,
      gross: count * (p + (1 - p) * q) * mean,
      cost: count * v.cost,
      success: count * p,
      hours: (count * v.minutes) / 60,
      hourly: (per * 60) / v.minutes,
    };
    if (!Object.values(stats).every(Number.isFinite))
      throw new ModelError('期望超出数值范围');
    return stats;
  }
  const selected = point(v.rate);
  const curve = Array.from({ length: 91 }, (_, i) => {
    const rate = i + 10;
    try {
      return rate === v.rate ? selected : point(rate);
    } catch (e) {
      if (!(e instanceof ModelError)) throw e;
      return { rate, total: null, count: null, per: null, error: e.message };
    }
  });
  const balance =
    v.cost > mean
      ? null
      : q === 1
        ? 0
        : Math.max(0, ((v.cost / mean - q) / (1 - q)) * 100);
  return {
    v,
    selected,
    curve,
    balance,
    mean,
    thresholds,
    outcomes,
    distribution: distributionPoints(v.mean, v.std),
  };
}
export type Result = ReturnType<typeof calculate>;

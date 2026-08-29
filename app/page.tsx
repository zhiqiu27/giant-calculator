'use client';

import { useState } from 'react';
import { Activity, Calculator, CircleAlert, HeartPulse, LineChartIcon, ShieldCheck } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, XAxis, YAxis } from 'recharts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';

type Threshold = { amount: number; damage: number };
type DamageOutcome = { damage: number; probability: number };
type DistributionPoint = { value: number; probability: number; bucketLow: number; bucketHigh: number; bucketLabel: string; bucketProbability: number };
type CurvePoint = { successRate: number; expected: number | null };
type Result = {
  distribution: DistributionPoint[];
  curve: CurvePoint[];
  selectedRate: number;
  selectedExpected: number;
  thresholds: Threshold[];
};

const defaultThresholds = `600, 5
700, 6
800, 7
1000, 8
1200, 9
1400, 11
1600, 13`;

const MIN_REWARD = 200;
const MAX_REWARD = 2000;
const DISTRIBUTION_BUCKET_WIDTH = 100;
const DISTRIBUTION_BUCKET_COUNT = (MAX_REWARD - MIN_REWARD) / DISTRIBUTION_BUCKET_WIDTH;

const distributionConfig = { probability: { label: '概率', color: 'var(--primary)' } } satisfies ChartConfig;
const curveConfig = { expected: { label: '期望收益', color: 'var(--primary)' } } satisfies ChartConfig;

function parseNumber(text: string, name: string) {
  const cleaned = text.trim();
  if (!cleaned) throw new Error(`${name}不能为空。`);
  const value = Number(cleaned);
  if (!Number.isFinite(value)) throw new Error(`${name}必须是有效数字。`);
  return value;
}

function parseInteger(text: string, name: string) {
  const value = parseNumber(text, name);
  if (!Number.isInteger(value)) throw new Error(`${name}必须是整数。`);
  return value;
}

function parsePercent(text: string, name: string) {
  const value = parseNumber(text.trim().replace(/%$/, ''), name);
  if (value < 0 || value > 100) throw new Error(`${name}必须在 0% 到 100% 之间。`);
  return value / 100;
}

function parseThresholds(text: string) {
  const thresholds = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line, index) => {
    const parts = line.replaceAll('，', ',').split(',').map((part) => part.trim());
    if (parts.length !== 2) throw new Error(`扣血规则第 ${index + 1} 行应为：金额门槛, 扣血量。`);
    const amount = parseNumber(parts[0], `第 ${index + 1} 行金额门槛`);
    const damage = parseInteger(parts[1], `第 ${index + 1} 行扣血量`);
    if (damage < 0) throw new Error(`第 ${index + 1} 行扣血量不能为负数。`);
    return { amount, damage };
  }).sort((a, b) => a.amount - b.amount);
  if (!thresholds.length) throw new Error('请至少输入一条金额门槛与扣血规则。');
  if (thresholds.some((item, index) => index > 0 && item.amount === thresholds[index - 1].amount)) throw new Error('金额门槛不能重复。');
  return thresholds;
}

function erf(value: number) {
  const sign = value < 0 ? -1 : 1;
  const x = Math.abs(value);
  const t = 1 / (1 + 0.3275911 * x);
  const polynomial = (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  return sign * (1 - polynomial * Math.exp(-x * x));
}

function normalCdf(value: number, mean: number, standardDeviation: number) {
  return 0.5 * (1 + erf((value - mean) / (standardDeviation * Math.SQRT2)));
}

function damageDistribution(mean: number, standardDeviation: number, thresholds: Threshold[]) {
  const lowerCdf = normalCdf(MIN_REWARD, mean, standardDeviation);
  const upperCdf = normalCdf(MAX_REWARD, mean, standardDeviation);
  const normalizer = upperCdf - lowerCdf;
  if (normalizer < 1e-12) throw new Error('当前均值和标准差在 200—2000 万内的概率过小。');
  const boundaries = [MIN_REWARD, ...thresholds.map((item) => item.amount).filter((amount) => amount > MIN_REWARD && amount < MAX_REWARD), MAX_REWARD];
  const outcomes = new Map<number, number>();
  for (let index = 0; index < boundaries.length - 1; index += 1) {
    const lower = boundaries[index];
    const upper = boundaries[index + 1];
    const midpoint = (lower + upper) / 2;
    const damage = thresholds.filter((item) => item.amount <= midpoint).at(-1)?.damage ?? 0;
    const probability = (normalCdf(upper, mean, standardDeviation) - normalCdf(lower, mean, standardDeviation)) / normalizer;
    outcomes.set(damage, (outcomes.get(damage) ?? 0) + Math.max(0, probability));
  }
  return [...outcomes].map(([damage, probability]) => ({ damage, probability }));
}

function bucketBounds(value: number) {
  const bucketIndex = Math.min(DISTRIBUTION_BUCKET_COUNT - 1, Math.floor((value - MIN_REWARD) / DISTRIBUTION_BUCKET_WIDTH));
  const low = MIN_REWARD + bucketIndex * DISTRIBUTION_BUCKET_WIDTH;
  return { low, high: low + DISTRIBUTION_BUCKET_WIDTH };
}

function distributionPoints(mean: number, standardDeviation: number) {
  const points: DistributionPoint[] = [];
  const normalizer = normalCdf(MAX_REWARD, mean, standardDeviation) - normalCdf(MIN_REWARD, mean, standardDeviation);
  const step = (MAX_REWARD - MIN_REWARD) / 180;
  for (let index = 0; index <= 180; index += 1) {
    const value = MIN_REWARD + index * step;
    const density = Math.exp(-0.5 * ((value - mean) / standardDeviation) ** 2) / (standardDeviation * Math.sqrt(2 * Math.PI));
    const { low: bucketLow, high: bucketHigh } = bucketBounds(value);
    const bucketProbability = ((normalCdf(bucketHigh, mean, standardDeviation) - normalCdf(bucketLow, mean, standardDeviation)) / normalizer) * 100;
    points.push({ value, probability: (density / normalizer) * 100, bucketLow, bucketHigh, bucketLabel: `${bucketLow}–${bucketHigh} 万`, bucketProbability });
  }
  return points;
}

function truncatedMean(mean: number, standardDeviation: number) {
  const alpha = (MIN_REWARD - mean) / standardDeviation;
  const beta = (MAX_REWARD - mean) / standardDeviation;
  const normalizer = normalCdf(MAX_REWARD, mean, standardDeviation) - normalCdf(MIN_REWARD, mean, standardDeviation);
  const density = (value: number) => Math.exp(-0.5 * value * value) / Math.sqrt(2 * Math.PI);
  return mean + standardDeviation * (density(alpha) - density(beta)) / normalizer;
}

function nextHealth(health: number, change: number, maximum: number) {
  return Math.min(maximum, Math.max(0, health + change));
}

function solve(matrix: number[][], vector: number[]) {
  const size = vector.length;
  const rows = matrix.map((row, index) => [...row, vector[index]]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    if (Math.abs(rows[pivot][column]) < 1e-12) throw new Error('当前参数下无法得到稳定的有限期望。');
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    const divisor = rows[column][column];
    for (let item = column; item <= size; item += 1) rows[column][item] /= divisor;
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = rows[row][column];
      for (let item = column; item <= size; item += 1) rows[row][item] -= factor * rows[column][item];
    }
  }
  return rows.map((row) => row[size]);
}

function expectedValue(initial: number, maximum: number, p: number, failureChange: number, meanReward: number, battleCost: number, outcomes: DamageOutcome[]) {
  if (maximum < 1) throw new Error('血量上限必须至少为 1。');
  if (initial < 0 || initial > maximum) throw new Error('初始血量必须在 0 和血量上限之间。');
  if (initial === 0) return 0;
  const graph = new Map<number, Set<number>>([[0, new Set([0])]]);
  for (let health = 1; health <= maximum; health += 1) {
    const destinations = new Set<number>();
    if (p < 1) destinations.add(nextHealth(health, failureChange, maximum));
    if (p > 0) outcomes.forEach((outcome) => outcome.probability > 1e-14 && destinations.add(Math.max(0, health - outcome.damage)));
    graph.set(health, destinations);
  }
  const reachable = new Set<number>([initial]);
  const pending = [initial];
  while (pending.length) {
    const state = pending.pop()!;
    graph.get(state)!.forEach((destination) => { if (!reachable.has(destination)) { reachable.add(destination); pending.push(destination); } });
  }
  const reverse = new Map<number, Set<number>>();
  for (let state = 0; state <= maximum; state += 1) reverse.set(state, new Set());
  graph.forEach((destinations, source) => destinations.forEach((destination) => reverse.get(destination)!.add(source)));
  const canReachZero = new Set<number>([0]);
  const backwards = [0];
  while (backwards.length) {
    const state = backwards.pop()!;
    reverse.get(state)!.forEach((source) => { if (!canReachZero.has(source)) { canReachZero.add(source); backwards.push(source); } });
  }
  if ([...reachable].some((state) => !canReachZero.has(state))) throw new Error('当前参数下订单不能保证结束，请调整成功率或扣血规则。');
  const states = [...reachable].filter((state) => state > 0).sort((a, b) => a - b);
  const indexes = new Map(states.map((state, index) => [state, index]));
  const matrix = states.map(() => states.map(() => 0));
  states.forEach((health) => {
    const row = indexes.get(health)!;
    matrix[row][row] = 1;
    if (p < 1) {
      const destination = nextHealth(health, failureChange, maximum);
      if (destination > 0) matrix[row][indexes.get(destination)!] -= 1 - p;
    }
    if (p > 0) outcomes.forEach((outcome) => {
      const destination = Math.max(0, health - outcome.damage);
      if (destination > 0 && outcome.probability > 0) matrix[row][indexes.get(destination)!] -= p * outcome.probability;
    });
  });
  const result = solve(matrix, states.map(() => p * meanReward - battleCost))[indexes.get(initial)!];
  if (!Number.isFinite(result)) throw new Error('当前参数下期望收益超出可计算范围。');
  return result;
}

function buildResult(initial: number, maximum: number, selectedRate: number, failureChange: number, battleCost: number, mean: number, standardDeviation: number, thresholds: Threshold[]): Result {
  if (selectedRate < 0.1 || selectedRate > 1) throw new Error('撤离成功率必须在 10% 到 100% 之间。');
  if (battleCost < 0) throw new Error('每局战备值不能为负数。');
  const outcomes = damageDistribution(mean, standardDeviation, thresholds);
  const effectiveMean = truncatedMean(mean, standardDeviation);
  const curve: CurvePoint[] = [];
  const rates = new Set<number>();
  for (let rate = 10; rate <= 100; rate += 1) rates.add(rate);
  rates.add(selectedRate * 100);
  [...rates].sort((a, b) => a - b).forEach((rate) => {
    try { curve.push({ successRate: rate, expected: expectedValue(initial, maximum, rate / 100, failureChange, effectiveMean, battleCost, outcomes) }); }
    catch { curve.push({ successRate: rate, expected: null }); }
  });
  const selectedExpected = expectedValue(initial, maximum, selectedRate, failureChange, effectiveMean, battleCost, outcomes);
  return { distribution: distributionPoints(mean, standardDeviation), curve, selectedRate: selectedRate * 100, selectedExpected, thresholds };
}

export default function Home() {
  const [initialHealth, setInitialHealth] = useState('20');
  const [maximumHealth, setMaximumHealth] = useState('30');
  const [successProbability, setSuccessProbability] = useState('30');
  const [failureChange, setFailureChange] = useState('2');
  const [battleCost, setBattleCost] = useState('62');
  const [mean, setMean] = useState('1000');
  const [standardDeviation, setStandardDeviation] = useState('200');
  const [thresholdText, setThresholdText] = useState(defaultThresholds);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [hoveredBucket, setHoveredBucket] = useState<{ low: number; high: number } | null>(null);
  const [result, setResult] = useState<Result>(() => buildResult(
    parseInteger(initialHealth, '初始血量'),
    parseInteger(maximumHealth, '血量上限'),
    parsePercent(successProbability, '撤离成功率'),
    parseInteger(failureChange, '失败血量变化'),
    parseNumber(battleCost, '每局战备值'),
    parseNumber(mean, '收益均值'),
    parseNumber(standardDeviation, '收益标准差'),
    parseThresholds(thresholdText),
  ));
  const liveMean = Number(mean);
  const liveStandardDeviation = Number(standardDeviation);
  const liveDistribution = Number.isFinite(liveMean) && liveMean >= MIN_REWARD && liveMean <= MAX_REWARD
    && Number.isFinite(liveStandardDeviation) && liveStandardDeviation >= 20 && liveStandardDeviation <= 600
    ? distributionPoints(liveMean, liveStandardDeviation)
    : result.distribution;
  const highlightRange = hoveredBucket
    ? { low: (hoveredBucket.low - MIN_REWARD) / (MAX_REWARD - MIN_REWARD), high: (hoveredBucket.high - MIN_REWARD) / (MAX_REWARD - MIN_REWARD) }
    : null;
  const edit = (setter: (value: string) => void) => (value: string) => { setter(value); setDirty(true); setError(null); };
  const calculate = () => {
    try {
      const parsedMean = parseNumber(mean, '收益均值');
      const parsedStd = parseNumber(standardDeviation, '收益标准差');
      if (parsedMean < MIN_REWARD || parsedMean > MAX_REWARD) throw new Error('收益均值必须在 200—2000 万之间。');
      if (parsedStd < 20 || parsedStd > 600) throw new Error('收益标准差必须在 20—600 万之间。');
      const nextResult = buildResult(parseInteger(initialHealth, '初始血量'), parseInteger(maximumHealth, '血量上限'), parsePercent(successProbability, '撤离成功率'), parseInteger(failureChange, '失败血量变化'), parseNumber(battleCost, '每局战备值'), parsedMean, parsedStd, parseThresholds(thresholdText));
      setResult(nextResult); setDirty(false); setError(null);
    } catch (caught) { setError(caught instanceof Error ? caught.message : '计算失败。'); }
  };

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6 lg:py-12">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex items-center gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-primary/35 bg-primary/15 text-primary shadow-[0_0_28px_color-mix(in_oklch,var(--primary)_24%,transparent)]"><HeartPulse className="size-6" /></div>
          <div><p className="mb-1 text-xs font-semibold tracking-[0.22em] text-primary uppercase">Delta Force · Expected Value</p><h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">小小巨人期望总收益计算器</h1><p className="mt-1 text-sm text-muted-foreground">用收益分布与扣血规则，计算不同撤离率下的期望总收益。</p></div>
        </header>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(360px,.75fr)_minmax(0,1.25fr)]">
          <Card className="border border-border/80 bg-card/88 shadow-2xl shadow-black/20 backdrop-blur">
            <CardHeader className="border-b border-border/70 pb-4"><CardTitle className="flex items-center gap-2 text-lg"><Activity className="size-5 text-primary" />订单参数</CardTitle><CardDescription>所有输入仅在浏览器中计算，不会保存或上传。</CardDescription></CardHeader>
            <CardContent className="space-y-6 pt-1">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="初始血量" hint="订单开始"><Input inputMode="numeric" value={initialHealth} onChange={(e) => edit(setInitialHealth)(e.target.value)} /></Field>
                <Field label="血量上限" hint="回血上限"><Input inputMode="numeric" value={maximumHealth} onChange={(e) => edit(setMaximumHealth)(e.target.value)} /></Field>
                <Field label="撤离成功率" hint="10—100%"><PercentInput value={successProbability} onChange={edit(setSuccessProbability)} /></Field>
                <Field label="失败血量变化" hint="正数回血"><Input inputMode="numeric" value={failureChange} onChange={(e) => edit(setFailureChange)(e.target.value)} /></Field>
                <Field label="每局战备值（万）" hint="每次开局必扣"><Input inputMode="decimal" value={battleCost} onChange={(e) => edit(setBattleCost)(e.target.value)} /></Field>
              </div>
              <Field label="金额门槛与扣血规则" hint="每行：金额门槛, 扣血量"><Textarea className="min-h-40 resize-y font-mono leading-7 tabular-nums" value={thresholdText} spellCheck={false} onChange={(e) => edit(setThresholdText)(e.target.value)} /></Field>
              <p className="rounded-lg border border-dashed border-border bg-muted/35 px-3 py-2 text-xs leading-5 text-muted-foreground">每次开局先扣除战备值；成功时再获得撤离收益并按最高金额门槛扣血。低于最低门槛扣 0 滴。</p>
            </CardContent>
          </Card>

          <Card className="border border-border/80 bg-card/88 shadow-2xl shadow-black/20">
            <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><LineChartIcon className="size-5 text-primary" />当前收益高斯分布</CardTitle><CardDescription>均值 {mean || '—'} 万 · 标准差 {standardDeviation || '—'} 万</CardDescription></CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-4 rounded-xl border border-border/70 bg-muted/20 p-4">
                <RangeControl label="收益均值（万）" value={mean} min={200} max={2000} step={10} onChange={edit(setMean)} />
                <RangeControl label="收益标准差（万）" value={standardDeviation} min={20} max={600} step={10} onChange={edit(setStandardDeviation)} />
                <p className="text-xs leading-5 text-muted-foreground">仅计算 200—2000 万范围内的收益，并将区间内概率重新归一化为 100%。</p>
              </div>
              <ChartContainer config={distributionConfig} className="h-[360px] w-full aspect-auto">
                <AreaChart
                  data={liveDistribution}
                  margin={{ top: 12, right: 18, bottom: 28, left: 16 }}
                  onMouseMove={(state) => {
                    if (typeof state?.activeLabel === 'number') setHoveredBucket(bucketBounds(state.activeLabel));
                  }}
                  onMouseLeave={() => setHoveredBucket(null)}
                >
                  <defs>
                    <linearGradient id="distributionFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="var(--color-probability)" stopOpacity={0.45} /><stop offset="95%" stopColor="var(--color-probability)" stopOpacity={0.02} /></linearGradient>
                    {highlightRange && (
                      <linearGradient id="distributionHighlight" x1="0" y1="0" x2="1" y2="0">
                        <stop offset={highlightRange.low} stopColor="var(--color-probability)" stopOpacity={0} />
                        <stop offset={highlightRange.low} stopColor="var(--color-probability)" stopOpacity={0.55} />
                        <stop offset={highlightRange.high} stopColor="var(--color-probability)" stopOpacity={0.55} />
                        <stop offset={highlightRange.high} stopColor="var(--color-probability)" stopOpacity={0} />
                      </linearGradient>
                    )}
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis type="number" dataKey="value" domain={[MIN_REWARD, MAX_REWARD]} tickFormatter={(value) => Math.round(value).toString()} label={{ value: '收益（万）', position: 'insideBottom', offset: -16 }} />
                  <YAxis tickFormatter={(value) => `${Number(value).toFixed(2)}%`} width={66} label={{ value: '概率（每1万）', angle: -90, position: 'insideLeft' }} />
                  <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, payload) => payload?.[0] ? `收益区间：${payload[0].payload.bucketLabel}` : ''} formatter={(_value, _name, _entry, _index, payload) => <span className="font-mono">{(payload as unknown as DistributionPoint).bucketProbability.toFixed(2)}%</span>} />} />
                  {result.thresholds.map((threshold) => <ReferenceLine key={threshold.amount} x={threshold.amount} stroke="var(--border)" strokeDasharray="4 4" />)}
                  <Area type="monotone" dataKey="probability" stroke="var(--color-probability)" fill="url(#distributionFill)" strokeWidth={2.5} isAnimationActive={false} />
                  {highlightRange && <Area type="monotone" data={liveDistribution} dataKey="probability" stroke="none" fill="url(#distributionHighlight)" isAnimationActive={false} />}
                  {hoveredBucket && <ReferenceLine segment={[{ x: hoveredBucket.low, y: 0 }, { x: hoveredBucket.low, y: liveDistribution.find((point) => point.value === hoveredBucket.low)?.probability ?? 0 }]} stroke="var(--foreground)" strokeWidth={1.5} label={{ value: `${hoveredBucket.low}万`, position: 'bottom', fill: 'var(--foreground)', fontSize: 12 }} />}
                  {hoveredBucket && <ReferenceLine segment={[{ x: hoveredBucket.high, y: 0 }, { x: hoveredBucket.high, y: liveDistribution.find((point) => point.value === hoveredBucket.high)?.probability ?? 0 }]} stroke="var(--foreground)" strokeWidth={1.5} label={{ value: `${hoveredBucket.high}万`, position: 'bottom', fill: 'var(--foreground)', fontSize: 12 }} />}
                </AreaChart>
              </ChartContainer>
            </CardContent>
          </Card>
        </div>

        <Card className="result-card mt-5 border border-primary/30 bg-card shadow-2xl shadow-black/25">
          <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Calculator className="size-5 text-primary" />撤离成功率与期望收益</CardTitle><CardDescription>{dirty ? '参数已修改，点击下方按钮计算最终结果。' : '圆点表示当前输入的撤离成功率。移动到曲线上可查看其他成功率的期望收益。'}</CardDescription></CardHeader>
          <CardContent>
            <ChartContainer config={curveConfig} className="h-[430px] w-full aspect-auto">
              <LineChart data={result.curve} margin={{ top: 16, right: 170, bottom: 28, left: 24 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis type="number" dataKey="successRate" domain={[10, 100]} tickFormatter={(value) => `${value}%`} label={{ value: '撤离成功率', position: 'insideBottom', offset: -16 }} />
                <YAxis tickFormatter={(value) => Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 0 })} width={82} label={{ value: '期望收益（万）', angle: -90, position: 'insideLeft' }} />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, payload) => payload?.[0] ? <div><p className="mb-1 text-primary">{tenGameSummary(Number(payload[0].payload.successRate))}</p><p>撤离率：{Number(payload[0].payload.successRate).toFixed(1)}%</p></div> : ''} formatter={(value) => <span className="font-mono">{Number(value).toFixed(1)} 万</span>} />} />
                <Line type="monotone" dataKey="expected" stroke="var(--color-expected)" strokeWidth={2.5} dot={false} connectNulls={false} isAnimationActive={false} />
                <ReferenceDot x={result.selectedRate} y={result.selectedExpected} r={6} fill="var(--primary)" stroke="var(--foreground)" strokeWidth={2} label={{ value: `(${result.selectedRate.toFixed(1)}%，${result.selectedExpected.toFixed(1)}万)`, position: 'right', fill: 'var(--foreground)', fontSize: 13 }} />
              </LineChart>
            </ChartContainer>
            <div className="mt-3 flex gap-3 rounded-xl border border-border/70 bg-muted/25 p-4 text-sm leading-6 text-muted-foreground"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" /><p>采用有限状态马尔可夫奖励过程精确求解。高斯分布决定各扣血区间的概率，曲线逐点计算 10%—100% 撤离率，并扣除每次开局的战备值。</p></div>
            {error && <Alert className="mt-4" variant="destructive"><CircleAlert /><AlertTitle>无法计算</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
            <Button size="lg" className="mt-4 h-12 w-full bg-primary text-base font-bold text-primary-foreground shadow-lg shadow-primary/15 hover:bg-primary/85" onClick={calculate}><Calculator data-icon="inline-start" />计算最终结果</Button>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

function Field({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return <label className="block space-y-2"><span className="flex items-baseline justify-between gap-3"><span className="text-sm font-semibold">{label}</span><span className="text-xs text-muted-foreground">{hint}</span></span>{children}</label>;
}

function RangeControl({ label, value, min, max, step, onChange }: { label: string; value: string; min: number; max: number; step: number; onChange: (value: string) => void }) {
  const parsed = Number(value);
  const sliderValue = Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : min;
  return <div className="grid gap-2"><span className="flex items-center justify-between text-sm font-semibold"><span>{label}</span><span className="text-xs font-normal text-muted-foreground">{min}—{max}</span></span><span className="flex items-center gap-4"><Slider value={sliderValue} min={min} max={max} step={step} onValueChange={(next) => onChange(String(next))} aria-label={label} /><Input aria-label={`${label}输入框`} className="w-24 shrink-0 text-right font-mono tabular-nums" inputMode="decimal" min={min} max={max} value={value} onChange={(event) => onChange(event.target.value)} /></span></div>;
}

function tenGameSummary(rate: number) {
  const expected = rate / 10;
  const lower = Math.floor(expected);
  const upper = Math.ceil(expected);
  return lower === upper ? `平均10局撤离${lower}局` : `平均10局撤离${lower}–${upper}局`;
}

function PercentInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <div className="relative"><Input inputMode="decimal" className="pr-9" value={value} onChange={(event) => onChange(event.target.value)} /><span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">%</span></div>;
}

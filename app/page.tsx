'use client';

import { useState } from 'react';
import { Activity, Calculator, CircleAlert, HeartPulse, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

type Outcome = { value: number; damage: number; probability: number };
type Result = { kind: 'success'; value: number } | { kind: 'error'; message: string } | { kind: 'idle' };

const defaultOutcomes = `600, 5, 20
700, 6, 20
900, 7, 20
1100, 8, 15
1300, 9, 15
1400, 11, 10`;

function parseInteger(text: string, name: string) {
  const cleaned = text.trim();
  if (!cleaned) throw new Error(`${name}不能为空。`);
  const value = Number(cleaned);
  if (!Number.isInteger(value)) throw new Error(`${name}必须是整数。`);
  return value;
}

function parsePercent(text: string, name: string) {
  const cleaned = text.trim().replace(/%$/, '').trim();
  if (!cleaned) throw new Error(`${name}不能为空。`);
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error(`${name}必须是 0 到 100 之间的百分数。`);
  return value / 100;
}

function parseOutcomes(text: string): Outcome[] {
  const outcomes = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line, index) => {
    const parts = line.replaceAll('，', ',').split(',').map((part) => part.trim());
    if (parts.length !== 3) throw new Error(`成功结果第 ${index + 1} 行应为：撤离金额, 扣血量, 概率%。`);
    const value = Number(parts[0]);
    const damage = parseInteger(parts[1], `第 ${index + 1} 行扣血量`);
    const probability = parsePercent(parts[2], `第 ${index + 1} 行概率`);
    if (!Number.isFinite(value) || value < 0) throw new Error(`第 ${index + 1} 行撤离金额必须是非负数。`);
    if (damage < 0) throw new Error(`第 ${index + 1} 行扣血量不能为负数。`);
    return { value, damage, probability };
  });
  if (!outcomes.length) throw new Error('请至少输入一种成功撤离结果。');
  const sum = outcomes.reduce((total, outcome) => total + outcome.probability, 0);
  if (Math.abs(sum - 1) > 1e-8) throw new Error(`成功结果概率合计必须为 100%，当前为 ${(sum * 100).toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}%。`);
  return outcomes;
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
    if (Math.abs(rows[pivot][column]) < 1e-12) throw new Error('无法得到有限期望，请检查当前参数是否会让订单结束。');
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

function expectedValue(initial: number, maximum: number, p: number, failureChange: number, outcomes: Outcome[]) {
  if (maximum < 1) throw new Error('血量上限必须至少为 1。');
  if (initial < 0 || initial > maximum) throw new Error('初始血量必须在 0 和血量上限之间。');
  if (initial === 0) return 0;

  const graph = new Map<number, Set<number>>([[0, new Set([0])]]);
  for (let health = 1; health <= maximum; health += 1) {
    const destinations = new Set<number>();
    if (p < 1) destinations.add(nextHealth(health, failureChange, maximum));
    if (p > 0) outcomes.forEach((outcome) => outcome.probability > 0 && destinations.add(Math.max(0, health - outcome.damage)));
    graph.set(health, destinations);
  }
  const reachable = new Set<number>([initial]);
  const pending = [initial];
  while (pending.length) {
    const state = pending.pop()!;
    graph.get(state)!.forEach((destination) => {
      if (!reachable.has(destination)) { reachable.add(destination); pending.push(destination); }
    });
  }
  const reverse = new Map<number, Set<number>>();
  for (let state = 0; state <= maximum; state += 1) reverse.set(state, new Set());
  graph.forEach((destinations, source) => destinations.forEach((destination) => reverse.get(destination)!.add(source)));
  const canReachZero = new Set<number>([0]);
  const backwards = [0];
  while (backwards.length) {
    const state = backwards.pop()!;
    reverse.get(state)!.forEach((source) => {
      if (!canReachZero.has(source)) { canReachZero.add(source); backwards.push(source); }
    });
  }
  if ([...reachable].some((state) => !canReachZero.has(state))) throw new Error('当前参数下订单不能保证结束。请提高成功率、增加成功扣血，或让失败能够扣到 0。');

  const states = [...reachable].filter((state) => state > 0).sort((a, b) => a - b);
  const indexes = new Map(states.map((state, index) => [state, index]));
  const matrix = states.map(() => states.map(() => 0));
  const reward = p * outcomes.reduce((total, outcome) => total + outcome.value * outcome.probability, 0);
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
  return Math.max(0, solve(matrix, states.map(() => reward))[indexes.get(initial)!]);
}

export default function Home() {
  const [initialHealth, setInitialHealth] = useState('11');
  const [maximumHealth, setMaximumHealth] = useState('20');
  const [successProbability, setSuccessProbability] = useState('50');
  const [failureChange, setFailureChange] = useState('-1');
  const [outcomeText, setOutcomeText] = useState(defaultOutcomes);
  const [result, setResult] = useState<Result>({ kind: 'success', value: 1608.116015625 });
  const edit = (setter: (value: string) => void) => (value: string) => { setter(value); setResult({ kind: 'idle' }); };
  const calculate = () => {
    try {
      setResult({ kind: 'success', value: expectedValue(parseInteger(initialHealth, '初始血量'), parseInteger(maximumHealth, '血量上限'), parsePercent(successProbability, '撤离成功率'), parseInteger(failureChange, '失败血量变化'), parseOutcomes(outcomeText)) });
    } catch (error) { setResult({ kind: 'error', message: error instanceof Error ? error.message : '计算失败。' }); }
  };

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6 lg:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex items-center gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-primary/35 bg-primary/15 text-primary shadow-[0_0_28px_color-mix(in_oklch,var(--primary)_24%,transparent)]"><HeartPulse className="size-6" /></div>
          <div><p className="mb-1 text-xs font-semibold tracking-[0.22em] text-primary uppercase">Delta Force · Expected Value</p><h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">小小巨人期望总收益计算器</h1><p className="mt-1 text-sm text-muted-foreground">输入订单规则，精确计算血量归零前的期望撤离物资总价值。</p></div>
        </header>
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]">
          <Card className="border border-border/80 bg-card/88 shadow-2xl shadow-black/20 backdrop-blur">
            <CardHeader className="border-b border-border/70 pb-4"><CardTitle className="flex items-center gap-2 text-lg"><Activity className="size-5 text-primary" />订单参数</CardTitle><CardDescription>所有输入都只在当前浏览器中参与计算，不会保存或上传。</CardDescription></CardHeader>
            <CardContent className="space-y-6 pt-1">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="初始血量" hint="订单开始时的血量"><Input inputMode="numeric" value={initialHealth} onChange={(e) => edit(setInitialHealth)(e.target.value)} /></Field>
                <Field label="血量上限" hint="回血不能超过此值"><Input inputMode="numeric" value={maximumHealth} onChange={(e) => edit(setMaximumHealth)(e.target.value)} /></Field>
                <Field label="撤离成功率" hint="输入 45 或 45%"><div className="relative"><Input inputMode="decimal" className="pr-9" value={successProbability} onChange={(e) => edit(setSuccessProbability)(e.target.value)} /><span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">%</span></div></Field>
                <Field label="失败血量变化" hint="正数回血，负数扣血"><Input inputMode="numeric" value={failureChange} onChange={(e) => edit(setFailureChange)(e.target.value)} /></Field>
              </div>
              <Field label="成功撤离结果" hint="每行：金额（万）, 扣血量, 成功后概率%"><Textarea className="min-h-44 resize-y font-mono leading-7 tabular-nums" value={outcomeText} spellCheck={false} onChange={(e) => edit(setOutcomeText)(e.target.value)} /></Field>
              <p className="rounded-lg border border-dashed border-border bg-muted/35 px-3 py-2 text-xs leading-5 text-muted-foreground">当前为演示参数，成功结果概率之和必须为 100%。成功后即使血量不足，也会先获得完整物资再归零。</p>
            </CardContent>
          </Card>
          <section className="space-y-5 lg:sticky lg:top-8">
            <Card className="result-card border border-primary/30 bg-card shadow-2xl shadow-black/25">
              <CardHeader><CardTitle className="flex items-center gap-2 text-base text-muted-foreground"><Calculator className="size-4 text-primary" />计算结果</CardTitle></CardHeader>
              <CardContent>
                {result.kind === 'success' && <output aria-live="polite" className="block"><p className="text-sm text-muted-foreground">期望总收益</p><p className="mt-2 font-mono text-4xl font-bold tracking-tight text-primary sm:text-5xl">{result.value.toFixed(1)}</p><p className="mt-2 text-sm font-medium text-muted-foreground">万物资</p></output>}
                {result.kind === 'idle' && <div className="py-3 text-muted-foreground"><p className="font-medium text-foreground">参数已修改</p><p className="mt-1 text-sm">点击下方按钮重新计算。</p></div>}
                {result.kind === 'error' && <Alert variant="destructive"><CircleAlert /><AlertTitle>无法计算</AlertTitle><AlertDescription>{result.message}</AlertDescription></Alert>}
                <Button size="lg" className="mt-6 h-12 w-full bg-primary text-base font-bold text-primary-foreground shadow-lg shadow-primary/15 hover:bg-primary/85" onClick={calculate}><Calculator data-icon="inline-start" />计算期望总收益</Button>
              </CardContent>
            </Card>
            <div className="flex gap-3 rounded-xl border border-border/70 bg-muted/25 p-4 text-sm leading-6 text-muted-foreground"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" /><p>采用有限状态马尔可夫奖励过程精确求解，不使用随机模拟。若参数导致订单无法结束，系统会直接提示。</p></div>
          </section>
        </div>
      </div>
    </main>
  );
}

function Field({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return <label className="block space-y-2"><span className="flex items-baseline justify-between gap-3"><span className="text-sm font-semibold">{label}</span><span className="text-xs text-muted-foreground">{hint}</span></span>{children}</label>;
}

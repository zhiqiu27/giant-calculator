import { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { ChartContainer } from '@/components/ui/chart';
import { type Result } from '@/lib/calculator';
import { ChartSpline } from 'lucide-react';
type Props = { result: Result; baseline: Result | null };
const labels = {
  total: '总净收益',
  per: '每局净收益',
  count: '预计局数',
  cost: '总战备成本',
  gross: '撤离及兜底收入',
  success: '成功撤离次数',
  hours: '预计用时',
  hourly: '每小时净收益',
};
const list = Object.keys(labels) as (keyof typeof labels)[];
const unit = (k: keyof typeof labels) =>
  k === 'count' ? '局' : k === 'success' ? '次' : k === 'hours' ? '小时' : '万';
const fmt = (v: number) =>
  Math.abs(v) >= 1e10
    ? v.toExponential(3)
    : v.toLocaleString('zh-CN', { maximumFractionDigits: 1 });
const balance = (r: Result) =>
  r.balance === null ? '即使全部撤离也会亏损' : r.balance.toFixed(2) + '%';
export function Summary({ result, baseline }: Props) {
  return (
    <section className="panel summary result-card" aria-live="polite">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        {list.slice(0, 4).map((k) => (
          <div key={k}>
            <label>
              {labels[k]}
              {k === 'total' ? ' · ' + result.v.rate + '% 撤离' : ''}
            </label>
            <div
              className={
                'font-mono font-semibold ' +
                (k === 'total'
                  ? 'text-[clamp(19px,6.4vw,30px)] text-[#ff786e] sm:text-4xl'
                  : 'text-2xl sm:text-3xl')
              }
            >
              {fmt(result.selected[k])}{' '}
              <span className="text-sm">{unit(k)}</span>
            </div>
          </div>
        ))}
      </div>
      <hr />
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
        {list.slice(4).map((k) => (
          <span key={k}>
            {labels[k]}{' '}
            <strong>
              {fmt(result.selected[k])} {unit(k)}
            </strong>
          </span>
        ))}
        <span>
          单局保本撤离率 <strong>{balance(result)}</strong>
        </span>
      </div>
      {baseline && (
        <table>
          <thead>
            <tr>
              <th>指标</th>
              <th>当前 {result.v.rate}%</th>
              <th className="text-cyan-300">基准 {baseline.v.rate}%</th>
            </tr>
          </thead>
          <tbody>
            {list.map((k) => (
              <tr key={k}>
                <td>
                  {labels[k]} ({unit(k)})
                </td>
                <td>{fmt(result.selected[k])}</td>
                <td>{fmt(baseline.selected[k])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
export function Curve({ result, baseline }: Props) {
  const [metric, setMetric] = useState<'total' | 'per' | 'count'>('total');
  const data = result.curve.map((p, i) => ({
    rate: p.rate,
    current: p[metric],
    base: baseline?.curve[i][metric],
  }));
  const warnings = [result, baseline].flatMap((r, i) =>
    r
      ? r.curve.flatMap((p) =>
          'error' in p ? [(i ? '基准' : '当前') + p.rate + '% ' + p.error] : [],
        )
      : [],
  );
  return (
    <section className="panel">
      <h2>
        <ChartSpline size={19} />
        撤离率与收益
      </h2>
      <div className="my-4 flex flex-wrap gap-1">
        {(['total', 'per', 'count'] as const).map((k) => (
          <button
            key={k}
            aria-pressed={metric === k}
            onClick={() => setMetric(k)}
          >
            {labels[k]}
          </button>
        ))}
      </div>
      <p>
        单位为{unit(metric)} ·{' '}
        <strong className="text-red-300">当前 {result.v.rate}%</strong>
        {baseline && (
          <span className="text-cyan-300">　基准 {baseline.v.rate}%</span>
        )}
      </p>
      <ChartContainer
        className="mt-3 h-64 w-full aspect-auto sm:h-80"
        config={{ current: { label: '当前' }, base: { label: '基准' } }}
      >
        <LineChart
          data={data}
          margin={{ top: 12, right: 16, bottom: 20, left: 0 }}
        >
          <CartesianGrid vertical={false} strokeDasharray="3 4" />
          <XAxis
            dataKey="rate"
            type="number"
            domain={[10, 100]}
            ticks={[10, 25, 40, 55, 70, 85, 100]}
            tickFormatter={(n) => n + '%'}
            label={{
              value: '撤离成功率',
              position: 'insideBottom',
              offset: -12,
            }}
          />
          <YAxis
            width={58}
            domain={['auto', 'auto']}
            tickFormatter={(n) =>
              Math.abs(n) >= 1e5 ? n.toExponential(1) : fmt(n)
            }
          />
          <Tooltip
            contentStyle={{
              background: '#251819',
              borderColor: '#634443',
              borderRadius: 10,
            }}
            labelFormatter={(n) =>
              n + '% · 每 10 局平均撤离 ' + Number(n) / 10 + ' 局'
            }
            formatter={(v) => fmt(Number(v)) + ' ' + unit(metric)}
          />
          <Line
            dataKey="current"
            name="当前"
            stroke="#ff7167"
            strokeWidth={2.5}
            dot={false}
            isAnimationActive={false}
          />
          {baseline && (
            <Line
              dataKey="base"
              name="基准"
              stroke="#67e8f9"
              strokeDasharray="6 4"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          )}
          {[result, baseline].map(
            (r, i) =>
              r && (
                <ReferenceDot
                  key={i}
                  x={r.v.rate}
                  y={r.selected[metric]}
                  ifOverflow="extendDomain"
                  r={5}
                  fill={i ? '#67e8f9' : '#ff7167'}
                  stroke="white"
                />
              ),
          )}
        </LineChart>
      </ChartContainer>
      {warnings.length > 0 && <small>{warnings.join('，')}</small>}
      <p>
        失败回血可能延长订单，让总收益升高。比较赚钱效率时，请切换到每局净收益。
      </p>
    </section>
  );
}
export function download(r: Result) {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b1112';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#ff776e';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('小小巨人 · 订单预估', 70, 110);
  ctx.font = '32px sans-serif';
  ctx.fillStyle = '#ffded9';
  ctx.fillText(
    '撤离率 ' +
      r.v.rate +
      '%   /   兜底率 ' +
      r.v.fallback +
      '%   /   每局 ' +
      r.v.minutes +
      ' 分钟',
    70,
    190,
    940,
  );
  list.forEach((k, i) => {
    ctx.fillStyle = i ? '#f4eeee' : '#ff776e';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText(labels[k], 70, 300 + i * 96);
    ctx.textAlign = 'right';
    ctx.fillText(fmt(r.selected[k]) + ' ' + unit(k), 1010, 300 + i * 96, 550);
    ctx.textAlign = 'left';
  });
  ctx.font = '28px sans-serif';
  ctx.fillText(
    '单局保本撤离率  ' + balance(r) + '   ·   结果为模型期望值',
    70,
    1090,
    940,
  );
  const a = document.createElement('a');
  a.href = c.toDataURL();
  a.download = '小小巨人-收益.png';
  a.click();
}

import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { type Result, bucketBounds } from '@/lib/calculator';
type DistributionPoint = Result['distribution'][number];
const MIN_REWARD = 200,
  MAX_REWARD = 2000;
export function Distribution({ result }: { result: Result }) {
  const liveDistribution = result.distribution;
  const [hoveredBucket, setHoveredBucket] = useState<ReturnType<
    typeof bucketBounds
  > | null>(null);
  const highlightRange = hoveredBucket
    ? {
        low: (hoveredBucket.low - 200) / 1800,
        high: (hoveredBucket.high - 200) / 1800,
      }
    : null;
  return (
    <section className="panel">
      <h2>撤离收益分布</h2>
      <p>
        截断后平均收益 <strong>{result.mean.toFixed(1)} 万</strong> ·
        虚线表示扣血门槛
      </p>
      <ChartContainer
        className="aspect-auto h-60 w-full"
        config={{ probability: { label: '概率', color: 'var(--primary)' } }}
      >
        <AreaChart
          data={liveDistribution}
          margin={{ top: 12, right: 18, bottom: 28, left: 0 }}
          onMouseMove={(state) => {
            if (typeof state?.activeLabel === 'number')
              setHoveredBucket(bucketBounds(state.activeLabel));
          }}
          onMouseLeave={() => setHoveredBucket(null)}
        >
          <defs>
            <linearGradient id="distributionFill" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="5%"
                stopColor="var(--color-probability)"
                stopOpacity={0.45}
              />
              <stop
                offset="95%"
                stopColor="var(--color-probability)"
                stopOpacity={0.02}
              />
            </linearGradient>
            {highlightRange && (
              <linearGradient
                id="distributionHighlight"
                x1="0"
                y1="0"
                x2="1"
                y2="0"
              >
                <stop
                  offset={highlightRange.low}
                  stopColor="var(--color-probability)"
                  stopOpacity={0}
                />
                <stop
                  offset={highlightRange.low}
                  stopColor="var(--color-probability)"
                  stopOpacity={0.55}
                />
                <stop
                  offset={highlightRange.high}
                  stopColor="var(--color-probability)"
                  stopOpacity={0.55}
                />
                <stop
                  offset={highlightRange.high}
                  stopColor="var(--color-probability)"
                  stopOpacity={0}
                />
              </linearGradient>
            )}
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="value"
            domain={[MIN_REWARD, MAX_REWARD]}
            tickFormatter={(value) => Math.round(value).toString()}
            label={{
              value: '收益（万）',
              position: 'insideBottom',
              offset: -16,
            }}
          />
          <YAxis
            tickFormatter={(value) => `${Number(value).toFixed(2)}%`}
            width={54}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) =>
                  payload?.[0]
                    ? `收益区间：${payload[0].payload.bucketLabel}`
                    : ''
                }
                formatter={(_value, _name, _entry, _index, payload) => (
                  <span className="font-mono">
                    {(
                      payload as unknown as DistributionPoint
                    ).bucketProbability.toFixed(2)}
                    %
                  </span>
                )}
              />
            }
          />
          {result.thresholds.map((threshold) => (
            <ReferenceLine
              key={threshold.amount}
              x={threshold.amount}
              stroke="var(--border)"
              strokeDasharray="4 4"
            />
          ))}
          <Area
            type="monotone"
            dataKey="probability"
            stroke="var(--color-probability)"
            fill="url(#distributionFill)"
            strokeWidth={2.5}
            isAnimationActive={false}
          />
          {highlightRange && (
            <Area
              type="monotone"
              tooltipType="none"
              data={liveDistribution}
              dataKey="probability"
              stroke="none"
              fill="url(#distributionHighlight)"
              isAnimationActive={false}
            />
          )}
          {hoveredBucket && (
            <ReferenceLine
              segment={[
                { x: hoveredBucket.low, y: 0 },
                {
                  x: hoveredBucket.low,
                  y:
                    liveDistribution.find(
                      (point) => point.value === hoveredBucket.low,
                    )?.probability ?? 0,
                },
              ]}
              stroke="var(--foreground)"
              strokeWidth={1.5}
              label={{
                value: `${hoveredBucket.low}万`,
                position: 'bottom',
                fill: 'var(--foreground)',
                fontSize: 12,
              }}
            />
          )}
          {hoveredBucket && (
            <ReferenceLine
              segment={[
                { x: hoveredBucket.high, y: 0 },
                {
                  x: hoveredBucket.high,
                  y:
                    liveDistribution.find(
                      (point) => point.value === hoveredBucket.high,
                    )?.probability ?? 0,
                },
              ]}
              stroke="var(--foreground)"
              strokeWidth={1.5}
              label={{
                value: `${hoveredBucket.high}万`,
                position: 'bottom',
                fill: 'var(--foreground)',
                fontSize: 12,
              }}
            />
          )}
        </AreaChart>
      </ChartContainer>
      <p>纵轴为每万的概率密度，点选曲线可查看每 100 万区间的概率。</p>
      <details>
        <summary>查看各档扣血概率</summary>
        <table>
          <thead>
            <tr>
              <th>收益区间 (万)</th>
              <th>扣血</th>
              <th>概率</th>
            </tr>
          </thead>
          <tbody>
            {result.outcomes.map((o) => (
              <tr key={o.low}>
                <td>
                  {o.low} – {o.high}
                </td>
                <td>{o.damage}</td>
                <td>{(o.probability * 100).toFixed(2)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

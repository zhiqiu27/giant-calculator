import { useState } from 'react';
import { simulate } from '@/lib/risk';
import type { Result } from '@/lib/calculator';
export function Risk({ result }: { result: Result }) {
  const [sample, setSample] = useState<{
    result: Result;
    data: ReturnType<typeof simulate>;
  }>();
  const d = sample?.result === result ? sample.data : undefined;
  return (
    <section className="panel">
      <h2>收益风险模拟</h2>
      <p>按当前方案随机模拟 3,000 份订单，每次结果会略有差异。</p>
      <button
        className="mt-4"
        onClick={() => setSample({ result, data: simulate(result) })}
      >
        运行模拟
      </button>
      {d === null && (
        <small>模拟超过 200 万局，已停止。未使用不完整样本计算分位数。</small>
      )}
      {d && (
        <>
          <p>
            亏损概率 <strong>{d.loss.toFixed(1)}%</strong>　超过 50 局{' '}
            <strong>{d.long.toFixed(1)}%</strong>
          </p>
          <table>
            <thead>
              <tr>
                <th>分位数</th>
                <th>10%</th>
                <th>中位数</th>
                <th>90%</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>净收益 (万)</td>
                {d.net.map((n, i) => (
                  <td key={i}>{n.toFixed(1)}</td>
                ))}
              </tr>
              <tr>
                <td>局数</td>
                {d.rounds.map((n, i) => (
                  <td key={i}>{n}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

'use client';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Heart,
  Check,
  Shield,
  RotateCcw,
} from 'lucide-react';
import { useCalculator } from '@/hooks/useCalculator';

function num(x: number, digits = 2) {
  if (Math.abs(x) >= 1e8 || (x !== 0 && Math.abs(x) < 0.001))
    return x.toExponential(3);
  return x.toLocaleString('zh-CN', { maximumFractionDigits: digits });
}
function Example() {
  const [rate, setRate] = useState(50);
  const p = rate / 100;
  const [h, setH] = useState(1);
  const [played, setPlayed] = useState(0);
  function step(success: boolean) {
    setH(success ? h - 1 : Math.min(2, h + 1));
    setPlayed(played + 1);
  }
  return (
    <div className="experiment">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <b>两格血实验</b>
        <span>独立示例 · 不改变你的方案</span>
      </div>
      <p>
        从 1 血开始，上限 2 血。成功扣 1 血，失败回 1
        血，没有兜底。试试先失败一次，再连续成功两次。
      </p>
      <div className="my-5 flex items-center gap-3">
        {[1, 2].map((i) => (
          <Heart
            key={i}
            size={32}
            aria-hidden
            fill={i <= h ? 'currentColor' : 'none'}
            className={i <= h ? 'text-[#ff7369]' : 'text-[#614547]'}
          />
        ))}
        <output className="ml-auto">
          {h ? '剩余 ' + h + ' 血' : '订单结束'} · 已打 {played} 局
        </output>
      </div>
      <div className="flex flex-wrap gap-2">
        <button disabled={!h} onClick={() => step(false)}>
          失败 +1
        </button>
        <button disabled={!h} onClick={() => step(true)}>
          成功 −1
        </button>
        <button
          onClick={() => {
            setH(1);
            setPlayed(0);
          }}
        >
          <RotateCcw size={14} />
          重来
        </button>
      </div>
      <hr />
      <label htmlFor="demo">
        示例撤离率 p　<strong>{rate}%</strong>
      </label>
      <input
        id="demo"
        type="range"
        className="w-full accent-[#ff7369]"
        min="10"
        max="100"
        step="5"
        value={rate}
        onChange={(e) => setRate(Number(e.target.value))}
      />
      <p>
        刚才你选择的是一条具体路径。现在把所有可能的路径按概率加权，看看从 1
        血开始平均要打多久。
      </p>
      <div className="formula">
        <div>T₁ = 1 + (1 − p) T₂</div>
        <div>T₂ = 1 + p T₁ + (1 − p) T₂</div>
      </div>
      <p>
        第一式里，成功就结束，只有失败才继续。第二式里，满血失败仍然是满血，所以右边又出现了
        T₂。
      </p>
      <p>第二式移项得到 T₂ = T₁ + 1/p。代回第一式，得到 p T₁ = 1/p。</p>
      <div className="formula accent">T₁ = 1 / p² = {num(1 / (p * p))} 局</div>
      <p>
        如果失败不回血，只需等到第一次成功，平均打 {num(1 / p)}{' '}
        局。回血让这份订单平均多打 {num(1 / (p * p) - 1 / p)} 局。
      </p>
    </div>
  );
}
export default function Derivation() {
  const c = useCalculator();
  const r = c.result!;
  const { v, selected: s, mean } = r;
  const p = v.rate / 100,
    q = v.fallback / 100,
    b = (1 - p) * q,
    f = (1 - p) * (1 - q);
  const back = '/#v1=' + encodeURIComponent(JSON.stringify(c.form));
  const branches = [
    { name: '撤离成功', chance: p, icon: Check, rule: '获得收益，按金额扣血' },
    { name: '失败但兜底', chance: b, icon: Shield, rule: '获得收益，血量不变' },
    {
      name: '普通失败',
      chance: f,
      icon: Heart,
      rule:
        '无收入，血量' +
        (v.change === 0
          ? '不变'
          : v.change > 0
            ? '增加 ' + v.change
            : '减少 ' + -v.change),
    },
  ];
  return (
    <main className="lesson mx-auto max-w-4xl px-4 py-7 sm:px-8 sm:py-12">
      <a className="math-link" href={back}>
        <ArrowLeft size={15} /> 返回计算器
      </a>
      <header className="my-8">
        <div className="eyebrow">小小巨人　/　数学原理</div>
        <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          撤离率低，为什么总收益反而可能更高？
        </h1>
        <p>
          失败回血能让订单持续更久。只要每局平均还能赚，打得久就可能积累更多收益。要看赚钱快不快，还得看每局或每小时能赚多少。
        </p>
      </header>
      <section className="panel result-card summary">
        <div className="eyebrow">
          {c.notice === '已加载分享方案' ? '你的方案' : '默认方案'}　/　撤离率{' '}
          {v.rate}%
        </div>
        <div className="equation">
          {[
            ['单局净收益', num(s.per, 3) + ' 万'],
            ['预计局数', num(s.count, 3) + ' 局'],
            ['订单净收益', num(s.total, 1) + ' 万'],
          ].map(([name, value]) => (
            <div key={name}>
              <span>{name}</span>
              <b>{value}</b>
            </div>
          ))}
        </div>
        <p>
          下面分四步算出这三个数。显示值经过四舍五入，计算使用未取整的数值。
        </p>
      </section>
      <section>
        <h2>
          <em>01</em>一局的钱从哪里来？
        </h2>
        <p>
          每局先付 {num(v.cost)} 万战备费。撤离率 p 为 {v.rate}%，兜底率 q 为{' '}
          {v.fallback}%。只有失败后才判定兜底，所以它在全部对局中的占比是 (1 −
          p)q。
        </p>
        <div className="my-5 flex h-3 overflow-hidden rounded-full">
          {branches.map((t) => (
            <div
              className="branch"
              key={t.name}
              style={{ width: t.chance * 100 + '%' }}
            />
          ))}
        </div>
        <div className="branches">
          {branches.map((t) => (
            <div className="branch" key={t.name}>
              <t.icon size={19} />
              <b>
                {t.name}　{num(t.chance * 100)}%
              </b>
              <span>{t.rule}</span>
            </div>
          ))}
        </div>
        <p>
          前两种结果都能拿到物资，合计概率是 {num((p + b) * 100)}
          %。设拿到物资时的平均金额为 μ，战备费为 C，单局期望净收益为 g。
        </p>
        <div className="formula">
          g = [p + (1 − p)q] μ − C<br />
          {num(p + b, 5)} × {num(mean, 3)} − {num(v.cost)} ≈{' '}
          <strong>{num(s.per, 3)} 万</strong>
        </div>
        <details>
          <summary>怎样算出保本撤离率？</summary>
          <p>
            令 g ≥ 0。当 q 小于 1 时，解得 p ≥ (C/μ − q)/(1 −
            q)。下限小于零时按零计。若 q = 1，每局都有收入，只需比较 μ 和 C。
          </p>
          <p>
            {r.balance === null
              ? '当前战备费高于平均收入，即使每局都撤离也会亏损。'
              : '当前单局保本撤离率约为 ' + num(r.balance) + '%。'}{' '}
            这里只考虑单局收支，订单能否结束要另算。
          </p>
        </details>
      </section>
      <section>
        <h2>
          <em>02</em>赚得越多，扣血越多吗？
        </h2>
        <p>
          每次获得的金额在 200 到 2,000
          万之间。把正态分布两端超出范围的部分剪掉，再把保留下来的概率按比例放大到
          100%。这叫截断正态分布。
        </p>
        <p>
          你输入的均值是 {num(v.mean)} 万，标准差是 {num(v.std)}{' '}
          万。截断后的平均金额 μ 约为 <strong>{num(mean, 3)} 万</strong>
          。成功时取达到的最高门槛，低于首档不扣血。
        </p>
        <div className="bands">
          {r.outcomes.map((o) => (
            <div key={o.low}>
              <span>
                {o.low}–{o.high} 万
              </span>
              <div>
                <i style={{ width: o.probability * 100 + '%' }} />
              </div>
              <b>{num(o.probability * 100)}%</b>
              <span>扣 {o.damage} 血</span>
            </div>
          ))}
        </div>
        <p>
          横条表示已经成功撤离时，金额落在该档的条件概率。兜底虽然获得同分布收益，但不扣血。
        </p>
        <details>
          <summary>展开截断均值与区间概率的推导</summary>
          <p>
            设原始金额 X 的均值为 m、标准差为 σ。标准化后 Z = (X −
            m)/σ，记标准正态密度为 φ，累计概率为 Φ。令 α = (200 − m)/σ，β =
            (2000 − m)/σ。
          </p>
          <div className="formula">
            A = Φ(β) − Φ(α)
            <br />
            P(a ≤ X &lt; b | 200 ≤ X ≤ 2000) = [Φ((b − m)/σ) − Φ((a − m)/σ)] / A
          </div>
          <p>
            对于有效范围内的区间 [a, b)，分子是区间原来的概率，分母 A
            是保留下来的总概率。又因为 φ′(z) = −zφ(z)，所以 zφ(z) 从 α 到 β
            的积分等于 φ(α) − φ(β)。除以 A 再换回金额单位，得到
          </p>
          <div className="formula">μ = m + σ [φ(α) − φ(β)] / A</div>
        </details>
      </section>
      <section>
        <h2>
          <em>03</em>还要打多少局？
        </h2>
        <p>
          用 Tₕ 表示还剩 h 血时，到订单结束平均要打的局数。零血已经结束，所以 T₀
          = 0。只要还有血，先打这一局，再看下一局从几血开始。
        </p>
        <Example />
        <details>
          <summary>推广到当前方案 · 马尔可夫链与线性方程组</summary>
          <p>
            你的初始血量为 {v.initial}，上限 H 为 {v.maximum}
            。每局概率固定，下一步的血量分布只由当前血量决定，因此可以把血量作为马尔可夫链的状态，0
            是吸收态。
          </p>
          <p>
            设第 k 档概率为 wₖ、扣血量为 dₖ，失败血量变化为 Δ。普通失败后血量
            F(h) = min(H, max(0, h + Δ))。对每个 h &gt; 0，按三种结果展开。
          </p>
          <div className="formula">
            T(h) = 1 + p Σₖ wₖ T(max(0, h − dₖ))
            <br />
            　+ (1 − p)q T(h)
            <br />
            　+ (1 − p)(1 − q) T(F(h))
          </div>
          <p>
            把正血量状态间的转移概率排成矩阵 Q，每行对应一种起始血量。于是 T = 𝟙
            + QT，移项得 (I − Q)T = 𝟙。程序通过逐个消去血量状态再回代，得到 T(
            {v.initial}) ≈ {num(s.count, 4)}。如果从正血量没有任何途径到达
            0，就不能给出有限的结束时间。
          </p>
        </details>
      </section>
      <section>
        <h2>
          <em>04</em>为什么能直接相乘？
        </h2>
        <p>
          一局赚得多，可能会扣掉更多血、提前结束订单。关键在于，第 n
          局是否开打，在这一局抽取收益之前就已经确定了。
        </p>
        <p>
          设订单局数为 N，第 n 局净收益为
          Rₙ。只要开局，各局按同一套概率独立结算，所以第 n
          局对总收益的平均贡献是开局概率乘以 g。
        </p>
        <div className="formula">
          E[总净收益] = Σₙ₌₁<sup>∞</sup> P(N ≥ n) × g<br />= E[N] × g
        </div>
        <p>
          一份打了 3 局的订单，对“至少打 1 局、2 局、3 局”各贡献一次，合计正好是
          3。对所有订单取平均，就得到上面用到的尾和公式。
        </p>
        <div className="panel summary">
          <div className="eyebrow">代入本方案</div>
          <div className="my-3 text-xl font-semibold">
            {num(s.count, 4)} × ({num(s.per, 4)}) ≈{' '}
            <strong>{num(s.total, 1)} 万</strong>
          </div>
          <p>
            预计物资收入 {num(s.gross, 1)} 万，预计战备支出 {num(s.cost, 1)}{' '}
            万。按每局 {v.minutes} 分钟计算，每小时平均净收益约{' '}
            {num(s.hourly, 1)} 万。
          </p>
        </div>
        <p>
          期望是长期平均值，单份订单可能偏离很远。首页的风险模拟会随机生成 3,000
          份订单，估算亏损概率与中位数。上面的期望值由方程组直接计算，不依赖模拟结果。
        </p>
      </section>
      <a className="math-link" href={back}>
        回到计算器，试试不同撤离率 <ArrowRight size={15} />
      </a>
    </main>
  );
}

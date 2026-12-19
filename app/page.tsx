'use client';
import { HeartPulse, RotateCcw, Link2, Download, BookOpen } from 'lucide-react';
import { defaults } from '@/lib/calculator';
import { useCalculator } from '@/hooks/useCalculator';
import { Parameters } from '@/components/calculator/parameters';
import { Summary, Curve, download } from '@/components/calculator/results';
import { Distribution } from '@/components/calculator/distribution';
import { Risk } from '@/components/calculator/risk';
export default function Home() {
  const c = useCalculator();
  const { form, update, errors, baseline, saved } = c;
  const result = c.pending ? undefined : c.result;
  function save() {
    const name = window.prompt('为当前方案命名')?.trim();
    if (!name) return;
    if (Object.hasOwn(saved, name) && !window.confirm('覆盖同名方案？')) return;
    c.persist({ ...saved, [name]: form });
  }
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-7 lg:py-10">
      <header className="mb-6 flex items-center gap-3">
        <div className="rounded-2xl border border-primary/40 bg-primary/10 p-3 text-primary">
          <HeartPulse size={26} />
        </div>
        <div>
          <div className="text-[10px] font-bold tracking-[.24em] text-[#ff8076]">
            DELTA FORCE　/　EXPECTED VALUE
          </div>
          <h1 className="mt-1 text-xl font-bold sm:text-3xl">
            小小巨人期望总收益计算器
          </h1>
        </div>
      </header>
      <nav className="mb-4 flex flex-wrap gap-2">
        <a
          className="math-link"
          href={
            result
              ? '/math#v1=' + encodeURIComponent(JSON.stringify(form))
              : '/math'
          }
        >
          <BookOpen size={15} /> 数学原理
        </a>
        <button
          onClick={() => {
            update(defaults);
            c.setCompare(null);
          }}
        >
          <RotateCcw size={14} />
          恢复默认
        </button>
        <button disabled={!result} onClick={save}>
          保存方案
        </button>
        <button
          disabled={!baseline && !result}
          onClick={() => {
            c.setCompare(baseline ? null : form);
            c.tell(baseline ? '' : '已固定基准，修改参数或载入方案即可对比');
          }}
        >
          {baseline ? '结束对比' : '设为对比基准'}
        </button>
        <button disabled={!result} onClick={c.share}>
          <Link2 size={14} />
          分享参数
        </button>
        <button disabled={!result} onClick={() => result && download(result)}>
          <Download size={14} />
          导出图片
        </button>
      </nav>
      {Object.entries(saved).map(([name, f]) => (
        <div key={name} className="mb-2 flex gap-2">
          <button className="break-all" onClick={() => update(f)}>
            载入 {name}
          </button>
          <button
            onClick={() => {
              if (confirm('删除本机方案 ' + name + '？')) {
                const next = { ...saved };
                delete next[name];
                c.persist(next);
              }
            }}
          >
            删除
          </button>
        </div>
      ))}
      {c.notice && <output className="block mb-3 text-sm">{c.notice}</output>}
      <div id="summary" className="relative" aria-busy={c.pending}>
        {c.pending && (
          <output className="absolute inset-0 z-10 grid place-items-center rounded-2xl bg-background/90">
            正在更新…
          </output>
        )}
        {c.result ? (
          <Summary result={c.result} baseline={baseline} />
        ) : (
          <output className="block panel">
            {c.pending ? '正在更新…' : c.error}
          </output>
        )}
      </div>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Parameters form={form} update={update} errors={errors} />
        <div
          className={
            c.pending ? 'grid min-w-0 gap-5 invisible' : 'grid min-w-0 gap-5'
          }
        >
          {c.result ? (
            <>
              <Curve result={c.result} baseline={baseline} />
              <Distribution result={c.result} />
              <Risk result={c.result} />
            </>
          ) : (
            <div className="panel">{c.pending ? '正在计算…' : c.error}</div>
          )}
          <details className="panel">
            <summary>计算规则与数据说明</summary>
            <p>
              每局先扣战备费。撤离成功获得收益，按达到的最高门槛扣血，未达到首档不扣血。失败后按兜底率判定，触发则获得同分布收益且血量不变，否则按失败血量变化结算。血量归零结束。
            </p>
            <p>
              假定各局独立、概率固定，使用截断正态分布和马尔可夫模型估算。总净收益为预计局数乘以单局净收益。单局效率和保本率按开局计算，即使初始血量为零也可参考。每局用时含准备时间，可自行修改。
            </p>
            <p>
              输入自动计算。仅手动保存的方案存入当前浏览器，分享链接包含当前参数。
            </p>
          </details>
        </div>
      </div>
      <a
        className="sticky bottom-3 mt-4 block rounded-xl border border-primary/40 bg-[#371b1b] p-3 text-center text-sm font-bold shadow-xl lg:hidden"
        href="#summary"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('summary')?.scrollIntoView();
        }}
      >
        {result
          ? '查看净收益　' +
            result.selected.total.toLocaleString('zh-CN', {
              maximumFractionDigits: 1,
            }) +
            ' 万 ↑'
          : c.pending
            ? '自动计算中…'
            : c.error}
      </a>
    </main>
  );
}

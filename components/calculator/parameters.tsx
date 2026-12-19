import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import {
  fields,
  keys,
  type Key,
  type Form,
  parseThresholds,
} from '@/lib/calculator';
import { Trash2, SlidersHorizontal } from 'lucide-react';
export function Parameters({
  form,
  update,
  errors,
}: {
  form: Form;
  update: (v: Form) => void;
  errors: Partial<Record<keyof Form, string>>;
}) {
  const [raw, setRaw] = useState(false);
  const change = (key: keyof Form, value: string) =>
    update({ ...form, [key]: value });
  function field(k: Key) {
    const [name, min, max] = fields[k];
    const range = k === 'mean' || k === 'std';
    return (
      <div key={k} className={range ? 'col-span-2' : ''}>
        <label htmlFor={k}>{name}</label>
        <div className="flex items-center gap-4">
          {range && (
            <Slider
              aria-label={name}
              min={min}
              max={max}
              step={10}
              value={Math.min(max, Math.max(min, Number(form[k]) || min))}
              onValueChange={(v) => change(k, String(v))}
            />
          )}
          <Input
            id={k}
            className={range ? 'w-24 text-right' : ''}
            inputMode={k === 'change' ? 'text' : 'decimal'}
            value={form[k]}
            aria-invalid={!!errors[k]}
            onChange={(e) => change(k, e.target.value)}
          />
        </div>
        {errors[k] && <small role="alert">{errors[k]}</small>}
      </div>
    );
  }
  const rows = form.rules.split(/\r?\n/);
  function toggle() {
    if (raw) {
      try {
        change(
          'rules',
          parseThresholds(form.rules)
            .map((t) => t.amount + ',' + t.damage)
            .join('\n'),
        );
      } catch {
        return;
      }
    }
    setRaw(!raw);
  }
  return (
    <section className="panel">
      <h2>
        <SlidersHorizontal size={18} />
        订单参数
      </h2>
      <div className="grid grid-cols-2 gap-3">
        {keys.slice(0, 6).map(field)}
        {field('minutes')}
        <div className="self-end pb-1 text-xs leading-5 text-muted-foreground">
          正数回血，负数扣血
          <br />
          血量上限最多 200
        </div>
      </div>
      <hr />
      <h3>收益分布</h3>
      <div className="grid grid-cols-2 gap-3">
        {field('mean')}
        {field('std')}
      </div>
      <p>仅保留 200–2,000 万区间，并将概率归一化。</p>
      <hr />
      <div className="flex items-center justify-between">
        <h3>扣血规则</h3>
        <button onClick={toggle}>{raw ? '转为表格' : '批量编辑'}</button>
      </div>
      {raw ? (
        <textarea
          aria-label="每行输入金额门槛,扣血量"
          placeholder="每行输入金额门槛,扣血量"
          className="mt-3 h-48 w-full rounded-lg border p-3"
          value={form.rules}
          onChange={(e) => change('rules', e.target.value)}
        />
      ) : (
        <>
          <div className="my-2 grid grid-cols-[1fr_1fr_34px] gap-2 text-xs text-muted-foreground">
            <span>金额门槛 (万)</span>
            <span>扣血量</span>
          </div>
          {rows.map((row, i) => (
            <div className="mb-2 grid grid-cols-[1fr_1fr_34px] gap-2" key={i}>
              {[0, 1].map((j) => (
                <Input
                  key={j}
                  aria-label={'第' + (i + 1) + '行' + (j ? '扣血' : '金额')}
                  inputMode="decimal"
                  value={row.split(/[,，]/)[j] ?? ''}
                  onChange={(e) => {
                    const pair = row.split(/[,，]/);
                    pair[j] = e.target.value.replace(/[,，]/g, '');
                    rows[i] = pair.join(',');
                    change('rules', rows.join('\n'));
                  }}
                />
              ))}
              <button
                disabled={rows.length === 1}
                aria-label={'删除第' + (i + 1) + '行'}
                onClick={() =>
                  change('rules', rows.filter((_, n) => n !== i).join('\n'))
                }
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <button
            className="w-full"
            disabled={rows.length >= 64}
            onClick={() => change('rules', form.rules + '\n,')}
          >
            ＋ 添加规则
          </button>
        </>
      )}
      {errors.rules && <small role="alert">{errors.rules}</small>}
    </section>
  );
}

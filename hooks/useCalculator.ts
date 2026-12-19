import { useEffect, useState, useMemo } from 'react';
import { defaults, calculate, validate, type Form } from '@/lib/calculator';
const storage = 'giant.presets.v1';
function decode(data: unknown): Form {
  if (!data || typeof data !== 'object') throw Error('无效方案');
  const f = { ...defaults };
  for (const key of Object.keys(f) as (keyof Form)[]) {
    const value = (data as Form)[key];
    if (typeof value !== 'string' || value.length > 4096)
      throw Error('方案字段不完整');
    f[key] = value;
  }
  calculate(f);
  return f;
}
export function useCalculator() {
  const [form, setForm] = useState(defaults);
  const [ready, setReady] = useState(defaults);
  const [saved, setSaved] = useState<Record<string, Form>>({});
  const [notice, tell] = useState('');
  const [compare, setCompare] = useState<Form | null>(null);
  useEffect(() => {
    function restore() {
      try {
        const hash = location.hash.slice(1);
        if (hash.startsWith('v1=')) {
          const f = decode(JSON.parse(decodeURIComponent(hash.slice(3))));
          setForm(f);
          setReady(f);
          tell('已加载分享方案');
        }
      } catch {
        tell('分享链接不可用，已使用默认值');
      }
      try {
        const items = JSON.parse(localStorage.getItem(storage) ?? '{}');
        setSaved(
          Object.fromEntries(
            Object.entries(items).map(([name, data]) => [name, decode(data)]),
          ),
        );
      } catch {
        tell('无法读取本机方案');
      }
    }
    const id = requestAnimationFrame(restore);
    window.addEventListener('hashchange', restore);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('hashchange', restore);
    };
  }, []);
  useEffect(() => {
    if (form === ready) return;
    const id = setTimeout(() => setReady(form), 250);
    return () => clearTimeout(id);
  }, [form, ready]);
  const errors = useMemo(() => validate(form).errors, [form]);
  const outcome = useMemo(() => {
    try {
      return { result: calculate(ready) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [ready]);
  const baseline = useMemo(
    () => (compare ? calculate(compare) : null),
    [compare],
  );
  function update(f: Form) {
    if (location.hash.startsWith('#v1='))
      history.replaceState(null, '', location.pathname + location.search);
    setForm(f);
    tell('');
  }
  function persist(next: Record<string, Form>) {
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      setSaved(next);
      tell('本机方案已更新');
    } catch {
      tell('浏览器无法保存，请检查存储权限');
    }
  }
  async function share() {
    const url =
      location.origin +
      location.pathname +
      '#v1=' +
      encodeURIComponent(JSON.stringify(form));
    try {
      await navigator.clipboard.writeText(url);
      tell('链接已复制，包含当前参数');
    } catch {
      window.prompt('复制分享链接', url);
    }
  }
  return {
    form,
    update,
    errors,
    pending: ready !== form,
    ...outcome,
    baseline,
    setCompare,
    notice,
    tell,
    saved,
    persist,
    share,
  };
}

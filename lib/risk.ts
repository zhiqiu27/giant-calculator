import type { Result } from './calculator.ts';
// Bound computation across all trials. Never report a biased sample of only completed orders.
export function simulate(r: Result, random = Math.random) {
  const { v, thresholds } = r;
  const totals: number[] = [],
    counts: number[] = [];
  let budget = 2000000;
  for (let i = 0; i < 3000; i++) {
    let health = v.initial,
      total = 0,
      count = 0;
    while (health > 0) {
      if (--budget < 0) return null;
      count++;
      total -= v.cost;
      const success = random() < v.rate / 100;
      if (success || random() < v.fallback / 100) {
        let reward: number;
        do {
          reward =
            v.mean +
            v.std *
              Math.sqrt(-2 * Math.log(1 - random())) *
              Math.cos(2 * Math.PI * random());
        } while (reward < 200 || reward > 2000);
        total += reward;
        if (success) {
          for (let j = thresholds.length - 1; j >= 0; j--)
            if (reward >= thresholds[j].amount) {
              health -= thresholds[j].damage;
              break;
            }
        }
      } else health = Math.min(v.maximum, health + v.change);
    }
    totals.push(total);
    counts.push(count);
  }
  totals.sort((a, b) => a - b);
  counts.sort((a, b) => a - b);
  return {
    loss: totals.filter((t) => t < 0).length / 30,
    long: counts.filter((t) => t > 50).length / 30,
    net: [totals[299], totals[1499], totals[2699]],
    rounds: [counts[299], counts[1499], counts[2699]],
  };
}

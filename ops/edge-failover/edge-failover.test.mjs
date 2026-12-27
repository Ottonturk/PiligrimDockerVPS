import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, evaluateFailoverTick } from './edge-failover.mjs';

test('evaluateFailoverTick suppresses single blips and triggers failover on 3 consecutive failures', () => {
  let state = createInitialState();

  // 2 сбоя подряд — ещё не переключаемся (защита от ложных срабатываний)
  let r1 = evaluateFailoverTick(state, { ok: false, error: 'timeout' }, { failThreshold: 3, recoverThreshold: 5 });
  assert.equal(r1.action, 'none');
  assert.equal(r1.nextState.activeTarget, 'edge');
  assert.equal(r1.nextState.failStreak, 1);

  let r2 = evaluateFailoverTick(r1.nextState, { ok: false, error: 'timeout' }, { failThreshold: 3, recoverThreshold: 5 });
  assert.equal(r2.action, 'none');
  assert.equal(r2.nextState.failStreak, 2);

  // Одиночное восстановление сбрасывает счётчик сбоев
  let rOk = evaluateFailoverTick(r2.nextState, { ok: true }, { failThreshold: 3, recoverThreshold: 5 });
  assert.equal(rOk.action, 'none');
  assert.equal(rOk.nextState.failStreak, 0);

  // 3 сбоя подряд — срабатывает failover на origin (США)
  state = rOk.nextState;
  state = evaluateFailoverTick(state, { ok: false, error: '502' }, { failThreshold: 3 }).nextState;
  state = evaluateFailoverTick(state, { ok: false, error: '502' }, { failThreshold: 3 }).nextState;
  const r3 = evaluateFailoverTick(state, { ok: false, error: '502' }, { failThreshold: 3 });
  assert.equal(r3.action, 'failover_to_origin');
  assert.equal(r3.nextState.activeTarget, 'origin');

  // 4-й сбой не шлёт дубликат алерта
  const r4 = evaluateFailoverTick(r3.nextState, { ok: false, error: '502' }, { failThreshold: 3 });
  assert.equal(r4.action, 'none');
  assert.equal(r4.nextState.activeTarget, 'origin');
});

test('evaluateFailoverTick triggers auto-failback after 5 consecutive healthy checks', () => {
  let state = { ...createInitialState(), activeTarget: 'origin', failStreak: 4, okStreak: 0 };

  for (let i = 1; i <= 4; i += 1) {
    const step = evaluateFailoverTick(state, { ok: true }, { recoverThreshold: 5, autoFailback: true });
    assert.equal(step.action, 'none');
    assert.equal(step.nextState.activeTarget, 'origin');
    state = step.nextState;
  }

  const step5 = evaluateFailoverTick(state, { ok: true }, { recoverThreshold: 5, autoFailback: true });
  assert.equal(step5.action, 'failback_to_edge');
  assert.equal(step5.nextState.activeTarget, 'edge');
});

test('evaluateFailoverTick supports manual failback alert when autoFailback=false', () => {
  let state = { ...createInitialState(), activeTarget: 'origin', okStreak: 2 };
  const step3 = evaluateFailoverTick(state, { ok: true }, { recoverThreshold: 3, autoFailback: false });
  assert.equal(step3.action, 'recovered_alert_only');
  assert.equal(step3.nextState.activeTarget, 'origin');

  // Повторный тик не дублирует уведомление
  const step4 = evaluateFailoverTick(step3.nextState, { ok: true }, { recoverThreshold: 3, autoFailback: false });
  assert.equal(step4.action, 'none');
});

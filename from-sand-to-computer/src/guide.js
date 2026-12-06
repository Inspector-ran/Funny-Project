export const GUIDE_KEY = 'sand-to-computer:v1:first-lesson';

export const GUIDE_STEPS = {
  predict: {
    section: 1,
    title: '拨动开关，灯会怎样？',
    text: '左边是开关 A 和 B，右边的 Y 是小灯。0 表示关，1 表示开。现在 A 已开，B 还关着。如果把 B 打开，猜猜 Y 会怎样？',
    choices: [['on', '会亮'], ['off', '还不亮'], ['unsure', '我想先试试']],
    targets: [{ id: 'b', kind: 'switch' }, { id: 'y', kind: 'led' }],
  },
  toggle: {
    section: 1,
    title: '点一下开关 B',
    text: '找到左下方标着 B 的方框，点金色框里的拨杆，把 0 变成 1。然后看看右边的 Y。',
    targets: [{ id: 'b', kind: 'switch' }],
  },
  observe: {
    section: 1,
    title: '两个开关都打开，灯亮了',
    text: 'A 和 B 都变成了 1。中间的 AND（与门）检查这两个输入都为 1，就向右边的 Y 送出 1。',
    choices: [['practice', '试着接一根线']],
    targets: [{ id: 'y', kind: 'led' }],
  },
  source: {
    section: 2,
    title: '先选 AND 的输出端',
    text: '我拆下了 AND 到 Y 的线。点图里 AND 右边的金色圆圈，或用下面的按钮。信号从这里送出去。',
    targets: [{ id: 'gate', kind: 'pin', pin: 'OUT' }],
  },
  sink: {
    section: 2,
    title: '再选小灯 Y 的输入端',
    text: '起点已经选好。点图里 Y 左边的金色圆圈，或用下面的按钮。小灯从这里收到信号。',
    targets: [{ id: 'y', kind: 'pin', pin: 'IN' }],
  },
  connected: {
    section: 2,
    title: '线接上了，Y 又亮了',
    text: '信号沿着导线从 AND 的输出到达 Y 的输入。以后布线时，可以先找信号从哪里出来，再找谁需要接收它。',
    choices: [['compare', '再试一个输入组合']],
    targets: [{ id: 'y', kind: 'led' }],
  },
  compare: {
    section: 3,
    title: '把 B 从 1 拨回 0',
    text: '继续保持 A 为 1。只把 B 拨回 0，看看刚接好的灯还会不会亮。',
    targets: [{ id: 'b', kind: 'switch' }],
  },
  done: {
    section: 4,
    title: '你做完了第一条电路实验',
    text: 'B 变回 0 后，Y 熄灭了。你验证了 AND 的一条规律：两个输入都为 1，输出才为 1。用同样的方法，你可以再试试 A=0、B=1。',
    choices: [['finish', '回到工作台'], ['finish-half', '试试半加器']],
    targets: [{ id: 'y', kind: 'led' }],
  },
};

export function nextGuideStep(step, event, actual) {
  if (step === 'predict' && GUIDE_STEPS.predict.choices.some(([choice]) => event === choice)) return 'toggle';
  if (step === 'toggle' && event === 'b' && actual === 1) return 'observe';
  if (step === 'observe' && event === 'practice') return 'source';
  if (step === 'source' && event === 'gate-OUT') return 'sink';
  if (step === 'sink' && event === 'y-IN' && actual === 1) return 'connected';
  if (step === 'connected' && event === 'compare') return 'compare';
  if (step === 'compare' && event === 'b' && actual === 0) return 'done';
  return step;
}

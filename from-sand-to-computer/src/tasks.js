import { emptyCircuit, part } from './model.js';
import { truthTable, UNKNOWN } from './simulator.js';

export const TASKS = {
  and: {
    title: '双输入 AND', inputs: ['A', 'B'], outputs: ['Y'],
    goal: '让 Y 只在 A、B 都是 1 时亮起。',
    expected: (a, b) => [a & b],
    hints: [
      '如果 A 已经是 1，B 从 0 变成 1 时，Y 应该怎样变化？',
      '比较 A、B 的四种组合。只有哪一行能让 Y 亮？',
      '从元件库拖出 AND 门。它有两个输入和一个输出，哪一端应该接 Y？',
    ],
  },
  half: {
    title: '搭建半加器', inputs: ['A', 'B'], outputs: ['SUM', 'CARRY'],
    goal: '把 A、B 相加，用 SUM 表示个位，用 CARRY 表示进位。',
    expected: (a, b) => [a ^ b, a & b],
    hints: [
      '在二进制里，1 + 1 = 10。此时 SUM 和 CARRY 各是多少？',
      '比较 01 与 10，再比较 00 与 11。SUM 在哪两种组合中为 1？',
      '试试 XOR 和 AND 的真值表。哪一个的输出与 SUM 一致？CARRY 呢？',
    ],
  },
};

export const CHAPTERS = [
  ['半导体', '硅与掺杂', '比较纯硅、P 型和 N 型材料中的主要载流子。', '分类材料并解释多数载流子。'],
  ['晶体管', 'MOSFET 作为受控开关', '切换栅极电平，观察理想 NMOS 与 PMOS 导通，再搭 CMOS 反相器。', '枚举输入，检查输出与电源短接。'],
  ['逻辑门', '布尔运算与真值表', '切换开关，测试 AND、OR、NOT、NAND、NOR 和 XOR，再独立搭双输入 AND。', '对 A、B 的四种组合检查 Y。', 'and'],
  ['组合逻辑', '二进制加法与选择', '搭半加器，通过后再搭全加器和多路选择器。', '对 A、B 的四种组合检查 SUM 和 CARRY。', 'half'],
  ['时序逻辑', '时钟、锁存器与触发器', '逐拍切换时钟与 D，观察上升沿前后的 Q。', '对时钟波形和状态序列做逐拍比对。'],
  ['存储系统', '寄存器、计数器与 RAM', '组合触发器和译码器，写入一个地址后从该地址读回。', '检查保持、复位、写使能与地址隔离。'],
  ['运算单元', 'ALU 与状态位', '用选择信号切换加法、按位与和异或。', '比对结果、进位及零标志。'],
  ['CPU', '8 位数据通路与控制', '连接程序计数器、指令寄存器、ALU 与存储，单步执行取指和执行。', '逐拍检查 PC、寄存器及存储写入。'],
  ['程序', '机器指令与执行轨迹', '编写并运行一段短程序，例如相加后存回内存。', '比对程序输出、内存结果及停机条件。'],
];

export function starter(task, demo = false) {
  const circuit = emptyCircuit(demo ? '双输入 AND 示例' : TASKS[task].title, task);
  circuit.nodes.push(
    part('switch', 'A', 52, 104, demo ? 1 : 0, 'a'),
    part('switch', 'B', 52, 256, 0, 'b'),
  );
  if (task === 'and') {
    circuit.nodes.push(part('and', 'AND', 294, 180, 0, 'gate'), part('led', 'Y', 526, 180, 0, 'y'));
    if (demo) {
      circuit.wires.push(
        { id: 'wire-a', from: { id: 'a', pin: 'OUT' }, to: { id: 'gate', pin: 'A' } },
        { id: 'wire-b', from: { id: 'b', pin: 'OUT' }, to: { id: 'gate', pin: 'B' } },
        { id: 'wire-y', from: { id: 'gate', pin: 'OUT' }, to: { id: 'y', pin: 'IN' } },
      );
    }
  } else {
    circuit.nodes.push(part('led', 'SUM', 526, 104, 0, 'sum'), part('led', 'CARRY', 526, 256, 0, 'carry'));
  }
  return circuit;
}

export function checkTask(graph, task) {
  const findPort = (ports, label) => {
    const matching = ports.filter(node => node.label.toUpperCase() === label);
    return matching.length === 1 ? matching[0] : null;
  };
  const inputs = task.inputs.map(label => findPort(graph.inputs, label));
  const outputs = task.outputs.map(label => findPort(graph.outputs, label));
  if (inputs.includes(null) || outputs.includes(null) ||
      graph.inputs.length !== inputs.length || graph.outputs.length !== outputs.length) {
    return { message: '检查端口名称和数量：开关 ' + task.inputs.join('、') + '，LED ' + task.outputs.join('、') + '。' };
  }
  if (graph.cycles.size) return { message: '电路含有组合回路。尝试移除形成回路的导线。' };
  const rows = truthTable(graph, inputs, outputs).map(row => {
    const expected = task.expected(...row.bits);
    return { ...row, expected, ok: expected.every((value, i) => row.values[i] === value) };
  });
  const failed = rows.find(row => !row.ok);
  if (!failed) return { rows, message: '通过 · 四组输入均正确。', passed: true };
  const wrong = failed.values.findIndex((actual, i) => actual !== failed.expected[i]);
  const label = task.outputs[wrong];
  const actual = failed.values[wrong];
  const input = 'A=' + failed.bits[0] + '、B=' + failed.bits[1] + ' 时，';
  return {
    rows, passed: false,
    message: actual === UNKNOWN
      ? input + label + ' 仍是 X。沿这个 LED 的输入往前找，哪里还没有确定电平？'
      : input + label + ' 显示 ' + actual + '，期望 ' + failed.expected[wrong] + '。你会先检查哪一段？',
  };
}

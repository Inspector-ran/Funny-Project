const CASE = (() => {
  const key = 'digital-archaeology.echo04.v1';
  const fresh = () => ({ version:1, booted:false, vault:false, fragment:false, cold:false, ending:null, read:[], sound:false });
  let available = true;
  let current = fresh();

  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    if (raw?.version === 1) {
      for (const field of ['booted','vault','fragment','sound']) current[field] = raw[field] === true;
      current.cold = raw.cold === true && current.vault && current.fragment;
      current.read = Array.isArray(raw.read) ? [...new Set(raw.read.filter(id => canRead(id,current)))] : [];
      if (ready(current) && Object.hasOwn(STORY.endings,raw.ending)) current.ending = raw.ending;
    }
  } catch { available = false; }

  function directoryFor(id) {
    return Object.values(STORY.directories).find(directory => directory.files.includes(id));
  }

  function canRead(id, state = current) {
    const directory = directoryFor(id);
    return Boolean(directory && (!directory.requires || state[directory.requires]));
  }

  function ready(state = current) {
    return state.cold && ['report','receipt','statement'].every(id => state.read.includes(id));
  }

  function dispatch(type, value) {
    let patch;
    let note;
    switch (type) {
      case 'boot': patch = { booted:true }; break;
      case 'sound': patch = { sound:!current.sound }; break;
      case 'read':
        if (!canRead(value) || current.read.includes(value)) return { ok:false };
        patch = { read:[...current.read,value] };
        break;
      case 'vault':
        if (current.vault) return { ok:true };
        if (value !== '040726') return { ok:false, error:'口令不匹配。请核对站号和原片时刻。' };
        patch = { vault:true };
        note = '保险柜已打开。调度索引可读。';
        break;
      case 'fragment':
        if (current.fragment) return { ok:true };
        if (value.join('') !== 'BAC') return { ok:false, error:'片序无法校验。请按真实事件顺序重排。' };
        patch = { fragment:true };
        note = '打孔片已修复。尾栏校验词可读。';
        break;
      case 'mount':
        if (!current.vault || !current.fragment) return { ok:false, error:'挂载被拒绝。请先读取私柜索引并重组打孔片。' };
        if (value.toLowerCase() !== 'lowtide') return { ok:false, error:'校验词不匹配。请读取修复结果的尾栏。' };
        if (current.cold) return { ok:true };
        patch = { cold:true };
        note = '冷存卷已挂载。文件柜新增 /cold/04。';
        break;
      case 'ending':
        if (!ready() || current.ending || !Object.hasOwn(STORY.endings,value)) return { ok:false };
        patch = { ending:value };
        break;
      case 'reset':
        patch = { ...fresh(), sound:current.sound };
        break;
      default: return { ok:false };
    }
    const wasReady = ready();
    current = { ...current, ...patch };
    try { localStorage.setItem(key,JSON.stringify(current)); available = true; } catch { available = false; }
    if (!wasReady && ready()) note = '证据已经齐全。归档台等待你的决定。';
    document.dispatchEvent(new CustomEvent('case:change',{ detail:{ type, note } }));
    return { ok:true };
  }

  return { get state() { return current; }, get available() { return available; }, canRead, ready, dispatch };
})();

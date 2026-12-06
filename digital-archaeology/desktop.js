const $ = id => document.getElementById(id);
const desktop = $('desktop');
const windows = new Map();
const apps = {
  explorer:['文件柜','folder','FILE MANAGER'],
  mail:['邮件','mail','LOCAL MAIL'],
  terminal:['终端','terminal','CONSOLE'],
  trash:['回收站','trash','RECYCLE BIN'],
  logs:['系统日志','logs','SYSTEM LOG'],
  photo:['影像','photo','IMAGE VIEWER'],
  tools:['对时器','tools','CLOCK CALIBRATOR'],
  recovery:['恢复面板','archive','RECOVERY'],
  vault:['保险柜','vault','PRIVATE VAULT'],
  archive:['归档台','archive','ARCHIVE DESK']
};
const shortcuts = ['explorer','mail','terminal','trash','logs','tools','vault'];
const explorerDirs = ['home','images','mail','logs','trash','tools','vault','cold'];
const dirIcon = { home:'folder',images:'photo',mail:'mail',logs:'logs',trash:'trash',tools:'tools',vault:'vault',cold:'folder' };
const fileIcon = { text:'text',mail:'mail',photo:'photo',audio:'tools',fragment:'fragment' };
const narrow = matchMedia('(max-width:800px)');
let z = 4;
let focused = '';
let directory = 'home';
let pieces = [];
let hint = false;
let timeline = false;
let bootTimers = [];
let noticeTimer;
let terminalLines = ['MISTPOINT OS 2.4 · 本地维护终端','输入 help 查看本机命令。中继离线。',''];
let soundContext;
let backgroundSound;
let confirmAction;
let resizeTimer;

function esc(value) {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
}
function icon(name) {
  return '<img class="icon" alt="" src="assets/'+name+'.png">';
}
function paragraphs(list = []) {
  return list.map(text => '<p>'+esc(text)+'</p>').join('');
}
function fileRow(id) {
  const entry = STORY.files[id];
  const read = CASE.state.read.includes(id);
  return '<button class="file-row" type="button" data-file="'+id+'"><span class="filename">'+icon(fileIcon[entry.type])+esc(entry.name)+'</span><span class="filedate">'+entry.date+'</span><span class="filestate '+(entry.flag?'flag':read?'':'unread')+'">'+(entry.flag || (read?'已阅':'未读'))+'</span></button>';
}
function listContents(ids) {
  return '<div class="file-columns"><span>名称</span><span>修改日期</span><span>状态</span></div>'+
    ids.map(fileRow).join('')+'<p class="file-foot">共 '+ids.length+' 份档案</p>';
}
function treeButton(id) {
  const item = STORY.directories[id];
  return '<button type="button" class="tree-button '+(id===directory?'active':'')+'" data-dir="'+id+'">'+icon(dirIcon[id])+item.name+
    (id==='vault' && !CASE.state.vault ? '<em>锁定</em>' : '')+'</button>';
}
function explorer() {
  const item = STORY.directories[directory];
  return '<div class="location-bar">'+icon('folder')+'<span class="path">'+item.path+'</span></div><div class="explorer-grid">'+
    '<nav class="tree" aria-label="目录"><span class="mini-label">档案目录</span>'+explorerDirs.filter(id=>id!=='cold' || CASE.state.cold).map(treeButton).join('')+'</nav>'+
    '<section class="file-list">'+listContents(item.files)+'</section></div>';
}
function localFolder(id) {
  const item = STORY.directories[id];
  return '<div class="location-bar">'+icon(dirIcon[id])+'<span class="path">'+item.path+'</span></div>'+listContents(item.files);
}
function mailList() {
  return '<div class="location-bar">'+icon('mail')+'<span class="path">/mail/inbox · 离线缓存</span></div><div class="mail-list">'+STORY.directories.mail.files.map(id => {
    const entry = STORY.files[id];
    return '<button type="button" class="mail-item" data-file="'+id+'">'+icon('mail')+'<span><b>'+entry.title+'</b><small>'+entry.by+' · '+entry.date+'</small></span><span class="mail-status">'+(CASE.state.read.includes(id)?'已阅':'未读')+'</span></button>';
  }).join('')+'</div>';
}
function documentView(id) {
  const entry = STORY.files[id];
  const title = '<h2>'+entry.title+'</h2><div class="meta">'+esc(entry.by)+' · '+entry.date+(entry.flag?' · <span class="flag-text">'+entry.flag+'</span>':'')+'</div>';
  let body = id==='warning' ? '<p class="warning-text">'+entry.body[0]+'</p>' : paragraphs(entry.body);
  if (entry.type==='photo') body = '<figure><img src="assets/west-dike.webp" alt="雾中的西堤四号塔，右侧是一面与塔架相连的无线电天线"><figcaption class="photo-meta"><span>站号 <strong>04</strong></span><span>时刻 <strong>07:26</strong></span><span>2149-11-06</span></figcaption></figure>'+body;
  if (entry.type==='audio') body = '<button class="surface-button" data-action="audio">播放对时录音</button><div aria-live="polite" id="audio-status"></div>'+body;
  if (entry.type==='fragment') body = fragmentView();
  return '<article class="content">'+title+body+'</article>';
}
function fragmentView() {
  if (CASE.state.fragment) return '<div class="restored"><p>21:17 · B · 中继失联<br>21:19 · A · 码头签到<br>21:20 · C · 自动打印</p><p>尾栏校验词：<strong>LOWTIDE</strong></p></div><div class="control-line"><button data-action="link-terminal">打开终端</button></div>';
  const labels = {A:'码头签到 … [残缺]',B:'中继失联 … [残缺]',C:'自动打印 … [残缺]'};
  return '<p>按站端发生顺序点选三张打孔片。可清空后重新排列。</p><div class="chips">'+Object.entries(labels).map(([id,label])=>'<button data-piece="'+id+'" '+(pieces.includes(id)?'disabled':'')+'><b>'+id+'</b>'+label+'</button>').join('')+'</div>'+
    '<div class="control-line"><div class="assembly" aria-label="当前片序">'+[0,1,2].map(index=>'<span class="slot">'+(pieces[index] || '·')+'</span>').join('')+'</div>'+
    '<button data-action="clear-pieces" '+(pieces.length?'':'disabled')+'>清空</button><button class="primary" data-action="repair" '+(pieces.length===3?'':'disabled')+'>重组</button></div><div class="feedback" role="status" id="fragment-feedback"></div>';
}
function vaultView() {
  if (CASE.state.vault) return localFolder('vault');
  return '<section class="content"><h2>个人保险柜</h2><p class="meta">所有者 LIN-CEN · 六位数字口令</p><form data-form="vault"><label for="pin">输入访问口令</label><div class="control-line"><input id="pin" name="pin" type="text" inputmode="numeric" autocomplete="off" maxlength="6" pattern="[0-9]{6}" required><button class="primary" type="submit">解锁</button></div></form><div class="feedback" id="vault-feedback" role="status"></div></section>';
}
function terminalView() {
  return '<div class="terminal"><pre tabindex="0" role="log" aria-live="polite">'+esc(terminalLines.join('\n'))+'</pre><form data-form="terminal"><label for="command">ECHO-04:~$</label><input id="command" name="command" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="80" aria-label="终端命令"><button type="submit">执行</button></form></div>';
}
function step(label, done, control, status) {
  return '<button type="button" class="progress-row" '+control+'><span class="step-light '+(done?'done':'')+'">'+(done?'✓':'')+'</span><span>'+label+'</span><span class="status '+(status?'ready':'')+'">'+(status || (done?'完成':'待处理'))+'</span></button>';
}
function recoveryView() {
  const state = CASE.state;
  const clue = !state.vault?'去文件柜找周蘅的交接便笺，再比对桌面壁纸原片的信息。':!state.fragment?'回收站有一张值班员抄卡和一份损坏的数据。把抄卡上的现场流程与碎片标题一一对照。':!state.cold?'保险柜里的调度索引解释了终端语法。修复后的打孔片能提供需要的校验词。':!CASE.ready()?'打开冷存卷中的两份原件，再与主卷中的最后一批移交记录对照。':'证据已齐。去归档台决定如何保存它们。';
  return '<section class="bootstrap"><p class="headline">最后一条人工日志</p><blockquote>“如果有人找到这台电脑，请不要相信最后一份记录。”</blockquote><p class="subtle">林岑 · 2149-11-08 21:17</p><div class="progress-list">'+
    step('打开保险柜',state.vault,'data-app="vault"')+
    step('重组打孔片',state.fragment,'data-file="fragment"')+
    step('挂载冷存卷',state.cold,state.cold?'data-dir="cold"':'data-app="terminal"')+
    step('归档决定',Boolean(state.ending),'data-app="archive"',!state.ending && CASE.ready()?'可归档':'')+
    '</div><button type="button" class="surface-button hint-button" data-action="hint" aria-expanded="'+hint+'">'+(hint?'收起线索提示':'查看线索提示')+'</button>'+(hint?'<p class="hint-text">'+clue+'</p>':'')+'</section>';
}
function archiveView() {
  const state = CASE.state;
  if (state.ending) {
    const ending = STORY.endings[state.ending];
    return '<article class="content"><div class="mini-label">归档完毕</div><h2>'+ending.title+'</h2>'+paragraphs(ending.body)+
      '<button class="primary" data-action="timeline" aria-expanded="'+timeline+'">'+(timeline?'收起完整时间线':'查看完整时间线')+'</button>'+
      (timeline?'<ol class="timeline">'+STORY.timeline.map(([time,event])=>'<li><time>'+time+'</time>'+event+'</li>').join('')+'</ol>':'')+'</article>';
  }
  const evidence = ['report','receipt','statement'].map(id=>'<li><button data-file="'+id+'" '+(!CASE.canRead(id)?'disabled':'')+'>'+icon(fileIcon[STORY.files[id].type])+' '+STORY.files[id].title+' · '+(state.read.includes(id)?'已阅':CASE.canRead(id)?'待读':'卷未挂载')+'</button></li>').join('');
  return '<section class="content"><h2>归档台</h2><p class="meta">查验三份材料以后，可以决定档案去向。</p><ul class="evidence">'+evidence+'</ul>'+
    (CASE.ready()?'<div class="choices">'+Object.entries(STORY.endings).map(([id,ending])=>'<button data-ending="'+id+'">'+(id==='publish'?'公开校正':'封存异议')+'<span>'+ending.description+'</span></button>').join('')+'</div>':'')+'</section>';
}
function bodyFor(id) {
  if (id.startsWith('file:')) return documentView(id.slice(5));
  switch (id) {
    case 'explorer': return explorer();
    case 'mail': return mailList();
    case 'terminal': return terminalView();
    case 'vault': return vaultView();
    case 'recovery': return recoveryView();
    case 'archive': return archiveView();
    case 'logs':
    case 'trash': return localFolder(id);
    default: return '';
  }
}
function infoFor(id) {
  if (id.startsWith('file:')) {
    const file = STORY.files[id.slice(5)];
    const client = {text:'TEXT VIEWER',mail:'LOCAL MAIL',photo:'IMAGE VIEWER',fragment:'FRAGMENT RESTORE',audio:'CLOCK CALIBRATOR'}[file.type];
    return [file.title,fileIcon[file.type],client];
  }
  return apps[id];
}
function rerender(id, preserve = false) {
  const win = windows.get(id);
  if (!win) return;
  const position = preserve ? win.body.scrollTop : 0;
  win.body.innerHTML = bodyFor(id);
  win.body.scrollTop = position;
  if (id==='terminal') {
    const history = win.body.querySelector('pre');
    history.scrollTop = history.scrollHeight;
  }
}
function initialGeometry(id) {
  const w = desktop.clientWidth;
  const h = desktop.clientHeight;
  const inset = Math.min(240,Math.max(116,w*.149));
  const width = Math.min(740,w-inset-322);
  const top = Math.max(158,Math.min(h-268,h*.335));
  if (narrow.matches) {
    const y = matchMedia('(max-height:580px)').matches?148:176;
    return [8,y,w-16,Math.max(120,h-y-9)];
  }
  if (id==='explorer') return [inset,top,width,Math.min(411,h-top-12)];
  if (id==='recovery') {
    const space = width+inset+16;
    return [space,top,Math.min(332,w-space-23),Math.min(370,h-top-12)];
  }
  const readingWidth = id==='terminal'?640:570;
  const x = Math.min(w-readingWidth-14,inset+80+(windows.size%4)*19);
  const y = Math.min(Math.max(44,top-75+(windows.size%4)*14),Math.max(20,h-330));
  return [x,y,Math.min(readingWidth,w-20),Math.min(490,h-y-12)];
}
function applyGeometry(win) {
  const [x,y,w,h] = win.geometry;
  Object.assign(win.el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
}
function createWindow(id) {
  const [title, symbol, subtitle] = infoFor(id);
  const el = document.createElement('section');
  el.className = 'window';
  el.dataset.window = id;
  el.setAttribute('aria-label',title);
  el.innerHTML = '<header class="titlebar"><div class="title-left">'+icon(symbol)+'<strong>'+title+'</strong><small>'+subtitle+'</small></div><div class="win-buttons"><button type="button" data-win="min" aria-label="最小化 '+title+'">−</button><button type="button" data-win="close" aria-label="关闭 '+title+'">×</button></div></header><div class="window-body"></div>';
  const win = {id,el,body:el.lastElementChild,geometry:initialGeometry(id),moved:false};
  windows.set(id,win);
  desktop.querySelector('.window-layer').append(el);
  applyGeometry(win);
  rerender(id);
  attachDrag(win);
  return win;
}
function attachDrag(win) {
  const bar = win.el.querySelector('.titlebar');
  let drag;
  bar.addEventListener('pointerdown',event=>{
    if (narrow.matches || event.button!==0 || event.target.closest('button')) return;
    const [x,y] = win.geometry;
    drag = {x,y,px:event.clientX,py:event.clientY,pointer:event.pointerId};
    bar.setPointerCapture(event.pointerId);
  });
  bar.addEventListener('pointermove',event=>{
    if (!drag || drag.pointer!==event.pointerId) return;
    const [,,w,h] = win.geometry;
    win.geometry[0] = Math.max(0,Math.min(desktop.clientWidth-w,drag.x+event.clientX-drag.px));
    win.geometry[1] = Math.max(0,Math.min(desktop.clientHeight-h,drag.y+event.clientY-drag.py));
    win.moved = true;
    applyGeometry(win);
  });
  for (const event of ['pointerup','pointercancel','lostpointercapture']) bar.addEventListener(event,()=>{drag=undefined;});
}
function focusWindow(id) {
  const win = windows.get(id);
  if (!win || win.el.hidden) return;
  if (focused!==id) win.el.style.zIndex = ++z;
  focused = id;
  for (const entry of windows.values()) {
    const active = entry.id===id;
    entry.el.dataset.active = String(active);
    entry.el.inert = narrow.matches && !active;
  }
  drawTasks();
}
function openWindow(id) {
  const win = windows.get(id) || createWindow(id);
  win.el.hidden = false;
  focusWindow(id);
}
function hideWindow(id,remove) {
  const win = windows.get(id);
  if (remove) { win.el.remove(); windows.delete(id); } else win.el.hidden = true;
  if (focused===id) {
    focused = '';
    const last = [...windows.values()].filter(entry=>!entry.el.hidden).sort((a,b)=>Number(b.el.style.zIndex)-Number(a.el.style.zIndex))[0];
    if (last) focusWindow(last.id);
  }
  drawTasks();
}
function drawTasks() {
  $('tasks').innerHTML = [...windows.keys()].map(id=>{
    const [title,symbol] = infoFor(id);
    return '<button type="button" class="task" data-task="'+id+'" aria-pressed="'+(focused===id)+'" title="'+title+'">'+icon(symbol)+'<span>'+title+'</span></button>';
  }).join('');
  document.querySelectorAll('.shortcut').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.app===focused || button.dataset.app==='tools' && focused==='file:audio')));
}
function openFile(id) {
  if (!CASE.canRead(id)) return;
  openWindow('file:'+id);
  CASE.dispatch('read',id);
}
function openApp(id) {
  if (id==='tools') openFile('audio');
  else if (id==='photo') openFile('photo');
  else if (Object.hasOwn(apps,id)) openWindow(id);
}
function openDir(id) {
  if (!Object.hasOwn(STORY.directories,id)) return;
  if (id==='vault' && !CASE.state.vault) { openApp('vault'); return; }
  if (id==='cold' && !CASE.state.cold) return;
  if (id==='mail') { openApp('mail'); return; }
  directory = id;
  openWindow('explorer');
  rerender('explorer');
}
function flash(message) {
  clearTimeout(noticeTimer);
  $('notice').textContent = message;
  noticeTimer = setTimeout(()=>{$('notice').textContent='';},4500);
}
function updateSoundButton() {
  const button = document.querySelector('[data-action=sound]');
  button.textContent = '声音 '+(CASE.state.sound?'开':'关');
  button.setAttribute('aria-pressed',String(CASE.state.sound));
}
function context() {
  if (!window.AudioContext) return null;
  soundContext ||= new AudioContext();
  if (soundContext.state==='suspended') soundContext.resume().catch(()=>{});
  return soundContext;
}
function beep(frequency, delay=0, duration=.21, volume=.045) {
  const ctx = context();
  if (!ctx) return;
  const when = ctx.currentTime+delay;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(.001,when);
  gain.gain.exponentialRampToValueAtTime(volume,when+.025);
  gain.gain.exponentialRampToValueAtTime(.001,when+duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(when);
  oscillator.stop(when+duration+.02);
}
function syncAmbient() {
  if (!CASE.state.sound) {
    if (backgroundSound) { backgroundSound.stop(); backgroundSound = null; }
    return;
  }
  if (backgroundSound || !navigator.userActivation.hasBeenActive) return;
  const ctx = context();
  if (!ctx) return;
  const gain = ctx.createGain();
  gain.gain.value = .012;
  backgroundSound = ctx.createOscillator();
  backgroundSound.type = 'triangle';
  backgroundSound.frequency.value = 55;
  backgroundSound.connect(gain).connect(ctx.destination);
  backgroundSound.start();
}
function boot() {
  const bootPanel = $('boot');
  bootPanel.hidden = false;
  $('shell').inert = true;
  $('boot-lines').textContent = '';
  const lines = ['[ OK ] 站端恢复镜像 · 2187-04-12','[ OK ] LIN-CEN 私人工作站','[ -- ] 中继离线 · 保留冻结时刻','[ OK ] 档案索引读取完成'];
  for (const [index,line] of lines.entries()) bootTimers.push(setTimeout(()=>{$('boot-lines').textContent+=line+'\n';},120*index));
  bootTimers.push(setTimeout(endBoot,1250));
}
function endBoot() {
  if ($('boot').hidden) return;
  bootTimers.forEach(clearTimeout);
  bootTimers = [];
  $('boot').hidden = true;
  $('shell').inert = false;
  CASE.dispatch('boot');
  openApp('recovery');
  if (!narrow.matches) openApp('explorer');
}
function toggleMenu(open) {
  $('menu').hidden = !open;
  $('start').setAttribute('aria-expanded',String(open));
}
function confirmChoice(title,copy,action) {
  const dialog = $('dialog');
  confirmAction = action;
  $('dialog-title').textContent = title;
  $('dialog-text').textContent = copy;
  dialog.returnValue = 'cancel';
  dialog.showModal();
  dialog.querySelector('[value=cancel]').focus();
}
$('dialog').addEventListener('close',()=>{
  const action = confirmAction;
  confirmAction = undefined;
  if ($('dialog').returnValue==='confirm') action?.();
});
function reset() {
  CASE.dispatch('reset');
  for (const win of windows.values()) win.el.remove();
  windows.clear();
  focused = '';
  directory = 'home';
  pieces = [];
  hint = false;
  timeline = false;
  terminalLines = ['MISTPOINT OS 2.4 · 本地维护终端','输入 help 查看本机命令。中继离线。',''];
  clearTimeout(noticeTimer);
  $('notice').textContent = '';
  drawTasks();
  boot();
}
function runCommand(input) {
  const [verb,...args] = input.trim().toLowerCase().split(/\s+/);
  if (!verb) return;
  terminalLines.push('ECHO-04:~$ '+input.trim());
  if (verb==='clear' && !args.length) terminalLines = [];
  else if (verb==='help' && !args.length) terminalLines.push('help · 命令说明\nls · 查看已挂载的卷\nstatus · 恢复状态\nclear · 清屏'+(CASE.state.vault?'\nmount <校验词> · 挂载冷存卷':''));
  else if (verb==='ls' && !args.length) terminalLines.push('/home/lin-cen   /mail/inbox   /system/logs   /trash'+(CASE.state.vault?'   /vault':'')+(CASE.state.cold?'   /cold/04':''));
  else if (verb==='status' && !args.length) terminalLines.push('中继离线 · 主卷只读\n保险柜：'+(CASE.state.vault?'已解锁':'锁定')+' · 打孔片：'+(CASE.state.fragment?'已修复':'待重组'));
  else if (verb==='mount' && args.length===1) {
    const result = CASE.dispatch('mount',args[0]);
    terminalLines.push(result.ok?'挂载成功。可在文件柜打开 /cold/04。':result.error);
  } else terminalLines.push('本机无法识别该命令。输入 help 查看支持的命令。');
  terminalLines = terminalLines.slice(-140);
  rerender('terminal');
  $('command')?.focus();
}
document.addEventListener('case:change',event=>{
  const {type,note} = event.detail;
  if (note) {
    flash(note);
    if (CASE.state.sound) beep(550,0,.18);
  }
  $('save-indicator').textContent = CASE.available?'本地存档':'无法写入存档';
  if (type==='sound') {updateSoundButton();syncAmbient();return;}
  if (type==='boot' || type==='reset') return;
  for (const id of ['explorer','logs','mail','trash','recovery','archive']) rerender(id,true);
});
document.addEventListener('pointerdown',event=>{
  const win = event.target.closest('[data-window]');
  if (win) focusWindow(win.dataset.window);
  syncAmbient();
});
document.addEventListener('focusin',event=>{
  const win = event.target.closest('[data-window]');
  if (win) focusWindow(win.dataset.window);
});
document.addEventListener('click',event=>{
  const button = event.target.closest('button');
  if (!$('menu').hidden && (!button || (button.id!=='start' && !$('menu').contains(button)))) toggleMenu(false);
  if (!button) return;
  const {action,app,file,dir,task,win,piece,ending} = button.dataset;
  if (app) {openApp(app);toggleMenu(false);return;}
  if (file) {openFile(file);return;}
  if (dir) {openDir(dir);return;}
  if (task) {
    if (task===focused) hideWindow(task,false);
    else openWindow(task);
    return;
  }
  if (win) {hideWindow(button.closest('[data-window]').dataset.window,win==='close');return;}
  if (piece && !pieces.includes(piece)) {
    pieces.push(piece);
    rerender('file:fragment');
    const body = windows.get('file:fragment').body;
    body.querySelector(pieces.length===3?'[data-action=repair]':'[data-piece]:not(:disabled)')?.focus();
    return;
  }
  if (ending) {
    confirmChoice(ending==='publish'?'公开校正':'封存异议',STORY.endings[ending].description,()=>{
      if (CASE.dispatch('ending',ending).ok && CASE.state.sound) {
        beep(165,0,.45);beep(247,.16,.48);beep(330,.34,.75);
      }
    });
    return;
  }
  switch (action) {
    case 'sound': CASE.dispatch('sound'); break;
    case 'audio': {
      const available = Boolean(context());
      if (available) [0,.36,.72].forEach(delay=>beep(196,delay,.23,.085));
      $('audio-status').textContent = available?'播放对时信号 · 三声低音':'可阅读下面的录音文字记录。';
      break;
    }
    case 'start': toggleMenu($('menu').hidden); break;
    case 'reboot':
      toggleMenu(false);
      confirmChoice('重新开始','清除这台虚构终端上的调查进度，并重新启动。',reset);
      break;
    case 'skip-boot': endBoot(); break;
    case 'hint':
      hint = !hint;
      rerender('recovery',true);
      windows.get('recovery').body.querySelector('[data-action=hint]').focus();
      break;
    case 'timeline':
      timeline = !timeline;
      rerender('archive',true);
      windows.get('archive').body.querySelector('[data-action=timeline]').focus();
      break;
    case 'clear-pieces': pieces=[];rerender('file:fragment');break;
    case 'repair': {
      const result = CASE.dispatch('fragment',pieces);
      if (result.ok) rerender('file:fragment');
      else $('fragment-feedback').textContent = result.error;
      break;
    }
    case 'link-terminal': openApp('terminal');break;
  }
});
document.addEventListener('submit',event=>{
  const form = event.target;
  if (!form.dataset.form) return;
  event.preventDefault();
  if (form.dataset.form==='terminal') runCommand($('command').value);
  if (form.dataset.form==='vault') {
    const result = CASE.dispatch('vault',$('pin').value.trim());
    if (result.ok) rerender('vault');
    else {$('vault-feedback').textContent=result.error;$('pin').select();}
  }
});
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && !$('menu').hidden) {toggleMenu(false);$('start').focus();}
});
addEventListener('resize',()=>{
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(()=>{
    for (const win of windows.values()) {
      const next = initialGeometry(win.id);
      if (win.moved && !narrow.matches) {
        next[0] = Math.max(0,Math.min(desktop.clientWidth-next[2],win.geometry[0]));
        next[1] = Math.max(0,Math.min(desktop.clientHeight-next[3],win.geometry[1]));
      }
      win.geometry = next;
      applyGeometry(win);
      win.el.inert = narrow.matches && win.id!==focused;
    }
  },70);
});
$('shortcuts').innerHTML = shortcuts.map(id=>'<button type="button" class="shortcut" data-app="'+id+'" aria-pressed="false">'+icon(apps[id][1])+'<span>'+apps[id][0]+'</span></button>').join('');
$('menu').innerHTML = '<button data-app="recovery">恢复面板</button><button data-app="archive">归档台</button><button data-file="photo">查看壁纸原片</button><button data-action="reboot">重新开始</button>';
updateSoundButton();
if (!CASE.available) $('save-indicator').textContent = '无法读取存档';
if (CASE.state.booted) {
  openApp('recovery');
  if (CASE.state.ending) openApp('archive');
  else if (!narrow.matches) openApp('explorer');
} else boot();

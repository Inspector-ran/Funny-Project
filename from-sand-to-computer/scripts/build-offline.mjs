import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const fromRoot = path => readFile(resolve(root, path), 'utf8');
const modules = ['model', 'simulator', 'tasks', 'storage', 'guide', 'graphics', 'app'];
const assignments = [];
for (const name of modules) {
  const source = await fromRoot('src/' + name + '.js');
  const exports = [];
  const standalone = source
    .replace(/^import \{ ([\w, ]+) \} from '([^']+)';$/gm, 'const { $1 } = modules["$2"];')
    .replace(/^export (const|function) (\w+)/gm, (_, kind, identifier) => {
      exports.push(identifier);
      return kind + ' ' + identifier;
    });
  if (/^(import|export)\s/m.test(standalone)) throw new Error('Unsupported ES module syntax in ' + name);
  assignments.push('modules["./' + name + '.js"] = (() => {\n' + standalone +
    '\nreturn { ' + exports.join(', ') + ' };\n})();');
}

const [page, css] = await Promise.all([fromRoot('index.html'), fromRoot('src/style.css')]);
const javascript = '(() => {\n"use strict";\nconst modules = Object.create(null);\n' + assignments.join('\n') + '\n})();';
new Script(javascript, { filename: 'offline-app.js' });
const offline = page
  .replace('<link rel="stylesheet" href="./src/style.css">', () => '<style>\n' + css + '\n</style>')
  .replace('<script type="module" src="./src/app.js"></script>', () =>
    '<script>\n' + javascript.replace(/<\/script/gi, '<\\/script') + '\n</script>');
const target = resolve(root, process.argv[2] ?? 'dist/from-sand-to-computer.html');
await mkdir(dirname(target), { recursive: true });
await writeFile(target, offline);
console.log(target);

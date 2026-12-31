// Run npm test on Node 18 or newer. The task doubles exercise the Gulp 4 and
// gulp-sass 4 pipeline without starting the dev server or loading native Sass.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const project = file => path.join(__dirname, '..', file);

function pipeline(name) {
  const tasks = {};
  const stages = [];
  const stream = { pipe(stage) { stages.push(stage); return this; } };
  const gulp = {
    task(key, fn) { tasks[key] = fn; },
    parallel(...names) { return names; },
    src(pattern) { stages.push(pattern); return stream; },
    dest(folder) { return folder; }
  };
  const plugins = {
    gulp,
    'gulp-sass': options => ({ output: options.outputStyle }),
    'gulp-rename': options => options.suffix,
    'gulp-concat': filename => filename,
    'gulp-uglify': () => 'minify',
    'browser-sync': { reload: options => options.stream && 'reload' }
  };
  vm.runInNewContext(fs.readFileSync(project('gulpfile.js'), 'utf8'), {
    require(id) { assert.ok(Object.hasOwn(plugins, id)); return plugins[id]; }
  });
  assert.ok(tasks.default.includes(name));
  assert.equal(tasks[name](), stream);
  return stages;
}

test('copies source pages to the served directory before reloading', () => {
  assert.deepEqual(pipeline('html'), ['src/*.html', 'public', 'reload']);
});

test('the page references the compressed stylesheet and bundled script', () => {
  const pkg = JSON.parse(fs.readFileSync(project('package.json'), 'utf8'));
  assert.match(pkg.devDependencies['gulp-sass'], /^\^4\./);
  const page = fs.readFileSync(project('src/index.html'), 'utf8');
  assert.deepEqual(pipeline('scss'), [
    'src/scss/**/*.scss', { output: 'compressed' }, '.min', 'public/css', 'reload'
  ]);
  assert.ok(fs.existsSync(project('src/scss/index.scss')));
  assert.match(page, /href=["']css\/index\.min\.css["']/);
  assert.deepEqual(pipeline('js'), [
    'src/js/**/*.js', 'index.min.js', 'minify', 'public/js', 'reload'
  ]);
  assert.match(page, /src=["']js\/index\.min\.js["']/);
});

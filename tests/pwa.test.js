const fs = require('fs');
const path = require('path');
const { check, done } = require('./t.js');

const root = path.join(__dirname, '..');

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
check('manifest name', manifest.name === 'Ромчик-Гонщик');
check('manifest short_name', manifest.short_name === 'Ромчик');
check('manifest start_url', manifest.start_url === '.');
check('manifest display', manifest.display === 'standalone');
check('manifest background_color', manifest.background_color === '#4FC3F7');
check('manifest theme_color', manifest.theme_color === '#4FC3F7');
check('manifest icons is array of 3', Array.isArray(manifest.icons) && manifest.icons.length === 3);
manifest.icons.forEach(function (icon) {
  check('icon file exists: ' + icon.src, fs.existsSync(path.join(root, icon.src)));
});

const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
check('sw cache name rg-vN', /const CACHE = 'rg-v\d+';/.test(sw));
const m = sw.match(/const FILES = \[([\s\S]*?)\];/);
check('sw FILES array present', !!m);
const files = m ? m[1].match(/'([^']+)'/g).map(function (s) { return s.slice(1, -1); }) : [];
check('sw FILES has 21 entries', files.length === 21);
files.forEach(function (f) {
  const rel = f === './' ? 'index.html' : f;
  check('cached file exists: ' + f, fs.existsSync(path.join(root, rel)));
});

// Кожен скрипт і стиль сторінки є в офлайн-кеші.
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const used = Array.from(page.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)).map(function (x) { return './' + x[1]; });
check('усі скрипти й стилі сторінки в кеші', used.length > 10 && used.every(function (f) { return files.indexOf(f) >= 0; }));

check('чистить лише свої кеші', /k\.indexOf\('rg-'\) === 0 && k !== CACHE/.test(sw));
done();

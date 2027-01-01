import { readFile, stat, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
const config = JSON.parse(await readFile(new URL('locales.json', root)));
const release = JSON.parse(await readFile(new URL('release.json', root)));
const seo = JSON.parse(await readFile(new URL('seo.json', root)));
const store = JSON.parse(await readFile(new URL('store-metadata.json', root)));
const catalog = JSON.parse(await readFile(new URL('catalog.json', root)));
const esc = value => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const canonicalURLs = [];
assert.equal(config.default, 'en-US');
assert.equal(config.locales.length, 11);
assert.equal(new URL(release.origin).protocol, 'https:');
assert.deepEqual(Object.keys(seo).sort(), config.locales.map(l=>l.id).sort());
assert.deepEqual(Object.keys(store.locales).sort(), config.locales.map(l=>l.id).sort());
assert.equal(release.iOS.status, 'available');
assert.equal(release.iOS.price, 'free', 'Review localized pricing copy before changing price');
assert.equal(release.iOS.appStoreURL, 'https://apps.apple.com/app/id6827527960');
assert.notEqual(release.iOS.version, release.iOS.pendingVersion, 'Published and pending versions must stay distinct');

for (const { id } of config.locales) {
  const descriptions = new Set();
  for (const page of ['', 'help/', 'privacy/']) {
    const html = await readFile(new URL(`dist/${id}/${page}index.html`, root), 'utf8');
    const canonical = `${release.origin}/${id}/${page}`;
    canonicalURLs.push(canonical);
    assert(html.includes(`<html lang="${id}" dir="${id === 'ar' ? 'rtl' : 'ltr'}">`));
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
    assert(!html.includes('undefined'));
    assert(!/<script[^>]+src="https?:/.test(html));
    assert(html.includes(`<link rel="canonical" href="${canonical}">`));
    const alternates = [...html.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)];
    assert.equal(alternates.length, config.locales.length + 1);
    for (const alternate of config.locales) {
      assert(alternates.some(([, lang, url]) => lang === alternate.id && url === `${release.origin}/${alternate.id}/${page}`));
    }
    assert(alternates.some(([, lang, url]) => lang === 'x-default' && url === `${release.origin}/en-US/${page}`));
    const description = html.match(/name="description" content="([^"]+)"/)[1];
    assert(description.length > 35);
    descriptions.add(description);
    assert(html.includes(`<meta property="og:url" content="${canonical}">`));
    assert(html.includes('name="twitter:card"'));
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.equal(schema['@context'], 'https://schema.org');
    assert(schema['@graph'].some(item => item['@type'] === 'WebPage' && item.url === canonical && item.inLanguage === id));
    if (!page) {
      assert.equal((html.match(/<details><summary>/g) || []).length, 8, 'Eight expandable FAQ answers');
      const software = schema['@graph'].find(item => item['@type'] === 'SoftwareApplication');
      assert.equal(software.downloadUrl, new URL(release.macOS.dmg, release.origin).href);
      assert(html.includes(`href="${release.macOS.dmg}"`));
      assert(!software.aggregateRating, 'No invented ratings');
      assert.equal(software.softwareVersion, release.version);
      const ios = schema['@graph'].find(item => item['@id'] === release.origin + '/#ios-safari');
      assert.equal(ios.softwareVersion, release.iOS.version, 'Only publish the live App Store version in app schema');
      assert.equal(ios.downloadUrl, release.iOS.appStoreURL);
      assert.equal(ios.offers.price, 0);
      assert.equal(ios.description, store.locales[id].summary);
      assert.deepEqual(ios.featureList, store.locales[id].features);
      assert.equal(ios.featureList.length, 6);
      if (release.android?.apk) {
        const android = schema['@graph'].find(item => item['@id'] === release.origin + '/#android-app');
        assert(android, 'Missing Android SoftwareApplication schema');
        assert.equal(android.softwareVersion, release.android.version);
        assert.equal(android.downloadUrl, new URL(release.android.apk, release.origin).href);
        assert(html.includes(`href="${release.android.apk}"`));
      }
      if (release.windows?.exe) {
        const win = schema['@graph'].find(item => item['@id'] === release.origin + '/#windows-app');
        assert(win, 'Missing Windows SoftwareApplication schema');
        assert.equal(win.softwareVersion, release.windows.version);
        assert.equal(win.downloadUrl, new URL(release.windows.exe, release.origin).href);
        assert(html.includes(`href="${release.windows.exe}"`));
      }
      for (const feature of ios.featureList) assert(html.includes(`<li>${esc(feature)}</li>`), 'Schema features must be visible');
      assert(html.includes(`<h1>${esc(seo[id].heading)}</h1>`));
      assert(html.includes(`<title>${esc(seo[id].title)}</title>`));
      assert.equal(description, esc(seo[id].description));
      assert(html.includes(`href="${release.iOS.appStoreURL}"`));
      assert(!html.includes(esc(catalog[id]['iOS App Store release in preparation. Chrome supports manual installation.'])));
      assert(!html.includes(esc(catalog[id]['Safari for Mac App Store release in preparation.'])));
      const visible = [...html.matchAll(/<details><summary>(.*?)<\/summary><div class="answer">(.*?)<\/div><\/details>/gs)];
      const faq = schema['@graph'].find(item => item['@type'] === 'FAQPage');
      assert.equal(faq.mainEntity.length, visible.length);
      faq.mainEntity.forEach((question, index) => {
        assert.equal(esc(question.name), visible[index][1]);
        assert.equal(question.acceptedAnswer.text.split('\n').map(text=>`<p>${esc(text)}</p>`).join(''), visible[index][2]);
      });
      assert(!schema['@graph'].some(item=>item['@type']==='SoftwareApplication' && item.operatingSystem?.includes('macOS') && item.downloadUrl===release.iOS.appStoreURL));
    }
    for (const href of [...html.matchAll(/(?:href|src|srcset)="(\/[^"#]*)/g)].map(m => m[1])) {
      let target = new URL('dist' + href, root);
      if (href.endsWith('/')) target = new URL('index.html', target);
      assert((await stat(target)).isFile(), href);
    }
    assert.equal((html.match(/(?:href|src)="\/assets\/[^"/]+\.[a-f0-9]{12}\.(?:css|js)"/g) || []).length, page ? 3 : 6);
    assert.equal(html.includes('id="translations"'), !page);
    assert(html.includes('class="skip-link"'));
    if (page === 'help/') for (const key of ['chrome', 'edge']) assert(html.includes(release[key].storeURL));
  }
  assert.equal(descriptions.size, 3, `Distinct home, help and privacy descriptions: ${id}`);
}

const sitemap = await readFile(new URL('dist/sitemap.xml', root), 'utf8');
assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]), canonicalURLs);
assert((await readFile(new URL('dist/robots.txt', root), 'utf8')).includes(`Sitemap: ${release.origin}/sitemap.xml`));
const legacyDownloads = Object.entries(release.legacyDownloads ?? {});
for (const [from, to] of legacyDownloads) {
  assert.match(from, /^\/downloads\/ScrollCadence-[\d.]+(?:-[a-z]+)?\.(?:dmg|apk|exe)$/);
  assert(
    to.startsWith('https://github.com/qq345386817/scroll-cadence/releases/download/') ||
    to.startsWith('https://dl.scroll-cadence.luopeike.com/')
  );
}
assert.equal(await readFile(new URL('dist/_redirects', root), 'utf8'), '/ /en-US/ 301\n' + legacyDownloads.map(([from,to])=>`${from} ${to} 301\n`).join(''));
const index = await readFile(new URL('dist/llms.txt', root), 'utf8');
assert(index.includes(`The published iOS version is ${release.iOS.version}`));
assert(index.includes(release.iOS.appStoreURL));
for (const feature of store.locales['en-US'].features) assert(index.includes(feature));
assert(!index.includes('release is in preparation'));
for (const url of canonicalURLs) assert(index.includes(`](${url})`));
for (const file of await readdir(new URL('public/', root))) {
  assert.equal(await readFile(new URL(`dist/${file}`, root), 'utf8'), await readFile(new URL(`public/${file}`, root), 'utf8'));
}
const expectedDownloads = [
  ...(release.macOS?.dmg?.startsWith('/downloads/') ? [release.macOS.dmg.split('/').pop()] : []),
  ...(release.android?.apk?.startsWith('/downloads/') ? [release.android.apk.split('/').pop()] : []),
  ...(release.windows?.exe?.startsWith('/downloads/') ? [release.windows.exe.split('/').pop()] : []),
].sort();
let actualDownloads = [];
try { actualDownloads = (await readdir(new URL('dist/downloads/', root))).sort(); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
assert.deepEqual(actualDownloads, expectedDownloads, 'Publish only the configured local downloads');
if (release.macOS?.dmg) {
  if (release.macOS.dmg.startsWith('https://')) {
    assert(release.macOS.dmg.startsWith('https://dl.scroll-cadence.luopeike.com/'), 'macOS DMG must be hosted on R2 custom domain');
    assert.match(release.macOS.sha256, /^[a-f0-9]{64}$/);
    assert(release.macOS.bytes > 0);
  } else {
    const dmg = await readFile(new URL('dist' + release.macOS.dmg, root));
    assert.equal(dmg.byteLength, release.macOS.bytes, 'Displayed DMG size matches the download');
    assert.equal(createHash('sha256').update(dmg).digest('hex'), release.macOS.sha256, 'Download matches the published checksum');
  }
}
if (release.android?.apk) {
  if (release.android.apk.startsWith('https://')) {
    assert(release.android.apk.startsWith('https://dl.scroll-cadence.luopeike.com/'), 'Android APK must be hosted on R2 custom domain');
    assert.match(release.android.sha256, /^[a-f0-9]{64}$/);
    assert(release.android.bytes > 0);
  } else {
    const apk = await readFile(new URL('dist' + release.android.apk, root));
    assert.equal(apk.byteLength, release.android.bytes, 'Displayed APK size matches the download');
    assert.equal(createHash('sha256').update(apk).digest('hex'), release.android.sha256, 'APK download matches the published checksum');
  }
}
if (release.windows?.exe) {
  if (release.windows.exe.startsWith('https://')) {
    assert(release.windows.exe.startsWith('https://dl.scroll-cadence.luopeike.com/'), 'Windows EXE must be hosted on R2 custom domain');
    assert.match(release.windows.sha256, /^[a-f0-9]{64}$/);
    assert(release.windows.bytes > 0);
  } else {
    const exe = await readFile(new URL('dist' + release.windows.exe, root));
    assert.equal(exe.byteLength, release.windows.bytes, 'Displayed EXE size matches the download');
    assert.equal(createHash('sha256').update(exe).digest('hex'), release.windows.sha256, 'EXE download matches the published checksum');
  }
}
console.log('Verified 33 localized pages, absolute reciprocal hreflang, canonical URLs, unique descriptions, structured data, FAQ, hashed assets, sitemap, robots, verification files, optional llms index, DMG checksum, and Cloudflare R2 Android/Windows release metadata.');

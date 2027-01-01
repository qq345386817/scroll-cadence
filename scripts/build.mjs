import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root = fileURLToPath(new URL('../', import.meta.url));
const config = JSON.parse(await readFile(root+'locales.json'));
const catalog = JSON.parse(await readFile(root+'catalog.json'));
const release = JSON.parse(await readFile(root+'release.json'));
const reading = JSON.parse(await readFile(root+'reading.json'));
const seo = JSON.parse(await readFile(root+'seo.json'));
const storeMetadata = JSON.parse(await readFile(root+'store-metadata.json'));
const format = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => {
 if (values[key] === undefined) throw Error(`Missing copy parameter: ${key}`);
 return String(values[key]);
});
const browserStores = { chrome: 'Chrome Web Store', edge: 'Microsoft Edge Add-ons', SafariMac: 'Mac App Store' };
const storeAvailability = (id, key) => release[key].status === 'available' &&
 format(catalog[id]['{0} is available · version {1}'], {0: browserStores[key],1:release[key].version});
const availability = id => [
 release.macOS?.dmg && catalog[id]['Signed and notarized DMG · macOS 14+ · Apple silicon & Intel'],
 release.iOS.status === 'available' && format(seo[id].iosAvailable, {version:release.iOS.version}),
 release.iOS.pendingVersion && format(seo[id].iosReview, {version:release.iOS.pendingVersion}),
 release.SafariMac.pendingVersion && format(seo[id].macReview, {version:release.SafariMac.pendingVersion}),
 release.android?.apk && catalog[id]['Signed Android APK · Android 8.0+ · Reader & global floating scroll'],
 release.windows?.exe && catalog[id]['Windows 10/11 (x64) · NSIS installer · General & background window scroll'],
 ...Object.keys(browserStores).map(key => storeAvailability(id,key)),
].filter(Boolean);
const out = root+'dist/';
await rm(out, {recursive:true,force:true}); await mkdir(out,{recursive:true});
await cp(root+'assets',out+'assets',{recursive:true});
await cp(root+'public',out,{recursive:true});
const deployCommit = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA;
if (deployCommit && /^[a-f0-9]{40}$/.test(deployCommit)) {
 await writeFile(out+'deployment.json', JSON.stringify({commit: deployCommit})+'\n');
}
const assets = {};
for (const file of ['design-tokens.css','site.css','engine.js','site.js','demo.js','platform.js']) {
 const bytes = await readFile(root+'assets/'+file);
 const dot = file.lastIndexOf('.');
 assets[file] = `/assets/${file.slice(0,dot)}.${createHash('sha256').update(bytes).digest('hex').slice(0,12)}${file.slice(dot)}`;
 await writeFile(out+assets[file].slice(1),bytes);
}
const routeFor = (id,page) => `/${id}/${page==='home'?'':page+'/'}`;
const absolute = path => new URL(path,release.origin).href;
const json = value => JSON.stringify(value).replace(/</g,'\\u003c');
const faq = [
 ['Which platforms does ScrollCadence support?', []],
 ['Is ScrollCadence free, or does it require a subscription?', ['ScrollCadence is completely free across iPhone, iPad, Mac, Chrome and Edge, with no subscriptions, in-app purchases, ads or accounts.']],
 ['Can I use ScrollCadence for teleprompter scripts, sheet music or guitar tabs?', ['Yes. Show a horizontal reading guide line with a 3- or 5-second startup countdown for scripts, advance scores by half a screen using BPM and beats per page, loop A–B sections for practice, or sync two columns by scroll progress.']],
 ['How do continuous scrolling and timed pages differ?', ['Adjust speed for continuous reading, or set a page interval. Choose up, down, left or right.']],
 ['Can macOS scroll several background windows?', ['Control supported windows independently, even in the background.','Open a document or list in the target app, then refresh. Only writable scrollbars appear; scanning does not activate windows.','Background support depends on the target app’s Accessibility interface. Minimizing, hiding, revoking access or manual wheel input pauses scrolling.']],
 ['Can the iOS app scroll other apps?', ['Safari on iPhone & iPad','Browser system pages, some PDFs, canvases and cross-origin frames may be unsupported. This app does not scroll other apps.']],
 ['How do I install the macOS app?', ['Open the downloaded DMG, drag ScrollCadence to Applications, then launch it and grant Accessibility access when prompted.']],
 ['Does ScrollCadence upload my reading activity?', ['Only scroll settings are saved locally. No account, analytics or content uploads. Manual scrolling or switching tabs pauses; resume when you return.']]
];
if (release.macOS?.dmg?.startsWith('/downloads/')) {
 const dmg = release.macOS.dmg;
 if (!/^\/downloads\/[A-Za-z0-9._-]+\.dmg$/.test(dmg)) throw Error('Invalid release DMG path');
 await mkdir(out+'downloads', {recursive:true});
 await cp(root+dmg.slice(1), out+dmg.slice(1));
}
if (release.android?.apk?.startsWith('/downloads/')) {
 const apk = release.android.apk;
 if (!/^\/downloads\/[A-Za-z0-9._-]+\.apk$/.test(apk)) throw Error('Invalid release APK path');
 await mkdir(out+'downloads', {recursive:true});
 await cp(root+apk.slice(1), out+apk.slice(1));
}
if (release.windows?.exe?.startsWith('/downloads/')) {
 const exe = release.windows.exe;
 if (!/^\/downloads\/[A-Za-z0-9._-]+\.exe$/.test(exe)) throw Error('Invalid release EXE path');
 await mkdir(out+'downloads', {recursive:true});
 await cp(root+exe.slice(1), out+exe.slice(1));
}
const esc = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for (const locale of config.locales) for (const page of ['home','help','privacy']) {
 const copy = seo[locale.id];
 const metadata = storeMetadata.locales[locale.id];
 if (!copy || !metadata) throw Error(`Missing website metadata: ${locale.id}`);
 const localizedFAQ = faq.map(([question, answers]) => ({
   question:catalog[locale.id][question],
   answers:question === 'Which platforms does ScrollCadence support?'
     ? availability(locale.id)
     : question === 'How do continuous scrolling and timed pages differ?'
       ? [copy.pagingAnswer]
       : question === 'Can the iOS app scroll other apps?'
         ? [metadata.limitations]
         : answers.map(key=>catalog[locale.id][key]),
 }));
 const t = key => { if (!catalog[locale.id]?.[key]) throw Error(`Missing ${locale.id}: ${key}`); return esc(catalog[locale.id][key]); };
 const href = p => routeFor(locale.id,p);
 const switcher = `<label class="language"><span class="sr-only">${t('Language')}</span><select aria-label="${t('Language')}" data-language>${config.locales.map(l=>`<option value="/${l.id}/${page==='home'?'':page+'/'}" ${l.id===locale.id?'selected':''}>${esc(l.name)}</option>`).join('')}</select></label>`;
 const arrow = (direction = '↗') => `<span class="bidi-arrow" aria-hidden="true">${direction}</span>`;
 const nav = ['help','privacy'].map(p => `<a href="${href(p)}"${page === p ? ' aria-current="page"' : ''}>${t(p === 'help' ? 'Help' : 'Privacy')}</a>`).join('') + switcher;
 const mark = `<img class="mark" src="/assets/app-icon.png" width="44" height="44" alt="">`;
 const header = `<header><div class="wrap nav"><a class="brand" href="${href('home')}">${mark}ScrollCadence</a><nav aria-label="${t('Main navigation')}">${page === 'home' ? `<a class="nav-demo" href="#demo">${t('Explore the controls')}</a>` : ''}${nav}</nav></div></header>`;
 const foot = `<footer class="wrap"><div class="privacy-line"><svg class="shield" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6Z"></path><path d="m8 12 3 3 5-6"></path></svg><div><strong>${t('Your page stays on your device.')}</strong><p>${t('No accounts. No analytics. Settings stored locally.')}</p></div></div><nav aria-label="${t('Footer navigation')}">${nav}</nav></footer>`;
 const install = (key, title, extra = '') => `<a class="link-button" data-platform="${key}" href="${esc(release[key].storeURL ?? release[key].appStoreURL ?? release[key].dmg ?? release[key].exe ?? release[key].apk)}"${extra}>${title}</a>`;
 const macDownload = install('macOS', t('Download standalone macOS app'), ' download rel="noopener"');
 const windowsDownload = release.windows?.exe ? install('windows', t('Download for Windows'), ' download rel="noopener"') : '';
 const windowsPortable = release.windows?.portableURL ? `<a class="link-button" href="${esc(release.windows.portableURL)}" download rel="noopener">${t('Download Windows portable EXE')}</a>` : '';
 const androidDownload = release.android?.apk ? install('android', t('Download Android APK'), ' download rel="noopener"') : '';
 const chromeDownload = install('chrome', t('Get it on the Chrome Web Store'));
 const edgeDownload = install('edge', t('Get it on Microsoft Edge Add-ons'));
 const iosDownload = install('iOS', esc(copy.iosDownload));
 const macStore = install('SafariMac', t('Safari on Mac'));
 const copyHashButton = sha => `<button type="button" class="copy-hash" data-copy="${esc(sha)}" aria-label="${t('Copy SHA-256 checksum')}" title="${t('Copy SHA-256 checksum')}"><svg class="icon-copy" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><svg class="icon-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></button>`;
 const dmgDetails = `<details class="download-details"><summary>${t('DMG details and checksum')}</summary><p>${t('Signed and notarized DMG · macOS 14+ · Apple silicon & Intel')}</p><p>${t('Requires Accessibility access to scroll in other apps.')}</p><p>${esc(release.version)} · ${new Intl.NumberFormat(locale.id, {style:'unit', unit:'megabyte', maximumFractionDigits:2}).format(release.macOS.bytes / 1e6)}</p><p class="hash-row">SHA-256 <code dir="ltr">${release.macOS.sha256}</code>${copyHashButton(release.macOS.sha256)}</p></details>`;
 const winDetails = release.windows?.exe ? `<details class="download-details"><summary>${t('EXE details and checksum')}</summary><p>${t('Windows 10/11 (x64) · NSIS installer · General & background window scroll')}</p><p>${esc(release.windows.version)} · ${new Intl.NumberFormat(locale.id, {style:'unit', unit:'megabyte', maximumFractionDigits:2}).format(release.windows.bytes / 1e6)}</p><p class="hash-row">SHA-256 <code dir="ltr">${release.windows.sha256}</code>${copyHashButton(release.windows.sha256)}</p></details>` : '';
 const apkDetails = release.android?.apk ? `<details class="download-details"><summary>${t('APK details and checksum')}</summary><p>${t('Signed Android APK · Android 8.0+ · Reader & global floating scroll')}</p><p>${esc(release.android.version)} · ${new Intl.NumberFormat(locale.id, {style:'unit', unit:'megabyte', maximumFractionDigits:2}).format(release.android.bytes / 1e6)}</p><p class="hash-row">SHA-256 <code dir="ltr">${release.android.sha256}</code>${copyHashButton(release.android.sha256)}</p></details>` : '';
 const mobileRequirements = format(t('Requires {0} or {1}'), {
   0: `<bdi dir="ltr">iOS ${esc(release.iOS.minimumOS)}+</bdi>`,
   1: `<bdi dir="ltr">iPadOS ${esc(release.iOS.minimumOS)}+</bdi>`
 });
 const paragraph = key=>`<p>${t(key)}</p>`;
 const article = keys=>keys.map(paragraph).join('');
 let body='';
 if(page==='home') {
 const directionKeys = [['up','↑','↑ Up'],['down','↓','↓ Down'],['left','←','← Left'],['right','→','→ Right']];
 const directions = directionKeys.map(([id,arrow,label]) =>
   `<button data-direction="${id}" aria-label="${t(label).replace(/[↑↓←→]/g, "").trim()}" title="${t(label)}" aria-pressed="${id === 'down'}">${arrow}</button>`).join('');
 const paragraphs = reading[locale.id];
 const readingPage = (title, content, next = false) => `<article class="sheet">
   <div class="cover${next ? ' next' : ''}"><img src="/assets/coast-reading.webp" ${next ? 'loading="lazy"' : 'fetchpriority="high"'} width="1280" height="853" alt=""><h3>${title}</h3></div>
   <div class="prose">${content.map(text => `<p>${esc(text)}</p>`).join('')}</div>
 </article>`;
 const preview = `<section class="demo-stage" id="demo" tabindex="-1" aria-labelledby="demo-heading">
   <h2 id="demo-heading" class="sr-only">${t('Local scrolling demo')}</h2>
   <div class="reader">
     <svg class="sc-lens-svg" width="0" height="0" aria-hidden="true"><defs><filter id="sc-liquid-lens" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.014 0.028" numOctaves="2" seed="7" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="4" xChannelSelector="R" yChannelSelector="G"/></filter></defs></svg>
     <div class="reading" tabindex="0" role="region" aria-label="${t('Local scrolling demo')}"><div class="reading-content">
       ${readingPage(t('A little room to read'), paragraphs)}
       ${readingPage(t('Your reading pace'), [catalog[locale.id]['Set a comfortable pace. Let the words move while your attention stays with the story.'], copy.pagingAnswer], true)}
     </div></div>
     <div class="playback"><button id="start">${t('Start')}</button><button id="stop" disabled>${t('Stop')}</button></div>
     <div class="meter" aria-hidden="true"><i></i></div>
   </div>
   <div class="console">
     <fieldset><legend>${t('Reading mode')}</legend><div class="segmented">
       <button data-mode="continuous" aria-pressed="true">${t('Continuous')}</button><button data-mode="paged" aria-pressed="false">${t('Paged')}</button>
     </div></fieldset>
     <fieldset><legend>${t('Direction')}</legend><div class="direction" dir="ltr">${directions}</div></fieldset>
     <div class="setting" id="speed-setting"><label for="speed">${t('Scroll speed')}</label><output for="speed" id="speed-output">${esc(format(catalog[locale.id]['{0} CSS px / second'], {0:40}))}</output>
       <div class="speed-controls"><button id="slower" aria-label="${t('Decrease speed')}">−</button><input type="range" min="0" max="1000" id="speed"><button id="faster" aria-label="${t('Increase speed')}">+</button></div></div>
     <label class="setting" id="interval-setting" hidden>${t('Page interval (seconds)')}<input type="number" min="0.5" max="3600" step="any" value="3" id="interval"></label>
   </div><div class="caption"><p class="demo-status" role="status">${t('Ready')}</p><p>${t('This demo scrolls only this reading area. It does not control other pages or apps.')}</p></div></section>`;
 const platform = (symbol, title, key, anchor) => `<a class="platform-link" href="${href('help')}#${anchor}">
   <span class="platform-icon" aria-hidden="true">${symbol}</span><div><h3>${title}</h3>${paragraph(key)}</div><span class="link-arrow">${arrow('→')}</span></a>`;
 const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
 const laptop = icon('<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M1 21h22"/>');
 const windowsIcon = icon('<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>');
 const compass = icon('<circle cx="12" cy="12" r="9.5"/><path d="m16 7-2.5 6.5L7 17l3-7Z"/>');
 const phoneIcon = icon('<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18h3"/>');
 const browser = icon('<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M3 9h18M6 6.5h1"/>');
 body=`<main id="main" tabindex="-1"><section class="launch"><div class="intro wrap">
   <h1>${esc(copy.heading)}</h1><p class="lead">${t('Automatic scrolling for macOS, Safari, and Chrome.')}</p>
   <div class="hero-actions">${macDownload}${windowsDownload}${iosDownload}${androidDownload}${chromeDownload}</div>
   <div class="hero-notes">${dmgDetails}${winDetails}${apkDetails}<p class="preview">${mobileRequirements} · <a href="${href('help')}#safari-mac">${t('Safari on Mac')}</a> · <a href="${esc(release.edge.storeURL)}">Microsoft Edge</a></p></div></div>
   ${preview}</section>
   <section class="features" id="safari-controls"><div class="wrap feature-layout"><div>
     <h2>${esc(copy.featuresHeading)}</h2><p>${esc(metadata.summary)}</p>
     <ul>${metadata.features.map(feature=>`<li>${esc(feature)}</li>`).join('')}</ul>
     <a class="feature-guide" href="${href('help')}#safari-ios">${t('Read the guide')} ${arrow('→')}</a>
   </div><figure class="phone"><picture>
     <source media="(prefers-color-scheme: dark)" srcset="/assets/guide/${locale.id}-dark.webp">
     <img loading="lazy" src="/assets/guide/${locale.id}.webp" width="550" height="1195" alt="${t('Safari on iPhone & iPad')} · ${t('Guide')}">
   </picture></figure></div></section>
   <div class="wrap support"><section class="platforms"><h2>${t('Guide')}</h2>
   ${platform(laptop,'macOS','Scroll in the foreground under your pointer, or use fixed mode for supported background windows.','native-mac')}
   ${release.windows?.exe ? platform(windowsIcon,'Windows','Scroll under the pointer across Windows apps, or control supported background windows via UI Automation.','native-windows') : ''}
   ${platform(compass,esc(copy.safariHeading),'Automatic scrolling on webpages you authorize, with controls that stay close to your reading.','safari-ios')}
   ${release.android?.apk ? platform(phoneIcon,'Android','Read shared webpages or local scripts with continuous speed, BPM paging, prompt guide and A–B loops, or float controls over other apps.','android') : ''}
   ${platform(browser,'Chrome','Use the same four directions, continuous speed, and timed pages in your active Chrome tab.','chrome')}</section>
   <section id="faq"><h2>${t('Frequently asked questions')}</h2>
   ${localizedFAQ.map(({question,answers})=>`<details><summary>${esc(question)}</summary><div class="answer">${answers.map(answer=>`<p>${esc(answer)}</p>`).join('')}</div></details>`).join('')}
   <a class="text-link" href="${href('help')}">${t('Read the guide')} ${arrow('→')}</a></section></div></main>`;
 } else {
   const guide = page === 'help';
   const sections = guide ? [
     { id:'safari-ios', title:t('Safari on iPhone & iPad'), content:
       `<p><strong><bdi dir="ltr">iOS 18+ / iPadOS 18+</bdi></strong><br>${t('Open Settings → Apps → Safari → Extensions → ScrollCadence and enable it.')}</p>`
       + `<p><strong><bdi dir="ltr">iOS 17 / iPadOS 17</bdi></strong><br>${t('Open Settings → Safari → Extensions → ScrollCadence and enable it.')}</p>`
       + article(['In Safari’s page menu, enable ScrollCadence under Manage Extensions, then open ScrollCadence. Access applies to the current page when you invoke it.','Choose the full page or an inner area, set direction and mode, then Start. The floating bar lets you pause or stop anytime.','Optional “Hold & auto-resume” holds scrolling while you touch or swipe the page and resumes automatically once scrolling settles or when you return to the tab.']) },
     { id:'safari-mac', title:t('Safari on Mac'), content:macStore + article(['The Mac Safari edition scrolls Safari webpages only and does not require Accessibility access. The native macOS DMG edition is a separate app.','Open Safari → Settings → Extensions and enable ScrollCadence.','Open a regular webpage in Safari, then choose ScrollCadence in the toolbar. Allow access to the current website when asked.']) + (release.SafariMac.pendingVersion ? `<p>${esc(format(copy.macReview,{version:release.SafariMac.pendingVersion}))}</p>` : '') },
     { id:'native-mac', title:t('Install the macOS app'), content:macDownload + dmgDetails + article(['Open the downloaded DMG, drag ScrollCadence to Applications, then launch it and grant Accessibility access when prompted.','After updating the native macOS edition, macOS may ask you to grant Accessibility access again.']) },
     ...(release.windows?.exe ? [{ id:'native-windows', title:t('Install the Windows app'), content:`<div class="hero-actions" style="justify-content:flex-start">${windowsDownload}${windowsPortable}</div>` + winDetails + paragraph('Run the downloaded installer on Windows 10 or Windows 11 (x64). No extra runtime or special permission is needed for standard apps; if Windows SmartScreen warns about an unsigned app, choose More info → Run anyway. A standalone portable executable is also available.') }] : []),
     ...(release.android?.apk ? [{ id:'android', title:t('Install the Android app'), content:androidDownload + apkDetails + paragraph('Download the APK on Android, open it to install, and allow installing from your browser if prompted. Webpage and script reading works immediately; enable Accessibility access only if you use global floating scroll over other apps.') }] : []),
     { id:'windows', title:'macOS', content:`${article(['Requires Accessibility access to scroll in other apps.','After Start, activate the target app and keep the pointer over its content. Moving the pointer, changing apps or covering the window pauses. One pointer session at a time; use fixed mode for multiple windows. Boundaries cannot be detected reliably. Adjust input to the content; a paged input is not a native screenful.','Open a document or list in the target app, then refresh. Only writable scrollbars appear; scanning does not activate windows.','Speed is relative to the scrollbar range. On-screen movement depends on content length.'])}<p>${t('Global stop shortcut')} · ${t('Help & permissions')}</p>` },
     { id:'chrome', title:'Chrome', content:chromeDownload + paragraph('Use the same four directions, continuous speed, and timed pages in your active Chrome tab.') },
     { id:'edge', title:'Microsoft Edge', content:edgeDownload },
     { id:'features', title:esc(copy.featuresHeading), content:`<p>${esc(metadata.summary)}</p><ul>${metadata.features.map(feature=>`<li>${esc(feature)}</li>`).join('')}</ul>` },
     { id:'permissions', title:t('Permissions and safety stops'), content:article(['Background support depends on the target app’s Accessibility interface. Minimizing, hiding, revoking access or manual wheel input pauses scrolling.','Only scroll settings are saved locally. No account, analytics or content uploads. Manual scrolling or switching tabs pauses; resume when you return.','Browser system pages, some PDFs, canvases and cross-origin frames may be unsupported. This app does not scroll other apps.']) }
   ] : [
     { id:'device', title:t('Data handled on your device'), content:article(['The macOS app uses window titles, app identities, bounds and scrollbar positions to identify selected targets. It observes manual wheel input to pause sessions and registers a stop shortcut. It does not record keystrokes or screen images.','The extensions inspect scrollable element geometry and page visibility to operate the area you choose. They use activeTab, scripting and local storage. They do not upload page text, browsing history or scroll activity.','On Android, the built-in WebView reader runs locally on webpages or scripts you open. If you enable the optional Accessibility service in the standalone APK, it dispatches only user-started scroll gestures and never reads passwords, personal text or uploads content.','On Windows, the desktop app sends marked wheel input or operates UI Automation scrollbars locally, observes manual wheel input to pause sessions, and registers global shortcuts without recording keystrokes, screen images or uploading data.']) },
     { id:'storage', title:t('Storage, deletion and network requests'), content:article(['Scroll settings stay in app preferences or the browser’s local extension storage. Clear app data or remove the extension to delete them. No account, advertising SDK, analytics service or telemetry endpoint is included.','This website uses no analytics, cookies or remote fonts. Your hosting provider may process ordinary request logs. External webpages you open, such as an example page, follow their own privacy policies.']) }
   ];
   const title = t(guide ? 'Guide' : 'Privacy policy');
   const intro = guide ? t('Choose a direction, set a speed, or turn pages on a timer.') : t('Your page stays on your device.');
   body = `<main id="main" tabindex="-1" class="wrap document"><a class="back" href="${href('home')}">${arrow('←')} ${t('Home')}</a>
     <h1>${title}</h1>${guide ? '' : `<p class="updated">${t('Last updated: October 27, 2026')}</p>`}<p class="lead">${intro}</p>
     <div class="doc-layout"><nav class="contents" aria-label="${title}">${sections.map(({id,title})=>`<a href="#${id}">${title}</a>`).join('')}</nav>
     <div class="doc-copy">${sections.map(({id,title,content})=>`<section id="${id}"><h2>${title}</h2>${content}</section>`).join('')}
     <a class="text-link" href="https://github.com/qq345386817/scroll-cadence/issues">${t('Report an issue')} ${arrow()}</a></div></div></main>`;
 }
 const title=page==='home'?esc(copy.title):'ScrollCadence — '+t(page==='help'?'Guide':'Privacy policy');
 const route=locale.id+'/'+(page==='home'?'':page+'/');
 const snippets={}; for(const key of ['Completed','Needs attention','Countdown','Running','Ready','Start','Pause','Resume','Stop','Scroll speed','{0} CSS px / second','Page interval (seconds)','Manual interaction; paused.','Holding for manual scroll…','Paused','Stopped','Scrolling continuously','Paging on a timer','Boundary reached, or the page did not accept scrolling.','No scroll range in this direction.','Settings changed. Resume when ready.','Execution interrupted. Resume when ready.','Timer interrupted. Resume when ready.','Scroll area unavailable. Select it again.','Scroll area removed. Select it again.','Scroll area cannot be controlled. Select it again.'])snippets[key]=catalog[locale.id][key];
 const description = page==='home'
     ? esc(copy.description)
     : t(page==='help'?'Set up ScrollCadence on macOS, iPhone, iPad and Chrome. Learn about permissions, scrolling modes and safety stops.':'Learn how ScrollCadence handles window information, webpage access and local settings, without accounts or analytics.');
 const canonical = absolute(href(page));
 const graph = [
   {'@type':'WebSite','@id':release.origin+'/#website',url:release.origin+'/',name:'ScrollCadence',inLanguage:config.locales.map(l=>l.id)},
   {'@type':'WebPage','@id':canonical+'#webpage',url:canonical,name:page==='home'?copy.title:catalog[locale.id][page==='help'?'Guide':'Privacy policy'],description:page==='home'?copy.description:catalog[locale.id][page==='help'?'Set up ScrollCadence on macOS, iPhone, iPad and Chrome. Learn about permissions, scrolling modes and safety stops.':'Learn how ScrollCadence handles window information, webpage access and local settings, without accounts or analytics.'],inLanguage:locale.id,isPartOf:{'@id':release.origin+'/#website'}}
 ];
 if(page==='home' && release.macOS?.dmg) graph.push({'@type':'SoftwareApplication','@id':release.origin+'/#desktop-app',name:'ScrollCadence',applicationCategory:'UtilitiesApplication',operatingSystem:'macOS 14 or later',softwareVersion:release.version,url:canonical,downloadUrl:absolute(release.macOS.dmg),image:absolute('/assets/app-icon.png'),description:catalog[locale.id]['Scroll in the foreground under your pointer, or use fixed mode for supported background windows.']});
 if(page==='home' && release.iOS.status==='available') graph.push({'@type':'SoftwareApplication','@id':release.origin+'/#ios-safari',name:'ScrollCadence',alternateName:metadata.name,applicationCategory:'UtilitiesApplication',operatingSystem:`iOS ${release.iOS.minimumOS}+; iPadOS ${release.iOS.minimumOS}+`,softwareVersion:release.iOS.version,url:canonical+'#safari-controls',downloadUrl:release.iOS.appStoreURL,image:absolute('/assets/app-icon.png'),description:metadata.summary,featureList:metadata.features,offers:{'@type':'Offer',price:0,priceCurrency:'USD',url:release.iOS.appStoreURL}});
 if(page==='home' && release.android?.apk) graph.push({'@type':'SoftwareApplication','@id':release.origin+'/#android-app',name:'ScrollCadence',applicationCategory:'UtilitiesApplication',operatingSystem:`Android ${release.android.minimumOS} or later`,softwareVersion:release.android.version,url:canonical,downloadUrl:absolute(release.android.apk),image:absolute('/assets/app-icon.png'),description:catalog[locale.id]['Read shared webpages or local scripts with continuous speed, BPM paging, prompt guide and A–B loops, or float controls over other apps.'],offers:{'@type':'Offer',price:0,priceCurrency:'USD',url:absolute(release.android.apk)}});
 if(page==='home' && release.windows?.exe) graph.push({'@type':'SoftwareApplication','@id':release.origin+'/#windows-app',name:'ScrollCadence',applicationCategory:'UtilitiesApplication',operatingSystem:'Windows 10 or later (x64)',softwareVersion:release.windows.version,url:canonical,downloadUrl:absolute(release.windows.exe),image:absolute('/assets/app-icon.png'),description:catalog[locale.id]['Scroll under the pointer across Windows apps, or control supported background windows via UI Automation.'],offers:{'@type':'Offer',price:0,priceCurrency:'USD',url:absolute(release.windows.exe)}});
 if(page==='home') graph.push({'@type':'FAQPage','@id':canonical+'#faq',mainEntity:localizedFAQ.map(({question,answers})=>({'@type':'Question',name:question,acceptedAnswer:{'@type':'Answer',text:answers.join('\n')}}))});
 const html=`<!doctype html><html lang="${locale.id}" dir="${locale.id === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${description}"><meta property="og:type" content="website"><meta property="og:site_name" content="ScrollCadence"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${absolute('/assets/app-icon.png')}"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${absolute('/assets/app-icon.png')}"><link rel="icon" href="/assets/app-icon.png" type="image/png"><link rel="stylesheet" href="${assets['design-tokens.css']}"><link rel="stylesheet" href="${assets['site.css']}">${config.locales.map(l=>`<link rel="alternate" hreflang="${l.id}" href="${absolute(routeFor(l.id,page))}">`).join('')}<link rel="canonical" href="${canonical}"><link rel="alternate" hreflang="x-default" href="${absolute(routeFor(config.default,page))}">${page==='home' ? `<script src="${assets['platform.js']}"></script>` : ''}<script type="application/ld+json">${json({'@context':'https://schema.org','@graph':graph})}</script></head><body class="${page}"><a class="skip-link" href="#main">${t('Skip to content')}</a>${header}${body}${foot}${page==='home' ? `<script id="translations" type="application/json">${json(snippets)}</script><script src="${assets['engine.js']}"></script><script src="${assets['demo.js']}"></script>` : ''}<script src="${assets['site.js']}"></script></body></html>`;
 await mkdir(out+route,{recursive:true}); await writeFile(out+route+'index.html',html);
}
await writeFile(out+'index.html',`<!doctype html><html lang="en-US"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/en-US/"><title>ScrollCadence</title><a href="/en-US/">ScrollCadence — English (US)</a></html>`);
await writeFile(out+'404.html',`<!doctype html><html lang="en-US"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found — ScrollCadence</title><link rel="stylesheet" href="${assets['design-tokens.css']}"><link rel="stylesheet" href="${assets['site.css']}"><main class="wrap document"><h1>Page not found</h1><a class="text-link" href="/en-US/">ScrollCadence home</a></main></html>`);
await writeFile(out+'_redirects','/ /en-US/ 301\n'+Object.entries(release.legacyDownloads ?? {}).map(([from,to])=>`${from} ${to} 301\n`).join(''));
await writeFile(out+'_headers',Object.values(assets).map(path=>`${path}\n  Cache-Control: public, max-age=31536000, immutable`).join('\n')+'\n/downloads/*.apk\n  Content-Type: application/vnd.android.package-archive\n/downloads/*.exe\n  Content-Type: application/vnd.microsoft.portable-executable\n');
console.log('Built 33 localized home/help/privacy pages. Default: en-US.');

await writeFile(out+"robots.txt",`User-agent: *\nAllow: /\nSitemap: ${release.origin}/sitemap.xml\n`);
await writeFile(out+"sitemap.xml",`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${config.locales.flatMap(l=>["","help/","privacy/"].map(p=>`<url><loc>${release.origin}/${l.id}/${p}</loc></url>`)).join("")}</urlset>`);

// Optional reading index for systems that support llms.txt; not a ranking signal.
await writeFile(out+'llms.txt',`# ScrollCadence

> Automatic scrolling for macOS, Safari on iPhone and iPad, and Chrome.

Continuous mode has an adjustable speed; paged mode advances at a chosen interval. All four directions are supported where the target can scroll that way.

Native macOS DMG: version ${release.version}, build ${release.macOS.build}, bundle ${release.macOS.bundleIdentifier}, macOS 14+, one universal download for Apple silicon and Intel. General mode sends wheel input to foreground content under the pointer. Fixed mode supports multiple background windows only when they expose enabled, writable Accessibility scrollbars. It does not support every app or window.

## Safari extension
${storeMetadata.locales['en-US'].summary}
${storeMetadata.locales['en-US'].features.map(feature=>'- '+feature).join('\n')}

${availability('en-US').slice(1).join('\n\n')}

iOS App Store download: ${release.iOS.appStoreURL}. The published iOS version is ${release.iOS.version}.

Mac Safari is a separate sandboxed Safari Web Extension with no Accessibility access. Safari editions scroll webpages only; they do not control other apps or scroll while an iPhone is locked. Chrome and Edge use their official extension stores. Browser system pages, some PDFs, canvases and cross-origin frames may be unsupported.

No account, analytics or content uploads. Scroll settings stay locally on the device. See the privacy policy for the exact platform behavior.

## Pricing and common workflows
ScrollCadence is 100% free ($0) across iPhone, iPad, Mac, Chrome and Edge, with no subscriptions, in-app purchases, ads or accounts.

- **Teleprompter & scripts**: Display a horizontal reading guide line (upper third or middle) with a 3- or 5-second startup countdown and live speed adjustments; manual scrolling pauses automatically.
- **Hands-free sheet music & guitar tabs**: Advance online scores by half a screen or a full view using BPM tempo and beats per page (for example, 96 BPM × 16 beats every 10 seconds).
- **A–B rehearsal loops & two-column sync**: Mark A and B on vertical pages to loop tricky sections continuously, or pair two independent scrollable columns by reading progress.
- **Long-form web reading**: Scroll full pages or selected inner scroll areas up, down, left or right in continuous or timed-page mode, with floating pause, resume and stop controls.

## Official pages
${config.locales.map(l=>`- [${l.name}](${absolute(routeFor(l.id,'home'))}): Product and release availability.
- [${l.name} guide](${absolute(routeFor(l.id,'help'))}): Setup, permissions, controls and compatibility.
- [${l.name} privacy](${absolute(routeFor(l.id,'privacy'))}): Data use and local storage.`).join('\n')}

## Downloads and discovery
- [macOS DMG](${absolute(release.macOS.dmg)}): Signed and notarized universal app.
${release.android?.apk ? `- [Android APK](${absolute(release.android.apk)}): Signed Android APK (Android ${release.android.minimumOS}+, Reader & optional global floating scroll).\n` : ''}${release.windows?.exe ? `- [Windows Installer (EXE)](${absolute(release.windows.exe)}): Windows 10/11 (x64) NSIS installer (General & UI Automation background window scroll).\n` : ''}- [Chrome Web Store](${release.chrome.storeURL})
- [Microsoft Edge Add-ons](${release.edge.storeURL})
- [Sitemap](${release.origin}/sitemap.xml): Canonical localized HTML pages.

The linked pages are authoritative. Check them for current release availability and limitations.
`);

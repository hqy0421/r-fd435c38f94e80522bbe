const frame = document.getElementById('application');
const result = document.getElementById('result');

function expect(value, message) {
  if (!value) throw new Error(message);
}

frame.addEventListener('load', () => {
  const app = frame.contentDocument;
  const id = (name) => app.getElementById(name);
  const click = (name) => id(name).click();
  function select(name, value) {
    const field = id(name);
    field.value = value;
    field.dispatchEvent(new frame.contentWindow.Event('change', { bubbles: true }));
  }
  try {
    expect(id('publish').disabled, 'r1 starts unverified');
    click('move-venues--1');
    expect(id('status').textContent.includes('参观导语'), 'prerequisite blocks invalid move');
    click('move-sessions--1');
    expect([...id('reading').querySelectorAll('[data-block]')].map((node) => node.dataset.block).join() ===
      'intro,sessions,venues,support', 'native DOM follows edited sequence');
    select('cell', 'schedule/north-second');
    expect(id('context').textContent === '北厅 › 场次 › 开始', 'inspector follows occupied row span');
    expect(id('reading-north-second').headers === 'reading-north-hall reading-session reading-time',
      'matching native table headers');
    click('next');
    expect(app.activeElement.id === 'reading-jump', 'first simulated focus reaches native link');
    click('next');
    expect(app.activeElement.id === 'reading-access-link', 'next focus follows moved block');
    click('reading-access-link');
    expect(app.activeElement.id === 'reading-access', 'fragment landing is actual focus');
    click('verify');
    expect(!id('publish').disabled, id('status').textContent);
    click('publish');
    const prior = id('receipt').textContent;
    expect(JSON.parse(prior).order[1] === 'sessions', 'edited order captured in evidence');
    id('reading-north-second').headers = 'reading-south-hall';
    click('publish');
    expect(id('publish').disabled && id('status').textContent.includes('预览已变化'), 'DOM change invalidates release');
    select('revision', 'r2');
    expect(id('publish').disabled, 'r2 needs explicit re-verification');
    expect(id('reading-quiet-access') && !id('reading-access'), 'r2 uses revised anchor');
    click('verify');
    click('publish');
    expect(JSON.parse(id('receipt').textContent).revision === 'r2', 'r2 has its own release');
    id('history').querySelector('button').click();
    expect(id('receipt').textContent === prior, 'r1 evidence has unchanged content');

    // ---- r3 双语公告：每处语言可查、局部语言漏设/误设被定位并阻止发布 ----
    select('revision', 'r3');
    expect(id('publish').disabled, 'r3 starts unverified');
    const englishGuide = id('reading-english-guide');
    expect(englishGuide && englishGuide.getAttribute('lang') === 'en',
      'self-declared English link keeps lang=en after sitting in a Chinese block');
    expect(id('reading-jump').getAttribute('lang') === null,
      'undeclared nearby link has no local lang and reads by Chinese container');
    expect(id('reading-purpose').querySelector('span[lang="en"][data-lang-run]'),
      'inline English words carry local lang spans');
    expect(id('reading-access-en') && id('reading-access-en').getAttribute('lang') === 'en',
      'English body fragment carries its own lang');
    expect([...id('reading').querySelectorAll('a[lang="en"]')].map((node) => node.id).sort().join() ===
      'reading-english-guide,reading-english-return', 'only self-declared English links set local lang');

    click('verify');
    expect(!id('publish').disabled, 'r3 correct bilingual preview verifies: ' + id('status').textContent);
    click('publish');
    let r3Receipt = JSON.parse(id('receipt').textContent);
    expect(r3Receipt.revision === 'r3' && r3Receipt.languages?.schema === 'readorder-language/1',
      'r3 release stores the per-run language audit');
    const guidePath = r3Receipt.languages.path.find((item) => item.id === 'english-guide');
    expect(guidePath.linkLang === 'en' && guidePath.landing.targetId === 'access' &&
      guidePath.landing.expectedLang === 'zh-CN',
      'link language stays English while landing language follows the Chinese target body');
    const mapLink = r3Receipt.languages.path.find((item) => item.id === 'map-link');
    expect(mapLink.linkDeclaredLang === null && mapLink.linkLang === 'zh-CN',
      'undeclared link in bilingual announcement is recorded with container language');
    expect(r3Receipt.languages.words.some((word) => word.text === 'silent' && word.lang === 'en'),
      'body word languages are recorded by semantic fragment key');

    // 漏设局部语言：删掉自带英文链接的 lang，校验必须指出位置且保持发布禁用。
    englishGuide.removeAttribute('lang');
    click('verify');
    expect(id('publish').disabled, 'missing local language must block publish');
    expect(id('status').textContent.includes('english-guide') &&
      id('status').textContent.includes('缺少局部语言'), 'verify points at the missing-language location');

    // 误设局部语言：恢复英文链接，却给无声明的中文链接私加 lang="en"。
    englishGuide.setAttribute('lang', 'en');
    const plainJump = id('reading-jump');
    plainJump.setAttribute('lang', 'en');
    click('verify');
    expect(id('publish').disabled, 'wrongly set local language must block publish');
    expect(id('status').textContent.includes('jump') &&
      id('status').textContent.includes('误设局部语言'), 'verify points at the mis-set location');

    // 修正后重新校验、发布；历史证据中的语言记录仍可核对。
    plainJump.removeAttribute('lang');
    click('verify');
    expect(!id('publish').disabled, 'fixed bilingual preview verifies: ' + id('status').textContent);
    click('publish');
    r3Receipt = JSON.parse(id('receipt').textContent);
    expect(r3Receipt.revision === 'r3' &&
      r3Receipt.languages.path.some((item) => item.id === 'english-guide' && item.linkLang === 'en'),
      'corrected r3 release keeps language evidence keyed by link identity');

    result.dataset.result = 'pass';
    result.textContent = 'PASS · reorder, table context, browser focus, re-verification, historical evidence and bilingual language gate';
  } catch (error) {
    result.dataset.result = 'fail';
    result.textContent = `FAIL · ${error.message}`;
    console.error(error);
  }
}, { once: true });
frame.src = '/';

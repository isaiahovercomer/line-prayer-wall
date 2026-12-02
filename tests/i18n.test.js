const test = require('node:test');
const assert = require('node:assert/strict');
const { createI18n } = require('../i18n.js');

test('browser language is used only when there is no saved preference', () => {
  const storage = { getItem: () => null, setItem() {} };
  assert.equal(createI18n({ storage, language: 'en-US' }).language, 'en');
  assert.equal(createI18n({ storage, language: 'zh-TW' }).language, 'zh');
  storage.getItem = () => 'zh';
  assert.equal(createI18n({ storage, language: 'en-US' }).language, 'zh');
});

test('language selection persists and changes translations', () => {
  let value;
  const storage = { getItem: () => value, setItem: (key, v) => { assert.equal(key, 'lang'); value = v; } };
  const i18n = createI18n({ storage, language: 'zh-TW' });
  assert.equal(i18n.t('cancel'), '取消');
  i18n.setLanguage('en');
  assert.equal(value, 'en');
  assert.equal(i18n.t('cancel'), 'Cancel');
  assert.equal(createI18n({ storage, language: 'zh-TW' }).language, 'en');
});

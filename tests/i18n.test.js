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

test('prayer card controls have translations in both languages', () => {
  const i18n = createI18n({ language: 'en-US' });
  assert.equal(i18n.t('editList'), 'Edit list');
  assert.equal(i18n.t('addToWall'), 'Add to prayer wall');
  assert.equal(i18n.t('namePlaceholder'), 'Name or nickname');
  i18n.setLanguage('zh');
  assert.equal(i18n.t('editList'), '編輯名單');
});

test('known backend messages are translated without altering unknown data', () => {
  const i18n = createI18n({ language: 'en-US' });
  assert.equal(i18n.translateBackend('找不到這面代禱牆，可能已經被刪除'), 'This prayer wall was not found. It may have been deleted.');
  assert.equal(i18n.translateBackend('unrecognized error'), 'unrecognized error');
  i18n.setLanguage('zh');
  assert.equal(i18n.translateBackend('名字不能空白'), '名字不能空白');
});

test('dynamic backend error prefixes and limits are translated', () => {
  const i18n = createI18n({ language: 'en-US' });
  assert.equal(i18n.translateBackend('一次最多填 30 位，請分次送出'), 'Enter at most 30 names at a time.');
  assert.equal(i18n.translateBackend('LINE 登入失敗：denied'), 'LINE sign-in failed: denied');
});

test('default prayer-day categories and verse reference have English labels', () => {
  const i18n = createI18n({ language: 'en-US' });
  assert.equal(i18n.t('catFamily'), 'Family');
  assert.equal(i18n.t('catColleagues'), 'Colleagues/Classmates');
  assert.equal(i18n.t('catStreet'), 'Street contacts');
  assert.equal(i18n.t('verseReference'), '1 Samuel 12:23');
  i18n.setLanguage('zh');
  assert.equal(i18n.t('catFamily'), '家人');
  assert.equal(i18n.t('catColleagues'), '同事(學)');
});

test('browser language list detects Chinese and defaults other languages to English', () => {
  const storage = { getItem: () => null };
  for (const languages of [['zh-TW'], ['zh'], ['zh-Hans'], ['ja-JP', 'zh-HK']])
    assert.equal(createI18n({ storage, languages, language: 'en-US' }).language, 'zh');
  for (const languages of [['en-US'], ['ja-JP'], ['ko'], ['fr']])
    assert.equal(createI18n({ storage, languages, language: 'zh-TW' }).language, 'en');
  assert.equal(createI18n({ storage, language: 'ja-JP' }).language, 'en');
  assert.equal(createI18n({ storage: { getItem: () => 'en' }, languages: ['zh-TW'] }).language, 'en');
});

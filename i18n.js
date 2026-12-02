/* Interface translations. User-entered names, wall contents, and verses are never translated. */
(function (root) {
  'use strict';
  const I18N = {
    zh: { cancel: '取消', title: '我的代禱卡．小區代禱牆', subtitle: '金香壇代禱・以小排為單位同心代禱', home: '回到首頁', help: '使用教學', demo: '預覽模式：目前使用範例資料。', card: '我的代禱卡', walls: '代禱牆', create: '建立', admin: '總管理', manage: '後台', install: '安裝到手機桌面', login: '登入 LINE', personal: '我的個人資料', send: '建立並傳到 LINE 群組', language: '切換語言', light: '切換成淺色', dark: '切換成深色' },
    en: { cancel: 'Cancel', title: 'My Prayer Card · Community Prayer Wall', subtitle: 'Pray together in small groups', home: 'Go to home', help: 'Help', demo: 'Preview mode: sample data is shown.', card: 'My prayer card', walls: 'Prayer walls', create: 'Create', admin: 'Administration', manage: 'Manage', install: 'Add to home screen', login: 'Sign in with LINE', personal: 'My personal data', send: 'Create and send to LINE group', language: 'Change language', light: 'Switch to light mode', dark: 'Switch to dark mode' }
  };
  function createI18n({ storage, language } = {}) {
    let saved; try { saved = storage && storage.getItem('lang'); } catch (_) {}
    let current = saved === 'en' || saved === 'zh' ? saved : /^en/i.test(language || '') ? 'en' : 'zh';
    return {
      get language() { return current; },
      t(key) { return I18N[current][key] ?? I18N.zh[key] ?? key; },
      setLanguage(value) { if (value !== 'zh' && value !== 'en') throw new Error('Unsupported language'); current = value; try { storage && storage.setItem('lang', value); } catch (_) {} },
      applyI18n(document) {
        document.documentElement.lang = current === 'zh' ? 'zh-Hant' : 'en';
        for (const [attribute, target] of [['data-i18n', 'textContent'], ['data-i18n-placeholder', 'placeholder'], ['data-i18n-title', 'title'], ['data-i18n-aria-label', 'aria-label']]) {
          document.querySelectorAll('[' + attribute + ']').forEach(el => {
            const value = this.t(el.getAttribute(attribute));
            if (target === 'textContent') el.textContent = value; else el.setAttribute(target, value);
          });
        }
      }
    };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { I18N, createI18n };
  else root.PrayerI18n = { I18N, createI18n };
})(typeof globalThis !== 'undefined' ? globalThis : this);

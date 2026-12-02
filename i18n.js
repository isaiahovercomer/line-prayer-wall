/* Interface translations. User-entered names, wall contents, and verses are never translated. */
(function (root) {
  'use strict';
  const I18N = {
    zh: { cancel: '取消', title: '我的代禱卡．小區代禱牆', subtitle: '金香壇代禱・以小排為單位同心代禱', home: '回到首頁', help: '使用教學', demo: '預覽模式：目前使用範例資料。', card: '我的代禱卡', walls: '代禱牆', create: '建立', admin: '總管理', manage: '後台', install: '安裝到手機桌面', login: '登入 LINE', personal: '我的個人資料', send: '建立並傳到 LINE 群組', language: '切換語言', light: '切換成淺色', dark: '切換成深色' },
    en: { cancel: 'Cancel', title: 'My Prayer Card · Community Prayer Wall', subtitle: 'Pray together in small groups', home: 'Go to home', help: 'Help', demo: 'Preview mode: sample data is shown.', card: 'My prayer card', walls: 'Prayer walls', create: 'Create', admin: 'Administration', manage: 'Manage', install: 'Add to home screen', login: 'Sign in with LINE', personal: 'My personal data', send: 'Create and send to LINE group', language: 'Change language', light: 'Switch to light mode', dark: 'Switch to dark mode' }
  };
  Object.assign(I18N.zh, { editList: '編輯名單', addToWall: '放上代禱牆', namePlaceholder: '名字或暱稱', selectPrayerDay: '選擇代禱日', category: '這一天的類別', addCells: '＋ 新增格子', saveUpdate: '儲存並更新', pasteNames: '貼上名字', listCode: '名單代碼', importList: '匯入名單', copyCode: '複製我的名單代碼', copyLink: '複製含名單的連結', close: '收起', restoreList: '接回舊名單', today: '今天', emptyDay: '這一天還沒有名字', emptyHelp: '這一天的名單是空的，點「編輯名單」加入名字。', editHint: '清空格子就是刪除。名字只有你自己看得到，放上代禱牆時才會讓別人看到。', prayedHint: '點名字標記今天已經為他禱告；點信封寫一封「流通神聖的愛」的信給他，存好後可以傳到他的 LINE。標「牆」的已經放上團體代禱牆。', prayed: '已代禱', loading: '載入中', cell: '格', daySun: '主日', dayMon: '週一', dayTue: '週二', dayWed: '週三', dayThu: '週四', dayFri: '週五', daySat: '週六' });
  Object.assign(I18N.en, { editList: 'Edit list', addToWall: 'Add to prayer wall', namePlaceholder: 'Name or nickname', selectPrayerDay: 'Choose a prayer day', category: 'Category for this day', addCells: '＋ Add spaces', saveUpdate: 'Save changes', pasteNames: 'Paste names', listCode: 'List code', importList: 'Import list', copyCode: 'Copy my list code', copyLink: 'Copy link with list', close: 'Close', restoreList: 'Restore old list', today: 'Today', emptyDay: 'No names for this day yet', emptyHelp: 'This list is empty. Select “Edit list” to add names.', editHint: 'Clear a space to remove a name. Only you can see these names until you add them to a prayer wall.', prayedHint: 'Select a name to mark that you have prayed today. Select the envelope to write a letter and send it through LINE. Names marked “Wall” are on a group prayer wall.', prayed: 'Prayed', loading: 'Loading', cell: 'Space', daySun: "Lord's Day", dayMon: 'Monday', dayTue: 'Tuesday', dayWed: 'Wednesday', dayThu: 'Thursday', dayFri: 'Friday', daySat: 'Saturday' });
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

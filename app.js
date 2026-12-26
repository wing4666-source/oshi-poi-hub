(() => {
  'use strict';

  const STORAGE_KEY = 'oshi_poi_hub_v1';
  const NOGI_APP_URL = 'https://wing4666-source.github.io/nogi-oshi/';

  // ---------- Date & Format Helpers (Real-time local timezone) ----------
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toDateStr(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function todayStr() {
    return toDateStr(new Date());
  }

  function shiftDate(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return toDateStr(d);
  }

  function shiftMonthDate(monthsAgo, day = 15) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - monthsAgo);
    const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, maxDay));
    return toDateStr(d);
  }

  function parseLocalDate(str) {
    if (!str) return null;
    const parts = str.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function daysFromToday(dateStr) {
    const target = parseLocalDate(dateStr);
    if (!target) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target - today) / 86400000);
  }

  function formatDateJa(dateStr) {
    const d = parseLocalDate(dateStr);
    if (!d) return dateStr || '日付未定';
    const w = ['日', '月', '火', '水', '木', '金', '土'][d.getDay()];
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}(${w})`;
  }

  function formatYen(n) {
    const num = Math.round(Number(n) || 0);
    return `¥${num.toLocaleString('ja-JP')}`;
  }

  function formatPt(n) {
    const num = Math.round(Number(n) || 0);
    return `${num.toLocaleString('ja-JP')} pt`;
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    if (!url) return '';
    const trimmed = String(url).trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return '';
  }

  function buildGCalUrl({ title, date, time, location, details }) {
    const d = parseLocalDate(date);
    if (!d) return '';
    let datesParam = '';
    if (time && /^\d{2}:\d{2}$/.test(time)) {
      const [hh, mm] = time.split(':').map(Number);
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm, 0);
      const end = new Date(start.getTime() + 150 * 60000); // default 2.5h
      const fmt = (dt) =>
        `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}T${pad2(dt.getHours())}${pad2(dt.getMinutes())}00`;
      datesParam = `${fmt(start)}/${fmt(end)}`;
    } else {
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      const fmtDay = (dt) => `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}`;
      datesParam = `${fmtDay(d)}/${fmtDay(next)}`;
    }
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: title || '予定',
      dates: datesParam,
      location: location || '',
      details: details || 'OSHI×GAME×POI から登録',
      ctz: 'Asia/Tokyo'
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  function countdownBadge(dateStr) {
    const diff = daysFromToday(dateStr);
    if (diff === null) return '';
    if (diff === 0) return '<span class="countdown-pill today">今日！</span>';
    if (diff > 0) return `<span class="countdown-pill">あと${diff}日</span>`;
    return `<span class="countdown-pill past">${Math.abs(diff)}日前</span>`;
  }

  // A fresh install starts empty: no invented bookings, balances or results.
  function createDefaultState() {
    return {
      version: 1, theme: 'light', wallpaper: './wallpaper.jpg', wallpaperScrim: 68,
      goal: { title: '次のLIVE・中日観戦への資金', targetYen: 15000, note: '' },
      lives: [], games: [], videos: [], poiEntries: [], routineLogs: {},
      poiSites: [{ id: 'site_macromill', name: 'マクロミル', balancePt: 0,
        yenRate: 1, expiryDate: '', expiryNote: '残高・有効期限は手動で入力',
        url: 'https://monitor.macromill.com/', isPrimary: true }],
      poiRoutines: [
        { id: 'rt_macro_pre', title: 'マクロミルのアンケートをチェック', siteName: 'マクロミル', estPt: 0, url: 'https://monitor.macromill.com/' },
        { id: 'rt_oshi', title: '推しの最新情報をチェック', siteName: '推し活', estPt: 0, url: 'https://www.nogizaka46.com/' },
        { id: 'rt_dragons', title: 'ドラゴンズの情報をチェック', siteName: '中日', estPt: 0, url: 'https://dragons.jp/' }
      ],
      channels: [
        { id:'ch_comdot', name:'コムドット', group:'YouTuber', url:'https://www.youtube.com/channel/UCRxPrFmRHsXGWfAyE6oqrPQ', badge:'コ', color:'#dc2626' },
        { id:'ch_espoir', name:'エスポワール・トライブ', group:'YouTuber', url:'https://www.youtube.com/channel/UCf2cN9o0ndPwqA3wZLFj_NQ', badge:'エ', color:'#e11d48' },
        { id:'ch_dragons', name:'中日ドラゴンズ公式', group:'野球・中日', url:'https://www.youtube.com/@CHUNICHI_DRAGONS', badge:'竜', color:'#003580' },
        { id:'ch_yuuri', name:'優里ちゃんねる【公式】', group:'音楽', url:'https://www.youtube.com/channel/UC7MvTslTWkE1HKNYkXiGv1Q', badge:'優', color:'#d97706' },
        { id:'ch_nogi', name:'乃木坂46 OFFICIAL', group:'音楽・乃木坂', url:'https://www.youtube.com/channel/UCUzpZpX2wRYOk3J8QTFGxDg', badge:'乃', color:'#742581' },
        { id:'ch_lakers', name:'Los Angeles Lakers', group:'NBA', url:'https://www.youtube.com/@lakers', badge:'LA', color:'#552583' },
        { id:'ch_nogi_radio', name:'46ラジオfanclubs (YT Music)', group:'乃木坂ラジオ', url:'https://music.youtube.com/search?q=46%E3%83%A9%E3%82%B8%E3%82%AAfanclubs', badge:'46', color:'#9333ea' },
        { id:'ch_bili_nogi', name:'佑捺酱卡哇伊 (Bilibili)', group:'乃木坂スター誕生', url:'https://b23.tv/x0JIjby', badge:'Bi', color:'#00a1d6' },
        { id:'ch_nb', name:'Novelbright 公式サイト', group:'音楽', url:'https://novelbright.jp/', badge:'NB', color:'#0284c7' }
      ]
    };
  }

  // ---------- State Management ----------
  let appState = loadState();
  let uiState = {
    tab: 'home',
    liveFilter: 'すべて',
    sportsFilter: 'すべて',
    videoFilter: 'すべて',
    poiSubTab: 'all'
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const def = createDefaultState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(def));
        return def;
      }
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      return {
        ...def,
        ...parsed,
        goal: { ...def.goal, ...(parsed.goal || {}) },
        lives: Array.isArray(parsed.lives) ? parsed.lives : def.lives,
        games: Array.isArray(parsed.games) ? parsed.games : def.games,
        channels: Array.isArray(parsed.channels) ? parsed.channels : def.channels,
        videos: Array.isArray(parsed.videos) ? parsed.videos : def.videos,
        poiSites: Array.isArray(parsed.poiSites) ? parsed.poiSites : def.poiSites,
        poiRoutines: Array.isArray(parsed.poiRoutines) ? parsed.poiRoutines : def.poiRoutines,
        routineLogs: parsed.routineLogs && typeof parsed.routineLogs === 'object' ? parsed.routineLogs : {},
        poiEntries: Array.isArray(parsed.poiEntries) ? parsed.poiEntries : def.poiEntries
      };
    } catch (e) {
      return createDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    } catch (e) {
      showToast('保存に失敗しました（ストレージ容量を確認してください）');
    }
  }

  // ---------- Derived Metrics ----------
  function getTotalPoiYen() {
    return appState.poiSites.reduce((sum, s) => {
      const rate = Number(s.yenRate) > 0 ? Number(s.yenRate) : 1;
      return sum + (Number(s.balancePt) || 0) * rate;
    }, 0);
  }

  function getTotalPoiPt() {
    return appState.poiSites.reduce((sum, s) => sum + (Number(s.balancePt) || 0), 0);
  }

  function getMonthKey(dateStr) {
    return (dateStr || '').slice(0, 7);
  }

  function getThisMonthEarnedYen() {
    const ym = todayStr().slice(0, 7);
    return appState.poiEntries
      .filter((e) => e.type === 'earn' && getMonthKey(e.date) === ym)
      .reduce((sum, e) => sum + (Number(e.yen) || Number(e.points) || 0), 0);
  }

  function getTotalEarnedYen() {
    return appState.poiEntries
      .filter((e) => e.type === 'earn')
      .reduce((sum, e) => sum + (Number(e.yen) || Number(e.points) || 0), 0);
  }

  function getTotalExchangedYen() {
    return appState.poiEntries
      .filter((e) => e.type === 'exchange')
      .reduce((sum, e) => sum + (Number(e.yen) || Number(e.points) || 0), 0);
  }

  function getTotalExpenseYen() {
    const poiExp = appState.poiEntries
      .filter((e) => e.type === 'expense')
      .reduce((sum, e) => sum + (Number(e.yen) || 0), 0);
    return poiExp;
  }

  function getFundProgress() {
    const currentYen = Math.max(0, Math.round(getTotalPoiYen() + getTotalExchangedYen() - getTotalExpenseYen()));
    const targetYen = Math.max(1, Number(appState.goal.targetYen) || 15000);
    const pct = Math.min(100, Math.round((currentYen / targetYen) * 100));
    const remain = Math.max(0, targetYen - currentYen);
    return { currentYen, targetYen, pct, remain };
  }

  function getRoutineStreak() {
    let streak = 0;
    const d = new Date();
    for (let i = 0; i < 365; i++) {
      const ds = toDateStr(d);
      const done = appState.routineLogs[ds] || [];
      if (done.length > 0) {
        streak++;
      } else if (i > 0) {
        break;
      }
      d.setDate(d.getDate() - 1);
    }
    return streak;
  }

  function getExpiryWarnings() {
    return appState.poiSites
      .filter((s) => s.expiryDate)
      .map((s) => ({ site: s, days: daysFromToday(s.expiryDate) }))
      .filter((x) => x.days !== null && x.days <= 60)
      .sort((a, b) => a.days - b.days);
  }

  function getDragonsStats() {
    const dragonsGames = appState.games.filter((g) => g.team === '中日ドラゴンズ');
    const attended = dragonsGames.filter((g) => g.attendance === '現地観戦' && ['WIN', 'LOSE', 'DRAW'].includes(g.result));
    const wins = attended.filter((g) => g.result === 'WIN').length;
    const losses = attended.filter((g) => g.result === 'LOSE').length;
    const draws = attended.filter((g) => g.result === 'DRAW').length;
    const decided = wins + losses;
    const winPct = decided > 0 ? (wins / decided).toFixed(3).replace(/^0/, '') : '.---';

    const dome = attended.filter((g) => (g.venue || '').includes('バンテリン'));
    const domeW = dome.filter((g) => g.result === 'WIN').length;
    const domeL = dome.filter((g) => g.result === 'LOSE').length;
    const domeD = dome.filter((g) => g.result === 'DRAW').length;

    const sortedAttended = [...attended].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    let streakText = '記録待ち';
    if (sortedAttended.length > 0) {
      const first = sortedAttended[0].result;
      let cnt = 0;
      for (const g of sortedAttended) {
        if (g.result === first) cnt++;
        else break;
      }
      streakText = first === 'WIN' ? `現地${cnt}連勝中` : first === 'LOSE' ? `現地${cnt}連敗` : `直近引分`;
    }

    const upcoming = dragonsGames
      .filter((g) => g.result === '予定' && (daysFromToday(g.date) ?? -1) >= 0)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

    return {
      totalGames: dragonsGames.length,
      attendedCount: attended.length,
      wins,
      losses,
      draws,
      winPct,
      domeW,
      domeL,
      domeD,
      streakText,
      nextGame: upcoming[0] || null
    };
  }

  function getLakersStats() {
    const games = appState.games.filter((g) => g.team === 'LAレイカーズ');
    const finished = games.filter((g) => ['WIN', 'LOSE'].includes(g.result));
    const wins = finished.filter((g) => g.result === 'WIN').length;
    const losses = finished.filter((g) => g.result === 'LOSE').length;
    const upcoming = games
      .filter((g) => g.result === '予定' && (daysFromToday(g.date) ?? -1) >= 0)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    return { total: games.length, wins, losses, nextGame: upcoming[0] || null };
  }

  function getUpcomingTimeline() {
    const items = [];
    appState.lives.forEach((l) => {
      const diff = daysFromToday(l.date);
      if (diff !== null && diff >= 0 && l.status !== '落選') {
        items.push({
          kind: 'live',
          id: l.id,
          date: l.date,
          time: l.time,
          title: `${l.artist}｜${l.title}`,
          sub: `${l.venue || '会場未定'} ・ ${l.status}`,
          location: l.venue,
          accent: artistAccent(l.artist),
          badgeClass: artistBadge(l.artist),
          badgeLabel: l.artist,
          note: l.note
        });
      }
      if (l.deadline) {
        const dDiff = daysFromToday(l.deadline);
        if (dDiff !== null && dDiff >= 0 && ['応募前', '抽選中', '当選(未入金)'].includes(l.status)) {
          items.push({
            kind: 'deadline',
            id: l.id,
            date: l.deadline,
            time: '',
            title: `締切/当落｜${l.artist} ${l.title}`,
            sub: `ステータス: ${l.status}`,
            location: l.venue,
            accent: artistAccent(l.artist),
            badgeClass: 'badge-warn',
            badgeLabel: 'チケット締切',
            note: l.note
          });
        }
      }
    });
    appState.games.forEach((g) => {
      const diff = daysFromToday(g.date);
      if (diff !== null && diff >= 0 && g.result === '予定') {
        const isD = g.team === '中日ドラゴンズ';
        const isL = g.team === 'LAレイカーズ';
        items.push({
          kind: 'game',
          id: g.id,
          date: g.date,
          time: g.time,
          title: `${g.team} vs ${g.opponent}`,
          sub: `${g.venue || '会場未定'} ・ ${g.attendance}`,
          location: g.venue,
          accent: isD ? 'accent-dragons' : isL ? 'accent-lakers' : 'accent-nb',
          badgeClass: isD ? 'badge-dragons' : isL ? 'badge-lakers' : 'badge-neutral',
          badgeLabel: g.team,
          note: g.note
        });
      }
    });
    return items.sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  }

  function artistAccent(artist) {
    if (artist === '乃木坂46') return 'accent-nogi';
    if (artist === '優里') return 'accent-yuuri';
    if (artist === 'Novelbright') return 'accent-nb';
    return 'accent-dragons';
  }

  function artistBadge(artist) {
    if (artist === '乃木坂46') return 'badge-nogi';
    if (artist === '優里') return 'badge-yuuri';
    if (artist === 'Novelbright') return 'badge-nb';
    return 'badge-neutral';
  }

  // ---------- Toast & Theme ----------
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  function applyTheme() {
    const dark = appState.theme === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const wall = typeof appState.wallpaper === 'string' ? appState.wallpaper : './wallpaper.jpg';
    const safeWall = wall === './wallpaper.jpg' || /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(wall) || /^https:\/\//i.test(wall) ? wall : '';
    document.body.classList.toggle('has-wallpaper', !!safeWall);
    document.body.style.setProperty('--wallpaper-url', safeWall ? `url(${JSON.stringify(safeWall)})` : 'none');
    document.body.style.setProperty('--wallpaper-scrim', Math.min(95, Math.max(30, Number(appState.wallpaperScrim) || 68)) / 100);
    const meta = document.getElementById('meta-theme-color');
    if (meta) meta.setAttribute('content', dark ? '#0b1120' : '#003580');
  }

  function updateLiveDateHeader() {
    const el = document.getElementById('live-date-label');
    if (!el) return;
    const now = new Date();
    const w = ['日', '月', '火', '水', '木', '金', '土'][now.getDay()];
    el.textContent = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}(${w}) ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  }

  // ---------- Rendering: HOME ----------
  function renderHome() {
    const fund = getFundProgress();
    const dragons = getDragonsStats();
    const lakers = getLakersStats();
    const today = todayStr();
    const doneIds = appState.routineLogs[today] || [];
    const streak = getRoutineStreak();
    const warnings = getExpiryWarnings();
    const upcoming = getUpcomingTimeline().slice(0, 4);
    const thisMonthYen = getThisMonthEarnedYen();
    const xp = Object.values(appState.routineLogs).reduce((n, x) => n + (Array.isArray(x) ? x.length : 0), 0);
    const level = Math.floor(xp / 10) + 1;
    const milestones = [ {name:'応援グッズ', yen:2000}, {name:'ドーム観戦', yen:5000}, {name:'LIVEチケット', yen:10000} ];
    const macro = appState.poiSites.find((s) => s.isPrimary) || appState.poiSites[0];

    const warningHtml = warnings.length
      ? warnings
          .slice(0, 2)
          .map(
            (w) => `
          <div class="alert-box ${w.days <= 14 ? 'danger' : ''}">
            <div>
              <strong>失効ガード：${esc(w.site.name)}</strong><br>
              ${w.days < 0 ? '期限超過！今すぐ更新/交換を確認' : `期限まであと ${w.days} 日（${formatDateJa(w.site.expiryDate)}）`}
            </div>
            <button type="button" class="btn btn-xs btn-ghost" data-action="go-tab" data-tab="poi">確認</button>
          </div>`
          )
          .join('')
      : '';

    const routineHtml = appState.poiRoutines
      .map((rt) => {
        const done = doneIds.includes(rt.id);
        const link = safeUrl(rt.url);
        return `
          <div class="routine-item ${done ? 'done' : ''}">
            <div class="routine-left" data-action="toggle-routine" data-id="${esc(rt.id)}" role="button" tabindex="0">
              <span class="check-circle" aria-hidden="true">${done ? '✓' : ''}</span>
              <div>
                <div class="routine-title">${esc(rt.title)}</div>
                <div class="routine-meta">${esc(rt.siteName)}${Number(rt.estPt) > 0 ? ` ・ 目安 +${Number(rt.estPt)}pt` : ''}</div>
              </div>
            </div>
            <div class="btn-row">
              ${link ? `<a class="btn btn-xs btn-ghost" href="${esc(link)}" target="_blank" rel="noopener noreferrer">開く</a>` : ''}
            </div>
          </div>`;
      })
      .join('');

    const upcomingHtml = upcoming.length
      ? upcoming
          .map((item) => {
            const gcal = buildGCalUrl({
              title: item.title,
              date: item.date,
              time: item.time,
              location: item.location,
              details: item.note || item.sub
            });
            return `
              <div class="entry-card ${item.accent}">
                <div class="entry-top">
                  <div class="entry-badges">
                    <span class="badge ${item.badgeClass}">${esc(item.badgeLabel)}</span>
                    <span class="badge badge-neutral">${formatDateJa(item.date)}${item.time ? ' ' + esc(item.time) : ''}</span>
                  </div>
                  ${countdownBadge(item.date)}
                </div>
                <div class="entry-title">${esc(item.title)}</div>
                <div class="entry-meta"><span>${esc(item.sub)}</span></div>
                <div class="entry-actions">
                  ${gcal ? `<a class="btn btn-xs btn-ghost" href="${esc(gcal)}" target="_blank" rel="noopener noreferrer">Googleカレンダー</a>` : ''}
                  <button type="button" class="btn btn-xs btn-ghost" data-action="go-tab" data-tab="${item.kind === 'game' ? 'sports' : 'live'}">詳細を見る</button>
                </div>
              </div>`;
          })
          .join('')
      : `<div class="empty-state">直近の予定はまだありません。LIVEや中日・レイカーズの試合を登録しよう！</div>`;

    return `
      <div class="home-welcome"><span>YOUR PERSONAL FAN UNIVERSE</span><strong>好きが、次のワクワクになる。</strong><small>乃木坂46 × DRAGONS × LAKERS × MUSIC</small></div>
      <!-- 1. Points -> Next LIVE/Game Fund Goal Meter -->
      <section class="card goal-hero">
        <div class="goal-top">
          <div>
            <span class="goal-eyebrow">ポイ活 → 推し遠征・観戦ファンド</span>
            <h2 class="goal-name">${esc(appState.goal.title)}</h2>
          </div>
          <button type="button" class="btn btn-xs btn-glass" data-action="edit-goal">目標編集</button>
        </div>
        <div class="goal-amount-row">
          <div class="goal-current">${formatYen(fund.currentYen)}<small>/ ${formatYen(fund.targetYen)}</small></div>
          <div class="goal-target">${fund.pct}% 達成</div>
        </div>
        <div class="progress-track" role="progressbar" aria-valuenow="${fund.pct}" aria-valuemin="0" aria-valuemax="100">
          <div class="progress-fill" style="width:${fund.pct}%"></div>
        </div>
        <div class="goal-foot">
          <span>${fund.remain > 0 ? `目標まであと ${formatYen(fund.remain)}` : '目標達成！次の遠征へGO！'}</span>
          <button type="button" class="btn btn-xs btn-glass" data-action="open-poi-entry-modal" data-entry-type="earn">+ ポイント記録</button>
        </div>
        <div class="milestones" aria-label="目標マイルストーン（目安）">
          ${milestones.map(m => `<div class="milestone ${fund.currentYen >= m.yen ? 'reached' : ''}"><span>${fund.currentYen >= m.yen ? '✓' : '☆'}</span><strong>${esc(m.name)}</strong><small>${formatYen(m.yen)}</small></div>`).join('')}
        </div>
        <p style="font-size:10px;opacity:.85;margin:7px 0 0">金額は目安。残高と交換額から出費を差し引いて表示します。</p>
        <div class="goal-stats-grid">
          <div class="goal-stat">
            <div class="goal-stat-label">${macro ? esc(macro.name) : '保有合計'}</div>
            <div class="goal-stat-val">${macro ? formatPt(macro.balancePt) : formatPt(getTotalPoiPt())}</div>
          </div>
          <div class="goal-stat">
            <div class="goal-stat-label">今月の獲得</div>
            <div class="goal-stat-val">+${formatYen(thisMonthYen)}</div>
          </div>
          <div class="goal-stat">
            <div class="goal-stat-label">ポイ活継続</div>
            <div class="goal-stat-val">${streak}日連続</div>
          </div>
        </div>
      </section>

      ${warningHtml}

      <!-- 2. Chunichi Dragons Prominent Dashboard Card -->
      <section class="card dragons-hero">
        <div class="card-header" style="margin-bottom:4px;">
          <div>
            <h2 class="card-title" style="color:#fff;">中日ドラゴンズ 現地観戦トラッカー</h2>
            <p class="card-sub" style="color:rgba(255,255,255,0.85);">バンテリンドーム ナゴヤ ${dragons.domeW}勝${dragons.domeL}敗${dragons.domeD ? dragons.domeD + '分' : ''} ・ ${esc(dragons.streakText)}</p>
          </div>
          <button type="button" class="btn btn-xs btn-glass" data-action="open-game-modal" data-preset-team="中日ドラゴンズ">+ 観戦記録</button>
        </div>
        <div class="dragons-record-grid">
          <div class="record-box">
            <div class="record-num">${dragons.wins}</div>
            <div class="record-lbl">現地勝</div>
          </div>
          <div class="record-box">
            <div class="record-num">${dragons.losses}</div>
            <div class="record-lbl">現地敗</div>
          </div>
          <div class="record-box">
            <div class="record-num">${dragons.draws}</div>
            <div class="record-lbl">引分</div>
          </div>
          <div class="record-box">
            <div class="record-num">${dragons.winPct}</div>
            <div class="record-lbl">現地勝率</div>
          </div>
        </div>
        <div class="btn-row">
          <a class="btn btn-xs btn-glass" href="https://dragons.jp/game/schedule/" target="_blank" rel="noopener noreferrer">試合日程</a>
          <a class="btn btn-xs btn-glass" href="https://dragons.jp/ticket/" target="_blank" rel="noopener noreferrer">チケット</a>
          <a class="btn btn-xs btn-glass" href="https://www.youtube.com/@CHUNICHI_DRAGONS" target="_blank" rel="noopener noreferrer">公式YouTube</a>
          <button type="button" class="btn btn-xs btn-glass" data-action="go-tab" data-tab="sports">試合タブへ →</button>
        </div>
      </section>

      <!-- Daily quest is based only on actual user check-ins. -->
      <section class="card quest-card">
        <div class="mission-banner"><span>DAILY FAN QUEST</span><strong>Lv.${level}　推し活 × ポイ活クエスト</strong><small>チェックを10回達成するごとにレベルアップ！</small></div>
        <div class="quest-meter"><div style="width:${(xp % 10)*10}%"></div></div>
        <div style="font-size:11px;margin-top:5px">次のレベルまで ${10 - xp % 10} 回 ・ ${streak}日連続</div>
      </section>
      <!-- 3. Today's Poi Routine (Macromill Focus) -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">今日のポイ活ルーティン</h2>
            <p class="card-sub">完了 ${doneIds.length} / ${appState.poiRoutines.length}（日付変更で毎日リセット）</p>
          </div>
          <a class="btn btn-xs btn-poi" href="https://monitor.macromill.com/" target="_blank" rel="noopener noreferrer">マクロミルを開く</a>
        </div>
        <div class="routine-list">
          ${routineHtml || '<div class="empty-state">ルーティンがありません</div>'}
        </div>
      </section>

      <!-- 4. Upcoming Events Countdown -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">直近のLIVE・試合カウントダウン</h2>
            <p class="card-sub">Lakers 視聴記録 ${lakers.wins}勝${lakers.losses}敗${lakers.nextGame ? ` ・ 次戦 ${formatDateJa(lakers.nextGame.date)}` : ''}</p>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-xs btn-ghost" data-action="open-live-modal">+ LIVE</button>
            <button type="button" class="btn btn-xs btn-ghost" data-action="open-game-modal">+ 試合</button>
          </div>
        </div>
        <div class="item-list">
          ${upcomingHtml}
        </div>
      </section>

      <!-- 5. Quick Hub Links -->
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">推し公式ショートカット</h2>
        </div>
        <div class="link-grid">
          <a class="link-tile" href="${NOGI_APP_URL}" target="_blank" rel="noopener noreferrer">
            <span class="tile-dot" style="background:#742581;">乃</span>
            <span class="tile-text">NOGI OSHI<span class="tile-sub">既存の乃木坂アプリ</span></span>
          </a>
          <a class="link-tile" href="https://monitor.macromill.com/" target="_blank" rel="noopener noreferrer">
            <span class="tile-dot" style="background:#059669;">M</span>
            <span class="tile-text">マクロミル<span class="tile-sub">アンケート回答・交換</span></span>
          </a>
          <a class="link-tile" href="https://dragons.jp/" target="_blank" rel="noopener noreferrer">
            <span class="tile-dot" style="background:#003580;">竜</span>
            <span class="tile-text">中日ドラゴンズ<span class="tile-sub">公式・日程・チケット</span></span>
          </a>
          <a class="link-tile" href="https://www.nba.com/lakers/schedule" target="_blank" rel="noopener noreferrer">
            <span class="tile-dot" style="background:#552583;">LA</span>
            <span class="tile-text">LAレイカーズ<span class="tile-sub">NBA公式スケジュール</span></span>
          </a>
          <a class="link-tile" href="https://www.yuuriweb.com/" target="_blank" rel="noopener noreferrer">
            <span class="tile-dot" style="background:#d97706;">優</span>
            <span class="tile-text">優里 Official<span class="tile-sub">ライブ・最新情報</span></span>
          </a>
          <a class="link-tile" href="https://novelbright.jp/" target="_blank" rel="noopener noreferrer">
            <span class="tile-dot" style="background:#0284c7;">NB</span>
            <span class="tile-text">Novelbright<span class="tile-sub">ツアー・FC公式</span></span>
          </a>
          <a class="link-tile" href="https://www.youtube.com/channel/UCRxPrFmRHsXGWfAyE6oqrPQ" target="_blank" rel="noopener noreferrer">
            <span class="tile-dot" style="background:#dc2626;">コ</span>
            <span class="tile-text">コムドット<span class="tile-sub">公式YouTube</span></span>
          </a>
          <a class="link-tile" href="https://www.youtube.com/channel/UCf2cN9o0ndPwqA3wZLFj_NQ" target="_blank" rel="noopener noreferrer">
            <span class="tile-dot" style="background:#e11d48;">エ</span>
            <span class="tile-text">エスポワール<span class="tile-sub">公式YouTube</span></span>
          </a>
        </div>
      </section>
    `;
  }

  // ---------- Rendering: LIVE & MUSIC ----------
  function renderLive() {
    const filters = ['すべて', '優里', '乃木坂46', 'Novelbright', 'その他'];
    const filtered = appState.lives
      .filter((l) => uiState.liveFilter === 'すべて' || l.artist === uiState.liveFilter)
      .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));

    const attended = appState.lives.filter((l) => l.status === '参戦済').length;
    const upcomingCnt = appState.lives.filter((l) => !['参戦済', '落選'].includes(l.status)).length;
    const totalCost = appState.lives
      .filter((l) => l.status !== '落選')
      .reduce((s, l) => s + (Number(l.cost) || 0), 0);

    const listHtml = filtered.length
      ? filtered
          .map((l) => {
            const gcal = buildGCalUrl({
              title: `LIVE: ${l.artist} ${l.title}`,
              date: l.date,
              time: l.time,
              location: l.venue,
              details: `${l.seat ? '席種: ' + l.seat + '\n' : ''}${l.note || ''}`
            });
            const extUrl = safeUrl(l.url);
            const statusClass =
              l.status === '当選(未入金)'
                ? 'badge-danger'
                : l.status === '抽選中'
                ? 'badge-warn'
                : l.status === '発券済' || l.status === '参戦済'
                ? 'badge-poi'
                : 'badge-neutral';
            return `
              <article class="entry-card ${artistAccent(l.artist)}">
                <div class="entry-top">
                  <div class="entry-badges">
                    <span class="badge ${artistBadge(l.artist)}">${esc(l.artist)}</span>
                    <span class="badge ${statusClass}">${esc(l.status)}</span>
                  </div>
                  ${countdownBadge(l.date)}
                </div>
                <h3 class="entry-title">${esc(l.title)}</h3>
                <div class="entry-meta">
                  <span>日時: ${formatDateJa(l.date)}${l.time ? ' ' + esc(l.time) : ''}</span>
                  ${l.venue ? `<span>会場: ${esc(l.venue)}</span>` : ''}
                  ${l.seat ? `<span>座席: ${esc(l.seat)}</span>` : ''}
                  ${Number(l.cost) > 0 ? `<span>予算/費用: ${formatYen(l.cost)}</span>` : ''}
                  ${l.deadline ? `<span>締切/当落: ${formatDateJa(l.deadline)}</span>` : ''}
                </div>
                ${l.note ? `<p class="entry-note">${esc(l.note)}</p>` : ''}
                <div class="entry-actions">
                  ${gcal ? `<a class="btn btn-xs btn-ghost" href="${esc(gcal)}" target="_blank" rel="noopener noreferrer">Googleカレンダー</a>` : ''}
                  ${extUrl ? `<a class="btn btn-xs btn-ghost" href="${esc(extUrl)}" target="_blank" rel="noopener noreferrer">公式/詳細</a>` : ''}
                  <button type="button" class="btn btn-xs btn-ghost" data-action="edit-live" data-id="${esc(l.id)}">編集</button>
                  <button type="button" class="btn btn-xs btn-danger" data-action="delete-live" data-id="${esc(l.id)}">削除</button>
                </div>
              </article>`;
          })
          .join('')
      : `<div class="empty-state">該当するLIVE予定がありません。「+ LIVEを追加」から登録できます。</div>`;

    return `
      <div class="section-bar">
        <h2 class="section-heading">音楽・LIVE・チケット管理</h2>
        <button type="button" class="btn btn-sm btn-primary" data-action="open-live-modal">+ LIVEを追加</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-box">
          <div class="kpi-val">${upcomingCnt}</div>
          <div class="kpi-lbl">予定・抽選中</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-val">${attended}</div>
          <div class="kpi-lbl">参戦済</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-val" style="font-size:15px;">${formatYen(totalCost)}</div>
          <div class="kpi-lbl">LIVE予算計</div>
        </div>
      </div>

      <!-- Nogizaka46 Companion Link Banner -->
      <section class="card nogi-banner">
        <div>
          <div style="font-size:11px;font-weight:700;opacity:0.9;">乃木坂46 専用アプリ連携</div>
          <div style="font-size:15px;font-weight:800;margin-top:2px;">NOGI OSHI を開く</div>
          <div style="font-size:11px;opacity:0.86;margin-top:2px;">メンバー日程・ミーグリ・生写真・ラジオはこちら</div>
        </div>
        <a class="btn btn-sm btn-glass" href="${NOGI_APP_URL}" target="_blank" rel="noopener noreferrer">開く →</a>
      </section>

      <div class="chip-row" role="tablist" aria-label="アーティスト絞り込み">
        ${filters
          .map(
            (f) =>
              `<button type="button" class="chip ${uiState.liveFilter === f ? 'active' : ''}" data-action="filter-live" data-value="${esc(f)}">${esc(f)}</button>`
          )
          .join('')}
      </div>

      <div class="item-list">
        ${listHtml}
      </div>

      <section class="card">
        <div class="card-header"><h3 class="card-title">アーティスト公式＆メディア</h3></div>
        <div class="btn-row">
          <a class="btn btn-xs btn-ghost" href="https://www.yuuriweb.com/" target="_blank" rel="noopener noreferrer">優里 公式</a>
          <a class="btn btn-xs btn-ghost" href="https://www.youtube.com/channel/UC7MvTslTWkE1HKNYkXiGv1Q" target="_blank" rel="noopener noreferrer">優里ちゃんねる</a>
          <a class="btn btn-xs btn-ghost" href="https://novelbright.jp/" target="_blank" rel="noopener noreferrer">Novelbright 公式</a>
          <a class="btn btn-xs btn-ghost" href="https://www.youtube.com/@Novelbright" target="_blank" rel="noopener noreferrer">Novelbright YT</a>
          <a class="btn btn-xs btn-ghost" href="https://www.nogizaka46.com/" target="_blank" rel="noopener noreferrer">乃木坂46 公式</a>
          <a class="btn btn-xs btn-ghost" href="https://music.youtube.com/search?q=46%E3%83%A9%E3%82%B8%E3%82%AAfanclubs" target="_blank" rel="noopener noreferrer">46ラジオ (YTM)</a>
          <a class="btn btn-xs btn-ghost" href="https://b23.tv/x0JIjby" target="_blank" rel="noopener noreferrer">スター誕生 (Bilibili)</a>
        </div>
      </section>
    `;
  }

  // ---------- Rendering: SPORTS (Chunichi Dragons + NBA Lakers) ----------
  function renderSports() {
    const dragons = getDragonsStats();
    const lakers = getLakersStats();
    const filters = ['すべて', '中日ドラゴンズ', 'LAレイカーズ', 'その他'];
    const filtered = appState.games
      .filter((g) => uiState.sportsFilter === 'すべて' || g.team === uiState.sportsFilter)
      .sort((a, b) => {
        // Upcoming soonest first, then past newest first
        const aUp = a.result === '予定' ? 0 : 1;
        const bUp = b.result === '予定' ? 0 : 1;
        if (aUp !== bUp) return aUp - bUp;
        if (aUp === 0) return (a.date || '').localeCompare(b.date || '');
        return (b.date || '').localeCompare(a.date || '');
      });

    const listHtml = filtered.length
      ? filtered
          .map((g) => {
            const isD = g.team === '中日ドラゴンズ';
            const isL = g.team === 'LAレイカーズ';
            const accent = isD ? 'accent-dragons' : isL ? 'accent-lakers' : 'accent-nb';
            const teamBadge = isD ? 'badge-dragons' : isL ? 'badge-lakers' : 'badge-neutral';
            const resBadge =
              g.result === 'WIN'
                ? '<span class="badge badge-win">WIN 勝利</span>'
                : g.result === 'LOSE'
                ? '<span class="badge badge-lose">LOSE</span>'
                : g.result === 'DRAW'
                ? '<span class="badge badge-draw">DRAW 引分</span>'
                : '<span class="badge badge-warn">観戦予定</span>';
            const gcal = buildGCalUrl({
              title: `${g.team} vs ${g.opponent}`,
              date: g.date,
              time: g.time,
              location: g.venue,
              details: `${g.attendance}${g.seat ? ' / 座席: ' + g.seat : ''}\n${g.note || ''}`
            });
            return `
              <article class="entry-card ${accent}">
                <div class="entry-top">
                  <div class="entry-badges">
                    <span class="badge ${teamBadge}">${esc(g.team)}</span>
                    ${resBadge}
                    <span class="badge badge-neutral">${esc(g.attendance)}</span>
                  </div>
                  ${g.result === '予定' ? countdownBadge(g.date) : `<span class="badge badge-neutral">${formatDateJa(g.date)}</span>`}
                </div>
                <h3 class="entry-title">vs ${esc(g.opponent)} ${g.score ? `（${esc(g.score)}）` : ''}</h3>
                <div class="entry-meta">
                  <span>日時: ${formatDateJa(g.date)}${g.time ? ' ' + esc(g.time) : ''}</span>
                  ${g.venue ? `<span>球場/会場: ${esc(g.venue)}</span>` : ''}
                  ${g.seat ? `<span>席: ${esc(g.seat)}</span>` : ''}
                  ${Number(g.cost) > 0 ? `<span>観戦費: ${formatYen(g.cost)}</span>` : ''}
                </div>
                ${g.mvp ? `<div class="entry-meta" style="margin-top:4px;"><span>注目/MVP: <strong>${esc(g.mvp)}</strong></span></div>` : ''}
                ${g.note ? `<p class="entry-note">${esc(g.note)}</p>` : ''}
                <div class="entry-actions">
                  ${gcal ? `<a class="btn btn-xs btn-ghost" href="${esc(gcal)}" target="_blank" rel="noopener noreferrer">Googleカレンダー</a>` : ''}
                  <button type="button" class="btn btn-xs btn-ghost" data-action="edit-game" data-id="${esc(g.id)}">編集</button>
                  <button type="button" class="btn btn-xs btn-danger" data-action="delete-game" data-id="${esc(g.id)}">削除</button>
                </div>
              </article>`;
          })
          .join('')
      : `<div class="empty-state">試合ログがまだありません。バンテリンドーム現地観戦やLakers戦を追加しよう！</div>`;

    return `
      <!-- Chunichi Dragons Prominent Section -->
      <section class="card dragons-hero">
        <div class="card-header" style="margin-bottom:4px;">
          <div>
            <h2 class="card-title" style="color:#fff;">中日ドラゴンズ 観戦ダッシュボード</h2>
            <p class="card-sub" style="color:rgba(255,255,255,0.88);">バンテリンドーム ナゴヤ通算 ${dragons.domeW}勝${dragons.domeL}敗${dragons.domeD ? dragons.domeD + '分' : ''} ・ ${esc(dragons.streakText)}</p>
          </div>
          <button type="button" class="btn btn-xs btn-glass" data-action="open-game-modal" data-preset-team="中日ドラゴンズ">+ 中日戦を追加</button>
        </div>
        <div class="dragons-record-grid">
          <div class="record-box">
            <div class="record-num">${dragons.wins}</div>
            <div class="record-lbl">現地WIN</div>
          </div>
          <div class="record-box">
            <div class="record-num">${dragons.losses}</div>
            <div class="record-lbl">現地LOSE</div>
          </div>
          <div class="record-box">
            <div class="record-num">${dragons.draws}</div>
            <div class="record-lbl">DRAW</div>
          </div>
          <div class="record-box">
            <div class="record-num">${dragons.winPct}</div>
            <div class="record-lbl">現地勝率</div>
          </div>
        </div>
        ${
          dragons.nextGame
            ? `<div style="background:rgba(255,255,255,0.14);border-radius:10px;padding:8px 10px;font-size:12px;margin-bottom:10px;">
                次の現地/観戦予定：<strong>${formatDateJa(dragons.nextGame.date)} vs ${esc(dragons.nextGame.opponent)}</strong>（${esc(dragons.nextGame.venue)}）
              </div>`
            : ''
        }
        <div class="btn-row">
          <a class="btn btn-xs btn-glass" href="https://dragons.jp/" target="_blank" rel="noopener noreferrer">ドラゴンズ公式</a>
          <a class="btn btn-xs btn-glass" href="https://dragons.jp/game/schedule/" target="_blank" rel="noopener noreferrer">試合日程・結果</a>
          <a class="btn btn-xs btn-glass" href="https://dragons.jp/ticket/" target="_blank" rel="noopener noreferrer">チケット購入</a>
          <a class="btn btn-xs btn-glass" href="https://www.youtube.com/@CHUNICHI_DRAGONS" target="_blank" rel="noopener noreferrer">公式YouTube</a>
        </div>
      </section>

      <!-- NBA LA Lakers Card -->
      <section class="card lakers-hero">
        <div class="lakers-gold-bar" aria-hidden="true"></div>
        <div class="card-header" style="margin-bottom:6px;">
          <div>
            <h2 class="card-title" style="color:#fff;">NBA ロサンゼルス・レイカーズ</h2>
            <p class="card-sub" style="color:rgba(255,255,255,0.86);">記録 ${lakers.wins}勝${lakers.losses}敗${lakers.nextGame ? ` ・ 次戦 ${formatDateJa(lakers.nextGame.date)} vs ${esc(lakers.nextGame.opponent)}` : ''}</p>
          </div>
          <button type="button" class="btn btn-xs btn-lakers" data-action="open-game-modal" data-preset-team="LAレイカーズ">+ Lakers追加</button>
        </div>
        <div class="btn-row">
          <a class="btn btn-xs btn-glass" href="https://www.nba.com/lakers" target="_blank" rel="noopener noreferrer">Lakers公式</a>
          <a class="btn btn-xs btn-glass" href="https://www.nba.com/lakers/schedule" target="_blank" rel="noopener noreferrer">NBA試合日程</a>
          <a class="btn btn-xs btn-glass" href="https://www.youtube.com/@lakers" target="_blank" rel="noopener noreferrer">Lakers YouTube</a>
        </div>
      </section>

      <div class="section-bar">
        <h3 class="section-heading">試合予定・現地観戦ログ</h3>
        <button type="button" class="btn btn-sm btn-primary" data-action="open-game-modal">+ 試合を追加</button>
      </div>

      <div class="chip-row" role="tablist" aria-label="チーム絞り込み">
        ${filters
          .map(
            (f) =>
              `<button type="button" class="chip ${uiState.sportsFilter === f ? 'active' : ''}" data-action="filter-sports" data-value="${esc(f)}">${esc(f)}</button>`
          )
          .join('')}
      </div>

      <div class="item-list">
        ${listHtml}
      </div>
    `;
  }

  // ---------- Rendering: YOUTUBE / VIDEOS ----------
  function renderYouTube() {
    const filters = ['すべて', '未視聴', 'お気に入り', 'コムドット', 'エスポワール・トライブ', '中日ドラゴンズ公式'];
    const filtered = appState.videos.filter((v) => {
      if (uiState.videoFilter === 'すべて') return true;
      if (uiState.videoFilter === '未視聴') return v.status === '未視聴';
      if (uiState.videoFilter === 'お気に入り') return !!v.favorite;
      return v.channel === uiState.videoFilter;
    });

    const channelCards = appState.channels
      .map((ch) => {
        const link = safeUrl(ch.url);
        return `
          <div class="channel-card">
            <div class="channel-head">
              <span class="channel-avatar" style="background:${esc(ch.color || '#dc2626')};">${esc(ch.badge || 'YT')}</span>
              <div style="min-width:0;">
                <div class="channel-name">${esc(ch.name)}</div>
                <div class="channel-tag">${esc(ch.group)}</div>
              </div>
            </div>
            <div class="btn-row" style="margin-top:auto;">
              ${link ? `<a class="btn btn-xs btn-primary" style="flex:1;background:${esc(ch.color || '#dc2626')};" href="${esc(link)}" target="_blank" rel="noopener noreferrer">開く</a>` : ''}
              ${ch.custom ? `<button type="button" class="btn btn-xs btn-danger" data-action="delete-channel" data-id="${esc(ch.id)}">削除</button>` : ''}
            </div>
          </div>`;
      })
      .join('');

    const videoListHtml = filtered.length
      ? filtered
          .map((v) => {
            const link = safeUrl(v.url);
            return `
              <article class="entry-card accent-yt">
                <div class="entry-top">
                  <div class="entry-badges">
                    <span class="badge badge-yt">${esc(v.channel)}</span>
                    <span class="badge ${v.status === '視聴済' ? 'badge-poi' : 'badge-warn'}">${esc(v.status)}</span>
                  </div>
                  <button type="button" class="star-btn" data-action="toggle-video-fav" data-id="${esc(v.id)}" aria-label="お気に入り切替" title="お気に入り">
                    ${v.favorite ? '★' : '☆'}
                  </button>
                </div>
                <h3 class="entry-title">${esc(v.title)}</h3>
                ${v.note ? `<p class="entry-note">${esc(v.note)}</p>` : ''}
                <div class="entry-actions">
                  ${link ? `<a class="btn btn-xs btn-primary" style="background:#dc2626;" href="${esc(link)}" target="_blank" rel="noopener noreferrer">動画を開く</a>` : ''}
                  <button type="button" class="btn btn-xs btn-ghost" data-action="toggle-video-status" data-id="${esc(v.id)}">${v.status === '視聴済' ? '未視聴に戻す' : '視聴済にする'}</button>
                  <button type="button" class="btn btn-xs btn-ghost" data-action="edit-video" data-id="${esc(v.id)}">編集</button>
                  <button type="button" class="btn btn-xs btn-danger" data-action="delete-video" data-id="${esc(v.id)}">削除</button>
                </div>
              </article>`;
          })
          .join('')
      : `<div class="empty-state">動画リストがありません。「+ 動画を追加」で神回やあとで見る動画を保存しよう！</div>`;

    return `
      <div class="section-bar">
        <h2 class="section-heading">推しチャンネルハブ</h2>
        <button type="button" class="btn btn-sm btn-ghost" data-action="open-channel-modal">+ ch追加</button>
      </div>

      <div class="channel-grid">
        ${channelCards}
      </div>

      <div class="section-bar" style="margin-top:4px;">
        <h3 class="section-heading">あとで見る・神回メモ</h3>
        <button type="button" class="btn btn-sm btn-primary" style="background:#dc2626;" data-action="open-video-modal">+ 動画を追加</button>
      </div>

      <div class="chip-row">
        ${filters
          .map(
            (f) =>
              `<button type="button" class="chip ${uiState.videoFilter === f ? 'active' : ''}" data-action="filter-video" data-value="${esc(f)}">${esc(f)}</button>`
          )
          .join('')}
      </div>

      <div class="item-list">
        ${videoListHtml}
      </div>
    `;
  }

  // ---------- Rendering: POI-KATSU (Macromill + Multi-Site + Goal + Expenses) ----------
  function renderPoi() {
    const fund = getFundProgress();
    const totalYen = getTotalPoiYen();
    const thisMonthYen = getThisMonthEarnedYen();
    const totalEarned = getTotalEarnedYen();
    const totalExpense = getTotalExpenseYen();
    const recoveryPct = totalExpense > 0 ? Math.min(999, Math.round((totalEarned / totalExpense) * 100)) : 0;
    const today = todayStr();
    const doneIds = appState.routineLogs[today] || [];
    const streak = getRoutineStreak();
    const warnings = getExpiryWarnings();

    // Monthly bar chart (last 6 months)
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
      const val = appState.poiEntries
        .filter((e) => e.type === 'earn' && getMonthKey(e.date) === ym)
        .reduce((s, e) => s + (Number(e.yen) || Number(e.points) || 0), 0);
      months.push({ ym, label: `${d.getMonth() + 1}月`, val });
    }
    const maxMonth = Math.max(100, ...months.map((m) => m.val));

    const chartHtml = months
      .map((m) => {
        const h = Math.max(4, Math.round((m.val / maxMonth) * 100));
        return `
          <div class="chart-col">
            <div class="chart-val">${m.val > 0 ? m.val.toLocaleString('ja-JP') : '0'}</div>
            <div class="chart-bar-wrap"><div class="chart-bar" style="height:${h}%"></div></div>
            <div class="chart-lbl">${m.label}</div>
          </div>`;
      })
      .join('');

    const sitesHtml = appState.poiSites
      .map((s) => {
        const rate = Number(s.yenRate) > 0 ? Number(s.yenRate) : 1;
        const yenVal = Math.round((Number(s.balancePt) || 0) * rate);
        const daysLeft = s.expiryDate ? daysFromToday(s.expiryDate) : null;
        const expBadge =
          daysLeft === null
            ? ''
            : daysLeft <= 14
            ? `<span class="badge badge-danger">期限あと${daysLeft}日</span>`
            : daysLeft <= 60
            ? `<span class="badge badge-warn">期限あと${daysLeft}日</span>`
            : `<span class="badge badge-neutral">期限 ${formatDateJa(s.expiryDate)}</span>`;
        const link = safeUrl(s.url);
        return `
          <article class="entry-card accent-poi">
            <div class="entry-top">
              <div class="entry-badges">
                <span class="badge badge-poi">${s.isPrimary ? 'メイン' : 'サブサイト'}</span>
                ${expBadge}
              </div>
              <strong style="font-size:16px;color:var(--poi);">${formatPt(s.balancePt)}</strong>
            </div>
            <h3 class="entry-title">${esc(s.name)} <small style="font-weight:600;color:var(--text-sub);">(${formatYen(yenVal)}相当)</small></h3>
            ${s.expiryNote ? `<div class="entry-meta"><span>${esc(s.expiryNote)}</span></div>` : ''}
            <div class="entry-actions">
              ${link ? `<a class="btn btn-xs btn-poi" href="${esc(link)}" target="_blank" rel="noopener noreferrer">サイトを開く</a>` : ''}
              <button type="button" class="btn btn-xs btn-ghost" data-action="open-poi-entry-modal" data-entry-type="earn" data-site-id="${esc(s.id)}">+ 獲得記録</button>
              <button type="button" class="btn btn-xs btn-ghost" data-action="edit-poi-site" data-id="${esc(s.id)}">残高/期限編集</button>
              ${appState.poiSites.length > 1 ? `<button type="button" class="btn btn-xs btn-danger" data-action="delete-poi-site" data-id="${esc(s.id)}">削除</button>` : ''}
            </div>
          </article>`;
      })
      .join('');

    const routinesHtml = appState.poiRoutines
      .map((rt) => {
        const done = doneIds.includes(rt.id);
        const link = safeUrl(rt.url);
        return `
          <div class="routine-item ${done ? 'done' : ''}">
            <div class="routine-left" data-action="toggle-routine" data-id="${esc(rt.id)}" role="button" tabindex="0">
              <span class="check-circle">${done ? '✓' : ''}</span>
              <div>
                <div class="routine-title">${esc(rt.title)}</div>
                <div class="routine-meta">${esc(rt.siteName)}${Number(rt.estPt) > 0 ? ` ・ 目安 +${Number(rt.estPt)}pt` : ''}</div>
              </div>
            </div>
            <div class="btn-row">
              ${link ? `<a class="btn btn-xs btn-ghost" href="${esc(link)}" target="_blank" rel="noopener noreferrer">開く</a>` : ''}
              <button type="button" class="btn btn-xs btn-danger" data-action="delete-routine" data-id="${esc(rt.id)}" aria-label="削除">×</button>
            </div>
          </div>`;
      })
      .join('');

    const entries = [...appState.poiEntries]
      .filter((e) => uiState.poiSubTab === 'all' || e.type === uiState.poiSubTab)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const entriesHtml = entries.length
      ? entries
          .map((e) => {
            const isEarn = e.type === 'earn';
            const isExch = e.type === 'exchange';
            const label = isEarn ? 'ポイント獲得' : isExch ? 'ポイント交換' : 'LIVE/観戦出費';
            const badgeCls = isEarn ? 'badge-poi' : isExch ? 'badge-nb' : 'badge-danger';
            const amountText = isEarn
              ? `+${formatPt(e.points || e.yen)}`
              : isExch
              ? `交換 ${formatYen(e.yen || e.points)}`
              : `-${formatYen(e.yen)}`;
            return `
              <article class="entry-card ${isEarn ? 'accent-poi' : isExch ? 'accent-nb' : 'accent-yt'}">
                <div class="entry-top">
                  <div class="entry-badges">
                    <span class="badge ${badgeCls}">${label}</span>
                    <span class="badge badge-neutral">${formatDateJa(e.date)}</span>
                    ${e.siteName ? `<span class="badge badge-neutral">${esc(e.siteName)}</span>` : ''}
                  </div>
                  <strong style="font-size:14px;color:${isEarn ? 'var(--poi)' : isExch ? 'var(--nb)' : 'var(--danger)'};">${amountText}</strong>
                </div>
                <div class="entry-title" style="font-size:14px;">${esc(e.title)}</div>
                ${e.note ? `<p class="entry-note">${esc(e.note)}</p>` : ''}
                <div class="entry-actions">
                  <button type="button" class="btn btn-xs btn-ghost" data-action="edit-poi-entry" data-id="${esc(e.id)}">編集</button>
                  <button type="button" class="btn btn-xs btn-danger" data-action="delete-poi-entry" data-id="${esc(e.id)}">削除</button>
                </div>
              </article>`;
          })
          .join('')
      : `<div class="empty-state">履歴がまだありません。上のボタンからマクロミル獲得やLIVE出費を記録できます。</div>`;

    return `
      <!-- Fund Progress Summary -->
      <section class="card goal-hero">
        <div class="goal-top">
          <div>
            <span class="goal-eyebrow">マクロミル中心 ポイ活 → 推し資金</span>
            <h2 class="goal-name">${esc(appState.goal.title)}</h2>
          </div>
          <button type="button" class="btn btn-xs btn-glass" data-action="edit-goal">目標変更</button>
        </div>
        <div class="goal-amount-row">
          <div class="goal-current">${formatYen(fund.currentYen)}<small>/ ${formatYen(fund.targetYen)}</small></div>
          <div class="goal-target">${fund.pct}%</div>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${fund.pct}%"></div>
        </div>
        <p style="font-size:10px;opacity:.85;margin:7px 0 0">保有ポイントの円換算＋交換記録－出費記録。実際の口座残高とは連携しません。</p>
        <div class="goal-stats-grid">
          <div class="goal-stat">
            <div class="goal-stat-label">保有残高</div>
            <div class="goal-stat-val">${formatYen(totalYen)}</div>
          </div>
          <div class="goal-stat">
            <div class="goal-stat-label">今月獲得</div>
            <div class="goal-stat-val">+${formatYen(thisMonthYen)}</div>
          </div>
          <div class="goal-stat">
            <div class="goal-stat-label">出費カバー率</div>
            <div class="goal-stat-val">${totalExpense > 0 ? recoveryPct + '%' : '---'}</div>
          </div>
        </div>
      </section>

      ${
        warnings.length
          ? warnings
              .map(
                (w) => `
              <div class="alert-box ${w.days <= 14 ? 'danger' : ''}">
                <div><strong>有効期限ガード：${esc(w.site.name)}</strong><br>${
                  w.days < 0 ? '失効期限を過ぎています！' : `あと ${w.days} 日（${formatDateJa(w.site.expiryDate)}）`
                }</div>
                <button type="button" class="btn btn-xs btn-ghost" data-action="edit-poi-site" data-id="${esc(w.site.id)}">更新</button>
              </div>`
              )
              .join('')
          : ''
      }

      <!-- Quick Action Bar -->
      <div class="btn-row">
        <button type="button" class="btn btn-sm btn-poi" style="flex:1;" data-action="open-poi-entry-modal" data-entry-type="earn">+ ポイント獲得</button>
        <button type="button" class="btn btn-sm btn-ghost" style="flex:1;" data-action="open-poi-entry-modal" data-entry-type="exchange">交換記録</button>
        <button type="button" class="btn btn-sm btn-danger" style="flex:1;" data-action="open-poi-entry-modal" data-entry-type="expense">- 遠征/出費</button>
      </div>

      <!-- Registered Point Sites -->
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">ポイントサイト残高＆失効ガード</h3>
            <p class="card-sub">残高・期限は手動入力。マクロミル以外も追加できます</p>
          </div>
          <button type="button" class="btn btn-xs btn-primary" data-action="open-poi-site-modal">+ サイト追加</button>
        </div>
        <div class="item-list">
          ${sitesHtml}
        </div>
      </section>

      <!-- Daily Routine -->
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">デイリールーティン（${streak}日連続）</h3>
            <p class="card-sub">今日 ${doneIds.length}/${appState.poiRoutines.length} 完了</p>
          </div>
          <button type="button" class="btn btn-xs btn-ghost" data-action="open-routine-modal">+ 項目追加</button>
        </div>
        <div class="routine-list">
          ${routinesHtml || '<div class="empty-state">ルーティン項目を追加できます</div>'}
        </div>
      </section>

      <!-- Monthly Chart -->
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">月別ポイント獲得推移（円換算）</h3>
            <p class="card-sub">累計獲得 ${formatYen(totalEarned)} ／ 記録済出費 ${formatYen(totalExpense)}</p>
          </div>
        </div>
        <div class="chart-bars" aria-label="直近6ヶ月のポイント獲得グラフ">
          ${chartHtml}
        </div>
      </section>

      <!-- History List -->
      <div class="section-bar">
        <h3 class="section-heading">獲得・交換・出費ログ</h3>
      </div>
      <div class="chip-row">
        <button type="button" class="chip ${uiState.poiSubTab === 'all' ? 'active' : ''}" data-action="filter-poi" data-value="all">すべて</button>
        <button type="button" class="chip ${uiState.poiSubTab === 'earn' ? 'active' : ''}" data-action="filter-poi" data-value="earn">獲得(+pt)</button>
        <button type="button" class="chip ${uiState.poiSubTab === 'exchange' ? 'active' : ''}" data-action="filter-poi" data-value="exchange">交換</button>
        <button type="button" class="chip ${uiState.poiSubTab === 'expense' ? 'active' : ''}" data-action="filter-poi" data-value="expense">LIVE/観戦出費</button>
      </div>
      <div class="item-list">
        ${entriesHtml}
      </div>
    `;
  }

  // ---------- Master Render ----------
  function render() {
    applyTheme();
    updateLiveDateHeader();

    const main = document.getElementById('main-content');
    if (!main) return;
    if (uiState.tab === 'home') main.innerHTML = renderHome();
    else if (uiState.tab === 'live') main.innerHTML = renderLive();
    else if (uiState.tab === 'sports') main.innerHTML = renderSports();
    else if (uiState.tab === 'youtube') main.innerHTML = renderYouTube();
    else if (uiState.tab === 'poi') main.innerHTML = renderPoi();

    document.querySelectorAll('.nav-item').forEach((btn) => {
      const active = btn.dataset.tab === uiState.tab;
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }

  // ---------- Modal System ----------
  function openModal(title, bodyHtml, onMount) {
    const overlay = document.getElementById('modal-overlay');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    overlay.classList.remove('hidden');
    if (typeof onMount === 'function') onMount(bodyEl);
  }

  function closeModal() {
    document.getElementById('modal-overlay').classList.add('hidden');
    document.getElementById('modal-body').innerHTML = '';
  }

  // ---------- Modal Forms ----------
  function openGoalModal() {
    const g = appState.goal;
    openModal(
      '遠征・観戦ファンド目標の設定',
      `
      <form id="form-goal">
        <div class="form-group">
          <label class="form-label" for="g-title">目標タイトル</label>
          <input class="form-input" id="g-title" name="title" required value="${esc(g.title)}" placeholder="例：次の優里LIVE＆バンテリンドーム遠征費">
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="g-target">目標金額（円）</label>
          <input class="form-input" id="g-target" name="targetYen" type="number" min="100" step="100" required value="${Number(g.targetYen) || 15000}">
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="g-note">メモ</label>
          <textarea class="form-textarea" id="g-note" name="note">${esc(g.note || '')}</textarea>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">キャンセル</button>
          <button type="submit" class="btn btn-poi">保存する</button>
        </div>
      </form>`,
      (body) => {
        body.querySelector('#form-goal').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          appState.goal = {
            title: String(fd.get('title') || '').trim() || '推し遠征・観戦資金',
            targetYen: Math.max(100, Number(fd.get('targetYen')) || 15000),
            note: String(fd.get('note') || '').trim()
          };
          saveState();
          closeModal();
          render();
          showToast('目標を更新しました');
        });
      }
    );
  }

  function openLiveModal(editId = null) {
    const item = editId ? appState.lives.find((l) => l.id === editId) : null;
    const artists = ['優里', '乃木坂46', 'Novelbright', 'その他'];
    const statuses = ['応募前', '抽選中', '当選(未入金)', '発券済', '参戦済', '落選'];
    openModal(
      item ? 'LIVE予定を編集' : 'LIVE・チケットを追加',
      `
      <form id="form-live">
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="l-artist">アーティスト</label>
            <select class="form-select" id="l-artist" name="artist">
              ${artists.map((a) => `<option value="${a}" ${item?.artist === a ? 'selected' : ''}>${a}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="l-status">ステータス</label>
            <select class="form-select" id="l-status" name="status">
              ${statuses.map((s) => `<option value="${s}" ${(item?.status || '応募前') === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="l-title">公演名・ツアー名</label>
          <input class="form-input" id="l-title" name="title" required value="${esc(item?.title || '')}" placeholder="例：アリーナツアー 名古屋公演">
        </div>
        <div class="form-row-2" style="margin-top:10px;">
          <div class="form-group">
            <label class="form-label" for="l-date">公演日</label>
            <input class="form-input" id="l-date" name="date" type="date" required value="${esc(item?.date || todayStr())}">
          </div>
          <div class="form-group">
            <label class="form-label" for="l-time">開演時刻</label>
            <input class="form-input" id="l-time" name="time" type="time" value="${esc(item?.time || '18:00')}">
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="l-venue">会場</label>
          <input class="form-input" id="l-venue" name="venue" value="${esc(item?.venue || '')}" placeholder="例：バンテリンドーム ナゴヤ / ポートメッセなごや">
        </div>
        <div class="form-row-2" style="margin-top:10px;">
          <div class="form-group">
            <label class="form-label" for="l-seat">席種・座席</label>
            <input class="form-input" id="l-seat" name="seat" value="${esc(item?.seat || '')}" placeholder="例：指定席 / アリーナ">
          </div>
          <div class="form-group">
            <label class="form-label" for="l-cost">チケット・遠征費(円)</label>
            <input class="form-input" id="l-cost" name="cost" type="number" min="0" value="${Number(item?.cost) || 0}">
          </div>
        </div>
        <div class="form-row-2" style="margin-top:10px;">
          <div class="form-group">
            <label class="form-label" for="l-deadline">申込締切 / 当落日</label>
            <input class="form-input" id="l-deadline" name="deadline" type="date" value="${esc(item?.deadline || '')}">
          </div>
          <div class="form-group">
            <label class="form-label" for="l-url">公式・チケットURL</label>
            <input class="form-input" id="l-url" name="url" type="url" value="${esc(item?.url || '')}" placeholder="https://...">
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="l-note">セトリ・感想・持ち物メモ</label>
          <textarea class="form-textarea" id="l-note" name="note">${esc(item?.note || '')}</textarea>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">キャンセル</button>
          <button type="submit" class="btn btn-primary">${item ? '更新する' : '追加する'}</button>
        </div>
      </form>`,
      (body) => {
        body.querySelector('#form-live').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const rec = {
            id: item ? item.id : uid('live'),
            artist: String(fd.get('artist')),
            status: String(fd.get('status')),
            title: String(fd.get('title') || '').trim(),
            date: String(fd.get('date') || ''),
            time: String(fd.get('time') || ''),
            venue: String(fd.get('venue') || '').trim(),
            seat: String(fd.get('seat') || '').trim(),
            cost: Math.max(0, Number(fd.get('cost')) || 0),
            deadline: String(fd.get('deadline') || ''),
            url: String(fd.get('url') || '').trim(),
            note: String(fd.get('note') || '').trim()
          };
          if (item) {
            appState.lives = appState.lives.map((l) => (l.id === item.id ? rec : l));
          } else {
            appState.lives.push(rec);
          }
          saveState();
          closeModal();
          render();
          showToast(item ? 'LIVE予定を更新しました' : 'LIVE予定を追加しました');
        });
      }
    );
  }

  function openGameModal(editId = null, presetTeam = null) {
    const item = editId ? appState.games.find((g) => g.id === editId) : null;
    const teamVal = item ? item.team : presetTeam || '中日ドラゴンズ';
    const defaultVenue = item
      ? item.venue
      : teamVal === '中日ドラゴンズ'
      ? 'バンテリンドーム ナゴヤ'
      : teamVal === 'LAレイカーズ'
      ? 'Crypto.com Arena (配信視聴)'
      : '';
    const defaultAtt = item
      ? item.attendance
      : teamVal === '中日ドラゴンズ'
      ? '現地観戦'
      : 'テレビ/配信視聴';
    const teams = ['中日ドラゴンズ', 'LAレイカーズ', 'その他'];
    const attendances = ['現地観戦', 'テレビ/配信視聴', '予定'];
    const results = ['予定', 'WIN', 'LOSE', 'DRAW'];

    openModal(
      item ? '試合・観戦ログを編集' : '試合予定・観戦ログを追加',
      `
      <form id="form-game">
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="gm-team">チーム</label>
            <select class="form-select" id="gm-team" name="team">
              ${teams.map((t) => `<option value="${t}" ${teamVal === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="gm-att">観戦スタイル</label>
            <select class="form-select" id="gm-att" name="attendance">
              ${attendances.map((a) => `<option value="${a}" ${defaultAtt === a ? 'selected' : ''}>${a}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="gm-opp">対戦相手</label>
          <input class="form-input" id="gm-opp" name="opponent" required value="${esc(item?.opponent || '')}" placeholder="例：阪神タイガース / Boston Celtics">
        </div>
        <div class="form-row-2" style="margin-top:10px;">
          <div class="form-group">
            <label class="form-label" for="gm-date">試合日</label>
            <input class="form-input" id="gm-date" name="date" type="date" required value="${esc(item?.date || todayStr())}">
          </div>
          <div class="form-group">
            <label class="form-label" for="gm-time">開始時刻(JST)</label>
            <input class="form-input" id="gm-time" name="time" type="time" value="${esc(item?.time || (teamVal === '中日ドラゴンズ' ? '18:00' : '11:30'))}">
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="gm-venue">球場・会場</label>
          <input class="form-input" id="gm-venue" name="venue" value="${esc(defaultVenue)}" placeholder="バンテリンドーム ナゴヤ">
        </div>
        <div class="form-row-2" style="margin-top:10px;">
          <div class="form-group">
            <label class="form-label" for="gm-res">勝敗結果</label>
            <select class="form-select" id="gm-res" name="result">
              ${results.map((r) => `<option value="${r}" ${(item?.result || '予定') === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="gm-score">スコア（任意）</label>
            <input class="form-input" id="gm-score" name="score" value="${esc(item?.score || '')}" placeholder="例：4 - 2">
          </div>
        </div>
        <div class="form-row-2" style="margin-top:10px;">
          <div class="form-group">
            <label class="form-label" for="gm-seat">座席・視聴方法</label>
            <input class="form-input" id="gm-seat" name="seat" value="${esc(item?.seat || '')}" placeholder="例：ライト外野 / 内野S">
          </div>
          <div class="form-group">
            <label class="form-label" for="gm-cost">観戦費(円)</label>
            <input class="form-input" id="gm-cost" name="cost" type="number" min="0" value="${Number(item?.cost) || 0}">
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="gm-mvp">先発・注目選手・MVP</label>
          <input class="form-input" id="gm-mvp" name="mvp" value="${esc(item?.mvp || '')}" placeholder="例：先発好投、決勝タイムリー">
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="gm-note">観戦メモ・感想</label>
          <textarea class="form-textarea" id="gm-note" name="note">${esc(item?.note || '')}</textarea>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">キャンセル</button>
          <button type="submit" class="btn btn-primary">${item ? '更新する' : '追加する'}</button>
        </div>
      </form>`,
      (body) => {
        const teamSel = body.querySelector('#gm-team');
        const venueInp = body.querySelector('#gm-venue');
        const attSel = body.querySelector('#gm-att');
        if (!item) {
          teamSel.addEventListener('change', () => {
            if (teamSel.value === '中日ドラゴンズ') {
              venueInp.value = 'バンテリンドーム ナゴヤ';
              attSel.value = '現地観戦';
            } else if (teamSel.value === 'LAレイカーズ') {
              venueInp.value = 'Crypto.com Arena (配信視聴)';
              attSel.value = 'テレビ/配信視聴';
            }
          });
        }
        body.querySelector('#form-game').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const rec = {
            id: item ? item.id : uid('game'),
            team: String(fd.get('team')),
            attendance: String(fd.get('attendance')),
            opponent: String(fd.get('opponent') || '').trim(),
            date: String(fd.get('date') || ''),
            time: String(fd.get('time') || ''),
            venue: String(fd.get('venue') || '').trim(),
            result: String(fd.get('result')),
            score: String(fd.get('score') || '').trim(),
            seat: String(fd.get('seat') || '').trim(),
            cost: Math.max(0, Number(fd.get('cost')) || 0),
            mvp: String(fd.get('mvp') || '').trim(),
            note: String(fd.get('note') || '').trim()
          };
          if (item) {
            appState.games = appState.games.map((g) => (g.id === item.id ? rec : g));
          } else {
            appState.games.push(rec);
          }
          saveState();
          closeModal();
          render();
          showToast(item ? '試合ログを更新しました' : '試合ログを追加しました');
        });
      }
    );
  }

  function openVideoModal(editId = null) {
    const item = editId ? appState.videos.find((v) => v.id === editId) : null;
    const chNames = Array.from(new Set([...appState.channels.map((c) => c.name), 'その他']));
    openModal(
      item ? '動画メモを編集' : 'あとで見る・神回動画を追加',
      `
      <form id="form-video">
        <div class="form-group">
          <label class="form-label" for="v-title">動画タイトル</label>
          <input class="form-input" id="v-title" name="title" required value="${esc(item?.title || '')}" placeholder="例：コムドット×エスポ コラボ神回">
        </div>
        <div class="form-row-2" style="margin-top:10px;">
          <div class="form-group">
            <label class="form-label" for="v-ch">チャンネル</label>
            <select class="form-select" id="v-ch" name="channel">
              ${chNames.map((n) => `<option value="${esc(n)}" ${item?.channel === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="v-st">視聴状態</label>
            <select class="form-select" id="v-st" name="status">
              <option value="未視聴" ${(item?.status || '未視聴') === '未視聴' ? 'selected' : ''}>未視聴</option>
              <option value="視聴済" ${item?.status === '視聴済' ? 'selected' : ''}>視聴済</option>
            </select>
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="v-url">YouTube / 動画URL</label>
          <input class="form-input" id="v-url" name="url" type="url" value="${esc(item?.url || '')}" placeholder="https://www.youtube.com/watch?v=...">
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="v-note">メモ・見どころ</label>
          <textarea class="form-textarea" id="v-note" name="note">${esc(item?.note || '')}</textarea>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">キャンセル</button>
          <button type="submit" class="btn btn-primary" style="background:#dc2626;">${item ? '更新する' : '追加する'}</button>
        </div>
      </form>`,
      (body) => {
        body.querySelector('#form-video').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const rec = {
            id: item ? item.id : uid('vid'),
            title: String(fd.get('title') || '').trim(),
            channel: String(fd.get('channel') || 'その他'),
            status: String(fd.get('status') || '未視聴'),
            url: String(fd.get('url') || '').trim(),
            note: String(fd.get('note') || '').trim(),
            favorite: item ? !!item.favorite : false,
            addedDate: item ? item.addedDate : todayStr()
          };
          if (item) {
            appState.videos = appState.videos.map((v) => (v.id === item.id ? rec : v));
          } else {
            appState.videos.unshift(rec);
          }
          saveState();
          closeModal();
          render();
          showToast(item ? '動画メモを更新しました' : '動画を追加しました');
        });
      }
    );
  }

  function openChannelModal() {
    openModal(
      '推しチャンネルを追加',
      `
      <form id="form-channel">
        <div class="form-group">
          <label class="form-label" for="ch-name">チャンネル名</label>
          <input class="form-input" id="ch-name" name="name" required placeholder="例：野球ハイライトch">
        </div>
        <div class="form-row-2" style="margin-top:10px;">
          <div class="form-group">
            <label class="form-label" for="ch-group">カテゴリ</label>
            <input class="form-input" id="ch-group" name="group" value="YouTube" placeholder="YouTuber / 野球 / 音楽">
          </div>
          <div class="form-group">
            <label class="form-label" for="ch-color">カラー</label>
            <input class="form-input" id="ch-color" name="color" type="color" value="#dc2626" style="padding:4px;">
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="ch-url">チャンネルURL</label>
          <input class="form-input" id="ch-url" name="url" type="url" required placeholder="https://www.youtube.com/...">
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">キャンセル</button>
          <button type="submit" class="btn btn-primary">追加する</button>
        </div>
      </form>`,
      (body) => {
        body.querySelector('#form-channel').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const name = String(fd.get('name') || '').trim();
          appState.channels.push({
            id: uid('ch'),
            name,
            group: String(fd.get('group') || 'YouTube').trim(),
            url: String(fd.get('url') || '').trim(),
            badge: name.slice(0, 2) || 'YT',
            color: String(fd.get('color') || '#dc2626'),
            custom: true
          });
          saveState();
          closeModal();
          render();
          showToast('チャンネルを追加しました');
        });
      }
    );
  }

  function openPoiSiteModal(editId = null) {
    const item = editId ? appState.poiSites.find((s) => s.id === editId) : null;
    openModal(
      item ? 'ポイントサイトを編集' : 'ポイントサイトを追加',
      `
      <form id="form-poi-site">
        <div class="form-group">
          <label class="form-label" for="ps-name">サイト名</label>
          <input class="form-input" id="ps-name" name="name" required value="${esc(item?.name || '')}" placeholder="例：マクロミル / モッピー / 楽天ポイント">
        </div>
        <div class="form-row-2" style="margin-top:10px;">
          <div class="form-group">
            <label class="form-label" for="ps-bal">現在の残高 (pt)</label>
            <input class="form-input" id="ps-bal" name="balancePt" type="number" min="0" required value="${Number(item?.balancePt) || 0}">
          </div>
          <div class="form-group">
            <label class="form-label" for="ps-rate">1ptあたりの円換算</label>
            <input class="form-input" id="ps-rate" name="yenRate" type="number" step="0.01" min="0.01" required value="${Number(item?.yenRate) || 1}">
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="ps-exp">失効・更新予定日（失効ガード用）</label>
          <input class="form-input" id="ps-exp" name="expiryDate" type="date" value="${esc(item?.expiryDate || '')}">
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="ps-note">交換条件・失効メモ</label>
          <input class="form-input" id="ps-note" name="expiryNote" value="${esc(item?.expiryNote || '')}" placeholder="例：500ptから銀行・PayPay交換可">
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="ps-url">サイトURL（任意）</label>
          <input class="form-input" id="ps-url" name="url" type="url" value="${esc(item?.url || '')}" placeholder="https://...">
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">キャンセル</button>
          <button type="submit" class="btn btn-poi">${item ? '更新する' : '追加する'}</button>
        </div>
      </form>`,
      (body) => {
        body.querySelector('#form-poi-site').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const rec = {
            id: item ? item.id : uid('site'),
            name: String(fd.get('name') || '').trim(),
            balancePt: Math.max(0, Number(fd.get('balancePt')) || 0),
            yenRate: Math.max(0.01, Number(fd.get('yenRate')) || 1),
            expiryDate: String(fd.get('expiryDate') || ''),
            expiryNote: String(fd.get('expiryNote') || '').trim(),
            url: String(fd.get('url') || '').trim(),
            isPrimary: item ? !!item.isPrimary : false
          };
          if (item) {
            appState.poiSites = appState.poiSites.map((s) => (s.id === item.id ? rec : s));
          } else {
            appState.poiSites.push(rec);
          }
          saveState();
          closeModal();
          render();
          showToast(item ? 'ポイントサイトを更新しました' : 'ポイントサイトを追加しました');
        });
      }
    );
  }

  function openRoutineModal() {
    openModal(
      'デイリールーティンを追加',
      `
      <form id="form-routine">
        <div class="form-group">
          <label class="form-label" for="rt-title">ルーティン内容</label>
          <input class="form-input" id="rt-title" name="title" required placeholder="例：マクロミル 夜のアンケート消化">
        </div>
        <div class="form-row-2" style="margin-top:10px;">
          <div class="form-group">
            <label class="form-label" for="rt-site">サイト名</label>
            <input class="form-input" id="rt-site" name="siteName" value="マクロミル">
          </div>
          <div class="form-group">
            <label class="form-label" for="rt-pt">目安ポイント</label>
            <input class="form-input" id="rt-pt" name="estPt" type="number" min="0" value="30">
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="rt-url">直リンクURL（任意）</label>
          <input class="form-input" id="rt-url" name="url" type="url" value="https://monitor.macromill.com/">
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">キャンセル</button>
          <button type="submit" class="btn btn-poi">追加する</button>
        </div>
      </form>`,
      (body) => {
        body.querySelector('#form-routine').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          appState.poiRoutines.push({
            id: uid('rt'),
            title: String(fd.get('title') || '').trim(),
            siteName: String(fd.get('siteName') || 'マクロミル').trim(),
            estPt: Math.max(0, Number(fd.get('estPt')) || 0),
            url: String(fd.get('url') || '').trim()
          });
          saveState();
          closeModal();
          render();
          showToast('ルーティン項目を追加しました');
        });
      }
    );
  }

  function openPoiEntryModal({ editId = null, entryType = 'earn', presetSiteId = '' } = {}) {
    const item = editId ? appState.poiEntries.find((e) => e.id === editId) : null;
    const typeVal = item ? item.type : entryType;
    const siteIdVal = item ? item.siteId : presetSiteId || (appState.poiSites[0]?.id || '');

    openModal(
      item ? '履歴を編集' : typeVal === 'earn' ? 'ポイント獲得を記録' : typeVal === 'exchange' ? 'ポイント交換を記録' : 'LIVE・観戦出費を記録',
      `
      <form id="form-poi-entry">
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="pe-type">種別</label>
            <select class="form-select" id="pe-type" name="type">
              <option value="earn" ${typeVal === 'earn' ? 'selected' : ''}>ポイント獲得 (+pt)</option>
              <option value="exchange" ${typeVal === 'exchange' ? 'selected' : ''}>ポイント交換 (現金/PayPay)</option>
              <option value="expense" ${typeVal === 'expense' ? 'selected' : ''}>LIVE・観戦出費 (-円)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="pe-date">日付</label>
            <input class="form-input" id="pe-date" name="date" type="date" required value="${esc(item?.date || todayStr())}">
          </div>
        </div>
        <div class="form-group" id="pe-site-wrap" style="margin-top:10px;">
          <label class="form-label" for="pe-site">対象ポイントサイト</label>
          <select class="form-select" id="pe-site" name="siteId">
            ${appState.poiSites.map((s) => `<option value="${esc(s.id)}" ${siteIdVal === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-row-2" style="margin-top:10px;">
          <div class="form-group">
            <label class="form-label" for="pe-amount" id="pe-amount-lbl">${typeVal === 'expense' ? '金額 (円)' : 'ポイント数 (pt)'}</label>
            <input class="form-input" id="pe-amount" name="amount" type="number" min="1" required value="${item ? (item.type === 'expense' ? item.yen : item.points || item.yen) : ''}" placeholder="例：150">
          </div>
          <div class="form-group">
            <label class="form-label" for="pe-cat">カテゴリ</label>
            <input class="form-input" id="pe-cat" name="category" value="${esc(item?.category || (typeVal === 'expense' ? 'LIVE/観戦' : 'アンケート'))}" placeholder="アンケート / 中日観戦 / LIVE">
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="pe-title">内容・タイトル</label>
          <input class="form-input" id="pe-title" name="title" required value="${esc(item?.title || '')}" placeholder="例：マクロミル本アンケート / バンテリンドームチケット">
        </div>
        ${
          `<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:12px;font-weight:700;" id="pe-sync-wrap">
                <input type="checkbox" name="syncBalance" ${!item || item.synced ? 'checked' : ''} style="width:18px;height:18px;">
                ポイントサイトの残高にも反映する
              </label>`
        }
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label" for="pe-note">メモ</label>
          <textarea class="form-textarea" id="pe-note" name="note">${esc(item?.note || '')}</textarea>
        </div>
        <p class="card-sub">残高は手入力で管理され、マクロミルとは自動連携しません。交換と出費はファンドに反映されます。</p>
        <div class="form-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">キャンセル</button>
          <button type="submit" class="btn btn-poi">${item ? '更新する' : '記録する'}</button>
        </div>
      </form>`,
      (body) => {
        const typeSel = body.querySelector('#pe-type');
        const siteWrap = body.querySelector('#pe-site-wrap');
        const syncWrap = body.querySelector('#pe-sync-wrap');
        const amtLbl = body.querySelector('#pe-amount-lbl');
        const toggleFields = () => {
          const isExp = typeSel.value === 'expense';
          siteWrap.classList.toggle('hidden', isExp);
          if (syncWrap) syncWrap.classList.toggle('hidden', isExp);
          amtLbl.textContent = isExp ? '金額 (円)' : 'ポイント数 (pt)';
        };
        toggleFields();
        typeSel.addEventListener('change', toggleFields);

        body.querySelector('#form-poi-entry').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const type = String(fd.get('type'));
          const amount = Math.max(0, Number(fd.get('amount')) || 0);
          const siteId = type === 'expense' ? '' : String(fd.get('siteId') || '');
          const site = appState.poiSites.find((s) => s.id === siteId);
          const rate = site && Number(site.yenRate) > 0 ? Number(site.yenRate) : 1;
          const yen = type === 'expense' ? amount : Math.round(amount * rate);
          const points = type === 'expense' ? 0 : amount;

          const rec = {
            id: item ? item.id : uid('poi'),
            date: String(fd.get('date') || todayStr()),
            type,
            siteId,
            siteName: type === 'expense' ? 'LIVE・観戦出費' : site ? site.name : 'ポイ活',
            points,
            yen,
            title: String(fd.get('title') || '').trim(),
            category: String(fd.get('category') || '').trim(),
            note: String(fd.get('note') || '').trim()
          };

          rec.synced = type !== 'expense' && !!site && !!fd.get('syncBalance');
          // Apply the new and old entry as one atomic change, including site/type edits.
          const changes = new Map();
          function addImpact(record, factor) {
            if (!record || !record.synced || !record.siteId) return;
            const sign = record.type === 'earn' ? 1 : record.type === 'exchange' ? -1 : 0;
            changes.set(record.siteId, (changes.get(record.siteId) || 0) + factor * sign * (Number(record.points) || 0));
          }
          addImpact(item, -1); addImpact(rec, 1);
          for (const [sid, delta] of changes) {
            const target = appState.poiSites.find(x => x.id === sid);
            if (!target) { showToast('対象サイトが見つかりません。残高を確認してください'); return; }
            if ((Number(target.balancePt) || 0) + delta < 0) { showToast('残高不足のため反映できません。残高を確認してください'); return; }
          }
          for (const [sid, delta] of changes) {
            const target = appState.poiSites.find(x => x.id === sid);
            target.balancePt = (Number(target.balancePt) || 0) + delta;
          }
          if (item) appState.poiEntries = appState.poiEntries.map(x => x.id === item.id ? rec : x);
          else appState.poiEntries.unshift(rec);
          saveState();
          closeModal();
          render();
          showToast(item ? '履歴を更新しました' : '記録を保存しました');
        });
      }
    );
  }

  function openSettingsModal() {
    openModal(
      '設定・バックアップ・PWA',
      `
      <div class="card" style="padding:12px;">
        <h3 class="card-title" style="font-size:14px;">壁紙・見やすさ</h3>
        <p class="card-sub">共有いただいた遠藤さくらさんの画像を設定済み。写真を選ぶか画像URLに変更できます。</p>
        <div class="btn-row" style="margin-top:10px"><button type="button" class="btn btn-sm btn-primary" data-action="choose-wallpaper">写真を選ぶ</button><button type="button" class="btn btn-sm btn-ghost" data-action="wallpaper-default">元の写真に戻す</button><button type="button" class="btn btn-sm btn-ghost" data-action="wallpaper-none">壁紙なし</button></div>
        <div class="form-group" style="margin-top:10px"><label class="form-label" for="wall-url">画像の直接URL（https）</label><input class="form-input" id="wall-url" type="url" placeholder="https://.../image.jpg"><button type="button" class="btn btn-sm btn-ghost" data-action="wallpaper-url">URLを設定</button></div>
        <div class="form-group" style="margin-top:10px"><label class="form-label" for="wall-scrim">読みやすさ（画像の暗さ）</label><input id="wall-scrim" type="range" min="30" max="95" step="5" value="${Number(appState.wallpaperScrim) || 68}"></div>
        <p class="card-sub">写真は端末内に保存。外部URLは通信が必要な場合があります。</p>
      </div>
      <div class="card" style="padding:12px;">
        <h3 class="card-title" style="font-size:14px;">JSONバックアップ＆復元</h3>
        <p class="card-sub">データはこの端末のブラウザ内に保存されます。機種変更に備えJSONで保存してください。バックアップには予定・金額などが含まれます。</p>
        <div class="btn-row" style="margin-top:10px;">
          <button type="button" class="btn btn-sm btn-primary" style="flex:1;" data-action="export-json">JSON書き出し</button>
          <button type="button" class="btn btn-sm btn-ghost" style="flex:1;" data-action="trigger-import-json">JSONから復元</button>
        </div>
      </div>

      <div class="card" style="padding:12px;">
        <h3 class="card-title" style="font-size:14px;">Androidホーム画面に追加（PWA）</h3>
        <p class="card-sub" style="margin-top:4px;">
          Android Chrome右上の「︙」メニュー → <strong>「ホーム画面に追加」</strong>（または「アプリをインストール」）をタップすると、アプリアイコンからオフライン対応でワンタップ起動できます。
        </p>
      </div>

      <div class="card" style="padding:12px;">
        <h3 class="card-title" style="font-size:14px;">データ整理</h3>
        <p class="card-sub">初期状態に戻すと、保存した内容は削除されます。必要なら先にバックアップしてください。</p>
        <div class="btn-row" style="margin-top:10px;">
          <button type="button" class="btn btn-sm btn-ghost" style="flex:1;" data-action="reset-sample">初期状態に戻す</button>
          <button type="button" class="btn btn-sm btn-danger" style="flex:1;" data-action="clear-records">記録を白紙にする</button>
        </div>
      </div>
      `,
      (body) => {
        const slider = body.querySelector('#wall-scrim');
        slider.addEventListener('input', () => { appState.wallpaperScrim = Number(slider.value); applyTheme(); });
        slider.addEventListener('change', saveState);
      }
    );
  }

  // ---------- JSON Export / Import ----------
  function exportJson() {
    const blob = new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oshi-poi-hub-backup-${todayStr()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('JSONバックアップを保存しました');
  }

  function handleJsonImport(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || typeof parsed !== 'object' || parsed.version !== 1 || !['lives','games','channels','videos','poiSites','poiRoutines','poiEntries'].every(k => Array.isArray(parsed[k])) || !parsed.routineLogs || typeof parsed.routineLogs !== 'object') {
          showToast('形式が一致しません（このアプリのJSONを選択してください）');
          return;
        }
        if (!confirm('現在のデータをバックアップの内容で上書きします。復元しますか？')) return;
        const def = createDefaultState();
        appState = {
          ...def,
          ...parsed,
          goal: { ...def.goal, ...(parsed.goal || {}) }
        };
        saveState();
        closeModal();
        render();
        showToast('JSONからデータを復元しました');
      } catch (err) {
        showToast('JSONの読み込みに失敗しました');
      }
    };
    reader.readAsText(file);
  }

  // ---------- Event Delegation ----------
  function setupEvents() {
    // Bottom nav
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.tab = btn.dataset.tab;
        render();
        window.scrollTo({ top: 0, behavior: 'instant' });
      });
    });

    // Header buttons
    document.getElementById('btn-theme').addEventListener('click', () => {
      appState.theme = appState.theme === 'dark' ? 'light' : 'dark';
      saveState();
      applyTheme();
      showToast(appState.theme === 'dark' ? 'ダークモードに切替' : 'ライトモードに切替');
    });

    document.getElementById('btn-settings').addEventListener('click', openSettingsModal);
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('modal-overlay').addEventListener('click', (e) => {
      if (e.target.id === 'modal-overlay') closeModal();
    });

    // JSON file input
    const importInput = document.getElementById('json-import-input');
    importInput.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) handleJsonImport(f);
      e.target.value = '';
    });

    const wallInput = document.getElementById('wallpaper-input');
    wallInput.addEventListener('change', () => {
      const file = wallInput.files && wallInput.files[0];
      if (!file || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
          canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
          appState.wallpaper = canvas.toDataURL('image/jpeg', .76);
          saveState(); applyTheme(); showToast('壁紙を設定しました');
        };
        image.onerror = () => showToast('画像を読み込めませんでした');
        image.src = reader.result;
      };
      reader.readAsDataURL(file); wallInput.value = '';
    });

    // Global click delegation for main + modal
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      const id = el.dataset.id;

      switch (action) {
        case 'close-modal':
          closeModal();
          break;
        case 'go-tab':
          uiState.tab = el.dataset.tab;
          render();
          window.scrollTo({ top: 0, behavior: 'instant' });
          break;
        case 'edit-goal':
          openGoalModal();
          break;
        case 'toggle-routine': {
          const today = todayStr();
          const list = new Set(appState.routineLogs[today] || []);
          if (list.has(id)) list.delete(id);
          else list.add(id);
          appState.routineLogs[today] = Array.from(list);
          saveState();
          render();
          break;
        }
        case 'delete-routine':
          if (confirm('このルーティンを削除しますか？')) { appState.poiRoutines = appState.poiRoutines.filter((r) => r.id !== id); saveState(); render(); showToast('ルーティンを削除しました'); }
          break;
        case 'open-routine-modal':
          openRoutineModal();
          break;

        // LIVE CRUD
        case 'open-live-modal':
          openLiveModal(null);
          break;
        case 'edit-live':
          openLiveModal(id);
          break;
        case 'delete-live':
          if (confirm('このLIVE予定を削除しますか？')) {
            appState.lives = appState.lives.filter((l) => l.id !== id);
            saveState();
            render();
            showToast('LIVE予定を削除しました');
          }
          break;
        case 'filter-live':
          uiState.liveFilter = el.dataset.value;
          render();
          break;

        // SPORTS CRUD
        case 'open-game-modal':
          openGameModal(null, el.dataset.presetTeam || null);
          break;
        case 'edit-game':
          openGameModal(id);
          break;
        case 'delete-game':
          if (confirm('この試合ログを削除しますか？')) {
            appState.games = appState.games.filter((g) => g.id !== id);
            saveState();
            render();
            showToast('試合ログを削除しました');
          }
          break;
        case 'filter-sports':
          uiState.sportsFilter = el.dataset.value;
          render();
          break;

        // VIDEO & CHANNEL CRUD
        case 'open-video-modal':
          openVideoModal(null);
          break;
        case 'edit-video':
          openVideoModal(id);
          break;
        case 'delete-video':
          if (confirm('この動画メモを削除しますか？')) { appState.videos = appState.videos.filter((v) => v.id !== id); saveState(); render(); showToast('動画メモを削除しました'); }
          break;
        case 'toggle-video-fav':
          appState.videos = appState.videos.map((v) => (v.id === id ? { ...v, favorite: !v.favorite } : v));
          saveState();
          render();
          break;
        case 'toggle-video-status':
          appState.videos = appState.videos.map((v) =>
            v.id === id ? { ...v, status: v.status === '視聴済' ? '未視聴' : '視聴済' } : v
          );
          saveState();
          render();
          break;
        case 'filter-video':
          uiState.videoFilter = el.dataset.value;
          render();
          break;
        case 'open-channel-modal':
          openChannelModal();
          break;
        case 'delete-channel':
          appState.channels = appState.channels.filter((c) => c.id !== id);
          saveState();
          render();
          showToast('チャンネルを削除しました');
          break;

        // POI CRUD
        case 'open-poi-site-modal':
          openPoiSiteModal(null);
          break;
        case 'edit-poi-site':
          openPoiSiteModal(id);
          break;
        case 'delete-poi-site':
          if (appState.poiEntries.some(x => x.siteId === id && x.synced)) { showToast('残高に反映した履歴があるため削除できません'); break; }
          if (confirm('このポイントサイトを削除しますか？')) {
            appState.poiSites = appState.poiSites.filter((s) => s.id !== id);
            saveState();
            render();
            showToast('ポイントサイトを削除しました');
          }
          break;
        case 'open-poi-entry-modal':
          openPoiEntryModal({
            entryType: el.dataset.entryType || 'earn',
            presetSiteId: el.dataset.siteId || ''
          });
          break;
        case 'edit-poi-entry':
          openPoiEntryModal({ editId: id });
          break;
        case 'delete-poi-entry':
          if (confirm('この履歴を削除しますか？残高に反映した記録は残高も戻ります。')) {
            const entry = appState.poiEntries.find(x => x.id === id);
            if (entry && entry.synced) {
              const site = appState.poiSites.find(x => x.id === entry.siteId);
              const delta = (entry.type === 'earn' ? -1 : entry.type === 'exchange' ? 1 : 0) * (Number(entry.points) || 0);
              if (!site || (Number(site.balancePt) || 0) + delta < 0) { showToast('残高を戻せません。サイト残高を確認してください'); break; }
              site.balancePt = (Number(site.balancePt) || 0) + delta;
            }
            appState.poiEntries = appState.poiEntries.filter((x) => x.id !== id);
            saveState();
            render();
            showToast('履歴を削除しました');
          }
          break;
        case 'filter-poi':
          uiState.poiSubTab = el.dataset.value;
          render();
          break;

        // SETTINGS
        case 'choose-wallpaper': wallInput.click(); break;
        case 'wallpaper-default': appState.wallpaper = './wallpaper.jpg'; saveState(); applyTheme(); showToast('元の壁紙に戻しました'); break;
        case 'wallpaper-none': appState.wallpaper = ''; saveState(); applyTheme(); showToast('壁紙を非表示にしました'); break;
        case 'wallpaper-url': {
          const url = document.getElementById('wall-url').value.trim();
          if (!/^https:\/\//i.test(url)) { showToast('画像のhttps URLを入力してください'); break; }
          const probe = new Image();
          probe.onload = () => { appState.wallpaper = url; saveState(); applyTheme(); showToast('壁紙URLを設定しました'); };
          probe.onerror = () => showToast('画像を読み込めませんでした。画像の直接URLを確認してください');
          probe.src = url;
          break;
        }
        case 'export-json':
          exportJson();
          break;
        case 'trigger-import-json':
          importInput.click();
          break;
        case 'reset-sample':
          if (confirm('初期状態に戻しますか？現在のデータは上書きされます。')) {
            appState = createDefaultState();
            saveState();
            closeModal();
            render();
            showToast('初期状態に戻しました');
          }
          break;
        case 'clear-records':
          if (confirm('LIVE・試合・動画・獲得履歴を白紙にしますか？（マクロミル本体とルーティン・推しchは残ります）')) {
            appState.lives = [];
            appState.games = [];
            appState.videos = [];
            appState.poiEntries = [];
            appState.routineLogs = {};
            appState.poiSites = [
              {
                id: 'site_macromill',
                name: 'マクロミル',
                balancePt: 0,
                yenRate: 1,
                expiryDate: '',
                expiryNote: '1pt=1円・年1回の情報更新で継続',
                url: 'https://monitor.macromill.com/',
                isPrimary: true
              }
            ];
            saveState();
            closeModal();
            render();
            showToast('記録を白紙にしました');
          }
          break;
      }
    });

    // Offline status banner
    const updateOnline = () => {
      const b = document.getElementById('offline-banner');
      if (b) b.classList.toggle('hidden', navigator.onLine);
    };
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    updateOnline();
  }

  // ---------- Service Worker Registration ----------
  function registerSW() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  // ---------- Boot ----------
  document.addEventListener('DOMContentLoaded', () => {
    setupEvents();
    render();
    let renderedDay = todayStr();
    setInterval(() => { const day = todayStr(); if (day !== renderedDay) { renderedDay = day; render(); } else updateLiveDateHeader(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderedDay = todayStr(); render(); } });
    registerSW();
  });
})();

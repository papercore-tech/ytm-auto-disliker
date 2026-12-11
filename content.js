// ============================================================
//  YTM Auto Disliker v4 — защита от «двойного скипа»
// ============================================================

const STOP_WORDS = [
  "slowed", "edit", "hardtekk", "remix", "hardstyle",
  "audio", "folk", "funk", "sped up", "phonk",
  "reverb", "version", "shadow"
];

const DELAY_BEFORE_CLICK = 600;   // пауза перед кликом по дизлайку
const DELAY_BEFORE_SKIP = 1200;  // пауза перед пропуском трека

const processedTracks = new Set();

// ------------------------------------------------------------
// 1. Информация о треке
// ------------------------------------------------------------
function getCurrentTitle() {
  try {
    const el = document.querySelector('ytmusic-player-bar .title');
    return el ? el.textContent.trim() : null;
  } catch (e) { return null; }
}

function getCurrentVideoId() {
  try {
    const playerBar = document.querySelector('ytmusic-player-bar');
    if (playerBar) {
      const vid = playerBar.getAttribute('data-video-id');
      if (vid) return vid;
    }
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('v');
  } catch (e) { return null; }
}

// ------------------------------------------------------------
// 2. Проверка стоп-слов
// ------------------------------------------------------------
function shouldDislike(title) {
  if (!title) return false;
  const lower = title.toLowerCase();
  return STOP_WORDS.some(word => lower.includes(word));
}

// ------------------------------------------------------------
// 3. Клик по кнопке дизлайка
// ------------------------------------------------------------
function clickDislikeButtonEnhanced() {
  let btn = null;

  try {
    btn = document.querySelector(
      'yt-button-shape#button-shape-dislike button[aria-pressed="false"]'
    );
  } catch (e) { /* ignore */ }

  if (!btn) {
    try {
      const renderer = document.querySelector('ytmusic-like-button-renderer');
      if (renderer) {
        const buttons = renderer.querySelectorAll('button');
        for (const b of buttons) {
          const label = (b.getAttribute('aria-label') || '').toLowerCase();
          const title = (b.getAttribute('title') || '').toLowerCase();
          if (label.includes('dislike') || label.includes('не нрав') ||
            title.includes('dislike') || title.includes('не нрав')) {
            btn = b;
            break;
          }
        }
        if (!btn && buttons.length >= 2) {
          btn = buttons[buttons.length - 1];
        }
      }
    } catch (e) { /* ignore */ }
  }

  if (!btn) {
    console.warn('[YTM Auto Disliker] ⚠️ Кнопка дизлайка не найдена.');
    return false;
  }

  try {
    const events = [
      new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'mouse' }),
      new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }),
      new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerType: 'mouse' }),
      new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }),
      new MouseEvent('click', { bubbles: true, cancelable: true, view: window })
    ];
    for (const event of events) btn.dispatchEvent(event);
    console.log('[YTM Auto Disliker] 👎 Клик по дизлайку отправлен.');
    return true;
  } catch (e) {
    console.error('[YTM Auto Disliker] Ошибка при клике:', e);
    return false;
  }
}

// ------------------------------------------------------------
// 4. Пропуск текущего трека
// ------------------------------------------------------------
function skipCurrentTrack() {
  try {
    const playerBar = document.querySelector('ytmusic-player-bar');
    if (!playerBar) return;

    const nextBtn =
      playerBar.querySelector('.next-button') ||
      playerBar.querySelector('button[aria-label*="Next" i]') ||
      playerBar.querySelector('button[title*="Next" i]') ||
      playerBar.querySelector('button[aria-label*="Следующ" i]') ||
      playerBar.querySelector('button[title*="Следующ" i]');

    if (nextBtn) {
      nextBtn.click();
      console.log('[YTM Auto Disliker] ⏭️ Трек пропущен.');
    } else {
      console.warn('[YTM Auto Disliker] Кнопка Next не найдена.');
    }
  } catch (e) {
    console.error('[YTM Auto Disliker] Ошибка при пропуске:', e);
  }
}

// ------------------------------------------------------------
// 5. Основная логика (с проверкой videoId перед действием)
// ------------------------------------------------------------
function processCurrentTrack() {
  const title = getCurrentTitle();
  const videoId = getCurrentVideoId();

  if (!title || !videoId) return;
  if (processedTracks.has(videoId)) return;

  if (!shouldDislike(title)) {
    processedTracks.add(videoId);
    return;
  }

  // Помечаем сразу, чтобы не запускать повторно
  processedTracks.add(videoId);
  console.log(`[YTM Auto Disliker] 🔍 Стоп-слово: "${title}" (videoId: ${videoId})`);

  // --- Клик по дизлайку ---
  setTimeout(() => {
    const nowId = getCurrentVideoId();
    // Если трек успел смениться — отменяем клик
    if (nowId && nowId !== videoId) {
      console.log(`[YTM Auto Disliker] ⏭️ Клик отменён: трек сменился (${videoId} → ${nowId}).`);
      return;
    }
    clickDislikeButtonEnhanced();
  }, DELAY_BEFORE_CLICK);

  // --- Пропуск трека ---
  setTimeout(() => {
    const nowId = getCurrentVideoId();
    // Главная защита: пропускаем только тот трек, для которого планировали
    if (nowId && nowId !== videoId) {
      console.log(`[YTM Auto Disliker] ⏭️ Пропуск отменён: трек сменился (${videoId} → ${nowId}).`);
      return;
    }
    skipCurrentTrack();
  }, DELAY_BEFORE_SKIP);
}

// ------------------------------------------------------------
// 6. Наблюдение за сменой трека
// ------------------------------------------------------------
let lastObservedTitle = null;

const observer = new MutationObserver(() => {
  try {
    const currentTitle = getCurrentTitle();
    if (currentTitle && currentTitle !== lastObservedTitle) {
      lastObservedTitle = currentTitle;
      setTimeout(processCurrentTrack, 500);
    }
  } catch (e) {
    console.error('[YTM Auto Disliker] Ошибка в наблюдателе:', e);
  }
});

function startObserving() {
  const playerBar = document.querySelector('ytmusic-player-bar');
  if (!playerBar) {
    setTimeout(startObserving, 1000);
    return;
  }

  try {
    observer.observe(playerBar, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-video-id']
    });
  } catch (e) {
    console.error('[YTM Auto Disliker] Не удалось запустить наблюдение:', e);
  }

  setTimeout(processCurrentTrack, 1500);
  console.log('[YTM Auto Disliker v4] ✅ Запущено (с защитой от двойного скипа).');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startObserving);
} else {
  startObserving();
}
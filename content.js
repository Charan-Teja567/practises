// content.js (ISOLATED world)
(() => {
  if (window.__TTD_CONTENT_V6__) return;
  window.__TTD_CONTENT_V6__ = true;

  let autoFillEnabled = false;
  let lastUrl = location.href;
  let lastFilledAt = 0;
  let fillAttempts = 0;
  let isFilling = false;

  // ---------- Context Validity Check ----------
  function isContextValid() {
    try {
      return !!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch (e) {
      return false;
    }
  }

  // ---------- Toast ----------
  function showToast(msg) {
    const existing = document.getElementById('ttd-autofill-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'ttd-autofill-toast';
    toast.textContent = msg;
    Object.assign(toast.style, {
      position: 'fixed',
      bottom: '20px',
      left: '50%',
      transform: 'translateX(-50%)',
      background: '#1f2937',
      color: '#fff',
      padding: '10px 18px',
      borderRadius: '8px',
      fontSize: '13px',
      fontFamily: 'sans-serif',
      zIndex: '2147483647',
      boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
      pointerEvents: 'none'
    });
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2800);
  }

  // ---------- Floating Icon (Shadow DOM) ----------
  let fabButton = null;
  let fabHost = null;

  function setFabLoading(loading) {
    if (!fabButton) return;
    if (loading) {
      fabButton.classList.add('filling');
    } else {
      fabButton.classList.remove('filling');
    }
  }

  function mountFloatingButton() {
    if (!isContextValid()) return;
    if (document.getElementById('ttd-autofill-fab-host')) return;

    fabHost = document.createElement('div');
    fabHost.id = 'ttd-autofill-fab-host';
    Object.assign(fabHost.style, {
      position: 'fixed',
      right: '20px',
      bottom: '90px',
      zIndex: '2147483646',
      width: '56px',
      height: '56px'
    });

    const shadow = fabHost.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; }
      .fab {
        width: 56px;
        height: 56px;
        border-radius: 50%;
        border: 2px solid #ffffff;
        background: linear-gradient(135deg, #ff8a00, #e65c2e);
        box-shadow: 0 6px 18px rgba(230, 92, 46, 0.45), 0 2px 6px rgba(0,0,0,0.25);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        user-select: none;
        touch-action: none;
        transition: transform 0.15s ease, box-shadow 0.15s ease;
        padding: 0;
        outline: none;
        font-family: system-ui, sans-serif;
      }
      .fab:hover {
        transform: scale(1.07);
        box-shadow: 0 8px 22px rgba(230, 92, 46, 0.6), 0 2px 8px rgba(0,0,0,0.3);
      }
      .fab:active {
        transform: scale(0.95);
      }
      .fab svg {
        width: 26px;
        height: 26px;
        pointer-events: none;
      }
      .fab.filling svg {
        animation: spin 0.8s linear infinite;
      }
      .badge {
        position: absolute;
        top: -3px;
        right: -3px;
        background: #10b981;
        border: 2px solid #fff;
        width: 12px;
        height: 12px;
        border-radius: 50%;
        pointer-events: none;
      }
      .tooltip {
        position: absolute;
        right: 64px;
        top: 50%;
        transform: translateY(-50%);
        background: #1f2937;
        color: #fff;
        padding: 5px 10px;
        border-radius: 6px;
        font-size: 12px;
        white-space: nowrap;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.15s ease;
      }
      .fab-wrap:hover .tooltip {
        opacity: 1;
      }
      .fab-wrap {
        position: relative;
        width: 56px;
        height: 56px;
      }
      @keyframes spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
    `;

    const wrap = document.createElement('div');
    wrap.className = 'fab-wrap';

    const tooltip = document.createElement('div');
    tooltip.className = 'tooltip';
    tooltip.textContent = 'Fill TTD Form (Alt+A)';

    fabButton = document.createElement('button');
    fabButton.className = 'fab';
    fabButton.type = 'button';
    fabButton.title = 'Fill TTD Form';
    fabButton.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z"/>
      </svg>
    `;

    const badge = document.createElement('span');
    badge.className = 'badge';

    wrap.appendChild(tooltip);
    wrap.appendChild(fabButton);
    wrap.appendChild(badge);
    shadow.appendChild(style);
    shadow.appendChild(wrap);

    // Dragging logic vs Click logic
    let isDragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origRight = 20;
    let origBottom = 90;

    const onPointerDown = e => {
      if (e.button !== 0) return;
      isDragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;

      const rect = fabHost.getBoundingClientRect();
      origRight = window.innerWidth - rect.right;
      origBottom = window.innerHeight - rect.bottom;

      fabButton.setPointerCapture(e.pointerId);
    };

    const onPointerMove = e => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        moved = true;
      }

      if (moved) {
        const newRight = Math.max(8, Math.min(window.innerWidth - 64, origRight - dx));
        const newBottom = Math.max(8, Math.min(window.innerHeight - 64, origBottom - dy));
        fabHost.style.right = `${newRight}px`;
        fabHost.style.bottom = `${newBottom}px`;
      }
    };

    const onPointerUp = e => {
      if (!isDragging) return;
      isDragging = false;
      try {
        fabButton.releasePointerCapture(e.pointerId);
      } catch (err) {}

      if (!moved) {
        e.preventDefault();
        e.stopPropagation();
        triggerFill(false);
      }
    };

    fabButton.addEventListener('pointerdown', onPointerDown);
    fabButton.addEventListener('pointermove', onPointerMove);
    fabButton.addEventListener('pointerup', onPointerUp);
    fabButton.addEventListener('pointercancel', () => {
      isDragging = false;
    });

    fabButton.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
    });

    (document.body || document.documentElement).appendChild(fabHost);
  }

  // ---------- Fill Trigger ----------
  async function triggerFill(silent = false) {
    if (!isContextValid()) {
      if (fabHost) fabHost.remove();
      return;
    }

    if (isFilling) return;
    isFilling = true;
    setFabLoading(true);

    try {
      const { ttdProfile } = await chrome.storage.local.get(['ttdProfile']);
      if (!ttdProfile) {
        if (!silent) {
          showToast('No saved profile found. Open extension popup and Save Details first.');
        }
        isFilling = false;
        setFabLoading(false);
        return;
      }

      window.postMessage(
        {
          __TTD_AUTOFILL__: true,
          action: 'FILL',
          profile: ttdProfile
        },
        '*'
      );
    } catch (e) {
      if (isContextValid()) {
        console.error('TTD Autofill error:', e);
      } else if (fabHost) {
        fabHost.remove();
      }
      isFilling = false;
      setFabLoading(false);
    }
  }

  // ---------- Message from page-bridge ----------
  window.addEventListener('message', function (event) {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.__TTD_AUTOFILL_RESULT__ !== true) return;

    setTimeout(() => {
      isFilling = false;
      setFabLoading(false);
    }, 150);

    if (data.filledCount > 0) {
      lastFilledAt = Date.now();
      fillAttempts++;
      showToast(`Filled ${data.filledCount} field(s): ${data.filledFields.join(', ')}`);
    } else if (data.totalInputs > 0) {
      showToast('No matching empty fields found to fill.');
    }
  });

  // ---------- Messages from Popup ----------
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!isContextValid()) return;

    if (msg.action === 'FILL_NOW') {
      triggerFill(false);
      sendResponse({ message: 'Fill command sent.' });
      return true;
    }
    if (msg.action === 'TOGGLE_AUTOFILL') {
      autoFillEnabled = !!msg.enabled;
      try {
        chrome.storage.local.set({ ttdAutoFill: autoFillEnabled });
      } catch (e) {}
      if (autoFillEnabled) triggerFill(true);
      sendResponse({ status: 'ok' });
      return true;
    }
  });

  // ---------- Keyboard shortcut Alt + A ----------
  window.addEventListener('keydown', e => {
    if (e.altKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      triggerFill(false);
    }
  });

  // ---------- Auto-fill & SPA handling ----------
  async function init() {
    if (!isContextValid()) return;
    try {
      const res = await chrome.storage.local.get(['ttdAutoFill']);
      autoFillEnabled = !!res.ttdAutoFill;
      if (autoFillEnabled) {
        setTimeout(() => triggerFill(true), 800);
      }
    } catch (e) {
      // Extension context invalidated before init finished; ignore
    }
  }

  const observer = new MutationObserver(() => {
    if (!isContextValid()) {
      observer.disconnect();
      if (fabHost) fabHost.remove();
      return;
    }

    if (!document.getElementById('ttd-autofill-fab-host')) {
      mountFloatingButton();
    }
    if (!autoFillEnabled) return;
    if (Date.now() - lastFilledAt > 2500 && fillAttempts < 5) {
      triggerFill(true);
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });

  const heartbeat = setInterval(() => {
    if (!isContextValid()) {
      clearInterval(heartbeat);
      observer.disconnect();
      if (fabHost) fabHost.remove();
      return;
    }

    if (!document.getElementById('ttd-autofill-fab-host')) {
      mountFloatingButton();
    }
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      fillAttempts = 0;
      lastFilledAt = 0;
      if (autoFillEnabled) {
        setTimeout(() => triggerFill(true), 1000);
      }
    }
  }, 1000);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      mountFloatingButton();
      init();
    });
  } else {
    mountFloatingButton();
    init();
  }
})();
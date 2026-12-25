/**
 * 配合己用工具包 · 入庫管理、三層混合縮圖解析、備份匯出與 GitHub REST API 直寫模組
 * 嚴格遵守安全規範：GitHub Fine-grained PAT 僅儲存於使用者瀏覽器本地 localStorage，絕不寫入程式碼或 repo。
 */

import { extractDomain } from './search.mjs';
import { showToast } from './brand/share.mjs';

const STORAGE_OVERRIDES_KEY = 'pwa_atlas_local_overrides_v1';
const STORAGE_GITHUB_KEY = 'pwa_atlas_github_cfg_v1';
const MSHOTS_TIMEOUT_MS = 8000;

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function splitCommaList(raw) {
  return String(raw || '')
    .split(/[,，、\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function normalizeInputUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

function getNextIdAndCode(apps) {
  let maxNum = 0;
  for (const app of apps || []) {
    const m1 = String(app.id || '').match(/(\d+)$/);
    if (m1) maxNum = Math.max(maxNum, Number(m1[1]));
    const m2 = String(app.code || '').match(/(\d+)$/);
    if (m2) maxNum = Math.max(maxNum, Number(m2[1]));
  }
  const next = maxNum + 1;
  const padded = String(next).padStart(3, '0');
  return { id: `app-${padded}`, code: `#${padded}` };
}

function stripInternalFlags(atlas) {
  return {
    meta: {
      version: atlas.meta?.version || '1.0.0',
      updatedAt: new Date().toISOString()
    },
    categories: (atlas.categories || []).map((c) => ({ ...c })),
    collections: (atlas.collections || []).map((col) => ({
      ...col,
      appIds: Array.from(new Set(col.appIds || []))
    })),
    apps: (atlas.apps || []).map((app) => {
      const clean = { ...app };
      delete clean._localSource;
      delete clean._localPendingThumb;
      return clean;
    })
  };
}

/* ---------- 三層混合縮圖解析（「C 混合神級流」） ---------- */

/**
 * 第三層：純前端動態生成「深墨綠 × 暖金」典藏 SVG 封面 Data URI，保證全站零破圖。
 */
export function createSvgCoverDataUri(app, categoryName = '') {
  const name = String(app?.name || 'Web App').trim();
  const code = String(app?.code || '#').trim();
  const domain = extractDomain(app?.url || '') || 'local';
  const cat = String(categoryName || app?.category || 'TOOL').trim();
  const initial = Array.from(name)[0] || '❖';
  const shortName = name.length > 18 ? `${name.slice(0, 17)}…` : name;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#102922"/>
      <stop offset="55%" stop-color="#194437"/>
      <stop offset="100%" stop-color="#245d4b"/>
    </linearGradient>
    <radialGradient id="glow" cx="84%" cy="22%" r="55%">
      <stop offset="0%" stop-color="#e2bd78" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#e2bd78" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="960" height="600" fill="url(#bg)"/>
  <rect width="960" height="600" fill="url(#glow)"/>
  <rect x="34" y="34" width="892" height="532" rx="22" fill="none" stroke="#e2bd78" stroke-opacity="0.42" stroke-width="2"/>
  <circle cx="805" cy="140" r="110" fill="none" stroke="#e2bd78" stroke-opacity="0.16" stroke-width="1.5"/>
  <rect x="74" y="72" width="110" height="38" rx="19" fill="#102922" fill-opacity="0.72" stroke="#e2bd78" stroke-opacity="0.55"/>
  <text x="129" y="97" text-anchor="middle" fill="#e2bd78" font-family="ui-monospace,Menlo,monospace" font-size="20" font-weight="700">${escapeXml(code)}</text>
  <text x="206" y="97" fill="#d8e6e0" fill-opacity="0.88" font-family="Noto Sans TC,PingFang TC,sans-serif" font-size="20" font-weight="600">${escapeXml(cat)}</text>
  <text x="74" y="338" fill="#e2bd78" fill-opacity="0.14" font-family="Noto Sans TC,PingFang TC,sans-serif" font-size="240" font-weight="800">${escapeXml(initial)}</text>
  <rect x="74" y="218" width="96" height="96" rx="24" fill="#102922" fill-opacity="0.75" stroke="#e2bd78" stroke-opacity="0.65" stroke-width="2"/>
  <text x="122" y="284" text-anchor="middle" fill="#f3d89f" font-family="Noto Sans TC,PingFang TC,sans-serif" font-size="52" font-weight="800">${escapeXml(initial)}</text>
  <text x="74" y="388" fill="#fffaf0" font-family="Noto Sans TC,PingFang TC,sans-serif" font-size="48" font-weight="800">${escapeXml(shortName)}</text>
  <text x="74" y="440" fill="#cbe0d7" fill-opacity="0.9" font-family="ui-monospace,Menlo,monospace" font-size="24">${escapeXml(domain)}</text>
  <line x1="74" y1="488" x2="886" y2="488" stroke="#e2bd78" stroke-opacity="0.22" stroke-width="1"/>
  <text x="74" y="528" fill="#e2bd78" fill-opacity="0.8" font-family="Noto Sans TC,PingFang TC,sans-serif" font-size="18" letter-spacing="2">配合己用工具包 · COLLECTOR COVER</text>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * 第二層：WordPress mShots 免 API Key 縮圖服務 URL。
 */
export function getMshotsUrl(appUrl) {
  return `https://s0.wp.com/mshots/v1/${encodeURIComponent(appUrl)}?w=1280`;
}

/**
 * 決定初始縮圖來源：優先本地 WebP（第一層），若為本地剛新增尚未產圖則跳至 mShots（第二層）。
 */
export function resolveAppThumbSrc(app, rootUrl, atlasV = '1') {
  if (app && app.thumb && !app._localPendingThumb) {
    try {
      const cleanThumb = String(app.thumb).replace(/^\.?\//, '');
      return new URL(`${cleanThumb}?v=${encodeURIComponent(atlasV)}`, rootUrl).href;
    } catch {
      // fall through to mShots
    }
  }
  if (app && app.url && /^https?:\/\//i.test(app.url)) {
    return getMshotsUrl(app.url);
  }
  return createSvgCoverDataUri(app);
}

/**
 * 綁定三層降級事件鏈（本地 WebP → mShots → SVG 典藏封面 + 8 秒逾時保護）。
 */
export function bindThumbFallback(img, app, categoryName, rootUrl, atlasV = '1') {
  if (!img || !app) return;
  if (img.dataset.fallbackBound === '1') return;
  img.dataset.fallbackBound = '1';

  const hasLocalThumb = Boolean(app.thumb && !app._localPendingThumb);
  let stage = hasLocalThumb ? 1 : /^https?:\/\//i.test(app.url || '') ? 2 : 3;
  let mshotsTimer = null;

  const clearTimer = () => {
    if (mshotsTimer) {
      window.clearTimeout(mshotsTimer);
      mshotsTimer = null;
    }
  };

  const applySvg = () => {
    clearTimer();
    stage = 3;
    img.onerror = null;
    img.onload = null;
    img.src = createSvgCoverDataUri(app, categoryName);
  };

  const applyMshots = () => {
    clearTimer();
    if (!app.url || !/^https?:\/\//i.test(app.url)) {
      applySvg();
      return;
    }
    stage = 2;
    img.src = getMshotsUrl(app.url);
    mshotsTimer = window.setTimeout(() => {
      if (stage === 2 && (!img.complete || img.naturalWidth === 0)) {
        applySvg();
      }
    }, MSHOTS_TIMEOUT_MS);
  };

  img.addEventListener('load', () => {
    clearTimer();
  });

  img.onerror = () => {
    if (stage === 1) {
      applyMshots();
    } else if (stage === 2) {
      applySvg();
    }
  };

  if (stage === 2) {
    mshotsTimer = window.setTimeout(() => {
      if (stage === 2 && (!img.complete || img.naturalWidth === 0)) {
        applySvg();
      }
    }, MSHOTS_TIMEOUT_MS);
  }

  // 若圖片在綁定事件前已載入失敗，立即觸發降級
  if (img.complete && img.naturalWidth === 0) {
    if (stage === 1) applyMshots();
    else applySvg();
  }
}

/* ---------- 本地覆寫與 GitHub 設定儲存 ---------- */

export function loadLocalOverrides() {
  try {
    const raw = localStorage.getItem(STORAGE_OVERRIDES_KEY);
    if (!raw) return { upserts: {}, deletes: [], collectionMap: {}, dirty: false };
    const parsed = JSON.parse(raw);
    return {
      upserts: parsed?.upserts && typeof parsed.upserts === 'object' ? parsed.upserts : {},
      deletes: Array.isArray(parsed?.deletes) ? parsed.deletes : [],
      collectionMap: parsed?.collectionMap && typeof parsed.collectionMap === 'object' ? parsed.collectionMap : {},
      dirty: Boolean(parsed?.dirty)
    };
  } catch {
    return { upserts: {}, deletes: [], collectionMap: {}, dirty: false };
  }
}

export function saveLocalOverrides(overrides) {
  try {
    localStorage.setItem(STORAGE_OVERRIDES_KEY, JSON.stringify(overrides));
  } catch {
    showToast('無法寫入 localStorage，請確認瀏覽器儲存空間。', 'warn');
  }
}

export function clearLocalOverrides() {
  try {
    localStorage.removeItem(STORAGE_OVERRIDES_KEY);
  } catch {
    // ignore
  }
}

export function isAtlasDirty() {
  return loadLocalOverrides().dirty;
}

export function mergeAtlasWithLocal(baseAtlas) {
  const overrides = loadLocalOverrides();
  const deleteSet = new Set(overrides.deletes || []);
  const appMap = new Map();

  for (const app of baseAtlas.apps || []) {
    if (!deleteSet.has(app.id)) {
      appMap.set(app.id, { ...app });
    }
  }

  for (const [id, app] of Object.entries(overrides.upserts || {})) {
    if (!deleteSet.has(id) && app && typeof app === 'object') {
      appMap.set(id, { ...app, _localSource: true });
    }
  }

  const collections = (baseAtlas.collections || []).map((col) => {
    const baseIds = new Set((col.appIds || []).filter((id) => !deleteSet.has(id) && appMap.has(id)));
    for (const [appId, selectedCols] of Object.entries(overrides.collectionMap || {})) {
      if (deleteSet.has(appId) || !appMap.has(appId)) continue;
      if (Array.isArray(selectedCols)) {
        if (selectedCols.includes(col.id)) baseIds.add(appId);
        else baseIds.delete(appId);
      }
    }
    return {
      ...col,
      appIds: Array.from(baseIds)
    };
  });

  return {
    meta: { ...(baseAtlas.meta || {}) },
    categories: (baseAtlas.categories || []).map((c) => ({ ...c })),
    collections,
    apps: Array.from(appMap.values())
  };
}

export function loadGithubConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_GITHUB_KEY);
    if (!raw) return { repo: '', branch: 'main', token: '' };
    const parsed = JSON.parse(raw);
    return {
      repo: String(parsed?.repo || '').trim(),
      branch: String(parsed?.branch || 'main').trim() || 'main',
      token: String(parsed?.token || '').trim()
    };
  } catch {
    return { repo: '', branch: 'main', token: '' };
  }
}

export function saveGithubConfig(cfg) {
  localStorage.setItem(
    STORAGE_GITHUB_KEY,
    JSON.stringify({
      repo: String(cfg.repo || '').trim(),
      branch: String(cfg.branch || 'main').trim() || 'main',
      token: String(cfg.token || '').trim()
    })
  );
}

export function clearGithubConfig() {
  localStorage.removeItem(STORAGE_GITHUB_KEY);
}

export function hasGithubConfig() {
  const cfg = loadGithubConfig();
  return Boolean(cfg.repo && cfg.repo.includes('/') && cfg.token);
}

/* ---------- GitHub REST API 直寫 ---------- */

function parseGithubRepo(repoSlug) {
  const clean = String(repoSlug || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length !== 2) return null;
  return { owner: parts[0], repo: parts[1], full: `${parts[0]}/${parts[1]}` };
}

function githubHeaders(token) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json'
  };
}

function translateGithubError(status) {
  if (status === 401) return 'Token 無效或已過期（HTTP 401），請重新檢查 Fine-grained PAT。';
  if (status === 403) return '權限不足（HTTP 403），請確認 Token 已授權目標倉庫的 Contents: Read and write。';
  if (status === 404) return '找不到倉庫、分支或 assets/atlas.json（HTTP 404）。';
  if (status === 409) return '倉庫檔案版本衝突（HTTP 409），請重新整理頁面後再試一次。';
  return `GitHub API 寫入失敗（HTTP ${status}）。`;
}

async function testGithubConnection(cfg) {
  const parsed = parseGithubRepo(cfg.repo);
  if (!parsed) throw new Error('倉庫格式請輸入 owner/repo（例如 username/my-atlas）。');
  if (!cfg.token) throw new Error('請先貼入 GitHub Fine-grained Personal Access Token。');

  const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`, {
    headers: githubHeaders(cfg.token)
  });
  if (!res.ok) {
    throw new Error(translateGithubError(res.status));
  }
  const data = await res.json();
  return data;
}

async function writeAtlasToGithub(nextAtlas, commitMessage) {
  const cfg = loadGithubConfig();
  const parsed = parseGithubRepo(cfg.repo);
  if (!parsed || !cfg.token) {
    throw new Error('尚未完成 GitHub 倉庫與 Token 設定。');
  }

  const branch = cfg.branch || 'main';
  const fileApiUrl = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/contents/assets/atlas.json`;

  const getRes = await fetch(`${fileApiUrl}?ref=${encodeURIComponent(branch)}`, {
    headers: githubHeaders(cfg.token)
  });
  if (!getRes.ok) {
    throw new Error(translateGithubError(getRes.status));
  }
  const fileInfo = await getRes.json();
  const cleanJson = JSON.stringify(stripInternalFlags(nextAtlas), null, 2) + '\n';

  const putRes = await fetch(fileApiUrl, {
    method: 'PUT',
    headers: githubHeaders(cfg.token),
    body: JSON.stringify({
      message: commitMessage,
      content: utf8ToBase64(cleanJson),
      sha: fileInfo.sha,
      branch
    })
  });

  if (!putRes.ok) {
    throw new Error(translateGithubError(putRes.status));
  }
  return putRes.json();
}

function downloadJsonFile(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- 彈窗控制器 ---------- */

export function createManager(ctx) {
  const {
    escape,
    getBaseAtlas,
    getMergedAtlas,
    getPersonalState,
    setPersonalState,
    onDataChanged,
    messages
  } = ctx;

  let appModal = null;
  let settingsModal = null;
  let editingAppId = null;

  function closeModal(backdrop) {
    if (!backdrop) return;
    backdrop.hidden = true;
    if (!document.querySelector('.modal-backdrop:not([hidden])')) {
      document.body.classList.remove('modal-open');
    }
  }

  function ensureAppModal() {
    if (appModal) return appModal;
    appModal = document.createElement('div');
    appModal.className = 'modal-backdrop';
    appModal.id = 'app-manager-modal';
    appModal.hidden = true;
    appModal.setAttribute('role', 'dialog');
    appModal.setAttribute('aria-modal', 'true');
    appModal.setAttribute('aria-labelledby', 'app-modal-title');
    document.body.appendChild(appModal);

    appModal.addEventListener('click', (event) => {
      if (event.target === appModal || event.target.closest('[data-close-app-modal]')) {
        closeModal(appModal);
      }
    });

    return appModal;
  }

  function openAppModal(app = null) {
    editingAppId = app ? app.id : null;
    const modal = ensureAppModal();
    const merged = getMergedAtlas();
    const categories = merged.categories || [];
    const collections = merged.collections || [];
    const currentColIds = new Set(
      app ? collections.filter((c) => (c.appIds || []).includes(app.id)).map((c) => c.id) : []
    );

    const modeHint = hasGithubConfig()
      ? '已連線 GitHub：儲存時將自動寫入倉庫並觸發 Actions 截圖部署。'
      : '本地即玩模式：儲存後立即以 mShots/SVG 呈現，可隨時匯出 atlas.json。';

    modal.innerHTML = `
      <form class="modal-panel" id="app-editor-form" novalidate>
        <div class="modal-head">
          <h2 id="app-modal-title">${escape(app ? `編輯工具 · ${app.code || ''}` : '新增 Web App 到圖鑑')}</h2>
          <button type="button" class="modal-close" data-close-app-modal aria-label="關閉表單">✕</button>
        </div>
        <div class="modal-body">
          <div class="inline-alert ${hasGithubConfig() ? 'is-ok' : 'is-warn'}" style="margin:0 0 14px;">
            ${escape(modeHint)}
          </div>
          <div class="form-grid">
            <div class="form-field is-full">
              <label for="f-url">工具網址 (URL)<span class="req">*</span></label>
              <input id="f-url" name="url" type="url" class="form-control" required placeholder="https://example.com" value="${escape(app?.url || '')}">
            </div>

            <div class="form-field">
              <label for="f-category">分類<span class="req">*</span></label>
              <select id="f-category" name="category" class="form-control" required>
                ${categories
                  .map(
                    (c) =>
                      `<option value="${escape(c.id)}"${(app?.category || categories[0]?.id) === c.id ? ' selected' : ''}>${escape(c.icon || '')} ${escape(c.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="form-field">
              <label for="f-name">工具名稱（選填）</label>
              <input id="f-name" name="name" type="text" class="form-control" placeholder="留空會先以網域暫定命名" value="${escape(app?.name || '')}">
            </div>

            <div class="form-field is-full">
              <label for="f-desc">一句話簡介（選填）</label>
              <textarea id="f-desc" name="description" class="form-control" placeholder="這個工具幫你解決什麼問題？（留空可由 Actions 自動抓取網站描述）">${escape(app?.description || '')}</textarea>
            </div>

            <div class="form-field">
              <label for="f-tags">標籤（逗號分隔）</label>
              <input id="f-tags" name="tags" type="text" class="form-control" placeholder="效率, 白板, 免費" value="${escape((app?.tags || []).join(', '))}">
            </div>

            <div class="form-field">
              <label for="f-aliases">搜尋別名 Aliases（逗號分隔）</label>
              <input id="f-aliases" name="aliases" type="text" class="form-control" placeholder="todo, 清單, note" value="${escape((app?.aliases || []).join(', '))}">
            </div>

            <div class="form-field">
              <label for="f-stack">技術棧 Stack（逗號分隔）</label>
              <input id="f-stack" name="stack" type="text" class="form-control" placeholder="HTML, PWA, WebAssembly" value="${escape((app?.stack || []).join(', '))}">
            </div>

            <div class="form-field">
              <label for="f-repo">GitHub Repo（選填）</label>
              <input id="f-repo" name="repoUrl" type="url" class="form-control" placeholder="https://github.com/owner/repo" value="${escape(app?.repoUrl || '')}">
            </div>

            <div class="form-field is-full">
              <label for="f-notes">個人使用筆記（選填）</label>
              <textarea id="f-notes" name="notes" class="form-control" placeholder="快捷鍵、帳號提醒或搭配技巧">${escape(app?.notes || '')}</textarea>
            </div>

            ${
              collections.length
                ? `<div class="form-field is-full">
                    <label>加入工具鏈合集</label>
                    <div class="check-row">
                      ${collections
                        .map(
                          (col) => `
                          <label class="check-label">
                            <input type="checkbox" name="collections" value="${escape(col.id)}"${currentColIds.has(col.id) ? ' checked' : ''}>
                            <span>${escape(col.name)}</span>
                          </label>`
                        )
                        .join('')}
                    </div>
                  </div>`
                : ''
            }

            <div class="form-field is-full">
              <label class="check-label">
                <input type="checkbox" name="pinnedDefault" value="1"${app?.pinnedDefault ? ' checked' : ''}>
                <span>設為預設精選置頂工具（新瀏覽器開啟時自動收藏）</span>
              </label>
            </div>
          </div>
          <div id="app-form-feedback" class="inline-alert is-err" hidden></div>
        </div>
        <div class="modal-foot">
          <div>
            ${
              app
                ? `<button type="button" class="btn btn-danger btn-sm" id="app-modal-delete">刪除此工具</button>`
                : `<span class="form-hint">只需填寫網址與分類即可快速入庫</span>`
            }
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-secondary" data-close-app-modal>取消</button>
            <button type="submit" class="btn btn-gold" id="app-modal-submit">${escape(app ? '儲存變更' : '新增入庫')}</button>
          </div>
        </div>
      </form>
    `;

    modal.hidden = false;
    document.body.classList.add('modal-open');
    modal.querySelector('#f-url').focus();

    const feedback = modal.querySelector('#app-form-feedback');
    const submitBtn = modal.querySelector('#app-modal-submit');

    modal.querySelector('#app-modal-delete')?.addEventListener('click', async () => {
      closeModal(modal);
      await deleteApp(app);
    });

    modal.querySelector('#app-editor-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      feedback.hidden = true;

      const form = event.currentTarget;
      const normalizedUrl = normalizeInputUrl(form.url.value);
      if (!normalizedUrl) {
        feedback.textContent = '請輸入有效的 http:// 或 https:// 網址。';
        feedback.hidden = false;
        form.url.focus();
        return;
      }

      const category = form.category.value;
      const rawName = form.name.value.trim();
      const domain = extractDomain(normalizedUrl);
      const repoUrl = form.repoUrl.value.trim() ? normalizeInputUrl(form.repoUrl.value) : '';
      if (form.repoUrl.value.trim() && !repoUrl) {
        feedback.textContent = 'GitHub Repo 網址格式不正確。';
        feedback.hidden = false;
        form.repoUrl.focus();
        return;
      }

      const selectedCols = Array.from(form.querySelectorAll('input[name="collections"]:checked')).map((el) => el.value);
      const existingApp = editingAppId ? merged.apps.find((a) => a.id === editingAppId) : null;
      const idCode = existingApp ? { id: existingApp.id, code: existingApp.code } : getNextIdAndCode(merged.apps);
      const urlChanged = existingApp && existingApp.url !== normalizedUrl;

      const record = {
        id: idCode.id,
        code: idCode.code,
        name: rawName || domain || '未命名工具',
        url: normalizedUrl,
        repoUrl,
        category,
        tags: splitCommaList(form.tags.value),
        aliases: splitCommaList(form.aliases.value),
        stack: splitCommaList(form.stack.value),
        description: form.description.value.trim(),
        notes: form.notes.value.trim(),
        thumb: existingApp?.thumb || `assets/thumbs/${idCode.id}.webp`,
        status: existingApp && !urlChanged ? existingApp.status || 'checking' : 'checking',
        lastChecked: existingApp && !urlChanged ? existingApp.lastChecked || '' : '',
        createdAt: existingApp?.createdAt || new Date().toISOString().slice(0, 10),
        pinnedDefault: Boolean(form.pinnedDefault.checked),
        relatedIds: existingApp?.relatedIds || []
      };

      submitBtn.disabled = true;
      submitBtn.textContent = '儲存中…';

      const overrides = loadLocalOverrides();
      const nextPending = !existingApp || urlChanged || existingApp._localPendingThumb;
      overrides.deletes = (overrides.deletes || []).filter((id) => id !== record.id);
      overrides.upserts[record.id] = {
        ...record,
        _localPendingThumb: nextPending
      };
      overrides.collectionMap[record.id] = selectedCols;
      overrides.dirty = true;

      // 建立暫時合併版本供 GitHub 直寫使用
      const previewAtlas = stripInternalFlags(getMergedAtlas());
      const existingIdx = previewAtlas.apps.findIndex((a) => a.id === record.id);
      if (existingIdx >= 0) previewAtlas.apps[existingIdx] = record;
      else previewAtlas.apps.push(record);
      previewAtlas.collections = previewAtlas.collections.map((col) => {
        const set = new Set(col.appIds || []);
        if (selectedCols.includes(col.id)) set.add(record.id);
        else set.delete(record.id);
        return { ...col, appIds: Array.from(set) };
      });

      if (hasGithubConfig()) {
        try {
          await writeAtlasToGithub(
            previewAtlas,
            `${existingApp ? 'chore(atlas): update' : 'feat(atlas): add'} ${record.code} ${record.name}`
          );
          // 同步成功後移除本地該筆 dirty 標記，但保留 pendingThumb 直到下次重整抓到 Actions 縮圖
          clearLocalOverrides();
          const newBase = previewAtlas;
          newBase.apps = newBase.apps.map((a) =>
            a.id === record.id && nextPending ? { ...a, _localPendingThumb: true } : a
          );
          closeModal(modal);
          onDataChanged(newBase);
          showToast(
            messages?.toasts?.githubSaved || '已寫入倉庫！GitHub Actions 約 45 秒內會自動產生高清縮圖並重新部署',
            'success',
            5600
          );
          return;
        } catch (err) {
          saveLocalOverrides(overrides);
          onDataChanged();
          feedback.textContent = `GitHub 直寫失敗，已先幫您安全暫存於瀏覽器本地：${err.message}`;
          feedback.hidden = false;
          submitBtn.disabled = false;
          submitBtn.textContent = existingApp ? '儲存變更' : '新增入庫';
          return;
        }
      }

      saveLocalOverrides(overrides);
      closeModal(modal);
      onDataChanged();
      showToast(
        messages?.toasts?.localSaved || '已儲存於瀏覽器本地！可至側邊欄一鍵匯出最新 atlas.json',
        'success',
        4200
      );
    });
  }

  async function deleteApp(app) {
    if (!app) return;
    const ok = window.confirm(`確定要移除「${app.code || ''} ${app.name}」嗎？`);
    if (!ok) return;

    const overrides = loadLocalOverrides();
    delete overrides.upserts[app.id];
    delete overrides.collectionMap[app.id];
    overrides.deletes = Array.from(new Set([...(overrides.deletes || []), app.id]));
    overrides.dirty = true;

    const personal = getPersonalState();
    personal.favorites = (personal.favorites || []).filter((id) => id !== app.id);
    setPersonalState(personal);

    const previewAtlas = stripInternalFlags(getMergedAtlas());
    previewAtlas.apps = previewAtlas.apps
      .filter((a) => a.id !== app.id)
      .map((a) => ({ ...a, relatedIds: (a.relatedIds || []).filter((rid) => rid !== app.id) }));
    previewAtlas.collections = previewAtlas.collections.map((col) => ({
      ...col,
      appIds: (col.appIds || []).filter((id) => id !== app.id)
    }));

    if (hasGithubConfig()) {
      try {
        await writeAtlasToGithub(previewAtlas, `chore(atlas): remove ${app.code || ''} ${app.name}`);
        clearLocalOverrides();
        onDataChanged(previewAtlas);
        showToast('已從 GitHub 倉庫移除並觸發重新部署。', 'success', 4200);
      } catch (err) {
        saveLocalOverrides(overrides);
        onDataChanged();
        showToast(`GitHub 移除失敗，已先於本地隱藏：${err.message}`, 'warn', 4600);
      }
    } else {
      saveLocalOverrides(overrides);
      onDataChanged();
      showToast(messages?.toasts?.deletedLocal || '已從本地清單移除', 'info', 3400);
    }

    if (document.getElementById('detail-page')) {
      const rootPath = document.body.dataset.root || '../';
      window.location.href = `${rootPath}catalog/`;
    }
  }

  /* ---------- 備份 / 匯出與 GitHub 同步設定 Modal ---------- */
  function ensureSettingsModal() {
    if (settingsModal) return settingsModal;
    settingsModal = document.createElement('div');
    settingsModal.className = 'modal-backdrop';
    settingsModal.id = 'settings-modal';
    settingsModal.hidden = true;
    settingsModal.setAttribute('role', 'dialog');
    settingsModal.setAttribute('aria-modal', 'true');
    settingsModal.setAttribute('aria-labelledby', 'settings-modal-title');
    document.body.appendChild(settingsModal);

    settingsModal.addEventListener('click', (event) => {
      if (event.target === settingsModal || event.target.closest('[data-close-settings]')) {
        closeModal(settingsModal);
      }
    });

    return settingsModal;
  }

  function openSettingsModal(focusTab = 'github') {
    const modal = ensureSettingsModal();
    const cfg = loadGithubConfig();
    const dirty = isAtlasDirty();

    modal.innerHTML = `
      <div class="modal-panel">
        <div class="modal-head">
          <h2 id="settings-modal-title">備份匯出與 GitHub 同步設定</h2>
          <button type="button" class="modal-close" data-close-settings aria-label="關閉設定">✕</button>
        </div>
        <div class="modal-body">
          <section class="settings-section" id="sec-github">
            <h3>GitHub REST API 直寫模式（選用）</h3>
            <p>
              填入你的倉庫與 <strong>Fine-grained Personal Access Token</strong>（只需授權單一倉庫 <code>Contents: Read and write</code>），
              日後於網頁按「+ 新增 App」即可直接寫入 <code>assets/atlas.json</code> 並觸發 GitHub Actions 自動截圖部署。
              Token <strong>只儲存在你自己的瀏覽器 localStorage</strong>。
            </p>
            <div class="form-grid">
              <div class="form-field">
                <label for="gh-repo">倉庫名稱 (owner/repo)</label>
                <input id="gh-repo" class="form-control" type="text" placeholder="username/personal-atlas" value="${escape(cfg.repo)}">
              </div>
              <div class="form-field">
                <label for="gh-branch">分支名稱</label>
                <input id="gh-branch" class="form-control" type="text" placeholder="main" value="${escape(cfg.branch || 'main')}">
              </div>
              <div class="form-field is-full">
                <label for="gh-token">Fine-grained PAT Token</label>
                <input id="gh-token" class="form-control" type="password" autocomplete="off" placeholder="github_pat_..." value="${escape(cfg.token)}">
              </div>
            </div>
            <div class="settings-actions" style="margin-top:12px;">
              <button type="button" class="btn btn-gold btn-sm" id="gh-save-btn">儲存設定</button>
              <button type="button" class="btn btn-secondary btn-sm" id="gh-test-btn">測試倉庫連線</button>
              <button type="button" class="btn btn-danger btn-sm" id="gh-clear-btn">清除 Token</button>
            </div>
            <div id="gh-status" class="inline-alert" hidden></div>
          </section>

          <section class="settings-section" id="sec-backup">
            <h3>資料匯出與個人備份</h3>
            <p>
              ${dirty ? '偵測到您目前有尚未提交的本地新增/編輯紀錄，可立即下載最新 atlas.json 覆蓋倉庫檔案。' : '隨時匯出完整 atlas.json 或包含「我的最愛 + 使用紀錄」的個人備份檔。'}
            </p>
            <div class="settings-actions">
              <button type="button" class="btn btn-primary btn-sm" id="btn-export-atlas">匯出最新 atlas.json</button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-export-backup">匯出完整個人備份</button>
              <label class="btn btn-secondary btn-sm" style="margin:0;cursor:pointer;">
                匯入備份 JSON
                <input type="file" id="input-import-backup" accept="application/json,.json" hidden>
              </label>
              <button type="button" class="btn btn-ghost btn-sm" id="btn-reset-overrides">清除本地暫存覆寫</button>
            </div>
          </section>
        </div>
        <div class="modal-foot">
          <span class="form-hint">目前模式：${escape(hasGithubConfig() ? 'GitHub 直寫自動化' : '本地即玩模式')}</span>
          <button type="button" class="btn btn-secondary btn-sm" data-close-settings>完成</button>
        </div>
      </div>
    `;

    modal.hidden = false;
    document.body.classList.add('modal-open');

    const statusBox = modal.querySelector('#gh-status');
    const showStatus = (msg, kind = 'is-ok') => {
      statusBox.textContent = msg;
      statusBox.className = `inline-alert ${kind}`;
      statusBox.hidden = false;
    };

    modal.querySelector('#gh-save-btn').addEventListener('click', () => {
      const repo = modal.querySelector('#gh-repo').value.trim();
      const branch = modal.querySelector('#gh-branch').value.trim() || 'main';
      const token = modal.querySelector('#gh-token').value.trim();
      if (!parseGithubRepo(repo)) {
        showStatus('請輸入正確的倉庫格式 owner/repo。', 'is-err');
        return;
      }
      if (!token) {
        showStatus('請填入 GitHub Fine-grained Token。', 'is-err');
        return;
      }
      saveGithubConfig({ repo: parseGithubRepo(repo).full, branch, token });
      onDataChanged();
      showStatus('已儲存 GitHub 直寫設定（僅存放於本機瀏覽器 localStorage）。', 'is-ok');
      showToast('已啟用 GitHub 直寫模式', 'success', 2600);
    });

    modal.querySelector('#gh-test-btn').addEventListener('click', async () => {
      const repo = modal.querySelector('#gh-repo').value.trim();
      const branch = modal.querySelector('#gh-branch').value.trim() || 'main';
      const token = modal.querySelector('#gh-token').value.trim();
      showStatus('正在測試 GitHub API 連線…', 'is-warn');
      try {
        const info = await testGithubConnection({ repo, branch, token });
        showStatus(`連線成功！倉庫：${info.full_name}（預設分支：${info.default_branch}）。`, 'is-ok');
      } catch (err) {
        showStatus(err.message, 'is-err');
      }
    });

    modal.querySelector('#gh-clear-btn').addEventListener('click', () => {
      clearGithubConfig();
      modal.querySelector('#gh-token').value = '';
      onDataChanged();
      showStatus('已從瀏覽器清除 Token，切換回本地即玩模式。', 'is-warn');
    });

    modal.querySelector('#btn-export-atlas').addEventListener('click', () => {
      const clean = stripInternalFlags(getMergedAtlas());
      downloadJsonFile('atlas.json', clean);
      showToast('已下載最新 atlas.json', 'success', 2600);
    });

    modal.querySelector('#btn-export-backup').addEventListener('click', () => {
      const backup = {
        type: 'personal-web-app-atlas-backup',
        exportedAt: new Date().toISOString(),
        atlas: stripInternalFlags(getMergedAtlas()),
        personal: getPersonalState(),
        overrides: loadLocalOverrides()
      };
      downloadJsonFile(`atlas-backup-${new Date().toISOString().slice(0, 10)}.json`, backup);
      showToast('已匯出完整個人備份檔', 'success', 2600);
    });

    modal.querySelector('#input-import-backup').addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (data?.personal && typeof data.personal === 'object') {
          setPersonalState({
            favoritesInitialized: true,
            favorites: Array.isArray(data.personal.favorites) ? data.personal.favorites : [],
            usage: data.personal.usage && typeof data.personal.usage === 'object' ? data.personal.usage : {},
            cardClickMode: data.personal.cardClickMode === 'detail' ? 'detail' : 'new-tab'
          });
        }
        if (data?.overrides && typeof data.overrides === 'object') {
          saveLocalOverrides(data.overrides);
        } else if (data?.atlas && Array.isArray(data.atlas.apps)) {
          const ov = loadLocalOverrides();
          for (const app of data.atlas.apps) {
            if (app && app.id) ov.upserts[app.id] = app;
          }
          ov.dirty = true;
          saveLocalOverrides(ov);
        }
        onDataChanged();
        showToast('備份還原完成！', 'success', 2800);
        closeModal(modal);
      } catch {
        showStatus('備份檔格式錯誤，無法讀取 JSON。', 'is-err');
      }
      event.target.value = '';
    });

    modal.querySelector('#btn-reset-overrides').addEventListener('click', () => {
      if (!window.confirm('確定要清除瀏覽器本地的新增/編輯暫存並還原為 atlas.json 原始資料嗎？')) return;
      clearLocalOverrides();
      onDataChanged(getBaseAtlas());
      showToast('已還原為倉庫原始 atlas.json 資料', 'info', 2600);
      closeModal(modal);
    });

    if (focusTab === 'backup') {
      modal.querySelector('#sec-backup')?.scrollIntoView({ block: 'nearest' });
    } else {
      modal.querySelector('#gh-repo')?.focus();
    }
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (appModal && !appModal.hidden) closeModal(appModal);
      else if (settingsModal && !settingsModal.hidden) closeModal(settingsModal);
    }
  });

  return {
    openAppModal,
    openSettingsModal,
    deleteApp
  };
}

# 配合己用工具包（Personal Web App Atlas）

一個嚴格遵循 **「零前端框架（Zero-Framework）、資料驅動（Data-Driven）、Core 與 Brand 分離、免後端伺服器、極速載入」** 原則打造的個人 Web App 收納與啟動圖鑑網站。

- 純原生 **HTML5 / CSS3 / ES Modules (`.mjs`)**，前端零第三方依賴、無打包流程。
- 可免費部署於 **GitHub Pages** 或 **Cloudflare Pages**，所有內部路徑均採相對路徑，支援子路徑部署。
- 搭配 **GitHub Actions + Playwright + sharp**，自動抓取真實 `<title>` / `<meta description>`、產生高清 WebP 縮圖、執行健康檢查並自動更新 `?v=<hash>` 快取雜湊。

---

## 目錄結構

```text
├── index.html                  # 首頁 Dashboard（Hero、Bento 統計、置頂最愛、快捷膠囊、合集、推薦）
├── catalog/index.html          # 多維度篩選圖鑑庫（網格/清單切換、URLSearchParams 雙向同步）
├── detail/index.html           # 雙向關聯詳情頁（完整截圖、技術棧索引、同系列工具、iframe 預覽）
├── assets/
│   ├── style.css               # 核心層：Design Tokens、四層 App Shell、RWD 與無障礙規則
│   ├── app.mjs                 # 核心層：按需激活、雙 JSON 並行載入、localStorage、XSS escape()
│   ├── search.mjs              # 核心層：純函式搜尋引擎（全半形/大小寫正規化、別名比對、多維篩選）
│   ├── global-search.mjs       # 核心層：「/」與「Cmd/Ctrl+K」Raycast 級快捷搜尋 Omnibox
│   ├── relation-view.mjs       # 核心層：O(1) 雙向反向索引與關聯卡片渲染模組
│   ├── manager.mjs             # 核心層：新增/編輯彈窗、三層混合縮圖解析、備份與 GitHub 直寫模組
│   ├── messages.json           # 文案層：所有介面文案與標籤
│   ├── atlas.json              # 資料層：Web App 實體、分類與合集資料
│   ├── thumbs/                 # 自動產生的 960px WebP 縮圖資料夾
│   └── brand/
│       ├── home.css            # 品牌層：深墨綠 × 暖金漸層、Bento 卡片柔光與紋理微調
│       └── share.mjs           # 品牌層：一鍵複製網址、分享摘要與 Toast 提示
├── scripts/
│   └── sync-apps.mjs           # 自動化腳本：Playwright 截圖轉 WebP、健康檢查、更新 ?v=hash
├── .github/workflows/
│   └── sync-apps.yml           # GitHub Actions：自動截圖回寫倉庫並部署 GitHub Pages
└── package.json                # 僅供 scripts/sync-apps.mjs 使用（playwright、sharp）
```

---

## 本地預覽

前端不需要 `npm install`，透過任一靜態伺服器即可開啟：

```bash
# 方式一：Python 內建伺服器
python3 -m http.server 8080

# 方式二：npx serve
npx serve .
```

接著開啟瀏覽器瀏覽 `http://localhost:8080`。

### 快捷鍵一覽
| 快捷鍵 | 功能 |
| :--- | :--- |
| `/` 或 `Cmd/Ctrl + K` | 聚焦頂部全域搜尋（Omnibox） |
| `↑` / `↓` | 在搜尋結果間上下移動 |
| `Enter` | 新分頁直接開啟選中工具並記錄使用次數 |
| `Shift + Enter` | 前往選中工具的詳情頁 |
| `Esc` | 關閉搜尋下拉、預覽彈窗或手機抽屜選單 |

---

## 2 分鐘啟用 GitHub Pages

1. 將此專案推送至你的 GitHub 倉庫（預設分支為 `main`）。
2. 前往倉庫的 **Settings → Pages**。
3. 在 **Build and deployment → Source** 下拉選單選擇 **GitHub Actions**。
4. 前往 **Settings → Actions → General → Workflow permissions**，確認勾選 **Read and write permissions**（讓 Actions 可以自動 commit 更新後的 `.webp` 縮圖與 `atlas.json`）。
5. 回到 **Actions** 分頁手動執行一次 `Sync Atlas Thumbnails & Deploy Pages`（或推送任何 `assets/atlas.json` 變更），完成後即可取得專屬網址！

---

## 設定 Fine-grained Token（啟用網頁內建 GitHub 直寫入庫）

不設定 Token 時也能直接使用「**本地即玩模式**」（新增工具會先暫存瀏覽器 `localStorage`，並可隨時一鍵匯出最新 `atlas.json`）。

若希望在網站上按 **「+ 新增 App」** 後直接寫入倉庫並自動觸發截圖部署：

1. 前往 GitHub：**Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**。
2. 填寫名稱（例如 `atlas-web-writer`）與效期。
3. **Repository access**：選擇 **Only select repositories**，只勾選這個圖鑑倉庫。
4. **Permissions → Repository permissions**：將 **Contents** 設為 **Read and write**（其他權限全部維持 No access）。
5. 產生後複製 `github_pat_...` 字串，回到網站點擊左側欄底部的 **「GitHub 同步」**，貼上 `owner/repo`、分支名稱（`main`）與 Token。
6. 按下 **「測試倉庫連線」** 確認成功後儲存即可！

> **資安提醒**：Token 僅存放於你本人瀏覽器的 `localStorage`，**切勿將 Token 提交至任何程式碼檔案或公開倉庫**。

---

## Core 與 Brand 換皮指南

日後想調整整體視覺風格，只需要修改：
1. `assets/style.css` 頂部的 `:root` 色彩與字體 Design Tokens（`--ink`、`--green`、`--green-deep`、`--gold`、`--paper`）。
2. `assets/brand/home.css` 的 Hero 漸層、Bento 光暈與 Toast 外觀。
3. `assets/brand/share.mjs` 的分享摘要模板。

無須更動 `search.mjs`、`relation-view.mjs`、`global-search.mjs`、`manager.mjs` 與 `app.mjs` 任何一行邏輯。

---

## 本地手動執行自動化腳本

```bash
npm install
npx playwright install chromium
node scripts/sync-apps.mjs             # 僅同步缺圖或超過 7 天未檢查項目
node scripts/sync-apps.mjs --force     # 強制重截全部縮圖
node scripts/sync-apps.mjs --hash-only # 僅更新 HTML 中的 ?v=<hash>
```

# 白教堂血案 · Whitechapel v8.2.0

本版以 Whitechapel v8.1 獨立 HTML 為基礎，提供離線單人傑克、單人警方及上帝視角觀戰。遊戲使用原版地圖、現行 AI、複盤及四段內嵌錄音。

**[開啟 GitHub Pages 遊戲](https://lin-wei-han.github.io/whitechapel/)**

## 本機執行

1. 保留 `Whitechapel_v8_2.html`、`assets/` 與 `audio/bgm/` 的相對位置。
2. 公開儲存庫的工作副本可從作者頁取得下表四首，按檔名放入 `audio/bgm/`。
3. 使用 Chrome 或 Edge 開啟 HTML。首次點擊後播放。若瀏覽器阻擋，下一次有效操作會重試。也可在本機用 `python -m http.server 8128 --bind 127.0.0.1` 執行，再開啟 `http://127.0.0.1:8128/Whitechapel_v8_2.html`。

| 檔名 | 來源與選擇 |
|---|---|
| `lobby.mp3` | [Foggy London Clocktower](https://bgm.kurashi-dougu-memo.com/en/tracks/kiri-no-london-no-tokeidai) · [官方 MP3](https://bgm.kurashi-dougu-memo.com/_emdash/api/media/file/01M7JASWXT9YTHXXQ6M3C77F6Z.mp3) |
| `night.ogg` | [AssetSmithy 官方素材包](https://assetsmithy.itch.io/3-free-victorian-mystery-music-tracks-gothic-detective-sampler-royalty-free) · Manor at Night 的 Seamless Loop OGG |
| `investigation.mp3` | [Intervention](https://www.scottbuckley.com.au/library/intervention/) · [No Piano Melody MP3](https://www.scottbuckley.com.au/library/wp-content/uploads/2019/01/sb_intervention_nomelody.mp3) |
| `pursuit.ogg` | 同一 AssetSmithy 素材包中的 The Ticking Mystery 的 Seamless Loop OGG |

瀏覽器無法播放 OGG 時，會嘗試 `night.mp3`、`pursuit.mp3`。兩檔由各自的官方 OGG 循環版轉成 320 kbps MP3，保留同一曲段。優先使用 OGG，因各瀏覽器對 MP3 循環接點的處理有差異。素材 ZIP 留在專案外，受限制的原音檔留在本機。

## 正式版建置

使用 Python 3 與 FFmpeg。執行 `python scripts/build_release.py --bgm-dir audio/bgm`，或以 `--download` 取代 `--bgm-dir audio/bgm` 從作者站取得音檔。建置會比對四首來源的 SHA-256、產生兩個 MP3 相容版本，並把音樂整合進 `release/index.html`。保留同層的 `assets/` 即可執行。

GitHub Pages 核對 `pages.sha256` 並部署 `pages/index.html` 和兩張封面素材。發佈新版時，以已驗證的 `release/index.html` 更新 `pages/index.html`，再依 `pages.sha256` 的路徑重算校驗值。玩家與觀戰存檔各自保存在目前瀏覽器與網站網址下。素材署名見 [AUDIO_CREDITS.md](AUDIO_CREDITS.md) 或遊戲內的音樂資訊。

## 上帝視角觀戰

從主選單選擇「上帝視角 · AI 對決 AI」。傑克和警方會自動行動、換夜及結案。觀戰會持續顯示地圖，可看到警方部署及本回合移動線、傑克目前位置、路線與藏身處。馬車和小巷會在落點顯示圖示與短閃。可暫停、繼續，或於結案後開啟全局複盤。

有想保留的進度時按「儲存觀戰」，之後從主選單選「繼續遊戲」，在規則頁選觀戰存檔。觀戰只保留最後一次手動儲存的進度，與玩家存檔各用自己的欄位。

## 選用規則與續玩

從主選單選模式後，在規則頁勾選想用的規則，或以基本規則開局。續玩時會載入存檔原有規則。變更選用規則會另開同模式新局，若要覆蓋玩家存檔，畫面會先要求確認。

## 音樂邏輯

- LOBBY：主選單、結案畫面與全局複盤。結案時用 3 秒交叉淡入淡出接回 Foggy London Clocktower，返回主選單時接著播。
- NIGHT：藏身處選擇、配置女人與巡邏、信件配置、等待及揭露巡邏。
- INVESTIGATION：追捕與調查；公開移動軌剩餘額度 >3，或無法安全判斷時。
- PURSUIT：追捕期間 `19 - 公開移動軌索引 <= 3`。使用既有 `remaining()` 相同的公開額度，馬車消耗兩格；不讀取秘密位置。夜間檢視保留本夜追捕階段所對應的音樂。
- 同一狀態不重播；新曲載入成功才開始 3 秒交叉淡入淡出。快速切換時取消失效的載入任務；缺檔安全淡出至靜音。
- 四首單曲循環。犯罪現場、馬車、小巷的錄音與背景音量皆漸變，部署、普通移動、線索及逮捕提示也會短暫降低 BGM。音量／靜音與事件音效開關分離。
- 控制項位於主選單及局內頂部，預設開啟、25%，localStorage 鍵 `whitechapel-bgm-settings-v1`，不改既有存檔鍵。
- 支援 Web Audio 的同源 HTTP(S) 頁面使用 Web Audio gain。直接開啟本機 HTML 使用原生音量。iOS 的音量、首次互動與錄音仍待實機驗證。
- 四首原始素材測得 −16.1 至 −14.6 LUFS，保留原始動態。大廳與調查使用原 MP3 的曲尾，夜晚與追捕使用作者的循環版本。

發現線索時，命中的地圖圓圈會短暫亮起並播放兩拍警示。逮捕有獨立的兩拍提示。可用「動畫」關閉新增的短閃，或用「音效」關閉提示音。

## 測試

- `node tests/test_bgm.cjs` 共 10 組通過，HTML 內的 JavaScript 語法檢查通過。涵蓋結案接曲、背景音量漸變及快速切回後的媒體錯誤。
- 本次以 Chrome、Edge 和 Chrome 直接開啟 HTML 驗證提示音、錄音淡入淡出及結案配樂。另重跑三種遊戲模式至合法結案。量測結果、前次 Windows Playwright WebKit 的 MP3 降級結果及待辦見 `HANDOFF.md`。
- 本專案無 npm 建置流程；直接使用 HTML。

音樂署名請見 `AUDIO_CREDITS.md`。

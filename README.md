# Gitea Browser

![Gitea Browser](assets/store/cover.png)

**English**: This Orca plugin shows the pull requests, issues and project boards of a self-hosted Gitea server. It opens in the right sidebar or in a main tab, and it follows the layout of Orca's Tasks page. The interface is in Traditional Chinese only.

- Click "Gitea" in the status bar, or press `Mod+Alt+G`. Then enter the server URL and a token.
- The plugin can write to Gitea: comments, reviews, merges, labels and new issues. It can also start an Orca agent. A read-only token is sufficient to browse.
- The plugin replaces Orca's "open Tasks" action. You can turn this off in the Orca settings.
- This is an early version. The write actions and the agent start have automated tests with simulated servers only. Nobody confirmed them on a real Gitea server yet.

This is an unofficial plugin. Gitea and Orca do not make or endorse it.

---

非官方外掛，與 Gitea 和 Orca 官方無關。這是早期版本：寫入功能和啟動 agent 只用模擬伺服器測試過，還沒有在真正的 Gitea 上確認。

以 Orca 內建「任務」頁的版面，在右側邊欄或主面板分頁處理自架 Gitea 的 PR、Issue 和 Project。

按狀態列右下角的「Gitea」（可在外掛設定改到左側或隱藏）、按 `Ctrl+Alt+G`，或在命令面板選「開啟 Gitea 任務」。第一次使用時輸入網址和 token。

外掛也會取代 Orca 內建的「開啟任務」動作（快捷鍵、命令面板和選單），可以在 Orca 的設定關閉。左側導覽列的「任務」按鈕不受影響，仍然開啟內建頁。

預設開在右側邊欄。在外掛設定的「開啟方式」可以改成主面板分頁。

Orca 的主面板分頁一定要對應一個檔案，所以外掛會在目前的工作區放一個空檔案 `Gitea 任務`，並重複使用它，不會覆寫已有的檔案。在 Git repo 裡，它會顯示成未追蹤的檔案。Orca 不會告訴外掛你正在看哪個 WSL 工作區，所以那時會開在最近使用的 WSL 工作區，而且要自己點一下分頁。分頁名稱就是檔名，上方的路徑列由 Orca 顯示，外掛無法隱藏。

**主題**：右上角的調色盤可以切換「跟隨 Orca」或 Gitea 的淺色、深色外觀。要讓整個 Orca 換色，請在 Orca 的外觀設定選「Gitea Light」或「Gitea Dark」。

- **列表**：Reviewer、Checks、merge 狀態、變更行數。支援 `is:pr is:open author:@me label:bug` 這類查詢、篩選面板和分頁。
- **詳細頁**：Conversation、Checks、Files changed。可以 comment、review、merge、close，以及修改 Reviewers、Assignees 和 Labels。
- **新增 Issue**，以及**開始**：在選擇的 Orca 工作區啟動 agent，指示內容可以先修改。
- **Projects**：唯讀顯示單一 repo 的 board。

側邊欄和主面板是同一個畫面，窄的時候表格會變成卡片。

## 限制

- Orca 不開放外掛擴充內建的「任務」頁，所以這是獨立的分頁。
- Gitea 只能依「我」篩選 Reviewer。Draft、Merged 等 Gitea 不支援的條件由外掛自行篩選，最多檢查 500 項。
- 沒有 inline comment（可以閱讀，但不能新增），也不顯示 PR 對應的 Orca 工作區。

## 安全

- token 存在 Orca 的加密儲存區，只傳送到你連線的網址。抓頭像時不附 token，而且只抓同一台伺服器的圖片。
- 只接受 `https://`，不跟隨轉址。憑證驗證保持開啟，並額外信任作業系統的憑證庫。
- 瀏覽只需要唯讀 token。寫入功能需要 `repository` 和 `issue` 的寫入權限，加上 `user` 的讀取權限。
- Merge 和 close 會先要求確認。Merge 時會附上你看到的 commit，如果之後有人 push，Gitea 會拒絕。
- 「開始」會執行 Orca 自己的命令列工具，不經過 shell。Issue 文字不會變成命令或選項。

## 開發

`src/` 在 worker 執行：`gitea.ts` 是傳輸層，`tasks.ts` 是任務頁的讀寫，`orca-cli.ts` 啟動 agent。`editor/` 是任務頁畫面。沒有建置步驟。

```sh
orca plugin types .
orca plugin test .
orca plugin check .
```

主題顏色和標誌來自 [Gitea](https://github.com/go-gitea/gitea)（MIT）。版面參考 [Orca](https://github.com/stablyai/orca)（MIT）。圖示來自 [Lucide](https://lucide.dev)（ISC）。

授權：[MIT](LICENSE)。第三方授權全文見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

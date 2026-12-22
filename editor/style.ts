// Sizes and tones follow Orca's own task page (MIT), on the theme variables Orca gives to frames.
import { palettes } from './skins'

export const css = `
*{box-sizing:border-box}
[hidden]{display:none!important}
body{--good:#047857;--bad:#be123c;--warn:#b45309;--violet:#7e22ce;--add:color-mix(in srgb,#10b981 14%,transparent);--rem:color-mix(in srgb,#f43f5e 14%,transparent);--link:inherit;--line:color-mix(in srgb,var(--orca-border) 60%,transparent)}
.dark body{--good:#6ee7b7;--bad:#fda4af;--warn:#fcd34d;--violet:#d8b4fe}
body{margin:0;height:100vh;font:13px/1.5 var(--orca-font-sans);color:var(--orca-foreground);background:var(--orca-background);overflow:hidden}
main,.home,.detail{height:100%;display:flex;flex-direction:column;min-height:0}
h1,h2,h3,p{margin:0}
button,input,select,textarea{font:inherit;color:inherit}
.icon{flex:none}
.grow{flex:1;min-width:0}.truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.muted{color:var(--orca-muted-foreground)}.good{color:var(--good)}.bad,.error{color:var(--bad)}.warn{color:var(--warn)}
.error{overflow-wrap:anywhere}.pad{padding:24px}
:focus-visible{outline:2px solid var(--orca-ring);outline-offset:-1px}

.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:28px;padding:0 10px;border:1px solid transparent;border-radius:6px;background:transparent;font-size:12px;font-weight:500;white-space:nowrap;cursor:pointer;transition:background .12s}
.btn:disabled{opacity:.5;cursor:default}
.btn.square{width:28px;padding:0}.btn.small{height:22px;font-size:11px}.btn.square.small{width:22px}.btn.tiny{height:24px;font-size:11px;padding:0 8px}.btn.square.tiny{width:22px;padding:0}
.btn.flush{padding:0 6px;margin-left:-6px}
.outline{border-color:var(--orca-border);background:color-mix(in srgb,var(--orca-input) 20%,transparent)}
.outline:hover:enabled,.ghost:hover:enabled{background:var(--orca-accent);color:var(--orca-accent-foreground)}
.ghost.muted{color:var(--orca-muted-foreground)}
.primary{background:var(--orca-primary);color:var(--orca-primary-foreground)}.primary:hover:enabled{background:color-mix(in srgb,var(--orca-primary) 88%,transparent)}
.primary.danger{background:var(--orca-destructive);color:#fff}
.busy .icon{animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(1turn)}}

.band{display:flex;align-items:center;gap:8px;flex:none;padding:0 20px;border-bottom:1px solid var(--orca-border)}
.header{height:52px}.header h1{font-size:15px;font-weight:600;letter-spacing:-.01em;margin-right:4px}
.source{display:flex;border:1px solid var(--orca-border);border-radius:6px;padding:2px}.source .on{display:flex;align-items:center;height:22px;padding:0 8px;border-radius:4px;background:var(--orca-muted);font-size:11px;font-weight:500}
.repo{max-width:260px}.repo span{overflow:hidden;text-overflow:ellipsis}
.toolbar{height:42px}.tabs{display:flex;gap:18px;align-self:stretch}
.tab{height:auto;align-self:stretch;padding:0;border:0;border-radius:0;color:var(--orca-muted-foreground);position:relative}
.tab:hover,.tab[aria-selected=true]{color:var(--orca-foreground)}
.tab[aria-selected=true]::after{content:"";position:absolute;inset:auto 0 -1px;height:2px;border-radius:2px;background:var(--orca-foreground)}
.count{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 5px;border-radius:99px;background:var(--orca-muted);color:var(--orca-muted-foreground);font-size:10px;font-weight:500}
.count.bad{color:var(--bad)}
.search{display:flex;align-items:center;gap:6px;flex:0 1 340px;min-width:140px;height:28px;padding:0 4px 0 8px;border:1px solid var(--orca-border);border-radius:6px;background:color-mix(in srgb,var(--orca-input) 20%,transparent);color:var(--orca-muted-foreground)}
.search:focus-within{border-color:var(--orca-ring)}
.search input{flex:1;min-width:0;border:0;background:transparent;outline:0;font-size:12px;color:var(--orca-foreground)}
kbd{font:10px var(--orca-font-sans);border:1px solid var(--orca-border);border-radius:4px;padding:0 4px;white-space:nowrap}
.pills{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 20px;border-bottom:1px solid var(--line)}
.pill{height:24px;padding:0 9px;border-radius:99px;border-color:var(--orca-border);background:color-mix(in srgb,var(--orca-muted) 50%,transparent);font-size:11px;gap:5px}
.pill:hover:enabled{background:var(--orca-accent)}
.pill.good{border-color:color-mix(in srgb,var(--good) 30%,transparent);background:color-mix(in srgb,var(--good) 10%,transparent)}
.pill.bad{border-color:color-mix(in srgb,var(--bad) 30%,transparent);background:color-mix(in srgb,var(--bad) 10%,transparent)}
.pill.warn{border-color:color-mix(in srgb,var(--warn) 30%,transparent);background:color-mix(in srgb,var(--warn) 10%,transparent)}
.alert{display:flex;align-items:center;gap:8px;margin:10px 20px;padding:8px 12px;border:1px solid var(--orca-border);border-radius:8px;background:color-mix(in srgb,var(--orca-muted) 40%,transparent);font-size:12px;overflow-wrap:anywhere}
.alert.bad{border-color:color-mix(in srgb,var(--bad) 35%,transparent);background:color-mix(in srgb,var(--bad) 8%,transparent)}

.list{flex:1;min-height:0;overflow:auto}
.row{--bg:var(--orca-background);display:grid;gap:12px;align-items:center;min-height:48px;padding:0 20px 0 0;border-bottom:1px solid var(--line);background:var(--bg);cursor:pointer}
.pulls .row{grid-template-columns:92px minmax(340px,2fr) 132px 118px 128px 92px 110px;min-width:1084px}
.issues .row{grid-template-columns:92px minmax(320px,1fr) 84px 100px 92px 110px;min-width:858px}
.row:not(.heading):hover{--bg:color-mix(in srgb,var(--orca-accent) 55%,var(--orca-background))}
.row.heading{--bg:color-mix(in srgb,var(--orca-muted) 25%,var(--orca-background));position:sticky;top:0;z-index:3;min-height:32px;font-size:11px;font-weight:500;letter-spacing:.06em;text-transform:uppercase;color:var(--orca-muted-foreground);cursor:default}
.cell{display:flex;align-items:center;min-width:0}
.cell.id{position:sticky;left:0;z-index:2;align-self:stretch;padding-left:20px;background:var(--bg)}
.cell.name{position:sticky;left:92px;z-index:2;align-self:stretch;flex-direction:column;align-items:stretch;justify-content:center;gap:2px;padding:8px 12px 8px 0;border-right:1px solid var(--line);background:var(--bg)}
.row.heading .name{padding-block:0}
.cell.time{font-size:11px;color:var(--orca-muted-foreground)}.cell.action{justify-content:flex-end}
.first,.second{display:flex;align-items:center;gap:8px;min-width:0}
.second{font-size:12px;color:var(--orca-muted-foreground);height:18px;overflow:hidden}
.title{padding:0;border:0;background:transparent;text-align:left;font-size:13px;font-weight:500;cursor:pointer}
.from{flex:none;max-width:180px;font-size:11px;color:var(--orca-muted-foreground)}
.delta,.inline{display:inline-flex;align-items:center;gap:4px;font-size:11px;white-space:nowrap}.delta:empty{display:none}
.number{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 6px;border:1px solid var(--orca-border);border-radius:6px;font:11px var(--orca-font-mono)}
.number span{color:var(--orca-foreground)}
.badge{display:inline-flex;align-items:center;gap:4px;flex:none;height:20px;padding:0 8px;border:1px solid;border-radius:99px;font-size:11px;font-weight:500}
.tone-open{color:var(--good)}.tone-merged,.merged{color:var(--violet)}.tone-closed,.closed{color:var(--bad)}.tone-draft{color:var(--orca-muted-foreground)}
.badge.tone-open{border-color:color-mix(in srgb,var(--good) 30%,transparent);background:color-mix(in srgb,var(--good) 10%,transparent)}
.badge.tone-merged{border-color:color-mix(in srgb,var(--violet) 30%,transparent);background:color-mix(in srgb,var(--violet) 10%,transparent)}
.badge.tone-closed{border-color:color-mix(in srgb,var(--bad) 30%,transparent);background:color-mix(in srgb,var(--bad) 10%,transparent)}
.badge.tone-draft{border-color:var(--orca-border)}
.chip{--c:var(--orca-muted-foreground);display:inline-flex;align-items:center;gap:5px;max-width:140px;height:18px;padding:0 7px;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);border-radius:99px;background:color-mix(in srgb,var(--c) 12%,transparent);font-size:10.5px;color:var(--orca-foreground)}
.chip i{flex:none;width:7px;height:7px;border-radius:50%;background:var(--c)}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.avatars{display:inline-flex;align-items:center}.avatars .avatar+.avatar{margin-left:-6px}
.avatar{display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:50%;overflow:hidden;background:var(--orca-muted);box-shadow:0 0 0 1px var(--orca-background);font-size:10px;font-weight:600;color:var(--orca-muted-foreground)}
.avatar img{width:100%;height:100%;object-fit:cover}
.split{display:inline-flex}.split .btn:first-child{min-width:62px;border-radius:6px 0 0 6px}.split .btn:last-child{border-left:0;border-radius:0 6px 6px 0}
.bone{display:block;width:70%;height:12px;border-radius:4px;background:var(--orca-muted);animation:pulse 1.4s ease-in-out infinite}.bone.tall{width:100%;height:96px;border-radius:8px;margin-bottom:12px}
@keyframes pulse{50%{opacity:.45}}
@media (prefers-reduced-motion:reduce){.bone,.busy .icon{animation:none}}
.empty{padding:72px 24px;text-align:center}.empty h2{font-size:14px;font-weight:600;margin-bottom:4px}
.pager:empty{display:none}
.pager{display:flex;align-items:center;gap:4px;flex:none;min-height:44px;padding:0 20px;border-top:1px solid var(--orca-border);font-size:12px}
.page{min-width:32px;height:32px}.page.on{background:var(--orca-primary)!important;color:var(--orca-primary-foreground)!important}

.popover{position:fixed;z-index:50;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);overflow:auto;border:1px solid var(--orca-border);border-radius:8px;background:var(--orca-popover,var(--orca-card));box-shadow:0 8px 28px rgb(0 0 0/.28)}
.menu{display:flex;flex-direction:column;min-width:190px;padding:4px}.menu hr{width:100%;margin:4px 0;border:0;border-top:1px solid var(--orca-border)}
.item{justify-content:flex-start;width:100%;height:30px;padding:0 8px;border-radius:5px;font-weight:400;text-align:left}
.item:hover:enabled,.item:focus-visible{background:var(--orca-accent)}.item.danger{color:var(--bad)}
.pick{display:flex;flex-direction:column;width:290px}.pick-head{display:flex;align-items:center;gap:8px;padding:0 10px;border-bottom:1px solid var(--orca-border);color:var(--orca-muted-foreground)}
.pick-search{flex:1;height:36px;border:0;outline:0;background:transparent;font-size:12px;color:var(--orca-foreground)}
.pick-list{max-height:290px;overflow:auto;padding:4px}.pick-none{padding:12px;font-size:12px;color:var(--orca-muted-foreground)}
.pick .tick{visibility:hidden}.pick [aria-selected=true] .tick{visibility:visible}
.pick .hint,.item .muted{max-width:110px;font-size:11px}
.dot{flex:none;width:10px;height:10px;border-radius:50%;background:var(--orca-muted-foreground)}
.filter-panel{display:flex;flex-direction:column;gap:14px;width:400px;max-width:100%;padding:14px}
.filter-panel h2{margin-bottom:6px;font-size:11px;font-weight:500;color:var(--orca-muted-foreground)}
.choices,.boards{display:flex;flex-wrap:wrap;gap:6px}.choices.scroll{max-height:120px;overflow:auto}
.choice{height:26px;border-color:var(--orca-border)}.choice:hover{background:var(--orca-accent)}
.choice[aria-pressed=true]{background:color-mix(in srgb,var(--orca-foreground) 90%,transparent);color:var(--orca-background)}
.filter-panel input,.dialog input:not([type]),.dialog input[type=text],.dialog select,textarea{width:100%;padding:6px 10px;border:1px solid var(--orca-border);border-radius:6px;background:var(--orca-background);font-size:13px}
.filter-panel input{font-size:12px}textarea{resize:vertical;line-height:1.5}
.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.wide{width:100%;height:32px;justify-content:flex-start;overflow:hidden}.wide span{overflow:hidden;text-overflow:ellipsis}

.backdrop{position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;padding:16px;background:rgb(0 0 0/.5)}
.dialog{display:flex;flex-direction:column;gap:12px;width:min(600px,100%);max-height:100%;overflow:auto;padding:20px;border:1px solid var(--orca-border);border-radius:10px;background:var(--orca-card);box-shadow:0 16px 48px rgb(0 0 0/.35)}
.dialog header,.dialog footer{display:flex;align-items:center;gap:8px}.dialog header{justify-content:space-between}.dialog h2{font-size:15px;font-weight:600}.dialog footer .hint{flex:1;font-size:11px}
.dialog-body{display:flex;flex-direction:column;gap:12px}.dialog p{overflow-wrap:anywhere}.dialog p .icon{vertical-align:-2px}
.field{display:flex;flex-direction:column;gap:5px;min-width:0}.field>span{font-size:12px;font-weight:500}.check{display:block;font-size:13px}
.toast{position:fixed;right:16px;bottom:16px;z-index:60;display:flex;align-items:center;gap:8px;max-width:min(440px,calc(100vw - 32px));padding:8px 8px 8px 12px;border:1px solid var(--orca-border);border-radius:8px;background:var(--orca-card);box-shadow:0 8px 28px rgb(0 0 0/.3);overflow-wrap:anywhere}

.top{height:44px;padding:0 16px}
.detail-head{flex:none;padding:14px 24px 10px}.detail-head h1{font-size:18px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}.detail-head h1 span{font-weight:400}
.meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:34px;font-size:12px}
code{font-family:var(--orca-font-mono);font-size:12px}
.branch{max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:1px 7px;border:1px solid var(--orca-border);border-radius:6px;background:color-mix(in srgb,var(--orca-muted) 40%,transparent)}
.tabs.band{height:38px;padding:0 24px}
.detail-body{flex:1;min-height:0;overflow:auto}
.columns{display:grid;grid-template-columns:minmax(0,1fr) 250px;gap:28px;max-width:1240px;padding:20px 24px}
aside{position:sticky;top:20px;align-self:start}
@media (max-width:860px){.columns{grid-template-columns:minmax(0,1fr)}aside{position:static}.search kbd{display:none}}
@media (max-width:640px){.create span{display:none}.band{padding:0 12px}.tabs{gap:12px}.search{flex-basis:140px;min-width:80px}}
.talk{display:flex;flex-direction:column;gap:14px;min-width:0}
.card{border:1px solid var(--orca-border);border-radius:8px;overflow:hidden}
.card>header{display:flex;align-items:center;gap:8px;padding:8px 12px;background:color-mix(in srgb,var(--orca-muted) 35%,transparent);font-size:12px}
.card>header:not(:last-child){border-bottom:1px solid var(--line)}.card>.md,.card>p{padding:10px 14px}
.verdict{display:inline-flex;align-items:center;gap:4px}.place{color:var(--orca-muted-foreground);font-size:11px;margin-left:auto}
.composer textarea{min-height:84px}.end{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}
.merge-box{display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:14px;border:1px solid var(--orca-border);border-radius:8px}.merge-box p{display:flex;align-items:center;gap:8px}
.side{padding:12px 0;border-bottom:1px solid var(--line);font-size:12px}.side:first-child{padding-top:0}
.side h2{display:flex;align-items:center;justify-content:space-between;min-height:22px;margin-bottom:6px;font-size:12px;font-weight:500;color:var(--orca-muted-foreground)}
.person{display:flex;align-items:center;gap:8px;min-height:26px}
.checks,.files{padding:16px 24px}.check-row{display:flex;align-items:center;gap:12px;padding:10px 12px;border:1px solid var(--orca-border);border-bottom-width:0}
.check-row:first-child{border-radius:8px 8px 0 0}.check-row:last-child{border-bottom-width:1px;border-radius:0 0 8px 8px}.check-row:only-child{border-radius:8px}
.check-row strong,.check-row .grow>span{display:block;font-size:12px;overflow-wrap:anywhere}.check-row strong{font-weight:500}
.files .alert{margin:0 0 12px}
.file{margin-bottom:12px;border:1px solid var(--orca-border);border-radius:8px;overflow:hidden}
summary{display:flex;align-items:center;gap:8px;padding:8px 12px;background:color-mix(in srgb,var(--orca-muted) 35%,transparent);font-size:12px;cursor:pointer;list-style:none}
.turn{transition:transform .12s}[open]>summary .turn{transform:rotate(90deg)}
.code{overflow:auto;font:12px/1.55 var(--orca-font-mono)}
.line{display:flex;width:max-content;min-width:100%}.no{flex:none;width:46px;padding-right:8px;text-align:right;color:var(--orca-muted-foreground);opacity:.7;user-select:none}
.mark{flex:none;width:16px;text-align:center;user-select:none}.src{white-space:pre;padding-right:16px;tab-size:4}
.line.add{background:var(--add)}.line.del{background:var(--rem)}.line.hunk{background:color-mix(in srgb,var(--orca-muted) 50%,transparent);color:var(--orca-muted-foreground)}

.boards{padding:14px 20px 0}.columns-view{display:flex;gap:12px;align-items:flex-start;padding:14px 20px}
.column{flex:none;width:290px;padding:10px;border:1px solid var(--orca-border);border-radius:8px;background:color-mix(in srgb,var(--orca-muted) 25%,transparent)}
.column h2{display:flex;justify-content:space-between;font-size:12px;font-weight:600;margin-bottom:8px}
.tile{display:flex;flex-direction:column;gap:6px;margin-top:8px;padding:10px;border:1px solid var(--orca-border);border-radius:6px;background:var(--orca-card);cursor:pointer}.tile:hover{background:var(--orca-accent)}.tile .second{height:auto;flex-wrap:wrap}

.md{overflow-wrap:anywhere}.md>*{margin:0 0 8px}.md>:last-child{margin-bottom:0}.md p{white-space:pre-wrap}.md h3{margin-top:14px;font-size:14px;font-weight:600}.md>:first-child{margin-top:0}
.md pre{overflow:auto;padding:10px;border-radius:6px;background:var(--orca-muted)}
.md code{background:var(--orca-muted);border-radius:4px;padding:1px 4px}.md pre code{padding:0}
.md blockquote{padding-left:12px;border-left:3px solid var(--orca-border);color:var(--orca-muted-foreground);white-space:pre-wrap}
.md hr{border:0;border-top:1px solid var(--orca-border)}.md .li{display:flex;gap:8px;margin-bottom:4px}
.table-wrap{overflow:auto}.md table{border-collapse:collapse;font-size:12px}.md td,.md th{padding:5px 10px;border:1px solid var(--orca-border);text-align:left;vertical-align:top}.md th{background:color-mix(in srgb,var(--orca-muted) 40%,transparent)}
a{color:var(--link);text-decoration:underline;text-underline-offset:2px;cursor:pointer}

/* ---- Polish */
*{scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--orca-muted-foreground) 35%,transparent) transparent}
.source .on{gap:5px}.source .icon{color:var(--good)}
.row{transition:background .12s}
.row:not(.heading) .title{font-size:13.5px;letter-spacing:-.005em}.row:hover .title{text-decoration:underline;text-decoration-color:color-mix(in srgb,currentColor 35%,transparent);text-underline-offset:3px}
.row:not(.heading) .cell.id::before{content:"";position:absolute;inset:0 auto 0 0;width:3px;background:var(--orca-primary);opacity:0;transition:opacity .12s}
.row:hover .cell.id::before,.row:focus-within .cell.id::before{opacity:1}
.author{display:inline-flex;align-items:center;gap:5px;min-width:0}
.split .btn{color:var(--orca-muted-foreground)}.row:hover .split .btn:first-child,.split .btn:hover:enabled{color:var(--orca-foreground);border-color:color-mix(in srgb,var(--orca-foreground) 25%,transparent)}
.btn:active:enabled{transform:translateY(.5px)}
.popover{animation:pop .12s ease-out}.dialog{animation:pop .15s ease-out}@keyframes pop{from{opacity:0;transform:translateY(-4px) scale(.985)}}
.backdrop{backdrop-filter:blur(2px)}
.empty>.icon{display:block;margin:0 auto 12px;padding:10px;width:44px;height:44px;border-radius:12px;background:var(--orca-muted);color:var(--orca-muted-foreground)}
.card{box-shadow:0 1px 2px rgb(0 0 0/.06)}
.item .now{margin-left:auto}
.connect{display:flex;flex-direction:column;gap:12px;width:min(400px,calc(100% - 32px));margin:12vh auto 0;padding:24px;border:1px solid var(--orca-border);border-radius:12px;background:var(--orca-card);box-shadow:0 8px 28px rgb(0 0 0/.12)}
.connect h1{font-size:16px}.connect input{width:100%;padding:7px 10px;border:1px solid var(--orca-input);border-radius:6px;background:var(--orca-background)}.connect .btn{height:32px}
@media (prefers-reduced-motion:reduce){.popover,.dialog{animation:none}}

/* ---- Narrow, as in the sidebar: rows become cards */
@media (max-width:760px){
.pulls .row,.issues .row{display:flex;flex-wrap:wrap;gap:8px 10px;min-width:0;padding:11px 14px}
.list .row.heading,.row .idle,.row:not(.heading) .cell.id::before{display:none}
.row .cell.id,.row .cell.name{position:static;padding:0;border:0;background:none}
.row .cell.id{align-self:flex-start}.row .cell.name{flex:1 1 calc(100% - 100px)}
.row .cell.action{margin-left:auto}
.first{flex-wrap:wrap;gap:0 8px}.first .title{white-space:normal;overflow-wrap:anywhere}.from{max-width:100%}
.second{height:auto;flex-wrap:wrap;gap:4px 8px}
.pager{padding:0 14px}.pills{padding:8px 14px}.alert{margin:10px 14px}
.detail-head{padding:12px 14px 8px}.detail-head h1{font-size:16px}.tabs.band{padding:0 14px}.columns{padding:14px;gap:16px}.checks,.files{padding:14px}
}
@media (max-width:560px){
.header h1,.source{display:none}.repo{flex:0 1 auto;min-width:0}
.toolbar{height:auto;flex-wrap:wrap;gap:0 8px}.toolbar .tabs{height:40px}.toolbar .search{flex:1 1 100%;margin-bottom:10px}
.dialog .two{grid-template-columns:minmax(0,1fr)}.dialog{padding:16px}
.top{padding:0 8px;gap:4px}.pager .page{min-width:28px}
}

/* ---- Gitea's look */
body[data-skin^=gitea]{background:var(--orca-background)}
[data-skin^=gitea] .header,[data-skin^=gitea] .top{background:var(--nav)}
[data-skin^=gitea] .row.heading{--bg:var(--head);text-transform:none;letter-spacing:0;font-size:12px}
[data-skin^=gitea] .card>header,[data-skin^=gitea] summary{background:var(--head)}
[data-skin^=gitea] .tab[aria-selected=true]::after{background:var(--orca-primary)}
[data-skin^=gitea] .choice[aria-pressed=true]{background:var(--orca-primary);border-color:var(--orca-primary);color:#fff}
[data-skin^=gitea] .badge{border-color:transparent;border-radius:4px;color:#fff}
[data-skin^=gitea] .badge.tone-open{background:var(--solidgood)}[data-skin^=gitea] .badge.tone-merged{background:var(--solidviolet)}[data-skin^=gitea] .badge.tone-closed{background:var(--solidbad)}[data-skin^=gitea] .badge.tone-draft{background:#6b7280}
[data-skin^=gitea] .chip{border-color:transparent;border-radius:4px;background:var(--c);color:var(--ct,var(--orca-background))}[data-skin^=gitea] .chip i{display:none}
[data-skin^=gitea] .outline:not(:hover){background:var(--orca-background)}
[data-skin^=gitea] .branch{border-color:transparent;background:color-mix(in srgb,var(--orca-primary) 16%,transparent);color:var(--link)}
[data-skin^=gitea] .row:hover .title{color:var(--link)}
${palettes}`

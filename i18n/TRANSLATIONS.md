# 多语言翻译文档（TRANSLATIONS）

> **一键更新**：编辑 `i18n/translations.json` → 运行 `node i18n/build.mjs`
> 自动完成：校验（四语言齐全 / {占位符} 一致）→ 注入 `buddhist-hall.html` → 重新生成本文档与 `i18n/locales/*.json`。
>
> - 支持语言：zh / en / ja / ko（缺省回退：zh）
> - 当前版本：v1 · 共 679 条
> - 静态文案：HTML 元素加 `data-i18n="key"`（另有 `data-i18n-aria` / `data-i18n-ph` / `data-i18n-title` / `data-i18n-wish`）
> - 动态文案：JS 里 `t('key', { 变量 })`，文案中用 `{变量}` 占位
>
> ## 不翻译的内容
> 随机法号（NICK2/3/4）、抄经识别字典与候选字（仅汉字）、3D 牌匾/挂轴/木牌/经卷纹理文字、诵经《心经》原文（保持中文梵呗）、祈福木牌用户文字、服务器房间名

## 目录

- app（1）
- splash（13）
- fatal（4）
- btn（1）
- hint（4）
- err（4）
- ui（9）
- nick（4）
- toast（96）
- look（17）
- back（2）
- area（45）
- areaLoad（7）
- joy（3）
- quality（4）
- ritual（9）
- dock（1）
- vol（5）
- focus（3）
- panel（1）
- ci（6）
- room（17）
- chip（11）
- cap（3）
- eta（4）
- queue（10）
- peer（1）
- bless（8）
- float（10）
- perf（43）
- practice（17）
- date（3）
- bow（24）
- sutra（28）
- scroll（5）
- wish（26）
- quote（51）
- lang（18）
- qf（33）
- more（7）
- lantern（15）
- tile（4）
- incense（11）
- sit（14）
- set（11）
- guide（10）
- share（1）
- map（13）
- tea（19）
- season（3）
- legal（20）


## app

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `app.title` | 禅意佛堂 · 3D | Zen Hall · 3D | 禅仏堂・3D | 선 불당 · 3D |

## splash

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `splash.weak` | 检测到网络较慢，已优先加载低画质场景 | Slow network — low-detail scene loaded first | 通信が遅いため、低画質シーンを優先読み込みしました | 네트워크가 느려 저화질 장면을 먼저 불러왔습니다 |
| `splash.power` | 已根据设备性能自动优化画质 | Graphics auto-tuned for this device | デバイス性能に合わせて画質を自動調整しました | 기기 성능에 맞춰 화질을 자동 조정했습니다 |
| `splash.gl1` | WebGL1 兼容模式，已自动简化画质 | WebGL1 compatibility mode — visuals simplified | WebGL1 互換モード、画質を簡略化しました | WebGL1 호환 모드, 화질을 단순화했습니다 |
| `splash.prep` | 准备引擎… | Preparing engine… | エンジンを準備中… | 엔진 준비 중… |
| `splash.slow` | 网络较慢，仍在尽力加载… | Slow network — still loading… | 通信が遅いですが読み込み中… | 네트워크가 느리지만 불러오는 중… |
| `splash.engine` | 加载 3D 引擎… | Loading 3D engine… | 3Dエンジンを読み込み中… | 3D 엔진 불러오는 중… |
| `splash.node` | 切换资源节点… | Switching mirror… | 配信元を切替中… | 미러 서버 전환 중… |
| `splash.build` | 构建佛堂… | Building the hall… | 仏堂を構築中… | 불당을 만드는 중… |
| `splash.light` | 点灯… | Lighting lamps… | 灯りを点けています… | 등을 밝히는 중… |
| `splash.done` | 加载完成 · {ms}ms | Loaded · {ms}ms | 読み込み完了・{ms}ms | 불러오기 완료 · {ms}ms |
| `splash.done.weak` | 加载完成 · {ms}ms（弱网） | Loaded · {ms}ms (slow network) | 読み込み完了・{ms}ms（低速回線） | 불러오기 완료 · {ms}ms（느린 네트워크） |
| `splash.sub` | 正在进入佛堂… | Entering the hall… | 仏堂に入っています… | 불당에 들어가는 중… |
| `splash.title` | 禅 · 佛堂 | Zen · Hall | 禅・仏堂 | 선 · 불당 |

## fatal

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `fatal.msg` | 3D 引擎加载失败。 | 3D engine failed to load. | 3Dエンジンの読み込みに失敗しました。 | 3D 엔진을 불러오지 못했습니다. |
| `fatal.generic` | 页面加载失败 | Page failed to load | ページの読み込みに失敗 | 페이지 불러오기 실패 |
| `fatal.engine` | 3D 引擎加载失败，请检查网络后重试 | 3D engine failed to load — check your network and retry | 3Dエンジンの読み込みに失敗。通信を確認して再試行を | 3D 엔진 실패 — 네트워크 확인 후 재시도하세요 |
| `fatal.scene` | 场景初始化失败：{msg} | Scene init failed: {msg} | シーンの初期化に失敗：{msg} | 장면 초기화 실패: {msg} |

## btn

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `btn.retry` | 重新加载 | Reload | 再読み込み | 다시 불러오기 |

## hint

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `hint.desktop` | WASD / 方向键移动 · ←→ 转身 · 拖动旋转 · 滚轮缩放 | WASD / arrows move · ←→ turn · drag to orbit · wheel zoom | WASD / 矢印キー移動・←→ 旋回・ドラッグ回転・ホイール拡大 | WASD / 방향키 이동 · ←→ 회전 · 드래그 회전 · 휠 확대 |
| `hint.joy.phone` | 摇杆 / 点地 · 双指缩放 · 底部仪式 | Joystick / tap ground · pinch zoom · rituals below | ジョイスティック/地面タップ・ピンチ拡大・下部の儀式 | 조이스틱/바닥 탭 · 두 손가락 확대 · 아래 의식 |
| `hint.joy.tablet` | 摇杆或单指拖拽移动 · 双指缩放 · 底部仪式 | Joystick or one-finger drag · pinch zoom · rituals below | ジョイスティックか1本指ドラッグ・ピンチ拡大・下部の儀式 | 조이스틱 또는 한 손가락 드래그 · 두 손가락 확대 · 아래 의식 |
| `hint.drag.phone` | 单指拖拽移动 · 双指缩放 · 点地行走 · 底部仪式 | One-finger drag to move · pinch zoom · tap to walk · rituals below | 1本指ドラッグ移動・ピンチ拡大・地面タップで歩行・下部の儀式 | 한 손가락 드래그 이동 · 두 손가락 확대 · 바닥 탭 보행 · 아래 의식 |

## err

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `err.script` | 脚本异常 | Script error | スクリプトエラー | 스크립트 오류 |
| `err.promise` | 未处理 Promise 异常 | Unhandled promise rejection | 未処理のPromise例外 | 처리되지 않은 Promise 오류 |
| `err.generic` | 异常 | Error | エラー | 오류 |
| `err.net` | 网络异常 | Network error | 通信エラー | 네트워크 오류 |

## ui

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `ui.copyNick` | 复制昵称分享 | Copy name to share | 名前をコピーして共有 | 이름 복사해 공유 |
| `ui.practice` | 修行 | Zen | 修行 | 수행 |
| `ui.practice.aria` | 修行（108拜 / 抄经 / 祈福 / 禅语） | Practice (108 bows / sutra / wish / quote) | 修行（108拝・写経・祈願・禅語） | 수행（108배 / 사경 / 기원 / 선어） |
| `ui.zoomIn` | 放大 | Zoom + | 拡大 | 확대 |
| `ui.zoomIn.aria` | 放大视角 | Zoom in | 視点を拡大 | 시점 확대 |
| `ui.zoomOut` | 缩小 | Zoom − | 縮小 | 축소 |
| `ui.zoomOut.aria` | 缩小视角 | Zoom out | 視点を縮小 | 시점 축소 |
| `ui.reset` | 复位 | Reset | リセット | 초기화 |
| `ui.reset.aria` | 复位视角 | Reset view | 視点をリセット | 시점 초기화 |

## nick

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `nick.cap` | 法号 | Name | 法号 | 법명 |
| `nick.refresh` | 换 | New | 変 | 바꿈 |
| `nick.refresh.aria` | 换一个法号 | Generate another name | 別の法号を作る | 다른 법명 만들기 |
| `nick.share` | 我在「禅意佛堂」的法号是「{n}」，一炷清香，静候君来。 | My Dharma name in Zen Hall is “{n}” — incense is lit, come join me. | 禅仏堂での私の法号は「{n}」。お香を一炷、お待ちしています。 | 선 불당에서의 법명은 '{n}'. 향을 피우고 기다리고 있어요. |

## toast

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `toast.newNick` | 新法号：{n} | New name: {n} | 新しい法号：{n} | 새 법명: {n} |
| `toast.nickCopy` | 已复制昵称：{n} | Name copied: {n} | 名前をコピー：{n} | 이름 복사됨: {n} |
| `toast.nickPlain` | 法号：{n} | Name: {n} | 法号：{n} | 법명: {n} |
| `toast.already` | 已在此处 | Already here | すでにここにいます | 이미 여기 있습니다 |
| `toast.arrived` | 已到「{name}」 | Arrived at “{name}” | 「{name}」に到着 | '{name}'에 도착 |
| `toast.joyOn` | 摇杆已开启 | Joystick on | ジョイスティックON | 조이스틱 켜짐 |
| `toast.joyOff` | 摇杆已隐藏：单指拖拽移动 | Joystick hidden — drag with one finger | ジョイスティックOFF・1本指ドラッグで移動 | 조이스틱 숨김 — 한 손가락 드래그로 이동 |
| `toast.quality` | 画质模式：{m} | Quality: {m} | 画質モード：{m} | 화질 모드: {m} |
| `toast.resDown` | 为保持流畅已自动降低渲染分辨率 | Render resolution lowered to keep things smooth | 描画解像度を自動的に下げました | 원활함을 위해 렌더링 해상도를 낮췄습니다 |
| `toast.fpsUp` | 性能充裕 · 帧率提升至 60 | Headroom found — FPS raised to 60 | 性能に余裕・60fpsへ引き上げ | 성능 여유 · 프레임율 60으로 상향 |
| `toast.fpsDown` | 已调低帧率上限，保障流畅 | FPS cap lowered for smoothness | fps上限を下げて動作を安定させました | 프레임 상한을 낮춰 원활하게 유지합니다 |
| `toast.headOn` | 耳机模式：音量已自动降低 | Headphones on — volume lowered | イヤホンモード・音量を下げました | 이어폰 모드 — 음량을 낮췄습니다 |
| `toast.headOff` | 已切换为外放音量 | Speaker volume restored | スピーカー音量に戻しました | 스피커 음량으로 전환했습니다 |
| `toast.headDetected` | 检测到耳机 · 已自动降低音量 | Headphones detected · volume lowered | イヤホンを検出・音量を下げました | 이어폰 감지 · 음량을 자동으로 낮췄습니다 |
| `toast.roomCreated` | 已创建「{name}」 | Created “{name}” | 「{name}」を作成しました | '{name}'을 만들었습니다 |
| `toast.roomLimit` | 殿数已达上限（100） | Hall limit reached (100) | 殿数が上限に達しました（100） | 전 개수 한도 도달（100） |
| `toast.roomCreateFail` | 创建失败，请稍后再试 | Creation failed — try again later | 作成に失敗。後でお試しください | 만들기 실패, 나중에 다시 시도하세요 |
| `toast.noRooms` | 暂无房间列表 | No rooms listed yet | 部屋一覧がまだありません | 방 목록이 아직 없습니다 |
| `toast.gotoRoom` | 前往「{name}」 | Going to “{name}” | 「{name}」へ移動します | '{name}'(으)로 이동합니다 |
| `toast.noSwitch` | 暂无可切换的佛堂 | No other hall to switch to | 切替先の仏堂がありません | 전환할 불당이 없습니다 |
| `toast.queueLeft` | 已离开队列，可在房间面板重新进入 | Left the queue — rejoin from the rooms panel | 順番待ちを中止しました。部屋パネルから再参加できます | 대기에서 빠졌습니다. 방 패널에서 다시 입장할 수 있습니다 |
| `toast.peerOffline` | 对方不在线 | They are offline | 相手はオフラインです | 상대가 오프라인입니다 |
| `toast.clasp` | 合掌致意 · {name} | Gassho to {name} | 合掌・{name} | 합장 인사 · {name} |
| `toast.claspFrom` | {name} 向你合掌致意 | {name} offers you a gassho | {name}から合掌 | {name}님이 합장 인사를 보냈습니다 |
| `toast.noMp` | 未连接多人服务 | Multiplayer not connected | マルチプレイに未接続です | 멀티플레이에 연결되지 않았습니다 |
| `toast.blessFail` | 祝福未送达 | Blessing not delivered | 祝福を届けられませんでした | 축복을 전달하지 못했습니다 |
| `toast.blessSent` | 已送出「{kind}」祝福 | Sent a “{kind}” blessing | 「{kind}」の祝福を送りました | '{kind}' 축복을 보냈습니다 |
| `toast.blessRecv` | {name} 送来「{label}」祝福 | {name} sent a “{label}” blessing | {name}から「{label}」の祝福 | {name}님이 '{label}' 축복을 보냈습니다 |
| `toast.movedFull` | 此殿已满，正在为你换殿 | This hall is full — moving you to another | この殿は満員です。別の殿へ移動します | 이 전이 만원 — 다른 전으로 이동합니다 |
| `toast.reconnecting` | 连接断开，正在重连… | Disconnected — reconnecting… | 接続切断・再接続中… | 연결 끊김, 다시 연결 중… |
| `toast.enterFail` | 进入佛堂失败：{msg} | Failed to enter: {msg} | 入場に失敗：{msg} | 입장 실패: {msg} |
| `toast.offlineSync` | 已同步离线修行 · 木鱼 {a} · 念珠 {b} · 上香 {c} | Offline practice synced · woodfish {a} · beads {b} · incense {c} | オフライン修行を同期・木魚{a}・数珠{b}・お香{c} | 오프라인 수행 동기화 · 목탁 {a} · 염주 {b} · 향 {c} |
| `toast.peerOfflineSync` | {name} 完成了离线修行 | {name} finished offline practice | {name}がオフライン修行を終えました | {name}님이 오프라인 수행을 마쳤습니다 |
| `toast.sit` | 已落座，安心静坐 | Seated — rest in stillness | 着席・安らかに座しています | 착석 — 편안히 앉아 있습니다 |
| `toast.rise` | 起身 | Standing up | 立ち上がりました | 일어섭니다 |
| `toast.bowLight` | 焚香揖礼 | Incense and a bow | 香を焚き礼 | 향을 피우고 절합니다 |
| `toast.incense` | 三炷清香 · 心念清净 | Three sticks of incense · a quiet mind | 清らかな香三本・心静かに | 향 세 개 · 마음 청정 |
| `toast.beadFocus` | 念珠特写 · 双指缩放细看 | Beads close-up · pinch to zoom | 数珠クローズアップ・ピンチで拡大 | 염주 클로즈업 · 두 손가락으로 확대 |
| `toast.chantStop` | 诵经已停 | Chanting stopped | 読経を停止しました | 독경을 멈췄습니다 |
| `toast.chantOn` | 诵经 · 《心经》循环 | Chanting the Heart Sutra (loop) | 読経・『心経』ループ | 독경 · 『반야심경』 반복 |
| `toast.chantFallback` | 语音诵经不可用，已改为静心梵音 | Speech unavailable — switch to calm drone | 音声読経が使えず、静かな梵音に切替 | 음성 독경 불가, 조용한 범음으로 전환 |
| `toast.chantNoVoice` | 未找到中文语音，改为静心梵音 | No Chinese voice found — calm drone instead | 中国語音声が見つからず梵音に切替 | 중국어 음성이 없어 범음으로 전환 |
| `toast.chantNoSpeech` | 当前浏览器不支持语音，改为静心梵音 | Speech not supported here — calm drone instead | 音声非対応のため梵音に切替 | 음성 미지원, 범음으로 전환 |
| `toast.tea` | 清茶一盏 · 回甘入心 | A cup of clear tea · sweetness returns | 清茶一盏・甘みが心に | 맑은 차 한 잔 · 단맛이 마음에 |
| `toast.flower` | 花雨纷纷 · 心随花开 | A rain of petals · the heart blooms | 花の雨・心も花開く | 꽃비 내리고 · 마음도 피어납니다 |
| `toast.koi` | 锦鲤聚来 · 涟漪轻泛 | Koi gather · gentle ripples | 錦鯉が集う・さざ波たつ | 비단잉어가 모이고 · 잔물결이 일합니다 |
| `toast.vista` | 远眺云山 · 移动即可回身 | Gazing afar · move to turn back | 雲山を望む・動けば戻ります | 먼 산을 바라봄 · 움직이면 돌아옵니다 |
| `toast.turned` | 已回身 | Turned back | 戻りました | 돌아왔습니다 |
| `toast.wind` | 松涛阵阵 · 风声入怀 | Waves of pine · wind in the heart | 松濤・風の音が胸に | 소나무 파도 · 바람 소리가 가슴에 |
| `toast.netOffline` | 网络已断开 · 进入离线修行 | Offline — continuing practice locally | 通信切断・オフライン修行へ | 네트워크 끊김 · 오프라인 수행으로 전환 |
| `toast.netDown` | 网络不可用 · 离线修行 | No network · offline practice | ネットワーク不可・オフライン修行 | 네트워크 불가 · 오프라인 수행 |
| `toast.noServerSolo` | 多人服务未连接 · 单机巡礼 | Multiplayer offline · solo visit | マルチプレイ未接続・単独参拝 | 멀티플레이 미연결 · 혼자 둘러보기 |
| `toast.weak` | 弱网环境：已优先加载低画质场景 | Weak network: low-detail scene loaded first | 低速回線：低画質シーンを優先読み込み | 약한 네트워크: 저화질 장면 먼저 불러옴 |
| `toast.powerAuto` | 已按设备性能自动优化画质 | Graphics tuned to this device | デバイス性能に合わせ画質を調整 | 기기 성능에 맞춰 화질 조정됨 |
| `toast.lantern.pick` | 先选一盏空灯 | Choose a free lantern first | 空いている灯明を選んでください | 빈 등을 먼저 고르세요 |
| `toast.lantern.wish` | 写下一句心愿 | Write a wish first | 願いを書いてください | 소원을 적어 주세요 |
| `toast.collective.needRoom` | 进入佛殿后才能共修 | Enter a hall first | 堂に入ると共修できます | 전각에 입장해야 공수할 수 있습니다 |
| `toast.lantern.rate` | 稍慢一点，让心静下来 | A little slower | 少しゆっくり | 조금 천천히 |
| `toast.lantern.taken` | 这盏灯已被点亮 | This lantern is taken | この灯明は使用中です | 이 등은 이미 켜졌습니다 |
| `toast.lantern.fail` | 挂灯失败，请稍后再试 | Could not hang the lantern | 灯明を掛けられませんでした | 등을 걸지 못했습니다 |
| `toast.lantern.ok` | 灯已挂上 · 心愿同殿可见 | Lantern hung · wish is visible | 灯明を掛けました・願いは堂内に表示されます | 등을 걸었습니다 · 소원이 전각에 보입니다 |
| `toast.tile.rate` | 歇一歇，再搬一片 | Rest a moment | 少し休んでから | 잠시 쉬었다가 |
| `toast.tile.ok` | 又添一片瓦 | One more tile | 瓦を一枚追加 | 기와 한 장 추가 |
| `toast.incense.fail` | 上香操作失败 | Incense action failed | 焼香の操作に失敗しました | 향 작업 실패 |
| `toast.incense.ok` | 已加入上香队列 | Joined the incense queue | 焼香の順番待ちに並びました | 향 대기열에 참여했습니다 |
| `toast.incense.left` | 已离开上香队列 | Left the queue | 順番待ちを離れました | 대기열에서 나왔습니다 |
| `toast.reduceOn` | 已减弱动效 | Reduced motion on | 動きを減らしました | 동작 줄임 켜짐 |
| `toast.reduceOff` | 已恢复动效 | Reduced motion off | 動きを戻しました | 동작 줄임 꺼짐 |
| `toast.share.noRoom` | 入殿后才能分享房间 | Enter a hall to share | 堂に入ると共有できます | 전각에 입장해야 공유할 수 있습니다 |
| `toast.shareCopied` | 房间链接已复制 | Room link copied | 部屋リンクをコピーしました | 방 링크 복사됨 |
| `toast.shareFail` | 分享失败，请手动复制地址 | Share failed; copy the URL manually | 共有に失敗しました。URLを手動でコピーしてください | 공유 실패, 주소를 직접 복사하세요 |
| `toast.roomLinkFull` | 该房间已满或不存在，已为你分配其他佛殿 | That room is full or gone; another hall was chosen | 部屋が満員か存在しません。別の堂に案内します | 방이 가득 찼거나 없습니다. 다른 전각으로 안내합니다 |
| `toast.tea.need` | 还差 {n} 拜 | {n} more bows | あと {n}拝 | {n}배 더 |
| `toast.tea.noPeer` | 身边没有可奉茶的同修 | No one nearby | 近くに人がいません | 근처에 사람이 없습니다 |
| `toast.tea.rate` | 稍等片刻再奉茶 | Wait a moment | 少し待ってから | 잠시 후 다시 |
| `toast.tea.fail` | 奉茶失败，请稍后再试 | Could not offer tea | お茶を差し上げられませんでした | 차를 올리지 못했습니다 |
| `toast.tea.ok` | 已奉茶给 {name} | Tea offered to {name} | {name} にお茶を差し上げました | {name}에게 차를 올렸습니다 |
| `toast.tea.received` | {name} 为你奉上一杯茶 | {name} offers you tea | {name} からお茶が届きました | {name}님이 차를 올렸습니다 |
| `toast.pagoda.needArea` | 请先进入塔院 | Enter the pagoda court first | まず塔院へ | 먼저 탑원으로 |
| `toast.pagoda.start` | 开始绕塔 · 三圈为满 | Walking the pagoda · three laps | 塔巡り開始・三周で満願 | 탑돌이 시작 · 세 바퀴 |
| `toast.pagoda.lap` | 第 {n} 圈 | Lap {n} | {n}周目 | {n}바퀴 |
| `toast.pagoda.done` | 三圈圆满 · 钟声入心 | Three laps complete | 三周満願・鐘が心に響く | 세 바퀴 완료 · 종소리가 마음에 |
| `toast.pagoda.stop` | 已停止绕塔 | Stopped | 塔巡りを止めました | 탑돌이 중지 |
| `toast.bell` | 梵钟一响 · 尘心暂歇 | The bell rings | 梵鐘が響きました | 범종이 울립니다 |
| `toast.bell.needArea` | 请先进入塔院 | Enter the pagoda court first | まず塔院へ | 먼저 탑원으로 |
| `toast.season.spring` | 已切换春樱 | Spring blossoms | 春桜にしました | 봄벚꽃으로 |
| `toast.season.autumn` | 已切换秋枫 | Autumn maples | 秋楓にしました | 가을단풍으로 |
| `toast.lantern.reported` | 已为你隐藏，并提交举报 | Hidden for you and reported | 非表示にして通報しました | 숨김 처리하고 신고했습니다 |
| `toast.lantern.reportFail` | 举报未送达，已先为你隐藏 | Report failed; hidden locally | 通報できませんでした。手元では非表示にしました | 신고 전송 실패, 내 화면에서만 숨김 |
| `toast.river` | 江声入耳 · 心随水静 | The river flows · mind grows still | 川の音・心が静まる | 강물 소리 · 마음이 고요해집니다 |
| `toast.river.needArea` | 请先到户外江边 | Go to the riverside first | まず户外の川辺へ | 먼저 야외 강가로 |
| `toast.lantern.updated` | 心愿已更新 | Wish updated | 願いを更新しました | 소원이 수정되었습니다 |
| `toast.lantern.deleted` | 灯已取下 | Lantern removed | 灯明を下げました | 등을 내렸습니다 |
| `toast.lantern.editForbidden` | 只能修改自己的灯 | You can only edit your own lantern | 自分の灯明だけ編集できます | 자신의 등만 수정할 수 있습니다 |
| `toast.lantern.deleteFail` | 删除失败，请稍后再试 | Could not delete the lantern | 削除できませんでした | 삭제하지 못했습니다 |
| `toast.lantern.blocked` | 已屏蔽该作者的灯 | Author blocked | 作者をブロックしました | 작성자를 차단했습니다 |

## look

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `look.btn` | 形象 | Look | 姿 | 모습 |
| `look.aria` | 切换形象 | Change avatar | 姿を切替 | 모습 바꾸기 |
| `look.aria.cur` | 切换形象，当前{name} | Change avatar — current: {name} | 姿を切替（現在：{name}） | 모습 바꾸기（현재 {name}） |
| `look.switched` | 已切换形象：{name} | Avatar changed: {name} | 姿を変更：{name} | 모습 변경: {name} |
| `look.quick` | 形象：{name} | Avatar: {name} | 姿：{name} | 모습: {name} |
| `look.panel.aria` | 选择沙弥形象 | Choose an avatar | 沙弥の姿を選ぶ | 스님 모습 고르기 |
| `look.panel.title` | 选择沙弥形象 | Choose avatar | 姿を選ぶ | 모습 고르기 |
| `look.note` | 形象偏好已保存在本机 | Your choice is saved on this device | 選択はこの端末に保存されます | 선택은 이 기기에 저장됩니다 |
| `look.warm.name` | 山寺沙弥 | Temple Novice | 山寺沙弥 | 산사 사미 |
| `look.warm.short` | 沙弥 | Novice | 沙弥 | 사미 |
| `look.warm.desc` | 淡青僧袍 · 芒鞋行禅 | Pale blue robe and straw sandals · walking meditation | 淡青の袍と草鞋・歩く禅 | 옅푸른 가사와 짚신 · 걷는 선 |
| `look.jade.name` | 青灯沙弥 | Lantern Novice | 青灯沙弥 | 청등 사미 |
| `look.jade.short` | 青灯 | Lamp | 青灯 | 등불 |
| `look.jade.desc` | 淡青念珠 · 静守青灯 | Pale blue robe with beads · keeping the quiet lamp | 淡青の袍と数珠・青灯を守る | 옅푸른 가사와 염주 · 고요한 등불을 지킴 |
| `look.cinnabar.name` | 丹霞沙弥 | Cinnabar Novice | 丹霞沙弥 | 단하 사미 |
| `look.cinnabar.short` | 丹霞 | Dawn | 丹霞 | 노을 |
| `look.cinnabar.desc` | 赭衣斗笠 · 行脚云游 | Ochre robe and straw hat · wandering afar | 赭衣と斗笠・行脚の旅 | 적갈색 가사와 삿갓 · 방랑의 길 |

## back

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `back.aria` | 返回佛堂 | Back to hall | 本堂へ戻る | 법당으로 돌아가기 |
| `back.hall` | 已在佛堂 | Already in the hall | すでに本堂にいます | 이미 법당에 있습니다 |

## area

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `area.btn` | 场景 | Area | 場所 | 공간 |
| `area.title` | 选择场景 | Choose area | 場所を選ぶ | 공간 선택 |
| `area.aria` | 切换场景 | Switch area | 場所を切替 | 공간 바꾸기 |
| `area.sub` | 左右滑动即切换 · 松手前往 | Swipe to switch · release to go | スワイプで切替・指を離すと移動 | 스와이프로 전환 · 손을 떼면 이동 |
| `area.strip.aria` | 场景列表 | Area list | 場所一覧 | 공간 목록 |
| `area.prev.aria` | 上一个场景 | Previous area | 前の場所 | 이전 공간 |
| `area.next.aria` | 下一个场景 | Next area | 次の場所 | 다음 공간 |
| `area.go` | 前往 | Go | 行く | 이동 |
| `area.hereTag` | 当前 | Here | 現在 | 현재 |
| `area.atTag` | 所在 | You | 現在 | 현재 |
| `area.note` | 五大场景均与同殿同修同步位置，切景后仍能看见彼此 | All five scenes sync positions with your hall — you can still see each other after switching | 五つのシーンすべてで同じ殿堂の仲間と位置を同期します | 다섯 장면 모두 같은 전각의 동료와 위치가 동기화됩니다 |
| `area.hall.name` | 大雄宝殿 | Great Buddha Hall | 大雄宝殿 | 대웅보전 |
| `area.hall.short` | 佛堂 | Hall | 仏堂 | 불당 |
| `area.hall.title` | 禅 · 佛堂 | Zen · Hall | 禅・仏堂 | 선 · 불당 |
| `area.hall.desc` | 礼佛、木鱼、念珠、上香，与同修共处一殿。 | Worship, woodfish, beads and incense — share the hall with others. | 礼仏・木魚・数珠・お香、同修と一つの殿に。 | 예불, 목탁, 염주, 향 — 다른 수행자들과 한 전에 함께합니다. |
| `area.hall.acts` | 木鱼 · 念珠 · 诵经 · 上香 | Woodfish · Beads · Chant · Incense | 木魚・数珠・読経・お香 | 목탁 · 염주 · 독경 · 향 |
| `area.zen.name` | 禅房 | Zen Room | 禅房 | 선방 |
| `area.zen.short` | 禅房 | Room | 禅房 | 선방 |
| `area.zen.title` | 禅 · 禅房 | Zen · Room | 禅・禅房 | 선 · 선방 |
| `area.zen.desc` | 一几一席，抄经品茗，窗外竹影摇风。 | A desk, a cushion — copy sutras, sip tea, bamboo sways outside. | 机と席、写経と茶、窓外に竹揺れる。 | 책상과 자리, 사경과 차, 창밖 대나무가 흔들립니다. |
| `area.zen.acts` | 抄经 · 品茗 | Copy sutra · Sip tea | 写経・茶 | 사경 · 차 |
| `area.zen.act.sutra` | 抄经 | Copy sutra | 写経 | 사경 |
| `area.zen.act.tea` | 品茗 | Sip tea | 茶を味わう | 차 마시기 |
| `area.court.name` | 庭院 | Courtyard | 中庭 | 안뜰 |
| `area.court.short` | 庭院 | Yard | 中庭 | 안뜰 |
| `area.court.title` | 禅 · 庭院 | Zen · Courtyard | 禅・中庭 | 선 · 안뜰 |
| `area.court.desc` | 花树落英，池中锦鲤，绕阶而行，心随花开花落。 | Falling petals, koi in the pond — walk slowly as hearts bloom and fade. | 花びら舞い、池に錦鯉、心も花とともに。 | 꽃잎이 흩날리고 연못엔 비단잉어, 마음도 꽃처럼 피고 집니다. |
| `area.court.acts` | 赏花 · 喂鱼 | Flowers · Feed koi | 花・鯉の餌 | 꽃 · 잉어 먹이기 |
| `area.court.act.flower` | 赏花 | Enjoy flowers | 花を愛でる | 꽃 구경 |
| `area.court.act.koi` | 喂鱼 | Feed koi | 鯉に餌 | 잉어 먹이기 |
| `area.out.name` | 户外 | Terrace | 屋外 | 야외 |
| `area.out.short` | 户外 | Out | 屋外 | 야외 |
| `area.out.title` | 禅 · 户外 | Zen · Terrace | 禅・屋外 | 선 · 야외 |
| `area.out.desc` | 远山如黛，松风入怀，溪声与落日相伴。 | Distant hills, pine wind, a stream and the setting sun. | 遠山、松風、せせらぎと夕日。 | 먼 산, 소나무 바람, 시냇물과 노을. |
| `area.out.acts` | 远眺 · 听风 · 听水 | Vista · Wind · River | 遠望・風・水音 | 전망 · 바람 · 물소리 |
| `area.out.act.vista` | 远眺 | Vista | 遠望 | 바라보기 |
| `area.out.act.wind` | 听风 | Hear wind | 風を聴く | 바람 듣기 |
| `area.pagoda.name` | 塔院 | Pagoda Court | 塔院 | 탑원 |
| `area.pagoda.short` | 塔院 | Pagoda | 塔院 | 탑원 |
| `area.pagoda.title` | 禅 · 塔院 | Zen · Pagoda Court | 禅・塔院 | 선 · 탑원 |
| `area.pagoda.desc` | 三层石塔，梵钟与石灯；绕塔三圈，钟声入心。 | A three-tier stone pagoda, bell and stone lanterns; circle it three times. | 三重石塔、梵鐘と石灯。三周巡れば鐘が心に響きます。 | 삼층 석탑, 범종과 석등. 세 바퀴 돌면 종소리가 마음에 스밉니다. |
| `area.pagoda.acts` | 绕塔 · 撞钟 | Circle · Bell | 塔巡り・鐘 | 탑돌이 · 종 |
| `area.pagoda.act.circle` | 绕塔 | Circle | 塔巡り | 탑돌이 |
| `area.pagoda.act.bell` | 撞钟 | Bell | 鐘 | 종 |
| `area.out.act.river` | 听水 | River | 水音 | 물소리 |

## areaLoad

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `areaLoad.prep` | 铺陈场景… | Staging the scene… | 場所を準備中… | 장면 준비 중… |
| `areaLoad.laying` | 铺陈「{name}」… | Staging “{name}”… | 「{name}」を準備中… | '{name}' 준비 중… |
| `areaLoad.hall` | 重聚佛堂… | Reuniting at the hall… | 仏堂へ戻っています… | 불당으로 돌아가는 중… |
| `areaLoad.props` | 布置器物… | Arranging objects… | 調度を整えています… | 물건들을 배치하는 중… |
| `areaLoad.lights` | 点灯… | Lighting lamps… | 灯りを点けています… | 등 밝히는 중… |
| `areaLoad.done` | 落成… | Almost there… | 完成間近… | 완성 직전… |
| `areaLoad.zen` | 入定 | Settled | 入定 | 안정 |

## joy

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `joy.btn` | 摇杆 | Stick | スティック | 스틱 |
| `joy.aria` | 切换摇杆 | Toggle joystick | ジョイスティック切替 | 조이스틱 전환 |
| `joy.drag` | 拖拽 | Drag | ドラッグ | 드래그 |

## quality

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `quality.aria` | 切换画质 | Toggle quality | 画質を切替 | 화질 전환 |
| `quality.m.auto` | 自动 | Auto | 自動 | 자동 |
| `quality.m.eco` | 节能 | Eco | 省エネ | 절전 |
| `quality.m.high` | 高清 | High | 高画質 | 고화질 |

## ritual

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `ritual.dock.aria` | 佛前仪式 | Rituals | 仏前の儀式 | 불전 의식 |
| `ritual.woodfish` | 木鱼 | Woodfish | 木魚 | 목탁 |
| `ritual.woodfish.aria` | 敲木鱼（长按连续敲击） | Tap the woodfish (hold to repeat) | 木魚を叩く（長押しで連打） | 목탁 두드리기（길게 누르면 연타） |
| `ritual.beads` | 念珠 | Beads | 数珠 | 염주 |
| `ritual.beads.aria` | 拨念珠（长按连续拨动） | Count the beads (hold to repeat) | 数珠を繰る（長押しで連続） | 염주 넘기기（길게 누르면 연속） |
| `ritual.chant` | 诵经 | Chant | 読経 | 독경 |
| `ritual.chant.aria` | 循环诵经 | Loop chanting | 読経をループ | 독경 반복 |
| `ritual.incense` | 上香 | Incense | お香 | 향 |
| `ritual.incense.aria` | 上香 | Offer incense | お香を上げる | 향 올리기 |

## dock

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `dock.aria` | 场景专属动作 | Area actions | 場所の操作 | 공간 전용 동작 |

## vol

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `vol.aria` | 音量调节 | Volume | 音量 | 음량 |
| `vol.range.aria` | 诵经音量 | Chant volume | 読経の音量 | 독경 음량 |
| `vol.mute` | 静音 | Muted | ミュート | 음소거 |
| `vol.head` | 耳机 | Phones | イヤホン | 이어폰 |
| `vol.headOn` | 耳机 ✓ | Phones ✓ | イヤホン ✓ | 이어폰 ✓ |

## focus

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `focus.pre` | 念珠 · 已拨  | Beads ·  | 数珠・繰った回数  | 염주 · 넘긴 횟수  |
| `focus.unit` |  次 |  turned |  回 | 번 |
| `focus.exit` | 退出 | Exit | 戻る | 나가기 |

## panel

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `panel.close.aria` | 关闭面板 | Close panel | パネルを閉じる | 패널 닫기 |

## ci

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `ci.aria` | 法号详情 | Name details | 法号の詳細 | 법명 상세 |
| `ci.head` | 法号 | Name | 法号 | 법명 |
| `ci.look` | 形 象 | Avatar | 姿 | 모습 |
| `ci.zen` | 禅心指数 | Zen score | 禅心スコア | 선심 지수 |
| `ci.tip` | 长按角色可再次查看详情 · 轻点顶部昵称卡复制分享 | Long-press the monk for details · tap the name card to copy & share | キャラを長押しで詳細・上部の名前カードをタップでコピー共有 | 캐릭터를 길게 누르면 상세 · 위쪽 이름 카드를 눌러 복사·공유 |
| `ci.close` | 知道了 | Got it | わかった | 알겠어요 |

## room

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `room.chip.aria` | 切换佛堂房间 | Switch hall room | 仏堂の部屋を切替 | 불당 방 전환 |
| `room.panel.aria` | 佛堂房间 | Hall rooms | 仏堂の部屋 | 불당 방 |
| `room.panel.title` | 佛堂房间 | Hall rooms | 仏堂の部屋 | 불당 방 |
| `room.sub` | 左右滑动选殿 · 每殿上限 100 人 | Swipe to choose a hall · up to 100 people each | スワイプで殿を選択・各殿上限100人 | 스와이프로 전 선택 · 각 전 최대 100명 |
| `room.strip.aria` | 房间列表 | Room list | 部屋一覧 | 방 목록 |
| `room.prev.aria` | 上一殿 | Previous hall | 前の殿 | 이전 전 |
| `room.next.aria` | 下一殿 | Next hall | 次の殿 | 다음 전 |
| `room.new` | ＋ 新建佛堂 | ＋ New hall | ＋ 新しい仏堂 | ＋ 새 불당 |
| `room.new.aria` | 创建新佛堂 | Create a new hall | 新しい仏堂を作る | 새 불당 만들기 |
| `room.here` | 在此殿 | Here | この殿 | 현재 전 |
| `room.full` | 此殿已满 | Full | 満員 | 만원 |
| `room.enter` | 进入 | Enter | 入る | 입장 |
| `room.enterName` | 进入「{name}」 | Enter “{name}” | 「{name}」へ入る | '{name}' 입장 |
| `room.hereOk` | ✓ 已在此殿 | ✓ In this hall | ✓ この殿にいます | ✓ 이 전에 있음 |
| `room.capUnit` |  位同修 |  practitioners | 人の同修 | 명의 수행자 |
| `room.fullSuffix` |  · 已满 |  · full | ・満員 |  · 만원 |
| `room.lowLatency` |  · 低延迟 |  · low latency | ・低遅延 |  · 저지연 |

## chip

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `chip.away` | 暂离 · {area} | Away · {area} | 一時退出・{area} | 자리 비움 · {area} |
| `chip.meditating` | 静修中 | Meditating | 静修中 | 정수 중 |
| `chip.offline` | 离线修行 | Offline practice | オフライン修行 | 오프라인 수행 |
| `chip.connecting` | 连接中… | Connecting… | 接続中… | 연결 중… |
| `chip.solo` | 单机巡礼 | Solo visit | 単独参拝 | 혼자 둘러보는 중 |
| `chip.queuePos` | 排队 {n} 位 | Queue #{n} | {n}番待ち | 대기 {n}번째 |
| `chip.queuing` | 排队中… | In queue… | 順番待ち… | 대기 중… |
| `chip.entering` | 进入中… | Entering… | 入場中… | 입장 중… |
| `chip.notJoined` | 未入殿 | Not in a hall | 未入殿 | 미입장 |
| `chip.fullQueue` | 客满 · 排队 | Full · queued | 満員・待機 | 만원 · 대기 |
| `chip.noServer` | 多人服务未连接 | Multiplayer offline | マルチプレイ未接続 | 멀티플레이 미연결 |

## cap

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `cap.none` | 在线 -- · 实例 -- | Online -- · nodes -- | オンライン--・ノード-- | 온라인 -- · 노드 -- |
| `cap.line` | 在线 {o} · 房间 {r}/{m} · 实例 {i} | Online {o} · rooms {r}/{m} · nodes {i} | オンライン{o}・部屋{r}/{m}・ノード{i} | 온라인 {o} · 방 {r}/{m} · 노드 {i} |
| `cap.hot` |  · 客满排队 |  · full — queue open | ・満員で順番待ち |  · 만원 대기 |

## eta

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `eta.now` | 即将进入 | Entering soon | まもなく入場 | 곧 입장 |
| `eta.sec` | {s} 秒 | {s} s | {s}秒 | {s}초 |
| `eta.min` | {m} 分 | {m} min | {m}分 | {m}분 |
| `eta.minSec` | {m} 分 {s} 秒 | {m} min {s} s | {m}分{s}秒 | {m}분 {s}초 |

## queue

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `queue.title` | 佛堂客满 · 请稍候 | Hall is full — please wait | 仏堂が満員です・お待ちください | 불당이 만원입니다 · 잠시만 기다려 주세요 |
| `queue.unit` | 位 |  | 番 | 번째 |
| `queue.etaPre` | 预计等待 | Est. wait | 予想待ち時間 | 예상 대기 |
| `queue.meta` | 在线 {o} · 席位 {l} | Online {o} · seats {l} | オンライン{o}・定員{l} | 온라인 {o} · 자리 {l} |
| `queue.inst` |  · 实例 {n} |  · node {n} | ・ノード{n} |  · 노드 {n} |
| `queue.tip1` | 可切到后台挂机，排队保留 5 分钟； | You may background the app — your spot is held 5 minutes; | バックグラウンドでも順番は5分保持； | 백그라운드로 전환해도 대기는 5분 유지; |
| `queue.tip2` | 回到前台会自动续排。 | returning resumes the queue automatically. | 戻ると自動的に再開します。 | 돌아오면 자동으로 이어집니다. |
| `queue.cancel` | 离开队列 | Leave queue | 順番待ちを中止 | 대기 취소 |
| `queue.recover` | 网络中断 · 正在恢复排队… | Connection lost — restoring your spot… | 通信断・順番待ちを復旧中… | 연결 끊김 · 대기 복구 중… |
| `queue.aria` | 排队等候 | Waiting in queue | 順番待ち | 대기 중 |

## peer

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `peer.default` | 同修 | fellow practitioner | 同修 | 동료 수행자 |

## bless

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `bless.aria` | 送出祝福 | Send a blessing | 祝福を送る | 축복 보내기 |
| `bless.pre` | 为 | Send blessings to |  |  |
| `bless.post` | 送出祝福 |  | へ祝福を送る | 에게 축복 보내기 |
| `bless.k.pingan` | 平安 | Peace | 平安 | 평안 |
| `bless.k.jixiang` | 吉祥 | Fortune | 吉祥 | 상서로움 |
| `bless.k.qingjing` | 清净 | Clarity | 清浄 | 청정 |
| `bless.k.ganen` | 感恩 | Gratitude | 感謝 | 감사 |
| `bless.cancel` | 取消 | Cancel | キャンセル | 취소 |

## float

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `float.clasp` | 合掌 | Gassho | 合掌 | 합장 |
| `float.sutra` | 抄经 | Sutra | 写経 | 사경 |
| `float.wish` | 祈福 | Wish | 祈願 | 기원 |
| `float.tea` | 品茗 | Tea | 茶 | 차 |
| `float.flower` | 赏花 | Flowers | 花 | 꽃 |
| `float.koi` | 喂鱼 | Feed | 餌 | 먹이 |
| `float.vista` | 远眺 | Vista | 遠望 | 전망 |
| `float.wind` | 听风 | Wind | 風 | 바람 |
| `float.pagoda` | 绕塔 | Circle | 塔巡り | 탑돌이 |
| `float.bell` | 钟 | Bell | 鐘 | 종 |

## perf

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `perf.aria` | 性能监控 | Performance | パフォーマンス | 성능 모니터 |
| `perf.title` | 性能监控 | Performance | パフォーマンス監視 | 성능 모니터 |
| `perf.sub1` | 本机 · 匿名采集 | This device · anonymous | この端末・匿名収集 | 이 기기 · 익명 수집 |
| `perf.sub2` | 全站汇总 · 移动端优先 | All-site summary · mobile first | 全体集計・モバイル優先 | 전체 요약 · 모바일 우선 |
| `perf.sub3` | 最近异常 | Recent errors | 最近のエラー | 최근 오류 |
| `perf.note` | 数据仅用于定位移动端卡顿与崩溃 · 已按匿名会话聚合 | Data only helps locate mobile jank & crashes · aggregated per anonymous session | モバイルのカクつきとクラッシュ分析のみに使用・匿名セッション単位で集計 | 데이터는 모바일 버벅임/크래시 분석에만 사용 · 익명 세션 단위 집계 |
| `perf.l.device` | 设备 / WebGL | Device / WebGL | 端末/WebGL | 기기 / WebGL |
| `perf.l.quality` | 画质 | Quality | 画質 | 화질 |
| `perf.l.load` | 加载耗时 | Load time | 読み込み時間 | 불러오기 시간 |
| `perf.l.fps` | 当前帧率 | FPS now | 現在のfps | 현재 프레임율 |
| `perf.l.fpsMin` | 最低帧率 | FPS min | 最低fps | 최저 프레임율 |
| `perf.l.crash` | 崩溃 / 异常 | Crashes / errors | クラッシュ/エラー | 크래시 / 오류 |
| `perf.l.mp` | 多人连接 | Multiplayer | マルチプレイ | 멀티플레이 |
| `perf.l.node` | 节点 | Node | ノード | 노드 |
| `perf.l.queue` | 排队 | Queue | 順番待ち | 대기 |
| `perf.v.mobile` | 手机 | Phone | スマホ | 휴대폰 |
| `perf.v.tablet` | 平板 | Tablet | タブレット | 태블릿 |
| `perf.v.desktop` | 桌面 | Desktop | デスクトップ | 데스크톱 |
| `perf.v.high` | 高清 | High | 高画質 | 고화질 |
| `perf.v.eco` | 节能 | Eco | 省エネ | 절전 |
| `perf.v.measuring` | 测量中 | Measuring… | 測定中… | 측정 중… |
| `perf.v.yes` | 有 | Yes | あり | 있음 |
| `perf.v.no` | 无 | None | なし | 없음 |
| `perf.v.connected` | 已连接 | Connected | 接続済み | 연결됨 |
| `perf.v.offline` | 离线 | Offline | オフライン | 오프라인 |
| `perf.v.auto` | 自动 | Auto | 自動 | 자동 |
| `perf.v.queuePos` | 第 {n} 位 | #{n} in queue | {n}番目 | {n}번째 |
| `perf.v.notQueue` | 未排队 | Not queued | 待ちなし | 대기 아님 |
| `perf.v.noErrors` | 暂无异常 | No errors | エラーなし | 오류 없음 |
| `perf.v.reading` | 读取中… | Loading… | 読み込み中… | 불러오는 중… |
| `perf.v.unavailable` | 汇总不可用 | Summary unavailable | 集計を取得できません | 요약을 사용할 수 없음 |
| `perf.l.sessions` | 匿名会话 | Sessions | 匿名セッション | 익명 세션 |
| `perf.l.crashRate` | 崩溃率 | Crash rate | クラッシュ率 | 크래시율 |
| `perf.l.fps50` | 帧率 P50 | FPS P50 | fps P50 | 프레임율 P50 |
| `perf.l.fps95` | 帧率 P95 | FPS P95 | fps P95 | 프레임율 P95 |
| `perf.l.load50` | 加载 P50 | Load P50 | 読み込み P50 | 불러오기 P50 |
| `perf.l.load95` | 加载 P95 | Load P95 | 読み込み P95 | 불러오기 P95 |
| `perf.l.devices` | 手机 / 平板 | Phones / tablets | スマホ/タブレット | 휴대폰 / 태블릿 |
| `perf.v.people` | {n} 人 | {n} | {n}人 | {n}명 |
| `perf.status` | 状态 | Status | 状態 | 상태 |
| `perf.reported` | 性能数据已上报 | Performance data sent | パフォーマンスデータを送信しました | 성능 데이터를 전송했습니다 |
| `perf.refresh` | 刷新汇总 | Refresh | 集計を更新 | 요약 새로고침 |
| `perf.report` | 立即上报 | Send now | 今すぐ送信 | 지금 전송 |

## practice

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `practice.aria` | 修行 | Practice | 修行 | 수행 |
| `practice.title` | 修 行 | Practice | 修 行 | 수 행 |
| `practice.sub` | 一日一修 · 单手可成 | One practice a day · one hand is enough | 一日一修・片手でできる | 하루 한 수행 · 한 손으로 가능 |
| `practice.bowName` | 一百零八拜 | 108 Bows | 一百八拝 | 108배 |
| `practice.bowAria` | 108拜 | 108 bows | 108拝 | 108배 |
| `practice.sutraName` | 手书抄经 | Handwritten Sutra | 手書き写経 | 손글씨 사경 |
| `practice.sutraAria` | 手书抄经 | Handwritten sutra | 手書き写経 | 손글씨 사경 |
| `practice.wishName` | 语音祈福 | Voice Wish | 音声祈願 | 음성 기원 |
| `practice.wishAria` | 语音祈福 | Voice wish | 音声祈願 | 음성 기원 |
| `practice.quoteName` | 每日禅语 | Daily Zen Quote | 今日の禅語 | 오늘의 선어 |
| `practice.quoteAria` | 每日禅语 | Daily quote | 今日の禅語 | 오늘의 선어 |
| `practice.bowSub` | 语音计数 · 今日 {c}/108 | Voice count · today {c}/108 | 音声カウント・今日{c}/108 | 음성 카운트 · 오늘 {c}/108 |
| `practice.sutraSub` | 写一字 · 成经卷 | Write a character · complete a scroll | 一字書いて・経巻に | 한 글자 쓰고 · 경권 완성 |
| `practice.sutraSubOk` | 已成卷 · 「{t}」 | Scroll done · “{t}” | 経巻完成・「{t}」 | 경권 완성 · '{t}' |
| `practice.wishSub` | 许一愿 · 已悬 {n} 面 | Make a wish · {n} hanging | 願いを一つ・{n}枚掲げ中 | 소원 하나 · {n}개 걸림 |
| `practice.quoteSub` | 今日一偈 · {from} | Today's verse · {from} | 今日の一偈・{from} | 오늘의 게 · {from} |
| `practice.note` | 语音 / 手写均在本机离线处理 · 切到后台可继续 | Voice & handwriting stay on-device · continues in background | 音声も手書きも端末内で処理・バックグラウンドも継続 | 음성/손글씨는 기기 내 오프라인 처리 · 백그라운드에서도 계속 |

## date

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `date.today` | 今日 | Today | 今日 | 오늘 |
| `date.weekdays` | 日,一,二,三,四,五,六 | Sun,Mon,Tue,Wed,Thu,Fri,Sat | 日,月,火,水,木,金,土 | 일,월,화,수,목,금,토 |
| `date.fmt` | {m}月{d}日 · 周{w} | {w} · {m}/{d} | {m}月{d}日（{w}） | {m}월 {d}일 ({w}) |

## bow

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `bow.aria` | 一百零八拜 | 108 bows | 一百八拝 | 108배 |
| `bow.title` | 一百零八 拜 | 108 Bows | 一百八 拝 | 108 배 |
| `bow.close.aria` | 关闭 | Close | 閉じる | 닫기 |
| `bow.today` | 今日 · {c}/108 | Today · {c}/108 | 今日・{c}/108 | 오늘 · {c}/108 |
| `bow.total` | 累计 {n} 拜 | Total {n} bows | 累計{n}拝 | 누적 {n}배 |
| `bow.ready` | 准备开始 · 可说「一拜」 | Ready · say “one bow” | 準備完了・「一拝」と話してください | 준비 완료 · '한 배'라고 말하세요 |
| `bow.progress` | 已拜 {c} 拜 · 继续用功 | {c} bows done · keep going | {c}拝済み・引き続きがんばって | {c}배 완료 · 계속 힘내세요 |
| `bow.doneFull` | 今日圆满 · 一百零八拜 | 108 bows complete today | 今日は円満・一百八拝 | 오늘 원만 · 108배 |
| `bow.recorded` | 已记 {n} 拜 · 已拜 {c} 拜 | Counted {n} · today {c} | {n}拝を記録・本日{c}拝 | {n}배 기록 · 오늘 {c}배 |
| `bow.fullOnce` | 今日已圆满一百零八拜 | Today's 108 bows are already complete | 今日の一百八拝はすでに円満です | 오늘의 108배는 이미 완료되었습니다 |
| `bow.doneToast` | 一百零八拜 · 今日圆满，心念清净 | 108 bows · complete today — a quiet mind | 一百八拝・今日円満、心清らかに | 108배 · 오늘 원만, 마음 청정 |
| `bow.resetToast` | 今日拜数已重置 · 累计保留 | Today's count reset · total kept | 今日のカウントをリセット・累計は維持 | 오늘 카운트 초기화 · 누적은 유지 |
| `bow.voiceBtn` | 语音计数 | Voice count | 音声カウント | 음성 카운트 |
| `bow.listening` | 聆听中 · 轻点暂停 | Listening · tap to pause | 聴き取り中・タップで一時停止 | 듣는 중 · 탭하여 일시정지 |
| `bow.tap` | 一 拜 | One bow | 一 拝 | 한 배 |
| `bow.foot` | 说「一拜」或直接说数字即可计数 · 切后台自动续上 | Say “one bow” or a number to count · resumes after backgrounding | 「一拝」や数字でカウント・バックグラウンド後も自動再開 | '한 배' 또는 숫자로 카운트 · 백그라운드 후 자동 재개 |
| `bow.reset` | 重置今日 | Reset today | 今日をリセット | 오늘 초기화 |
| `bow.wakeOn` | 屏幕常亮中 | Screen kept awake | 画面を常に点灯 | 화면 켜짐 유지 |
| `bow.wakeNo` | 不支持常亮 | Keep-awake unsupported | 常点灯に非対応 | 화면 유지 미지원 |
| `bow.wakeIdle` | 常亮待启 | Keep-awake idle | 常点灯は待機 | 화면 유지 대기 |
| `bow.noSrToast` | 当前浏览器不支持语音识别 · 请用「一拜」按钮 | Speech recognition unsupported · use the One-Bow button | 音声認識に非対応・「一拝」ボタンをご利用ください | 음성 인식 미지원 · '한 배' 버튼을 사용하세요 |
| `bow.noSr` | 语音不可用 · 轻点「一拜」计数 | Voice unavailable · tap One Bow | 音声が使えません・「一拝」でカウント | 음성 불가 · '한 배'로 카운트 |
| `bow.micToast` | 麦克风未授权 · 可改用「一拜」按钮 | Mic not allowed · use the One-Bow button | マイクが未許可・「一拝」ボタンをご利用ください | 마이크 미허용 · '한 배' 버튼 사용 |
| `bow.mic` | 麦克风未授权 · 轻点「一拜」计数 | Mic not allowed · tap One Bow | マイク未許可・「一拝」でカウント | 마이크 미허용 · '한 배'로 카운트 |

## sutra

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `sutra.aria` | 抄经 | Copy sutra | 写経 | 사경 |
| `sutra.title` | 抄经 · 手书 | Sutra · Handwriting | 写経・手書き | 사경 · 손글씨 |
| `sutra.close.aria` | 收起经卷 | Close the scroll | 経巻を閉じる | 경권 접기 |
| `sutra.padTip` | 写 字 | Write | 書く | 쓰기 |
| `sutra.undo` | 退 一 字 | Backspace | 一字戻す | 한 글자 지우기 |
| `sutra.clear` | 重 写 | Rewrite | 書き直す | 다시 쓰기 |
| `sutra.done` | 成 卷 | Finish scroll | 経巻を完成 | 경권 완성 |
| `sutra.input.aria` | 键入选字 | Type a character | 文字を入力 | 글자 입력 |
| `sutra.input.ph` | 键入选字兜底 | Type a character | 文字を入力（補助） | 글자 입력（보조） |
| `sutra.enter` | 入 卷 | Add | 綴じる | 넣기 |
| `sutra.lineHint` | 心静 · 落笔 | Still mind · first stroke | 静心・筆をおろす | 고요한 마음 · 붓을 내려 |
| `sutra.emptySub` | 在米字格上书一字，停笔自动识别 | Write one character in the grid — recognized when you pause | 枠に一字書くと、止めた瞬間に認識します | 격자에 한 글자 쓰면 붓을 멈출 때 인식됩니다 |
| `sutra.writingSub` | 已书 {n} 字 · 可继续或成卷 | {n} written · continue or finish | {n}字書きました・続けるか完成を | {n}자 씀 · 계속하거나 완성 |
| `sutra.fullSub` | 十二字圆满 · 可成卷 | Twelve characters — ready to finish | 十二字円満・経巻にできます | 열두 자 완성 · 경권 가능 |
| `sutra.count` | 已抄 {n} 卷 | {n} scrolls copied | {n}巻写経済み | {n}권 사경함 |
| `sutra.fullToast` | 经卷已满十二字，可先成卷 | Scroll holds 12 characters — finish it first | 経巻は十二字で一杯、先に完成を | 경권이 12자로 가득 — 먼저 완성하세요 |
| `sutra.fullToast2` | 十二字圆满 · 可成卷 | Twelve characters — you can finish the scroll | 十二字円満・経巻にできます | 열두 자 원만 · 경권 가능 |
| `sutra.noCand` | 未识别，可重写或键入选字 | Not recognized — rewrite or type it | 認識できません・書き直すか入力を | 인식 못함 — 다시 쓰거나 입력하세요 |
| `sutra.needChar` | 先写一个字，再成卷 | Write a character first | まず一字書いてください | 먼저 한 글자를 쓰세요 |
| `sutra.doneToast` | 经卷已成 · 已供于禅房经案 | Scroll complete · offered on the Zen Room desk | 経巻が完成・禅房の机に供えました | 경권 완성 · 선방 책상에 올렸습니다 |
| `sutra.noChars` | 还没有字 | No characters yet | まだ文字がありません | 아직 글자가 없습니다 |
| `sutra.typeOne` | 请输入一个字 | Type one character | 一字入力してください | 한 글자를 입력하세요 |
| `sutra.cand.aria` | 识别为 {ch} | Recognized as {ch} | {ch}と認識 | {ch}(으)로 인식 |
| `sutra.noScroll` | 还没有经卷 | No scroll yet | まだ経巻がありません | 아직 경권이 없습니다 |
| `sutra.saveFail` | 保存失败，请长按图片保存 | Save failed — long-press the image to save | 保存に失敗・画像を長押しで保存 | 저장 실패 — 이미지를 길게 눌러 저장하세요 |
| `sutra.shareCopied` | 经卷文案已复制，可粘贴分享 | Scroll text copied — paste to share | 経巻の文をコピー・貼り付けて共有 | 경권 문구가 복사됨 — 붙여넣어 공유하세요 |
| `sutra.shareText` | 我在「禅 · 佛堂」抄经成卷：{t} | My sutra scroll in Zen Hall: {t} | 禅仏堂で写経した経巻：{t} | 선 불당에서 쓴 경권: {t} |
| `sutra.shareTitle` | 虚拟经卷 | Sutra scroll | 経巻 | 경권 |

## scroll

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `scroll.title` | 虚 拟 经 卷 | Sutra Scroll | 仮想経巻 | 가상 경권 |
| `scroll.alt` | 虚拟经卷 | Sutra scroll image | 経巻の画像 | 경권 이미지 |
| `scroll.share` | 分享 | Share | 共有 | 공유 |
| `scroll.save` | 保存 | Save | 保存 | 저장 |
| `scroll.close` | 收起 | Collapse | 閉じる | 접기 |

## wish

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `wish.aria` | 祈福 | Wish | 祈願 | 기원 |
| `wish.title` | 祈 福 · 心 愿 | Blessing · Wish | 祈願・願い | 기원 · 소원 |
| `wish.close.aria` | 关闭祈福 | Close | 祈願を閉じる | 기원 닫기 |
| `wish.sub` | 说一句心愿，化作木牌悬于殿中 | Speak a wish — it becomes a wooden plaque in the hall | 願いを一言、木札となって殿に掛かります | 소원을 말하면 나무패가 되어 전에 걸립니다 |
| `wish.input.aria` | 祈福语 | Your wish | 願いの言葉 | 소원 말 |
| `wish.input.ph` | 愿家人平安，岁岁无忧… | May my family be safe and carefree… | 家族の平安と、憂いなき毎日を… | 가족의 평안과 걱정 없는 나날을… |
| `wish.voice` | 语音 | Voice | 音声 | 음성 |
| `wish.c1` | 平安健康 | Health & peace | 平安と健康 | 평안과 건강 |
| `wish.c1v` | 愿家人平安健康 | May my family be safe and healthy | 家族の平安と健康を願う | 가족의 평안과 건강을 빌어요 |
| `wish.c2` | 所行坦途 | Smooth roads | 順風な道を | 순탄한 길 |
| `wish.c2v` | 愿所行皆坦途 | May every road ahead be smooth | 行く道すべて順風でありますように | 나아갈 길 모두 순탄하길 |
| `wish.c3` | 心安归处 | A home for the heart | 心安らぐ場所 | 마음 쉬는 곳 |
| `wish.c3v` | 愿心安即是归处 | May a quiet heart be home | 心の安らぎが帰る場所でありますように | 마음 편안함이 곧 집이 되길 |
| `wish.c4` | 离苦得乐 | From suffering to joy | 苦しみを離れ楽を得る | 고통에서 벗어나 기쁨을 |
| `wish.c4v` | 愿众生离苦得乐 | May all beings be freed from suffering | すべての衆生が苦しみを離れますように | 모든 중생이 고통을 벗어나길 |
| `wish.c5` | 顺遂如意 | May things go well | 万事順調に | 뜻대로 잘 되길 |
| `wish.c5v` | 愿学业事业顺遂 | May study and work go smoothly | 学業も仕事も順調でありますように | 공부와 일이 순조롭길 |
| `wish.listening` | 聆听中… | Listening… | 聴き取り中… | 듣는 중… |
| `wish.idle` | 语音待启 | Voice ready | 音声は待機 | 음성 대기 |
| `wish.noSr` | 语音不可用 · 可手写 | Voice unavailable — type instead | 音声が使えません・入力してください | 음성 불가 · 직접 입력하세요 |
| `wish.hang` | 悬 挂 心 愿 | Hang my wish | 願いを掛ける | 소원 걸기 |
| `wish.note` | 心愿仅存本机 · 木牌会在佛堂右侧祈福架显现 | Wishes stay on this device · plaques appear on the rack at the hall's right | 願いは端末内のみ・木札は仏堂右側の祈願架に現れます | 소원은 이 기기에만 저장 · 나무패는 불당 오른쪽 기원대에 나타납니다 |
| `wish.needText` | 请先写下或说出心愿 | Write or speak your wish first | まず願いを書くか話してください | 먼저 소원을 쓰거나 말하세요 |
| `wish.hungToast` | 心愿已悬于佛堂祈福架 | Your wish now hangs in the hall | 願いが仏堂の祈願架に掛かりました | 소원이 불당 기원대에 걸렸습니다 |
| `wish.noSrToast` | 当前浏览器不支持语音输入 · 可直接键入 | Speech input unsupported — type instead | 音声入力に非対応・入力してください | 음성 입력 미지원 · 직접 입력하세요 |
| `wish.micToast` | 麦克风未授权 · 可直接键入 | Mic not allowed — type instead | マイク未許可・入力してください | 마이크 미허용 · 직접 입력하세요 |

## quote

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `quote.aria` | 每日禅语 | Daily Zen quote | 今日の禅語 | 오늘의 선어 |
| `quote.share` | 分享 | Share | 共有 | 공유 |
| `quote.wechat` | 微信 | WeChat | WeChat | 위챗 |
| `quote.weibo` | 微博 | Weibo | Weibo | 웨이보 |
| `quote.copy` | 复制 | Copy | コピー | 복사 |
| `quote.save` | 存图 | Save | 保存 | 저장 |
| `quote.close.aria` | 关闭禅语 | Close | 禅語を閉じる | 선어 닫기 |
| `quote.auto` | 每日首次打开自动展示 | Show automatically on first open each day | その日初回に自動表示 | 매일 처음 열 때 자동 표시 |
| `quote.shareTitle` | 每日禅语 | Daily Zen Quote | 今日の禅語 | 오늘의 선어 |
| `quote.foot` | 禅 · 佛堂 · 每日禅语 | Zen Hall · Daily Zen Quote | 禅・仏堂・今日の禅語 | 선 · 불당 · 오늘의 선어 |
| `quote.shareEnd` | 「禅 · 佛堂」每日禅语 | Zen Hall Daily Zen Quote | 「禅・仏堂」今日の禅語 | '선 · 불당' 오늘의 선어 |
| `quote.copied` | 禅语已复制 · 可分享到微信 / 微博 | Quote copied — share to WeChat / Weibo | 禅語をコピー・WeChat/Weiboへ共有できます | 선어 복사됨 — WeChat/Weibo로 공유하세요 |
| `quote.wechatCopied` | 文案已复制 · 打开微信粘贴给好友或朋友圈 | Copied — open WeChat and paste to friends or Moments | コピーしました・WeChatに貼り付けて共有 | 복사됨 — WeChat을 열어 붙여넣어 공유하세요 |
| `quote.saved` | 禅语卡已保存 | Quote card saved | 禅語カードを保存しました | 선어 카드를 저장했습니다 |
| `quote.autoOn` | 已开启：每日首次打开自动展示禅语 | Auto-show enabled for each new day | ON：その日初回に禅語を自動表示 | 켜짐: 매일 처음 열 때 선어 자동 표시 |
| `quote.autoOff` | 已关闭自动展示 | Auto-show disabled | 自動表示をOFFにしました | 자동 표시를 껐습니다 |
| `quote.copyCopied` | 禅语文案已复制 | Quote text copied | 禅語の文をコピーしました | 선어 문구가 복사되었습니다 |
| `quote.from` | —— {from} | — {from} | ―― {from} | —— {from} |
| `quote.1` | 心若无事，万法无咎。 | When the mind holds nothing, nothing is wrong. | 心に事なきは、万法咎なし。 | 마음에 얽힘이 없으면 만법에 허물이 없다. |
| `quote.2` | 菩提本无树，明镜亦非台。 | Bodhi has no tree, nor is the bright mirror a stand. | 菩提もとより樹なく、明鏡また台に非ず。 | 보리는 본래 나무가 없고, 밝은 거울 또한 대가 아니다. |
| `quote.3` | 行到水穷处，坐看云起时。 | Walk to where the stream ends; sit and watch clouds rise. | 行きて水窮する処に到り、坐して雲起つ時を看る。 | 물이 끝나는 곳까지 가어, 앉아 구름 일어남을 본다. |
| `quote.4` | 一花一世界，一叶一菩提。 | One flower, one world; one leaf, one bodhi. | 一花一世界、一葉一菩提。 | 한 송이 꽃에 한 세계, 한 잎에 한 보리. |
| `quote.5` | 应无所住，而生其心。 | Dwell nowhere, and let the mind arise. | 応に所住なくして、其の心を生ず。 | 머무는 곳 없이 마음을 일으켜야 한다. |
| `quote.6` | 春有百花秋有月，夏有凉风冬有雪。 | Spring flowers, autumn moon, summer breeze, winter snow. | 春は百花、秋は月、夏は涼風、冬は雪。 | 봄에는 백화, 가을에는 달, 여름엔 서늘한 바람, 겨울엔 눈. |
| `quote.7` | 不以物喜，不以己悲。 | Let no gain delight you, no loss grieve you. | 物を以て喜ばず、己を以て悲しまず。 | 사물로 기뻐하지 않고, 자신으로 슬퍼하지 않는다. |
| `quote.8` | 山高水长，物象千万。 | Mountains high, rivers long — myriad forms abound. | 山高く水長く、物象千万。 | 산은 높고 물은 길고, 사물의 모습은 천만 가지. |
| `quote.9` | 宠辱不惊，看庭前花开花落。 | Unmoved by favor or disgrace — watch blossoms open and fall. | 栄辱に驚かず、庭前の花の開く落つるを看る。 | 영욕에 흔들리지 않고, 마당의 꽃 피고 지는 것을 본다. |
| `quote.10` | 去留无意，望天上云卷云舒。 | Indifferent to going or staying — watch clouds roll and unroll. | 去留に意なく、天上の雲の巻き舒くるを望む。 | 가고 남음에 마음 두지 않고, 하늘 구름 펼쳐지고 말기를 본다. |
| `quote.11` | 静坐常思己过，闲谈莫论人非。 | In stillness, mind your own faults; in talk, speak none of others'. | 静座しては常に己の過ちを思ひ、閑談して人の非を論ずること勿れ。 | 고요히 앉아는 늘 자신의 허물을 생각하고, 한가한 말로는 남의 잘못을 말하지 말라. |
| `quote.12` | 知足者富，强行者有志。 | Contentment is wealth; perseverance is will. | 足るを知る者は富み、強く行く者は志有り。 | 족함 아는 자는 부자요, 굳게 행하는 자는 뜻이 있다. |
| `quote.13` | 上善若水，水善利万物而不争。 | The highest good is like water, benefiting all without contest. | 上善は水の若し、水は善く万物を利して争わず。 | 최상의 선은 물과 같아, 물은 만물을 이롭게 하되 다투지 않는다. |
| `quote.14` | 千里之行，始于足下。 | A journey of a thousand li begins beneath your feet. | 千里の行も足下に始まる。 | 천 리 길도 발밑에서 시작된다. |
| `quote.15` | 万物静观皆自得，四时佳兴与人同。 | In quiet observation all things please; the seasons' joys are shared by all. | 万物静観すれば皆自ずから得、四時の佳興は人と同じ。 | 고요히 바라보면 만물이 저절로 얻어지고, 사시의 아름다운 흥은 사람과 같다. |
| `quote.16` | 竹影扫阶尘不动，月穿潭底水无痕。 | Bamboo shadows sweep the steps yet dust stirs not; moonlight pierces the pool yet leaves no trace. | 竹影階を掃けども塵動かず、月潭底を穿つも水に痕無し。 | 대 그림자 계단을 쓸어도 먼지 움직이지 않고, 달빛 못 바닥을 비춰도 물에 흔적 없다. |
| `quote.17` | 若无闲事挂心头，便是人间好时节。 | With no idle cares upon the heart, every season is a good season. | 閑事を心頭に掛けざれば、これ即ち人間の好時節。 | 한가한 일이 마음에 걸리지 않으면, 그것이 곧 인간의 좋은 계절이다. |
| `quote.18` | 一念放下，万般自在。 | Release one thought, and all is ease. | 一念放下すれば、万般自在。 | 한 생각 내려놓으면, 모든 것이 자유롭다. |
| `quote.19` | 随缘不变，不变随缘。 | Following conditions yet unchanging; unchanging yet following conditions. | 随縁して不変、不変にして随縁。 | 연개 따르되 변하지 않고, 변하지 않으면서 연개를 따른다. |
| `quote.20` | 心安即是归处。 | Where the heart is at peace, there is home. | 心の安らかなる所、これ即ち帰る処。 | 마음 편안한 곳이 곧 돌아갈 곳이다. |
| `quote.21` | 此心安处是吾乡。 | Where my heart rests, there lies my home. | 此の心の安き処、これ吾が郷。 | 이 마음 편안한 곳이 곧 내 고향이다. |
| `quote.22` | 静能生慧，定能生智。 | Stillness births wisdom; composure births insight. | 静は慧を生じ、定は智を生ず。 | 고요함은 지혜를 낳고, 삼매는 지혜를 낳는다. |
| `quote.23` | 诸恶莫作，众善奉行。 | Do no evil; practice every good. | 諸悪莫作、衆善奉行。 | 모든 악을 행하지 말고, 모든 선을 행하라. |
| `quote.24` | 自净其意，是诸佛教。 | Purify your own mind — this is the teaching of all Buddhas. | 自ら其の意を浄むるは、これ諸仏の教え。 | 스스로 뜻을 정화함이, 모든 부처의 가르침이다. |
| `quote.25` | 一灯能除千年暗，一智能灭万年愚。 | One lamp dispels a thousand years of dark; one wisdom ends ten thousand years of folly. | 一灯は千年の暗を除き、一智は万年の愚を滅す。 | 등 하나가 천년의 어둠을 없애고, 지혜 하나가 만년의 어리석음을 없앤다. |
| `quote.26` | 本来无一物，何处惹尘埃。 | From the start not one thing — where could dust alight? | 本来一物無し、何処か塵埃を惹かん。 | 본래 한 물건도 없는데, 어디에 먼지가 묻겠는가. |
| `quote.27` | 迷时师度，悟了自度。 | Lost, the teacher ferries you; awakened, you ferry yourself. | 迷へば師の度す、悟れば自ずから度す。 | 미혹할 때는 스님이 건네주고, 깨닫고는 스스로 건넨다. |
| `quote.28` | 佛法在世间，不离世间觉。 | The Dharma lives in this world; awakening is not apart from it. | 仏法は世間に在り、世間を離れずして覚る。 | 불법은 세상에 있으니, 세상을 떠나지 않고 깨닫는다. |
| `quote.29` | 莫向外求，明月在怀。 | Seek not outside — the bright moon rests in your breast. | 外に求むること莫れ、明月は懐に在り。 | 밖에서 구하지 말라, 밝은 달이 이미 품 안에 있다. |
| `quote.30` | 且停且忘且随风，且行且看且从容。 | Pause, forget, drift with the wind; walk, watch, and take your time. | 停め忘れ風に任せ、行きて見つつ从容に。 | 멈추고 잊고 바람에 실려, 걸으며 보며 여유롭게. |
| `quote.31` | 日出有盼，日落有念，心有所期，忙而不茫。 | Hope at sunrise, gratitude at dusk — with something to await, busy never means lost. | 日の出に盼み、日の入りに念あり、心に期する所あれば、忙しくも茫然とせず。 | 일출에는 기대가, 일몰에는 그리움이, 마음에 기다림이 있으면, 바빠도 막막하지 않다. |
| `quote.32` | 愿你我心有山海，静而无边。 | May our hearts hold mountains and seas — vast and still. | 願わくは、君と我が心に山海あり、静かにして辺無からんことを。 | 당신과 내 마음에 산과 바다가 있어, 고요하고 끝이 없기를. |
| `quote.33` | 一念心清净，莲花处处开。 | One pure thought — and lotus blossoms open everywhere. | 一念の心清浄なれば、蓮花処々に開く。 | 한 생각이 청정하면, 연꽃이 곳곳에 핀다. |

## lang

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `lang.btn.aria` | 切换语言 | Change language | 言語を切替 | 언어 변경 |
| `lang.panel.aria` | 选择语言 | Choose a language | 言語を選ぶ | 언어 선택 |
| `lang.title` | 语言 | Language | 言語 | 언어 |
| `lang.sub` | 左右滑动即切换 · 点「完成」收起 | Swipe to switch · tap Done to close | スワイプで切替・「完了」で閉じる | 스와이프로 전환 · '완료'로 닫기 |
| `lang.done` | 完成 | Done | 完了 | 완료 |
| `lang.prev.aria` | 上一个语言 | Previous language | 前の言語 | 이전 언어 |
| `lang.next.aria` | 下一个语言 | Next language | 次の言語 | 다음 언어 |
| `lang.cur` | 当前 | Current | 現在 | 현재 |
| `lang.toast` | 已切换为{lang} | Language set to {lang} | 言語を{lang}に切替 | 언어가 {lang}(으)로 변경됨 |
| `lang.note` | 语言偏好保存在本机 | Your language is saved on this device | 言語設定は端末に保存されます | 언어 설정은 이 기기에 저장됩니다 |
| `lang.name.zh` | 中文 | 中文 | 中文 | 中文 |
| `lang.name.en` | English | English | English | English |
| `lang.name.ja` | 日本語 | 日本語 | 日本語 | 日本語 |
| `lang.name.ko` | 한국어 | 한국어 | 한국어 | 한국어 |
| `lang.short.zh` | 中 | 中 | 中 | 中 |
| `lang.short.en` | EN | EN | EN | EN |
| `lang.short.ja` | 日 | 日 | 日 | 日 |
| `lang.short.ko` | 한 | 한 | 한 | 한 |

## qf

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `qf.1` | 《信心铭》 | Xinxin Ming | 『信心銘』 | 『신심명』 |
| `qf.2` | 六祖惠能 | Huineng | 六祖恵能 | 육조 혜능 |
| `qf.3` | 王维 | Wang Wei | 王維 | 왕유 |
| `qf.4` | 《华严经》 | Avatamsaka Sutra | 『華厳経』 | 『화엄경』 |
| `qf.5` | 《金刚经》 | Diamond Sutra | 『金剛経』 | 『금강경』 |
| `qf.6` | 无门慧开 | Wumen Huikai | 無門慧開 | 무문혜개 |
| `qf.7` | 范仲淹 | Fan Zhongyan | 范仲淹 | 범중엄 |
| `qf.8` | 《菜根谭》 | Caigentan | 『菜根譚』 | 『채근담』 |
| `qf.9` | 《菜根谭》 | Caigentan | 『菜根譚』 | 『채근담』 |
| `qf.10` | 《菜根谭》 | Caigentan | 『菜根譚』 | 『채근담』 |
| `qf.11` | 《格言联璧》 | Geyan Lianbi | 『格言聯璧』 | 『격언연벽』 |
| `qf.12` | 《道德经》 | Tao Te Ching | 『道徳経』 | 『도덕경』 |
| `qf.13` | 《道德经》 | Tao Te Ching | 『道徳経』 | 『도덕경』 |
| `qf.14` | 《道德经》 | Tao Te Ching | 『道徳経』 | 『도덕경』 |
| `qf.15` | 程颢 | Cheng Hao | 程顥 | 정호 |
| `qf.16` | 《菜根谭》 | Caigentan | 『菜根譚』 | 『채근담』 |
| `qf.17` | 无门慧开 | Wumen Huikai | 無門慧開 | 무문혜개 |
| `qf.18` | 禅语 | Zen saying | 禅語 | 선어 |
| `qf.19` | 禅语 | Zen saying | 禅語 | 선어 |
| `qf.20` | 苏轼 | Su Shi | 蘇軾 | 소식 |
| `qf.21` | 苏轼 | Su Shi | 蘇軾 | 소식 |
| `qf.22` | 禅语 | Zen saying | 禅語 | 선어 |
| `qf.23` | 《阿含经》 | Agama Sutras | 『阿含経』 | 『아함경』 |
| `qf.24` | 《阿含经》 | Agama Sutras | 『阿含経』 | 『아함경』 |
| `qf.25` | 《六祖坛经》 | Platform Sutra | 『六祖壇経』 | 『육조단경』 |
| `qf.26` | 六祖惠能 | Huineng | 六祖恵能 | 육조 혜능 |
| `qf.27` | 《六祖坛经》 | Platform Sutra | 『六祖壇経』 | 『육조단경』 |
| `qf.28` | 六祖惠能 | Huineng | 六祖恵能 | 육조 혜능 |
| `qf.29` | 禅语 | Zen saying | 禅語 | 선어 |
| `qf.30` | 禅语 | Zen saying | 禅語 | 선어 |
| `qf.31` | 禅语 | Zen saying | 禅語 | 선어 |
| `qf.32` | 禅语 | Zen saying | 禅語 | 선어 |
| `qf.33` | 禅语 | Zen saying | 禅語 | 선어 |

## more

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `more.aria` | 共修与设置 | Practice and settings | 共修と設定 | 공수와 설정 |
| `more.btn` | 共修 | Practice | 共修 | 공수 |
| `more.title` | 共修 · 静心 | Practice · Stillness | 共修・静心 | 공수 · 정심 |
| `more.tab.collective` | 共修 | Practice | 共修 | 공수 |
| `more.tab.sit` | 静坐 | Sit | 静坐 | 정좌 |
| `more.tab.settings` | 设置 | Settings | 設定 | 설정 |
| `more.tab.map` | 地图 | Map | 地図 | 지도 |

## lantern

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `lantern.title` | 连灯 · 许愿 | Lantern · Wish | 灯明・願い | 연등 · 소원 |
| `lantern.sub` | 选一盏空灯，写下心愿，同殿可见。 | Pick a free lantern, leave a wish; others in this hall can see it. | 空いている灯明を選び、願いを書くと同じ堂内に表示されます。 | 빈 등을 골라 소원을 적으면 같은 전각에 보입니다. |
| `lantern.wish.ph` | 愿家人平安，岁岁无忧… | May my family be safe and free from worry… | 家族の平安と無事を願います… | 가족의 평안을 빕니다… |
| `lantern.add` | 挂上这盏灯 | Hang this lantern | この灯明を掛ける | 이 등을 걸기 |
| `lantern.note` | 心愿与法号会展示给同殿同修 | Your wish and dharma name are visible to others in this hall | 願いと法名は同じ堂内の参加者に表示されます | 소원과 법명은 같은 전각의 참여자에게 표시됩니다 |
| `lantern.color.jin` | 祈愿金 | Prayer Gold | 祈願金 | 기원금 |
| `lantern.color.zhu` | 平安朱 | Peace Red | 平安朱 | 평안주 |
| `lantern.color.qing` | 追思青 | Remembrance Teal | 追思青 | 추모청 |
| `lantern.color.bai` | 无言素 | Silent White | 無言白 | 무언백 |
| `lantern.lit` | 灯 | Lit | 灯 | 등 |
| `lantern.report` | 举报并隐藏这盏灯 | Report and hide this lantern | 通報してこの灯明を隠す | 신고하고 이 등을 숨기기 |
| `lantern.save` | 保存修改 | Save changes | 変更を保存 | 수정 저장 |
| `lantern.edit` | 编辑这盏灯 | Edit this lantern | この灯明を編集 | 이 등 수정 |
| `lantern.delete` | 删除这盏灯 | Delete this lantern | この灯明を削除 | 이 등 삭제 |
| `lantern.block` | 屏蔽该作者 | Block this author | この作者をブロック | 이 작성자 차단 |

## tile

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `tile.title` | 搬瓦 · 共修 | Carry Tiles Together | 瓦運び・共修 | 기와 나르기 · 공수 |
| `tile.sub` | 每搬一片瓦，都为这座佛堂添一分。 | Each tile adds to this hall. | 瓦を一枚運ぶたび、この堂が少しずつ整います。 | 기와 한 장마다 이 전각이 조금씩 완성됩니다. |
| `tile.add` | 搬一片瓦 | Carry one tile | 瓦を一枚運ぶ | 기와 한 장 나르기 |
| `tile.note` | 进度按殿累计，离线时不计数。 | Progress is per hall; offline actions are not counted. | 進捗は堂ごとに集計され、オフラインでは加算されません。 | 진행은 전각별로 집계되며 오프라인에서는 계산되지 않습니다. |

## incense

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `incense.title` | 上香 · 排队 | Incense · Queue | 焼香・順番待ち | 향 · 대기열 |
| `incense.sub` | 一炷香二十秒，依次上前，不争不抢。 | One incense lasts 20 seconds; wait your turn. | 一炷香は二十秒、順番に進みます。 | 향 한 대는 20초, 차례대로 올립니다. |
| `incense.empty` | 当前无人上香 | No one is offering incense | 現在、焼香している人はいません | 현재 향을 올리는 사람이 없습니다 |
| `incense.join` | 排队上香 | Join the queue | 順番待ちに並ぶ | 대기열 참여 |
| `incense.leave` | 离开队列 | Leave the queue | 順番待ちを離れる | 대기열 나가기 |
| `incense.note` | 队列按殿同步；切后台席位保留。 | Queue syncs per hall; your spot is kept in background. | 順番待ちは堂ごとに同期され、バックグラウンドでも順番は保持されます。 | 대기열은 전각별로 동기화되며 백그라운드에서도 자리가 유지됩니다. |
| `incense.current` | {name} 上香中 · 剩余 {sec}s | {name} is offering incense · {sec}s left | {name} が焼香中・残り {sec}秒 | {name} 향 올리는 중 · {sec}초 남음 |
| `incense.mineCurrent` | 轮到你上香了 · 剩余 {sec}s | It's your turn · {sec}s left | あなたの番です・残り {sec}秒 | 당신 차례입니다 · {sec}초 남음 |
| `incense.mineWait` | 你在第 {pos} 位 · 约 {sec}s | You are #{pos} · about {sec}s | {pos}番目・約 {sec}秒 | {pos}번째 · 약 {sec}초 |
| `incense.queueLen` | 队列中还有 {n} 人 | {n} waiting | 待ち {n}人 | 대기 {n}명 |
| `incense.none` | 队列空闲 | Queue is free | 順番待ちはありません | 대기열 없음 |

## sit

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `sit.title` | 静坐 · 计时 | Sitting · Timer | 静坐・タイマー | 정좌 · 타이머 |
| `sit.sub` | 选一个时长，到点轻音一次；记录只存本机。 | Choose a duration; a soft chime sounds at the end. Records stay on this device. | 時間を選ぶと終了時に一度だけ柔らかい音が鳴ります。記録は端末内のみです。 | 시간을 고르면 종료 시 부드러운 소리가 한 번 울립니다. 기록은 기기에만 저장됩니다. |
| `sit.ready` | 准备开始 | Ready | 準備完了 | 준비 완료 |
| `sit.start` | 开始静坐 | Begin sitting | 静坐を始める | 정좌 시작 |
| `sit.stop` | 结束 | End | 終了 | 종료 |
| `sit.today` | 今日 {count} 次 · 累计 {min} 分钟 | Today {count} · Total {min} min | 今日 {count}回・累計 {min}分 | 오늘 {count}회 · 누적 {min}분 |
| `sit.note` | 切后台继续计时，基于时间戳校正；静音时只轻提示。 | Keeps counting in background via timestamps; if muted, only a quiet hint. | バックグラウンドでも時刻補正で継続します。ミュート時は通知のみです。 | 백그라운드에서도 시간 보정으로 계속됩니다. 음소거 시에는 알림만 표시됩니다. |
| `sit.minutes` | {n} 分钟 | {n} min | {n}分 | {n}분 |
| `sit.running` | 静坐中… | Sitting… | 静坐中… | 정좌 중… |
| `sit.chip` | 静坐 {time} | Sit {time} | 静坐 {time} | 정좌 {time} |
| `sit.done` | 到点了 · 一炷心香 | Time is up · a quiet chime | 時間です・心の一炷香 | 시간입니다 · 마음의 향 한 대 |
| `sit.started` | 静坐 {n} 分钟开始 | Sitting for {n} min | {n}分の静坐を開始 | {n}분 정좌 시작 |
| `sit.saved` | 已记录 {n} 分钟 | Recorded {n} min | {n}分を記録しました | {n}분 기록됨 |
| `sit.tooShort` | 不足一分钟，未记录 | Less than a minute, not recorded | 1分未満のため記録しません | 1분 미만이라 기록하지 않습니다 |

## set

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `set.title` | 设置 | Settings | 設定 | 설정 |
| `set.audio` | 四轨音效 · 默认静音 | Four sound tracks · muted by default | 四つの音・初期はミュート | 네 가지 소리 · 기본 음소거 |
| `set.rain` | 雨声 | Rain | 雨 | 빗소리 |
| `set.wind` | 风声 | Wind | 風 | 바람 |
| `set.bird` | 鸟鸣 | Birds | 鳥 | 새소리 |
| `set.chantMix` | 诵经 | Chant | 読経 | 염불 |
| `set.reduce` | 减弱动效 | Reduce motion | 動きを減らす | 동작 줄이기 |
| `set.share` | 分享房间 | Share room | 部屋を共有 | 방 공유 |
| `set.guide` | 重看引导 | Replay guide | ガイドを見る | 가이드 다시 보기 |
| `set.note` | 音效与偏好仅存本机；分享链接只含房间号。 | Audio and preferences stay on this device; the share link only contains the room ID. | 音と設定は端末内のみ。共有リンクには部屋番号だけが含まれます。 | 소리와 설정은 기기에만 저장되며 공유 링크에는 방 번호만 포함됩니다. |
| `set.season` | 季节氛围 | Season | 季節の雰囲気 | 계절 분위기 |

## guide

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `guide.aria` | 新手引导 | Getting started | はじめのガイド | 시작 가이드 |
| `guide.step1.title` | 走进山寺 | Enter the temple | 山寺へ | 산사로 들어가기 |
| `guide.step1.desc` | 点地面或用左下摇杆走动；拖动屏幕环顾，双指缩放。 | Tap the ground or use the joystick; drag to look around, pinch to zoom. | 地面をタップするか左下のスティックで移動。ドラッグで見回し、ピンチで拡大。 | 땅을 누르거나 왼쪽 아래 조이스틱으로 이동하세요. 드래그로 둘러보고 두 손가락으로 확대하세요. |
| `guide.step2.title` | 做一次仪式 | Do one ritual | 一度、儀式を | 한 번 의식을 |
| `guide.step2.desc` | 敲木鱼、拨念珠、上香，或点蒲团静坐。动作会同步给同殿同修。 | Strike the woodfish, turn beads, offer incense, or sit on a cushion. Actions sync to others in this hall. | 木魚・数珠・焼香、または座布団で静坐。動作は同じ堂内に同期されます。 | 목탁·염주·향을 하거나 방석에 앉아 정좌하세요. 동작은 같은 전각에 동기화됩니다. |
| `guide.step3.title` | 与人共处 | Be together | 共に過ごす | 함께하기 |
| `guide.step3.desc` | 点同修合掌致意，长按送祝福；在「共修」里连灯、搬瓦、排队上香。 | Tap someone to bow, long-press to bless; open Practice to light lanterns, carry tiles, or queue for incense. | 合掌はタップ、祝福は長押し。「共修」で灯明・瓦・焼香の順番待ちができます。 | 합장은 탭, 축복은 길게 누르기. 공수에서 연등·기와·향 대기열을 이용하세요. |
| `guide.skip` | 跳过 | Skip | スキップ | 건너뛰기 |
| `guide.next` | 下一步 | Next | 次へ | 다음 |
| `guide.done` | 开始 | Start | はじめる | 시작 |

## share

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `share.roomText` | 来「禅意佛堂」同殿静修 · 房间 {room} | Join me in the Zen Hall · Room {room} | 「禅意佛堂」の同じ堂で静坐しませんか · 部屋 {room} | 선의 불당 같은 전각에서 함께 정좌해요 · 방 {room} |

## map

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `map.title` | 寺内地图 | Temple map | 寺内マップ | 사찰 지도 |
| `map.sub` | 点一个地点前往；切换场景会保留其他同修。 | Choose a place; other visitors stay where they are. | 場所を選んで移動。他の参加者はそのままです。 | 장소를 골라 이동하세요. 다른 참여자는 그대로 있습니다. |
| `map.hall.sub` | 礼佛 · 木鱼 · 念珠 | Bow · woodfish · beads | 礼拝・木魚・数珠 | 예불 · 목탁 · 염주 |
| `map.zen.sub` | 抄经 · 品茗 | Sutra · tea | 写経・お茶 | 사경 · 차 |
| `map.court.sub` | 花树 · 池塘 | Blossoms · pond | 花木・池 | 꽃나무 · 연못 |
| `map.out.sub` | 远眺 · 听风 | View · wind | 遠望・風 | 전망 · 바람 |
| `map.poi.sub` | 场景内地点 | Places in scene | 場内の場所 | 장면 내 장소 |
| `map.poi.zen` | 经案 | Sutra desk | 経台 | 경대 |
| `map.poi.tree` | 花树 | Blossom tree | 花木 | 꽃나무 |
| `map.poi.pond` | 池塘 | Pond | 池 | 연못 |
| `map.poi.vista` | 观景台 | Viewpoint | 展望台 | 전망대 |
| `map.note` | 地图只在本机切换视角，不改变他人位置。 | The map only moves your view; others are unchanged. | マップは自分の視点だけを移動します。 | 지도는 내 시점만 이동하며 다른 사람은 그대로입니다. |
| `map.pagoda.sub` | 绕塔 · 撞钟 | Circle · bell | 塔巡り・鐘 | 탑돌이 · 종 |

## tea

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `tea.title` | 奉茶 · 同修 | Offer Tea | お茶を差し上げる | 차 올리기 |
| `tea.sub` | 满 25 拜可奉一杯茶给身边的同修；一杯心意，不留文字。 | Every 25 bows earns a cup of tea to offer a nearby visitor; no words are kept. | 25拝ごとに一杯のお茶を近くの人に差し上げられます。言葉は残りません。 | 25배마다 가까운 사람에게 차 한 잔을 올릴 수 있습니다. 글은 남지 않습니다. |
| `tea.give` | 奉茶给最近同修 | Offer tea to nearest | 一番近い人にお茶 | 가장 가까운 사람에게 차 |
| `tea.note` | 仅传递一杯茶与轻提示，不产生聊天记录。 | Only a cup and a soft chime; no chat is recorded. | お茶と軽い通知だけ。会話は残りません。 | 차와 가벼운 알림만 있으며 대화는 기록되지 않습니다. |
| `tea.status` | 可奉 {n} 杯 · 累计 {total} 拜 | {n} cup(s) ready · {total} bows | {n}杯分・累計 {total}拝 | {n}잔 가능 · 누적 {total}배 |
| `tea.need` | 再拜 {n} 拜可奉茶 · 累计 {total} 拜 | {n} more bows for tea · {total} total | あと {n}拝でお茶 · 累計 {total}拝 | {n}배 더 하면 차 · 누적 {total}배 |
| `tea.brew` | 沏一杯茶 | Brew a cup | お茶を淹れる | 차 우리기 |
| `tea.sip` | 饮一口 | Sip | 一口飲む | 한 모금 |
| `tea.discard` | 丢弃 | Discard | 捨てる | 버리기 |
| `tea.brewing` | 沏茶中 · {sec}s | Brewing · {sec}s | お茶を淹れています・{sec}秒 | 차 우리는 중 · {sec}초 |
| `tea.holding` | 手中有一杯茶 | Holding a cup | 手に一杯のお茶 | 손에 차 한 잔 |
| `tea.holdingFrom` | {name} 奉的茶 | Tea from {name} | {name} さんのお茶 | {name}님이 올린 차 |
| `tea.brewed` | 茶已沏好 · 可奉可饮 | Tea is ready | お茶が入りました | 차가 준비되었습니다 |
| `tea.brewingStart` | 开始沏茶 | Brewing started | お茶を淹れ始めました | 차 우리기 시작 |
| `tea.sipN` | 第 {n} 口 · 回甘入心 | Sip {n} · a gentle sweetness | {n}口目・甘みが広がる | {n}모금 · 은은한 단맛 |
| `tea.finished` | 茶已饮尽 · 放下空杯 | Cup finished | 飲み干しました | 차를 다 마셨습니다 |
| `tea.discarded` | 已放下茶杯 | Cup set down | カップを置きました | 찻잔을 내려놓았습니다 |
| `tea.busy` | 手中已有茶，先饮完或丢弃 | You already hold a cup | すでに一杯あります | 이미 차를 들고 있습니다 |
| `tea.needHold` | 先沏一杯茶 | Brew a cup first | まずお茶を淹れてください | 먼저 차를 우리세요 |

## season

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `season.spring` | 春樱 | Spring | 春桜 | 봄벚꽃 |
| `season.autumn` | 秋枫 | Autumn | 秋楓 | 가을단풍 |
| `season.note` | 切换只改变本机场景色调与落叶，不影响他人。 | Changes only your scene colors and leaves; others are unaffected. | 自分の場景の色と落葉だけが変わります。 | 내 장면의 색과 낙엽만 바뀌며 다른 사람은 그대로입니다. |

## legal

| key | zh | en | ja | ko |
|---|---|---|---|---|
| `legal.footer` | 非宗教平台 · 静心体验 | Non-religious · A quiet experience | 非宗教プラットフォーム・静心体験 | 비종교 플랫폼 · 명상 체험 |
| `legal.open` | 隐私与条款 | Privacy & Terms | プライバシーと規約 | 개인정보 및 약관 |
| `legal.title` | 隐私与条款 | Privacy & Terms | プライバシーと規約 | 개인정보 및 약관 |
| `legal.privacy.title` | 隐私政策 | Privacy Policy | プライバシーポリシー | 개인정보 처리방침 |
| `legal.privacy.body` | 我们不需要账号，仅使用本地生成的匿名会话 ID 与匿名聚合指标；不采集精确定位、通讯录、相册；静坐时长与次数只存本机，不上报。 | No account is required. We use only a locally generated anonymous session ID and aggregated metrics; no precise location, contacts, or photos; sitting time and counts stay on your device. | アカウントは不要です。端末で生成した匿名セッション ID と匿名集計指標のみを使用し、正確な位置情報・連絡先・写真は取得しません。静坐の時間と回数は端末内のみに保存されます。 | 계정이 필요 없습니다. 기기에서 생성한 익명 세션 ID와 익명 집계 지표만 사용하며, 정확한 위치·연락처·사진은 수집하지 않습니다. 정좌 시간과 횟수는 기기에만 저장됩니다. |
| `legal.terms.title` | 用户协议 | Terms of Use | 利用規約 | 이용 약관 |
| `legal.terms.body` | 请安静共处：不发布违法、侮辱、广告或他人隐私；心愿与记录对同殿可见；可举报或屏蔽；违规内容会被隐藏。 | Please coexist quietly: no illegal, insulting, advertising, or private content; wishes and records are visible to the same hall; you can report or block; violating content will be hidden. | 静かに共に過ごしてください。違法・侮辱・広告・他人のプライバシーを投稿しないでください。願いと記録は同じ堂内に表示され、通報・ブロックできます。違反内容は非表示になります。 | 조용히 함께해 주세요. 불법·모욕·광고·타인 사생활을 게시하지 마세요. 소원과 기록은 같은 전각에 보이며, 신고·차단할 수 있습니다. 위반 내용은 숨겨집니다. |
| `legal.religion.title` | 非宗教声明 | Non-religious Statement | 非宗教声明 | 비종교 선언 |
| `legal.religion.body` | 本产品是非宗教的静心体验，不传教、不办法事、不募捐、不提供宗教商品或付费仪式，也不提供捐赠、支付或功德簿入口。 | This is a non-religious quiet experience. We do not proselytize, hold rituals, raise funds, sell religious goods or paid ceremonies, or offer donations, payments, or merit ledgers. | 本製品は非宗教の静心体験です。布教・法要・募金・宗教商品の販売・有料儀式は行わず、寄付・決済・功徳帳も提供しません。 | 이 제품은 비종교적 명상 체험입니다. 포교·법회·모금·종교 상품 판매·유료 의식을 하지 않으며, 기부·결제·공덕 장부도 제공하지 않습니다. |
| `legal.data.title` | 你的数据 | Your Data | あなたのデータ | 내 데이터 |
| `legal.data.body` | 本地偏好、静坐记录、连灯/瓦片作者身份保存在浏览器；清除本地数据会删除这些偏好，服务器上已公开的心愿可能仍保留。 | Local preferences, sitting records, and lantern/tile authorship stay in your browser. Clearing local data removes these preferences; wishes already published on the server may remain. | ローカル設定・静坐記録・灯明/瓦の作者情報はブラウザに保存されます。ローカルデータを消去するとこれらは削除されますが、サーバーに公開済みの願いは残る場合があります。 | 로컬 설정, 정좌 기록, 연등/기와 작성자 정보는 브라우저에 저장됩니다. 로컬 데이터를 지우면 이 설정은 삭제되지만 서버에 공개된 소원은 남을 수 있습니다. |
| `legal.resetId` | 重置匿名 ID | Reset anonymous ID | 匿名 ID をリセット | 익명 ID 재설정 |
| `legal.clearLocal` | 清除本地数据 | Clear local data | ローカルデータを消去 | 로컬 데이터 삭제 |
| `legal.note` | 合规口径：匿名 · 最小必要 · 聚合优先 · 字段封闭 · 用户可重置。 | Compliance: anonymous · minimal · aggregated · closed fields · resettable. | コンプライアンス：匿名・最小限・集計優先・項目限定・リセット可能。 | 컴플라이언스: 익명 · 최소 수집 · 집계 우선 · 필드 제한 · 재설정 가능. |
| `legal.confirmClear` | 确定清除本机偏好与记录？服务器上已公开的心愿不会删除。 | Clear local preferences and records? Published wishes on the server will remain. | 端末の設定と記録を消去しますか？サーバーに公開済みの願いは残ります。 | 기기 설정과 기록을 지울까요? 서버에 공개된 소원은 남습니다. |
| `legal.resetOk` | 匿名 ID 已重置 | Anonymous ID reset | 匿名 ID をリセットしました | 익명 ID가 재설정되었습니다 |
| `legal.clearOk` | 本地数据已清除 | Local data cleared | ローカルデータを消去しました | 로컬 데이터가 삭제되었습니다 |
| `legal.assets.title` | 素材与许可 | Assets & Licenses | 素材とライセンス | 소재 및 라이선스 |
| `legal.assets.body` | 程序化几何、贴图与合成音效为本项目原创；Three.js / Colyseus / Socket.io 按 MIT 许可使用；未使用影视、游戏、博物馆扫描或未授权字体/音乐。 | Procedural geometry, textures and synthesized audio are original to this project; Three.js / Colyseus / Socket.io are used under MIT; no film, game, museum scan, or unauthorized font/music assets are used. | プロシージャル形状・テクスチャ・合成音は本プロジェクトのオリジナルです。Three.js / Colyseus / Socket.io は MIT ライセンスで使用しています。映画・ゲーム・博物館スキャン・未許諾のフォント/音楽は使用していません。 | 절차적 지오메트리, 텍스처, 합성 음향은 본 프로젝트의 창작물입니다. Three.js / Colyseus / Socket.io는 MIT 라이선스로 사용합니다. 영화·게임·박물관 스캔·미허가 폰트/음악은 사용하지 않았습니다. |
| `legal.meta` | 版本 v1.0 · 生效日期 2026-12-20 | Version 1.0 · Effective 2026-12-20 | 版 v1.0・発効日 2026-12-20 | 버전 v1.0 · 시행일 2026-12-20 |

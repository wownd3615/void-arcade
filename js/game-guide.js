// ═══════════════════════════════════════════════════════════════
// VOID ARCADE - Game Guide Overlay (KO / EN / JA)
// Shows controls & rules before each game starts
// ═══════════════════════════════════════════════════════════════

const GameGuide = (() => {

    // Guide data per game
    const GUIDES = {
        'void-breaker': {
            icon: '🚀',
            color: '#00e5ff',
            controls: {
                ko: ['이동: WASD / 방향키 / 터치', '사격: 자동 발사', '레벨업: 카드 터치 또는 1/2/3'],
                en: ['Move: WASD / Arrows / Touch', 'Fire: Auto-shoot', 'Level Up: Tap card or 1/2/3'],
                ja: ['移動: WASD / 矢印 / タッチ', '射撃: 自動発射', 'レベルアップ: カードタップ or 1/2/3'],
            },
            tips: {
                ko: ['적을 처치하면 XP → 레벨업!', '레벨업마다 3개 중 1개 능력 선택', 'LUCK↑ = 아이템 드랍률↑'],
                en: ['Kill enemies for XP → Level Up!', 'Choose 1 of 3 upgrades each level', 'LUCK↑ = more item drops'],
                ja: ['敵を倒してXP → レベルアップ！', '毎レベル3つから1つ選択', 'LUCK↑ = アイテムドロップ率↑'],
            },
        },
        'neon-rhythm': {
            icon: '🎵',
            color: '#ff1744',
            controls: {
                ko: ['키보드: D F J K', '모바일: 4레인 터치', 'PERFECT > GREAT > GOOD > MISS'],
                en: ['Keyboard: D F J K', 'Mobile: Touch 4 lanes', 'PERFECT > GREAT > GOOD > MISS'],
                ja: ['キーボード: D F J K', 'モバイル: 4レーンタッチ', 'PERFECT > GREAT > GOOD > MISS'],
            },
            tips: {
                ko: ['콤보 10마다 배율 +0.5!', '골든 노트 = 3배 점수', 'MISS하면 HP 감소'],
                en: ['Combo x0.5 bonus every 10!', 'Golden notes = 3x score', 'MISS decreases HP'],
                ja: ['10コンボ毎に倍率+0.5！', 'ゴールドノート = 3倍', 'MISS でHP減少'],
            },
        },
        'dodge-master': {
            icon: '💀',
            color: '#d500f9',
            controls: {
                ko: ['이동: WASD / 방향키 / 터치', '대시: Shift / 2손가락 터치', '장애물을 아슬아슬하게 피하면 보너스!'],
                en: ['Move: WASD / Arrows / Touch', 'Dash: Shift / Two-finger tap', 'Near-miss grazing = bonus points!'],
                ja: ['移動: WASD / 矢印 / タッチ', 'ダッシュ: Shift / 2本指タップ', 'ギリギリ回避 = ボーナス！'],
            },
            tips: {
                ko: ['생존 시간 = 점수', '니어미스 연속 → 배율 최대 x5', '아이템으로 히트박스 축소 가능'],
                en: ['Survival time = score', 'Near-miss streak → max x5 mult', 'Items can shrink your hitbox'],
                ja: ['生存時間 = スコア', 'ニアミス連続 → 最大x5倍', 'アイテムで当たり判定縮小'],
            },
        },
        'pixel-breaker': {
            icon: '🧱',
            color: '#ff9100',
            controls: {
                ko: ['패들: ←→ / A,D / 터치 드래그', '발사: Space / 터치', '벽돌을 전부 깨면 다음 스테이지!'],
                en: ['Paddle: ←→ / A,D / Touch drag', 'Launch: Space / Tap', 'Break all bricks → next stage!'],
                ja: ['パドル: ←→ / A,D / ドラッグ', '発射: Space / タップ', '全ブロック破壊 → 次ステージ！'],
            },
            tips: {
                ko: ['연속 파괴 = 콤보 배율↑', '빨간 벽돌 = 폭발 (주변 파괴)', '금색 벽돌 = 반드시 아이템 드랍'],
                en: ['Consecutive = combo mult↑', 'Red bricks = explosion', 'Gold bricks = guaranteed item'],
                ja: ['連続破壊 = コンボ倍率↑', '赤ブロック = 爆発', '金ブロック = 確定アイテム'],
            },
        },
        'snake-neon': {
            icon: '🐍',
            color: '#76ff03',
            controls: {
                ko: ['방향: WASD / 방향키 / 스와이프', '벽은 통과 가능! (반대편 출현)', '자기 몸에 부딪히면 게임오버'],
                en: ['Direction: WASD / Arrows / Swipe', 'Walls wrap around!', 'Hit yourself = game over'],
                ja: ['方向: WASD / 矢印 / スワイプ', '壁は通過可能！(反対側に出現)', '自分にぶつかるとゲームオーバー'],
            },
            tips: {
                ko: ['길어질수록 속도↑', '보라 먹이 = 길이 줄어듦 (좋은거!)', '빨간 폭탄은 피해!'],
                en: ['Longer = faster', 'Purple food = shrink (good!)', 'Avoid red bombs!'],
                ja: ['長くなるほど速く', '紫エサ = 縮小 (良い！)', '赤い爆弾は避けて！'],
            },
        },
        'stack-tower': {
            icon: '🏗️',
            color: '#ffea00',
            controls: {
                ko: ['쌓기: Space / 터치', '블록이 좌우로 움직일 때 타이밍 맞춰!', '어긋난 만큼 다음 블록이 줄어듦'],
                en: ['Place: Space / Tap', 'Time it as block moves left-right!', 'Overhang gets trimmed'],
                ja: ['配置: Space / タップ', 'ブロックが左右に動く時タイミング！', 'ずれた分だけ次が小さく'],
            },
            tips: {
                ko: ['PERFECT 연속 3회 → 블록 크기 복구!', 'PERFECT 10연속 → 최대 크기 복구', '높이↑ = 블록 속도↑'],
                en: ['3 PERFECTs → block size restore!', '10 PERFECTs → full restore', 'Higher = faster blocks'],
                ja: ['PERFECT 3連 → サイズ復元！', 'PERFECT 10連 → 最大復元', '高さ↑ = ブロック速度↑'],
            },
        },
        'math-blitz': {
            icon: '🔢',
            color: '#00e5ff',
            controls: {
                ko: ['정답 선택: 1/2/3/4 키 / 터치', '빠를수록 높은 점수!', '오답이나 시간초과 → HP 감소'],
                en: ['Select: 1/2/3/4 keys / Touch', 'Faster = more points!', 'Wrong or timeout → HP loss'],
                ja: ['選択: 1/2/3/4 キー / タッチ', '速いほど高得点！', '不正解・時間切れ → HP減少'],
            },
            tips: {
                ko: ['5문제마다 난이도 상승', '연속 정답 = 콤보 배율↑', '덧셈 → 뺄셈 → 곱셈 → 나눗셈 → 복합'],
                en: ['Difficulty up every 5 Qs', 'Streak = combo multiplier↑', '+→-→×→÷→mixed operations'],
                ja: ['5問毎に難易度上昇', '連続正解 = コンボ倍率↑', '足算→引算→掛算→割算→複合'],
            },
        },
        'color-clash': {
            icon: '🎨',
            color: '#e040fb',
            controls: {
                ko: ['색상 선택: 1~6 키 / 터치', '"글자색은?" → 글자가 칠해진 색 선택', '"내용은?" → 글자가 말하는 색 선택'],
                en: ['Select: 1-6 keys / Touch', '"TEXT COLOR?" → pick paint color', '"WORD MEANING?" → pick word'],
                ja: ['選択: 1-6 キー / タッチ', '"文字の色は？" → 塗られた色を選択', '"書かれた色は？" → 文字の意味を選択'],
            },
            tips: {
                ko: ['글자색과 내용이 다를 수 있음! (착각 주의)', '시간이 지나면 모드가 섞여 나옴', '콤보 배율 최대 x3.0'],
                en: ['Color and word may differ! (Stroop effect)', 'Modes mix as time passes', 'Combo up to x3.0'],
                ja: ['色と文字が違うことも！(ストループ効果)', '時間経過でモード混合', 'コンボ最大x3.0'],
            },
        },
        'memory-grid': {
            icon: '🧠',
            color: '#d500f9',
            controls: {
                ko: ['타일 선택: 터치 / 클릭', '패턴을 기억한 후 같은 타일을 터치!', '순서는 상관없음'],
                en: ['Select: Touch / Click tiles', 'Remember the pattern, tap same tiles!', 'Order doesn\'t matter'],
                ja: ['選択: タッチ / クリック', 'パターンを覚えて同じタイルをタップ！', '順番は関係なし'],
            },
            tips: {
                ko: ['3×3에서 시작 → 5×5까지 확장', '틀릴 수 있는 횟수: 3번', '빨리 맞출수록 속도 보너스'],
                en: ['Starts 3×3 → grows to 5×5', 'Only 3 mistakes allowed', 'Speed bonus for fast recall'],
                ja: ['3×3開始 → 5×5まで拡大', 'ミスは3回まで', '速く正解で速度ボーナス'],
            },
        },
        'asteroid-miner': {
            icon: '⛏️',
            color: '#ff9100',
            controls: {
                ko: ['채굴: 소행성 터치/클릭 (연타!)', '90초 안에 최대한 많이 파괴!', '업그레이드 아이템 자동 수집'],
                en: ['Mine: Tap/Click asteroids (mash!)', 'Destroy as many in 90 seconds!', 'Upgrades auto-collect'],
                ja: ['採掘: 小惑星タップ/クリック (連打!)', '90秒で最大限破壊！', 'アップグレード自動収集'],
            },
            tips: {
                ko: ['다이아몬드 소행성 = 300점!', '크리티컬 = 3배 데미지', '2초 내 연속 파괴 = x1.5 배율'],
                en: ['Diamond asteroid = 300pts!', 'Critical = 3x damage', 'Chain within 2s = x1.5 mult'],
                ja: ['ダイヤモンド = 300点！', 'クリティカル = 3倍', '2秒内連続破壊 = x1.5倍'],
            },
        },
        'infinite-stairs': {
            icon: '🪜',
            color: '#76ff03',
            controls: {
                ko: ['왼쪽: 화면 왼쪽 터치 / ← / A', '오른쪽: 화면 오른쪽 터치 / → / D', '다음 계단 방향을 빠르게 판단!'],
                en: ['Left: Tap left side / ← / A', 'Right: Tap right side / → / D', 'Quickly judge next stair direction!'],
                ja: ['左: 画面左タップ / ← / A', '右: 画面右タップ / → / D', '次の階段の方向を素早く判断！'],
            },
            tips: {
                ko: ['방향 틀리면 추락!', '아래서 위험 라인이 올라옴 → 빨리 올라가야 함', '보너스 계단(★) = +5점'],
                en: ['Wrong direction = fall!', 'Danger line rises from below → climb fast!', 'Bonus stairs(★) = +5pts'],
                ja: ['方向を間違えると落下！', '下からデンジャーラインが上昇 → 速く登れ！', 'ボーナス階段(★) = +5点'],
            },
        },
        'neon-tetris': { icon:'🟦', color:'#00e5ff',
            controls:{ ko:['←→ = 이동, ↑ = 회전, ↓ = 소프트드롭','Space = 하드드롭','블록을 쌓아 줄을 완성!'], en:['←→ = Move, ↑ = Rotate, ↓ = Soft drop','Space = Hard drop','Complete lines to clear!'], ja:['←→ = 移動, ↑ = 回転, ↓ = ソフトドロップ','Space = ハードドロップ','ラインを揃えて消そう！'] },
            tips:{ ko:['4줄 동시 = 테트리스! 고득점','속도가 점점 빨라짐','T-spin, 콤보로 배율 UP'], en:['4 lines = Tetris! Big score','Speed increases over time','Combos multiply score'], ja:['4ライン = テトリス！高得点','速度が徐々に上昇','コンボで倍率UP'] } },
        'galaga-neon': { icon:'👾', color:'#76ff03',
            controls:{ ko:['←→ = 이동, Space = 사격','적 편대를 격추하라!','보스는 패턴을 외워서 피해!'], en:['←→ = Move, Space = Shoot','Destroy enemy formations!','Learn boss patterns to dodge!'], ja:['←→ = 移動, Space = 射撃','敵編隊を撃墜せよ！','ボスパターンを覚えて回避！'] },
            tips:{ ko:['웨이브마다 새 편대 패턴','보너스 스테이지 = 고득점','연속 격추 = 콤보 보너스'], en:['New formations each wave','Bonus stages = big points','Kill streaks = combo bonus'], ja:['ウェーブ毎に新編隊','ボーナスステージ = 高得点','連続撃破 = コンボ'] } },
        'metal-rush': { icon:'🔫', color:'#ff9100',
            controls:{ ko:['←→ = 이동, ↑ = 점프, Space = 사격','적과 장애물을 뚫고 전진!','무기 아이템으로 화력 UP'], en:['←→ = Move, ↑ = Jump, Space = Shoot','Push through enemies!','Weapon pickups = power UP'], ja:['←→ = 移動, ↑ = ジャンプ, Space = 射撃','敵を突破して前進！','武器アイテムで火力UP'] },
            tips:{ ko:['그레네이드(G)는 범위 공격','보스는 약점 부위를 공략','점프 중 사격 가능'], en:['Grenades = area damage','Target boss weak points','Can shoot while jumping'], ja:['グレネード = 範囲攻撃','ボスの弱点を狙え','ジャンプ中に射撃可能'] } },
        'dino-dash': { icon:'🦖', color:'#76ff03',
            controls:{ ko:['터치/Space = 점프, ↓ = 숙이기','장애물을 피해 달려라!','선인장과 새를 조심!'], en:['Tap/Space = Jump, ↓ = Duck','Dodge obstacles!','Watch for cacti and birds!'], ja:['タップ/Space = ジャンプ, ↓ = しゃがみ','障害物を避けて走れ！','サボテンと鳥に注意！'] },
            tips:{ ko:['속도가 점점 빨라짐','높은 점프 = 길게 누르기','숙이기로 날아오는 적 회피'], en:['Speed increases over time','Hold for high jump','Duck under flying enemies'], ja:['速度が徐々に上昇','長押しで高ジャンプ','しゃがみで飛行敵回避'] } },
        'flap-neon': { icon:'🐦', color:'#ffea00',
            controls:{ ko:['터치/Space = 날갯짓(상승)','파이프 사이를 통과하라!','타이밍이 전부!'], en:['Tap/Space = Flap (rise)','Fly through pipes!','Timing is everything!'], ja:['タップ/Space = 羽ばたき','パイプの間を通過！','タイミングが全て！'] },
            tips:{ ko:['파이프 간격이 점점 좁아짐','연속 통과 = 콤보 점수','골든 파이프 = 보너스'], en:['Pipe gaps get narrower','Consecutive = combo score','Golden pipes = bonus'], ja:['パイプ間隔が徐々に狭く','連続通過 = コンボ','金パイプ = ボーナス'] } },
        'space-pong': { icon:'🏓', color:'#00e5ff',
            controls:{ ko:['↑↓ = 패들 이동 / 터치 드래그','AI를 이겨라!','볼 속도가 점점 증가'], en:['↑↓ = Move paddle / Touch drag','Beat the AI!','Ball speeds up over time'], ja:['↑↓ = パドル移動 / ドラッグ','AIに勝て！','ボール速度が上昇'] },
            tips:{ ko:['패들 끝에 맞으면 각도 커짐','10점마다 AI가 강해짐','놓치면 상대 득점'], en:['Edge hits = sharper angle','AI gets harder every 10pts','Miss = opponent scores'], ja:['端ヒット = 鋭い角度','10点毎にAI強化','ミス = 相手得点'] } },
        'fruit-slash': { icon:'🍉', color:'#ff1744',
            controls:{ ko:['스와이프/드래그 = 과일 자르기','폭탄은 피해!','연속 자르기 = 콤보'], en:['Swipe/Drag = Slash fruit','Avoid bombs!','Chain slashes = combo'], ja:['スワイプ/ドラッグ = フルーツ斬り','爆弾は避けて！','連続斬り = コンボ'] },
            tips:{ ko:['과일을 놓치면 HP 감소','폭탄 자르면 즉시 게임오버','특수 과일 = 3배 점수'], en:['Missing fruit = HP loss','Bomb slash = game over','Special fruit = 3x score'], ja:['フルーツ落下 = HP減少','爆弾斬り = ゲームオーバー','特殊フルーツ = 3倍'] } },
        'bubble-pop': { icon:'🫧', color:'#00e5ff',
            controls:{ ko:['←→ = 조준, Space/터치 = 발사','같은 색 3개 이상 연결!','천장 도달 전에 클리어!'], en:['←→ = Aim, Space/Tap = Shoot','Match 3+ same color!','Clear before ceiling!'], ja:['←→ = 狙い, Space/タップ = 発射','同色3個以上を繋げ！','天井到達前にクリア！'] },
            tips:{ ko:['벽 반사 활용하기','연쇄 제거 = 대량 보너스','색깔이 점점 많아짐'], en:['Use wall bounces','Chain pops = big bonus','More colors over time'], ja:['壁反射を活用','連鎖 = 大量ボーナス','色が徐々に増加'] } },
        'reaction-test': { icon:'⚡', color:'#ffea00',
            controls:{ ko:['화면이 변하면 즉시 터치!','빨리 반응할수록 고득점','가짜 신호에 속지 마!'], en:['Tap when screen changes!','Faster = more points','Don\'t fall for fakes!'], ja:['画面が変わったらタップ！','速いほど高得点','フェイクに騙されるな！'] },
            tips:{ ko:['평균 반응속도 표시','연속 성공 = 콤보 보너스','일찍 누르면 페널티'], en:['Shows avg reaction time','Streak = combo bonus','Early tap = penalty'], ja:['平均反応速度を表示','連続成功 = コンボ','早すぎるとペナルティ'] } },
        'simon-says': { icon:'🔴', color:'#76ff03',
            controls:{ ko:['패턴을 기억하고 따라하기!','색깔 버튼을 순서대로 터치','라운드마다 패턴 +1'], en:['Remember and repeat!','Tap colors in order','Pattern grows each round'], ja:['パターンを覚えて再現！','色ボタンを順番にタップ','ラウンド毎にパターン+1'] },
            tips:{ ko:['소리도 함께 기억하면 쉬움','연속 클리어 = 속도 보너스','실수하면 게임오버'], en:['Sound helps memorize','Streak = speed bonus','Mistake = game over'], ja:['音も一緒に覚えると楽','連続クリア = ボーナス','ミス = ゲームオーバー'] } },
        'maze-runner': { icon:'🏃', color:'#d500f9',
            controls:{ ko:['WASD/방향키/스와이프 = 이동','출구를 찾아 탈출!','시간 내에 클리어하면 보너스'], en:['WASD/Arrows/Swipe = Move','Find the exit!','Clear in time = bonus'], ja:['WASD/矢印/スワイプ = 移動','出口を見つけて脱出！','時間内クリア = ボーナス'] },
            tips:{ ko:['미로가 점점 커짐','벽을 따라가는 전략','열쇠 아이템으로 지름길'], en:['Mazes get larger','Follow-the-wall strategy','Keys unlock shortcuts'], ja:['迷路が徐々に大きく','壁伝い戦略','鍵でショートカット'] } },
        'whack-a-mole': { icon:'🔨', color:'#ff9100',
            controls:{ ko:['두더지를 터치/클릭!','빨리 잡을수록 고득점','폭탄 두더지는 피해!'], en:['Tap/Click the moles!','Faster = more points','Avoid bomb moles!'], ja:['モグラをタップ/クリック！','速いほど高得点','爆弾モグラは避けて！'] },
            tips:{ ko:['골든 두더지 = 3배 점수','라운드마다 속도 증가','놓치면 HP 감소'], en:['Golden mole = 3x score','Speed increases each round','Miss = HP loss'], ja:['金モグラ = 3倍','ラウンド毎に速度増加','見逃し = HP減少'] } },
        'coin-catcher': { icon:'🪙', color:'#ffea00',
            controls:{ ko:['←→/터치 = 바구니 이동','코인을 받아라!','폭탄과 독은 피해!'], en:['←→/Touch = Move basket','Catch coins!','Avoid bombs and poison!'], ja:['←→/タッチ = バスケット移動','コインをキャッチ！','爆弾と毒は避けて！'] },
            tips:{ ko:['금코인 = 5배 점수','콤보로 배율 증가','속도가 점점 빨라짐'], en:['Gold coin = 5x score','Combo multiplier','Speed increases'], ja:['金コイン = 5倍','コンボで倍率UP','速度が上昇'] } },
        'pipe-connect': { icon:'🔧', color:'#00e5ff',
            controls:{ ko:['타일 터치 = 파이프 회전','시작→끝 연결하면 클리어!','제한시간 내에 완성'], en:['Tap tile = Rotate pipe','Connect start to end!','Complete within time'], ja:['タイルタップ = パイプ回転','始点→終点を繋げ！','制限時間内に完成'] },
            tips:{ ko:['끝에서부터 역추적하면 쉬움','라운드마다 그리드 커짐','빨리 클리어 = 시간 보너스'], en:['Trace from end = easier','Grid grows each round','Fast clear = time bonus'], ja:['終点から逆算すると楽','ラウンド毎にグリッド拡大','速クリア = タイムボーナス'] } },
        'tank-battle': { icon:'🛡️', color:'#76ff03',
            controls:{ ko:['WASD = 이동, 마우스/터치 = 조준+사격','적 탱크를 파괴!','장애물을 엄폐물로 활용'], en:['WASD = Move, Mouse/Touch = Aim+Shoot','Destroy enemy tanks!','Use obstacles as cover'], ja:['WASD = 移動, マウス/タッチ = 照準+射撃','敵戦車を破壊！','障害物を盾に活用'] },
            tips:{ ko:['벽 반사탄으로 우회 공격','파워업으로 화력 강화','보스 탱크는 약점 공략'], en:['Wall bounce = trick shots','Power-ups = stronger','Target boss weak spots'], ja:['壁反射で迂回攻撃','パワーアップで強化','ボスの弱点を狙え'] } },
        'jump-king': { icon:'👑', color:'#ffea00',
            controls:{ ko:['←→ = 이동, Space = 점프 (꾹 누르면 강하게)','꼭대기를 향해 올라가!','떨어지면 처음부터!'], en:['←→ = Move, Hold Space = Power jump','Climb to the top!','Fall = start over!'], ja:['←→ = 移動, Space長押し = 強ジャンプ','頂上を目指せ！','落下 = 最初から！'] },
            tips:{ ko:['점프 세기 조절이 핵심','발판 종류를 잘 파악','인내심이 필요한 게임'], en:['Jump power control is key','Learn platform types','Patience is required'], ja:['ジャンプ力の調整が鍵','足場の種類を把握','忍耐が必要'] } },
        'number-merge': { icon:'🔢', color:'#ff9100',
            controls:{ ko:['스와이프/방향키 = 밀기','같은 숫자 합쳐서 2048 만들기!','빈 칸이 없으면 게임오버'], en:['Swipe/Arrows = Slide','Merge same numbers to 2048!','No space = game over'], ja:['スワイプ/矢印 = スライド','同じ数字を合体して2048！','空きなし = ゲームオーバー'] },
            tips:{ ko:['큰 숫자를 코너에 고정','한 방향 위주로 밀기','4096 이상도 가능!'], en:['Keep big numbers in corner','Prefer one direction','4096+ is possible!'], ja:['大きい数字を角に固定','一方向中心にスライド','4096以上も可能！'] } },
        'archer-hero': { icon:'🏹', color:'#ff1744',
            controls:{ ko:['드래그 = 조준 (당기면 발사)','타겟을 정확히 맞춰!','바람과 거리 고려'], en:['Drag = Aim (release to shoot)','Hit targets precisely!','Consider wind and distance'], ja:['ドラッグ = 照準 (離すと発射)','的を正確に射て！','風と距離を考慮'] },
            tips:{ ko:['중심 맞추면 BULLSEYE 보너스','연속 명중 = 콤보 배율','움직이는 타겟에 주의'], en:['Center hit = BULLSEYE bonus','Hit streak = combo mult','Watch for moving targets'], ja:['中心ヒット = BULLSEYE','連続命中 = コンボ','動く的に注意'] } },
        'word-scramble': { icon:'📝', color:'#d500f9',
            controls:{ ko:['글자를 조합해서 단어 완성!','키보드 입력 또는 글자 터치','빨리 풀수록 고득점'], en:['Arrange letters into words!','Type or tap letters','Faster = more points'], ja:['文字を組み合わせて単語完成！','キーボード入力またはタップ','速いほど高得点'] },
            tips:{ ko:['힌트 사용 가능 (점수 감소)','글자 수가 점점 많아짐','영어 단어 퀴즈'], en:['Hints available (score penalty)','More letters over time','English word puzzle'], ja:['ヒント使用可能 (得点減)','文字数が増加','英単語パズル'] } },
    };

    // ─── Render Guide Overlay on Canvas ───
    function drawGuide(ctx, canvas, gameId) {
        const guide = GUIDES[gameId];
        if (!guide) return;
        const lang = (typeof I18N !== 'undefined') ? I18N.getLang() : 'ko';
        const controls = guide.controls[lang] || guide.controls['en'];
        const tips = guide.tips[lang] || guide.tips['en'];

        const W = canvas.width, H = canvas.height;

        // Background
        ctx.fillStyle = 'rgba(10,10,15,0.92)';
        ctx.fillRect(0, 0, W, H);

        // Icon
        ctx.font = '48px serif';
        ctx.textAlign = 'center';
        ctx.fillText(guide.icon, W/2, 100);

        // Title
        ctx.fillStyle = guide.color;
        ctx.shadowColor = guide.color;
        ctx.shadowBlur = 15;
        ctx.font = 'bold 20px monospace';
        ctx.fillText(gameId.toUpperCase().replace(/-/g, ' '), W/2, 145);
        ctx.shadowBlur = 0;

        // How to Play label
        const howLabel = { ko: '─ 조작법 ─', en: '─ CONTROLS ─', ja: '─ 操作方法 ─' };
        ctx.fillStyle = '#555';
        ctx.font = '9px monospace';
        ctx.fillText(howLabel[lang] || howLabel['en'], W/2, 185);

        // Controls
        ctx.font = '10px monospace';
        ctx.fillStyle = '#ddd';
        controls.forEach((line, i) => {
            ctx.fillText(line, W/2, 210 + i * 22);
        });

        // Tips label
        const tipLabel = { ko: '─ 팁 ─', en: '─ TIPS ─', ja: '─ ヒント ─' };
        ctx.fillStyle = '#555';
        ctx.font = '9px monospace';
        ctx.fillText(tipLabel[lang] || tipLabel['en'], W/2, 290);

        // Tips
        ctx.font = '9px monospace';
        ctx.fillStyle = '#ffea00';
        tips.forEach((line, i) => {
            ctx.fillText('★ ' + line, W/2, 315 + i * 22);
        });

        // Difficulty notice
        const diffLabel = {
            ko: '처음은 쉽게, 점점 어려워집니다!',
            en: 'Starts easy, gets harder!',
            ja: '最初は簡単、段々難しくなります！'
        };
        ctx.fillStyle = '#76ff03';
        ctx.font = '10px monospace';
        ctx.fillText(diffLabel[lang] || diffLabel['en'], W/2, 410);

        // Start prompt (blinking)
        const t = performance.now() * 0.001;
        if (Math.sin(t * 3) > 0) {
            const startLabel = {
                ko: '터치 또는 ENTER로 시작!',
                en: 'TAP OR ENTER TO START!',
                ja: 'タップまたはENTERでスタート！'
            };
            ctx.fillStyle = '#fff';
            ctx.shadowColor = '#fff';
            ctx.shadowBlur = 8;
            ctx.font = 'bold 12px monospace';
            ctx.fillText(startLabel[lang] || startLabel['en'], W/2, 500);
            ctx.shadowBlur = 0;
        }

        // Language indicator
        ctx.fillStyle = '#333';
        ctx.font = '8px monospace';
        ctx.textAlign = 'right';
        const langLabels = { ko: '🌐 한국어', en: '🌐 English', ja: '🌐 日本語' };
        ctx.fillText(langLabels[lang] || '🌐', W - 10, H - 10);
        ctx.textAlign = 'center';
    }

    function getGuide(gameId) {
        return GUIDES[gameId] || null;
    }

    return { drawGuide, getGuide, GUIDES };
})();

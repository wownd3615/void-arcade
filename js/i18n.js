// ═══════════════════════════════════════════════════════════════
// VOID ARCADE - Internationalization (KO / EN / JA)
// ═══════════════════════════════════════════════════════════════

const I18N = (() => {
    const STORAGE_KEY = 'void_arcade_lang';
    const LANGS = ['ko', 'en', 'ja'];
    const LABELS = { ko: '한국어', en: 'English', ja: '日本語' };

    let current = localStorage.getItem(STORAGE_KEY) || detectLang();

    function detectLang() {
        const nav = (navigator.language || 'en').toLowerCase();
        if (nav.startsWith('ko')) return 'ko';
        if (nav.startsWith('ja')) return 'ja';
        return 'en';
    }

    function setLang(lang) {
        if (LANGS.includes(lang)) {
            current = lang;
            localStorage.setItem(STORAGE_KEY, lang);
        }
    }

    function getLang() { return current; }
    function getLangs() { return LANGS; }
    function getLabel(lang) { return LABELS[lang]; }

    function t(key) {
        const entry = TEXTS[key];
        if (!entry) return key;
        return entry[current] || entry['en'] || key;
    }

    // ─── All Translations ───
    const TEXTS = {
        // ── Lobby ──
        'lobby.title': { ko: 'VOID ARCADE', en: 'VOID ARCADE', ja: 'VOID ARCADE' },
        'lobby.subtitle': { ko: '코인을 넣고 플레이하세요', en: 'INSERT COIN TO PLAY', ja: 'コインを入れてプレイ' },
        'lobby.ad_btn': { ko: '▶ 광고 = +코인', en: '▶ AD = +COIN', ja: '▶ 広告 = +コイン' },
        'lobby.section_action': { ko: '── 액션 ──', en: '── ACTION ──', ja: '── アクション ──' },
        'lobby.section_classic': { ko: '── 클래식 ──', en: '── CLASSIC ──', ja: '── クラシック ──' },
        'lobby.section_brain': { ko: '── 두뇌 ──', en: '── BRAIN ──', ja: '── ブレイン ──' },
        'lobby.best': { ko: 'BEST', en: 'BEST', ja: 'BEST' },
        'lobby.no_coin': {
            ko: '코인이 부족합니다!\n광고를 시청하면 코인을 받을 수 있어요.',
            en: 'Not enough coins!\nWatch an ad to earn more coins.',
            ja: 'コインが足りません！\n広告を見てコインを獲得しましょう。'
        },
        'lobby.rankings': { ko: '랭킹', en: 'RANKINGS', ja: 'ランキング' },
        'lobby.profile': { ko: '내 프로필', en: 'MY PROFILE', ja: 'マイプロフィール' },
        'lobby.total_games': { ko: '총 게임', en: 'TOTAL GAMES', ja: '総ゲーム' },
        'lobby.coins': { ko: '코인', en: 'COINS', ja: 'コイン' },
        'lobby.change_name': { ko: '닉네임 변경', en: 'CHANGE NAME', ja: '名前変更' },
        'lobby.name_prompt': { ko: '닉네임 입력 (최대 8자):', en: 'Enter nickname (max 8):', ja: 'ニックネーム入力 (最大8文字):' },
        'lobby.arcade': { ko: '아케이드', en: 'ARCADE', ja: 'アーケード' },
        'lobby.ranking': { ko: '랭킹', en: 'RANKING', ja: 'ランキング' },
        'lobby.my': { ko: '내 정보', en: 'PROFILE', ja: 'マイ' },
        'lobby.loading': { ko: '로딩중...', en: 'LOADING...', ja: '読み込み中...' },
        'lobby.earned': { ko: '코인 획득!', en: 'COINS!', ja: 'コイン獲得!' },

        // ── Common Game UI ──
        'game.tap_start': { ko: '터치 또는 ENTER', en: 'TAP OR PRESS ENTER', ja: 'タップまたはENTER' },
        'game.tap_return': { ko: '터치하여 돌아가기', en: 'TAP TO RETURN', ja: 'タップして戻る' },
        'game.gameover': { ko: '게임 오버', en: 'GAME OVER', ja: 'ゲームオーバー' },
        'game.score': { ko: '점수', en: 'SCORE', ja: 'スコア' },
        'game.combo': { ko: '콤보', en: 'COMBO', ja: 'コンボ' },
        'game.level': { ko: '레벨', en: 'LEVEL', ja: 'レベル' },
        'game.wave': { ko: '웨이브', en: 'WAVE', ja: 'ウェーブ' },
        'game.perfect': { ko: '퍼펙트', en: 'PERFECT', ja: 'パーフェクト' },

        // ── Game Names ──
        'game.void-breaker': { ko: 'VOID BREAKER', en: 'VOID BREAKER', ja: 'VOID BREAKER' },
        'game.neon-rhythm': { ko: 'NEON RHYTHM', en: 'NEON RHYTHM', ja: 'NEON RHYTHM' },
        'game.dodge-master': { ko: 'DODGE MASTER', en: 'DODGE MASTER', ja: 'DODGE MASTER' },
        'game.pixel-breaker': { ko: 'PIXEL BREAKER', en: 'PIXEL BREAKER', ja: 'PIXEL BREAKER' },
        'game.snake-neon': { ko: 'SNAKE NEON', en: 'SNAKE NEON', ja: 'SNAKE NEON' },
        'game.stack-tower': { ko: 'STACK TOWER', en: 'STACK TOWER', ja: 'STACK TOWER' },
        'game.math-blitz': { ko: 'MATH BLITZ', en: 'MATH BLITZ', ja: 'MATH BLITZ' },
        'game.color-clash': { ko: 'COLOR CLASH', en: 'COLOR CLASH', ja: 'COLOR CLASH' },
        'game.memory-grid': { ko: 'MEMORY GRID', en: 'MEMORY GRID', ja: 'MEMORY GRID' },
        'game.asteroid-miner': { ko: 'ASTEROID MINER', en: 'ASTEROID MINER', ja: 'ASTEROID MINER' },
        'game.infinite-stairs': { ko: 'INFINITE STAIRS', en: 'INFINITE STAIRS', ja: 'INFINITE STAIRS' },

        // ── Genre ──
        'genre.shooting': { ko: '슈팅', en: 'SHOOTING', ja: 'シューティング' },
        'genre.rhythm': { ko: '리듬', en: 'RHYTHM', ja: 'リズム' },
        'genre.survival': { ko: '서바이벌', en: 'SURVIVAL', ja: 'サバイバル' },
        'genre.breakout': { ko: '벽돌깨기', en: 'BREAKOUT', ja: 'ブロック崩し' },
        'genre.snake': { ko: '스네이크', en: 'SNAKE', ja: 'スネーク' },
        'genre.stacking': { ko: '블록쌓기', en: 'STACKING', ja: '積み上げ' },
        'genre.math': { ko: '수학', en: 'MATH', ja: '算数' },
        'genre.reaction': { ko: '반응속도', en: 'REACTION', ja: '反射神経' },
        'genre.memory': { ko: '기억력', en: 'MEMORY', ja: '記憶力' },
        'genre.clicker': { ko: '클리커', en: 'CLICKER', ja: 'クリッカー' },
        'genre.climber': { ko: '클라이머', en: 'CLIMBER', ja: 'クライマー' },

        // ── Color Clash specific ──
        'color.red': { ko: '빨강', en: 'RED', ja: '赤' },
        'color.blue': { ko: '파랑', en: 'BLUE', ja: '青' },
        'color.green': { ko: '초록', en: 'GREEN', ja: '緑' },
        'color.yellow': { ko: '노랑', en: 'YELLOW', ja: '黄' },
        'color.purple': { ko: '보라', en: 'PURPLE', ja: '紫' },
        'color.orange': { ko: '주황', en: 'ORANGE', ja: 'オレンジ' },
        'color.mode_color': { ko: '글자색은?', en: 'TEXT COLOR?', ja: '文字の色は？' },
        'color.mode_text': { ko: '내용은?', en: 'WORD MEANING?', ja: '書かれた色は？' },
    };

    return { t, setLang, getLang, getLangs, getLabel, TEXTS };
})();

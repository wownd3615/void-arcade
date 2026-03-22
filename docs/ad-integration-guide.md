# VOID ARCADE - 광고 연동 가이드

## 광고 전략 요약

| 환경 | 광고 방식 | 위치 |
|------|----------|------|
| **데스크탑 웹** | Google AdSense 배너 | 게임 좌우 (160x600) + 로비 배너 |
| **모바일 웹** | 리워드 광고 (코인 시스템) | 코인 버튼 → 광고 시청 → 코인 획득 |
| **앱인토스** | 앱인토스 광고 API (확인 필요) | 리워드 광고 |

---

## 1단계: Google AdSense 배너 (데스크탑)

### 1.1 AdSense 신청
1. https://www.google.com/adsense/ 접속
2. `wownd3615@gmail.com` 계정으로 신청
3. 사이트 URL: `void-arcade-game.web.app` 등록
4. 승인 대기 (보통 1~7일)

### 1.2 승인 후 코드 삽입

**index.html (로비) <head>에 추가:**
```html
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-YOUR_ID" crossorigin="anonymous"></script>
```

**로비 배너 광고 (lobby-ad-banner 교체):**
```html
<div class="lobby-ad-banner">
    <ins class="adsbygoogle"
         style="display:block"
         data-ad-client="ca-pub-YOUR_ID"
         data-ad-slot="YOUR_SLOT_ID"
         data-ad-format="horizontal"
         data-full-width-responsive="true"></ins>
    <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
</div>
```

**게임 페이지 좌우 광고 (ad-placeholder 교체):**
```html
<div class="ad-slot ad-slot-left">
    <ins class="adsbygoogle"
         style="display:block;width:160px;height:600px"
         data-ad-client="ca-pub-YOUR_ID"
         data-ad-slot="YOUR_SLOT_ID"></ins>
    <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
</div>
```

### 1.3 예상 수익 (데스크탑 배너)
| DAU | 페이지뷰/일 | eCPM | 일 수익 | 월 수익 |
|-----|-----------|------|---------|---------|
| 1,000 | 5,000 | $1~3 | $5~15 | $150~450 |
| 10,000 | 50,000 | $1~3 | $50~150 | $1,500~4,500 |
| 100,000 | 500,000 | $1~3 | $500~1,500 | $15,000~45,000 |

---

## 2단계: 모바일 리워드 광고

### 현재 상태
- `coin-system.js`의 `watchAd()` 함수가 시뮬레이션으로 구현됨
- 실제 광고 SDK 연결 시 이 함수만 교체하면 됨

### Google AdMob (웹 리워드 광고)
AdMob은 네이티브 앱 전용이라 웹에서는 직접 사용 불가.
대안: **Google Ad Manager** 또는 **AdSense 인페이지 광고**

### 웹 리워드 광고 대안
```javascript
// coin-system.js의 watchAd() 교체 예시
function watchAd() {
    return new Promise((resolve) => {
        // Google Ad Manager 리워드 광고 호출
        // 또는 서드파티 (Unity Ads Web, ironSource 등)
        showRewardedAd({
            onComplete: () => {
                const earned = 3 + Math.floor(Math.random() * 3);
                addCoins(earned);
                resolve(earned);
            },
            onSkip: () => resolve(0),
            onError: () => {
                addCoins(1); // 광고 실패 시 보상 코인 1개
                resolve(1);
            }
        });
    });
}
```

---

## 3단계: 앱인토스 (토스) 광고

### 확인 필요 사항
- [ ] 앱인토스 자체 광고 시스템 유무
- [ ] WebView 내 광고 SDK 사용 가능 여부
- [ ] 수익 정산 방식

### 문의처
- 앱인토스 개발자 커뮤니티: https://techchat-apps-in-toss.toss.im/
- 앱인토스 개발자센터: https://developers-apps-in-toss.toss.im/

---

## 현재 코드에서 교체할 부분

| 파일 | 요소 | 현재 | 교체 대상 |
|------|------|------|----------|
| `css/arcade.css` | `.ad-placeholder` | "AD" 텍스트 | AdSense `<ins>` 태그 |
| `css/arcade.css` | `.lobby-ad-banner` | "AD BANNER" 텍스트 | AdSense 배너 |
| `js/coin-system.js` | `watchAd()` | setTimeout 시뮬레이션 | 실제 리워드 SDK |
| 각 게임 `index.html` | `<head>` | 없음 | AdSense 스크립트 태그 |

/* ============================================================================
   한서네 오락실 — AdMob 브릿지 (admob-bridge.js)
   ----------------------------------------------------------------------------
   · 웹 미리보기(브라우저)에서는 "테스트 광고 시뮬레이션"으로 동작하고,
   · Capacitor 안드로이드 앱으로 빌드하면 @capacitor-community/admob 플러그인을
     자동으로 호출합니다. (앱 코드는 이 파일의 ArcadeAds API만 쓰면 됩니다)

   쓰는 법 (로비/게임 공통):
     ArcadeAds.init()              초기화 (동의 → SDK 초기화)
     ArcadeAds.showBanner()        하단 배너 켜기
     ArcadeAds.hideBanner()        하단 배너 끄기
     ArcadeAds.showInterstitial()  전면 광고 → Promise<boolean>
     ArcadeAds.showRewarded()      보상형 광고 → Promise<{rewarded, reason}>

   게임 쪽 표준 훅 (5종 게임이 모두 이 규격만 씁니다):
     window.AdMobHooks.showRewarded('부활', function(res){ … })  → Promise<{rewarded,reason}>
     window.AdMobHooks.showBanner() / hideBanner()
     · 로비가 iframe(게임) 안으로 이 훅을 넣어 줍니다. 게임을 단독으로 열면
       훅이 없으므로 각 게임의 내장 테스트 광고가 대신 동작합니다.
     · 배너 슬롯은 id="bannerSlot" 또는 [data-ad-slot="banner"] (320×50) 입니다.

   ★ 실제 출시 전에 할 일 (README_출시및AdMob가이드.md 3장)
     1) 아래 AD_UNITS.android 의 세 광고 단위 ID를 본인 것으로 교체
     2) useTestAds: false 로 변경
   지금 값은 구글 공식 "테스트 광고 단위 ID"라서 클릭해도 정책 위반이 아닙니다.

   대상: Capacitor 8.x + @capacitor-community/admob 8.x
        (플러그인 8.x API: requestConsentInfo / initialize /
         showBanner / prepareInterstitial+showInterstitial /
         prepareRewardVideoAd+showRewardVideoAd)
============================================================================ */
(function (global) {
  "use strict";

  var AD_UNITS = {
    android: {
      // ↓↓↓ 실제 광고 단위 ID로 바꾸세요 (ca-app-pub-****************/**********)
      banner:       "ca-app-pub-3940256099942544/6300978111", // 테스트: 배너
      interstitial: "ca-app-pub-3940256099942544/1033173712", // 테스트: 전면
      rewarded:     "ca-app-pub-3940256099942544/5224354917"  // 테스트: 보상형
    }
  };

  var CONFIG = {
    useTestAds: true,                    // ← 실제 광고 넣을 때 false
    childDirected: true,                 // 가족용(어린이 대상) 앱 → 아동용 광고만 요청 (README 5장)
    interstitial: {
      everyNExits: 3,                    // 게임 3번 나올 때마다 1번
      minIntervalMs: 90 * 1000           // 최소 90초 간격 (연속 노출 방지)
    },
    preview: {
      seconds: 5                         // 미리보기 광고 길이(초)
    }
  };

  /* ---------------------------------------------------------------- 상태 */
  var S = {
    ready: false,
    native: false,
    pluginMissing: false,
    canRequestAds: true,
    bannerVisible: false,
    busy: false,
    lastInterstitialAt: 0,
    exitCount: 0,
    sizeListenerBound: false
  };

  /* -------------------------------------------------------------- 환경 감지 */
  function isNative() {
    try {
      return !!(global.Capacitor && typeof global.Capacitor.isNativePlatform === "function"
        ? global.Capacitor.isNativePlatform()
        : global.Capacitor && global.Capacitor.getPlatform && global.Capacitor.getPlatform() !== "web");
    } catch (e) { return false; }
  }

  function plugin() {
    try {
      var p = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AdMob;
      return p || null;
    } catch (e) { return null; }
  }

  function log() {
    if (global.console && console.log) {
      console.log.apply(console, ["[ArcadeAds]"].concat([].slice.call(arguments)));
    }
  }

  function emit(type, detail) {
    try {
      global.dispatchEvent(new CustomEvent("arcadeads:" + type, { detail: detail || {} }));
    } catch (e) {}
  }

  function adIds() {
    return AD_UNITS.android;
  }

  /* ================================================================ 초기화 */
  async function init() {
    if (S.ready) return S;
    S.native = isNative();
    if (S.native) {
      var AdMob = plugin();
      if (!AdMob) {
        S.pluginMissing = true;
        log("네이티브 환경이지만 AdMob 플러그인이 없습니다 → 미리보기 모드로 동작합니다.");
      } else {
        try {
          // 1) 이용자 동의(UMP). EEA 등 동의가 필요한 지역에서만 폼이 뜬다.
          try {
            if (AdMob.requestConsentInfo) {
              var info = await AdMob.requestConsentInfo();
              if (info && info.isConsentFormAvailable && info.status === "REQUIRED" && AdMob.showConsentForm) {
                info = await AdMob.showConsentForm();
              }
              if (info && info.canRequestAds === false) {
                S.canRequestAds = false;
                log("동의가 완료되지 않아 광고 요청을 잠시 멈춥니다.");
              }
            }
          } catch (e) { log("동의 정보 확인 생략:", e && e.message); }

          // 2) SDK 초기화 (+ 아동용 설정)
          var initOpts = { initializeForTesting: !!CONFIG.useTestAds };
          if (CONFIG.childDirected) {
            initOpts.tagForChildDirectedTreatment = true;
            initOpts.tagForUnderAgeOfConsent = true;
            initOpts.maxAdContentRating = "General";
          }
          await AdMob.initialize(initOpts);
          S.ready = true;
          log("AdMob 초기화 완료 (테스트 모드:", CONFIG.useTestAds, ")");
        } catch (e) {
          S.pluginMissing = true;
          log("AdMob 초기화 실패 → 미리보기 모드:", e && e.message);
        }
      }
    }
    S.ready = true;
    emit("ready", { native: S.native && !S.pluginMissing });
    return S;
  }

  /* ================================================================ 배너 */
  function bannerSlot() {
    try {
      return document.getElementById("bannerSlot") || document.querySelector('[data-ad-slot="banner"]');
    } catch (e) { return null; }
  }

  function setBannerInset(px) {
    try {
      var slot = bannerSlot();
      if (slot) {
        slot.classList.toggle("native", px > 0);
        slot.innerHTML = "";
        slot.style.height = px > 0 ? px + "px" : "";
      }
      document.documentElement.style.setProperty("--admob-h", (px > 0 ? px : 0) + "px");
    } catch (e) {}
  }

  function bindBannerSize(AdMob) {
    if (S.sizeListenerBound || !AdMob.addListener) return;
    S.sizeListenerBound = true;
    try {
      var h = AdMob.addListener("bannerAdSizeChanged", function (size) {
        var px = size && size.height ? Math.round(size.height) : 0;
        log("배너 높이:", px);
        setBannerInset(px);
      });
      if (h && h.catch) h.catch(function () {});
    } catch (e) { /* 이벤트가 없으면 기본 여백(58px) 유지 */ }
  }

  async function showBanner() {
    await init();
    if (S.bannerVisible) return true;
    S.bannerVisible = true;
    if (S.native && !S.pluginMissing) {
      try {
        var AdMob = plugin();
        bindBannerSize(AdMob);
        setBannerInset(58);                 // 일단 기본 높이만큼 자리 확보
        if (S.canRequestAds === false) { log("동의 전이라 배너 요청 보류"); return false; }
        await AdMob.showBanner({
          adId: adIds().banner,
          adSize: "ADAPTIVE_BANNER",
          position: "BOTTOM_CENTER",
          margin: 0,
          isTesting: CONFIG.useTestAds
        });
        log("배너 표시");
        return true;
      } catch (e) {
        log("배너 실패:", e && e.message);
        S.bannerVisible = false;
        setBannerInset(0);
        return false;
      }
    }
    renderPreviewBanner(true);
    return true;
  }

  async function hideBanner() {
    S.bannerVisible = false;
    renderPreviewBanner(false);
    if (S.native && !S.pluginMissing) {
      try { await plugin().hideBanner(); } catch (e) { /* 무시 */ }
      setBannerInset(0);
    }
    return true;
  }

  function renderPreviewBanner(on) {
    try {
      // 게임 안의 고정 슬롯([data-ad-slot="banner"])은 게임이 그린 안내를 그대로 둔다
      var slot = document.getElementById("bannerSlot");
      if (!slot || isNative()) return;
      slot.innerHTML = on
        ? '<div class="ph" style="background:linear-gradient(90deg,#FFF3D6,#FFE2EC);color:#8A6A2E;overflow:hidden;line-height:1.25">' +
          '<b>AD · 미리보기</b><span>앱에서는 이 자리에 광고가 나와요</span></div>'
        : '<div class="ph"><b>AD</b>광고 자리</div>';
    } catch (e) {}
  }

  /* ============================================================ 전면 광고 */
  async function showInterstitial() {
    await init();
    if (S.busy) { log("다른 광고가 진행 중 → 전면 광고 생략"); return false; }

    // 노출 빈도 제한: N번째 게임 종료마다 + 최소 간격
    S.exitCount += 1;
    var every = CONFIG.interstitial.everyNExits;
    var now = Date.now();
    var dueByCount = S.exitCount % every === 0;
    var dueByTime = now - S.lastInterstitialAt >= CONFIG.interstitial.minIntervalMs;
    if (!dueByCount || !dueByTime) {
      log("전면 광고 건너뜀 (횟수/간격 제한)");
      return false;
    }
    S.lastInterstitialAt = now;
    S.busy = true;
    try {
      if (S.native && !S.pluginMissing) {
        if (S.canRequestAds === false) return false;
        var AdMob = plugin();
        await AdMob.prepareInterstitial({ adId: adIds().interstitial, isTesting: CONFIG.useTestAds });
        await AdMob.showInterstitial();
        log("전면 광고 표시");
        emit("interstitial", { native: true });
        return true;
      }
      await previewAd("interstitial");
      return true;
    } catch (e) {
      log("전면 광고 실패:", e && (e.message || e.code));
      return false;
    } finally {
      S.busy = false;
    }
  }

  /* ========================================================== 보상형 광고 */
  async function showRewarded() {
    await init();
    if (S.busy) return { rewarded: false, reason: "busy" };
    S.busy = true;
    try {
      if (S.native && !S.pluginMissing) {
        if (S.canRequestAds === false) return { rewarded: false, reason: "consent" };
        var out = await withTimeout(nativeRewarded(), 120000, { rewarded: false, reason: "timeout" });
        emit("rewarded", out);
        return out;
      }
      var got = await previewAd("rewarded");
      var res = got ? { rewarded: true, reason: "ok" } : { rewarded: false, reason: "dismissed" };
      emit("rewarded", res);
      return res;
    } catch (e) {
      log("보상형 광고 실패:", e && (e.message || e.code));
      return { rewarded: false, reason: "error" };
    } finally {
      S.busy = false;
    }
  }

  function withTimeout(promise, ms, fallback) {
    return Promise.race([
      promise,
      new Promise(function (resolve) { setTimeout(function () { resolve(fallback); }, ms); })
    ]);
  }

  /**
   * 플러그인 8.x: showRewardVideoAd() 는 "보상을 받았을 때" resolve 하고,
   * 보상 없이 닫히면 REWARDED_AD_CANCELLED 로 reject 한다.
   */
  async function nativeRewarded() {
    var AdMob = plugin();
    try {
      await AdMob.prepareRewardVideoAd({ adId: adIds().rewarded, isTesting: CONFIG.useTestAds });
      var item = await AdMob.showRewardVideoAd();
      log("보상형 광고 완료", item);
      return { rewarded: true, reason: "ok", item: item || null };
    } catch (e) {
      var msg = String((e && (e.code || e.message || e.errorMessage)) || e);
      var low = msg.toLowerCase();
      if (low.indexOf("cancel") >= 0 || low.indexOf("dismiss") >= 0) {
        return { rewarded: false, reason: "dismissed" };
      }
      if (low.indexOf("fill") >= 0 || low.indexOf("no ad") >= 0) {
        return { rewarded: false, reason: "no_fill" };
      }
      log("보상형 광고 오류:", msg);
      return { rewarded: false, reason: "error" };
    }
  }

  /* ============================================ 미리보기(웹) 광고 시뮬레이션 */
  var PREVIEW_CSS = [
    ".adx-back{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;",
    "background:rgba(12,6,20,.72);backdrop-filter:blur(3px);padding:18px;font-family:'Pretendard',system-ui,-apple-system,sans-serif}",
    ".adx-card{width:100%;max-width:330px;background:#fff;border-radius:20px;overflow:hidden;",
    "box-shadow:0 20px 50px rgba(0,0,0,.45);animation:adxIn .22s ease-out}",
    "@keyframes adxIn{from{transform:scale(.94);opacity:.4}to{transform:none;opacity:1}}",
    ".adx-top{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#F4EFFF;",
    "color:#5B4A8A;font-size:10.5px;font-weight:800;letter-spacing:.2px}",
    ".adx-top .tag{background:#5B4A8A;color:#fff;border-radius:999px;padding:2px 7px;font-size:9.5px}",
    ".adx-body{padding:22px 18px 16px;text-align:center;color:#2B2140;",
    "background:radial-gradient(240px 160px at 50% 0%,#FFEFC9,#fff 70%)}",
    ".adx-body .big{font-size:34px;line-height:1}",
    ".adx-body h3{margin:10px 0 6px;font-size:16px;font-weight:900;letter-spacing:-.3px}",
    ".adx-body p{margin:0;font-size:11.5px;line-height:1.55;color:#7A6B8C;font-weight:600}",
    ".adx-bar{height:6px;background:#EFE7FB;margin:14px 0 0;border-radius:99px;overflow:hidden}",
    ".adx-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#FFC24B,#FF5D7E);transition:width .1s linear}",
    ".adx-foot{padding:12px 14px 16px;display:flex;gap:8px}",
    ".adx-btn{flex:1;height:44px;border:0;border-radius:14px;font:800 13.5px/1 'Pretendard',system-ui,sans-serif;cursor:pointer}",
    ".adx-btn.ghost{background:#F2EDF8;color:#6C5C82}",
    ".adx-btn.main{background:linear-gradient(135deg,#FFC24B,#FF8A3D);color:#5B2E00}",
    ".adx-btn:disabled{opacity:.55;cursor:default}",
    ".adx-time{font-size:12px;font-weight:800;color:#8A7AA0;margin-top:10px}"
  ].join("");

  function injectCss() {
    if (document.getElementById("adx-style")) return;
    var st = document.createElement("style");
    st.id = "adx-style";
    st.textContent = PREVIEW_CSS;
    document.head.appendChild(st);
  }

  function previewAd(kind) {
    injectCss();
    var isReward = kind === "rewarded";
    var total = Math.max(0.3, Number(CONFIG.preview.seconds) || 5);

    return new Promise(function (resolve) {
      var back = document.createElement("div");
      back.className = "adx-back";
      back.setAttribute("role", "dialog");
      back.setAttribute("aria-label", "테스트 광고");
      back.innerHTML =
        '<div class="adx-card">' +
          '<div class="adx-top"><span>테스트 광고 · ' + (isReward ? "보상형" : "전면") + '</span>' +
            '<span class="tag">미리보기</span></div>' +
          '<div class="adx-body">' +
            '<div class="big">' + (isReward ? "🎁" : "📺") + '</div>' +
            '<h3>' + (isReward ? "끝까지 보면 코인을 드려요" : "잠깐 광고 보고 갈까요?") + '</h3>' +
            '<p>앱으로 빌드하면 이 자리에<br>실제 AdMob 광고가 나옵니다.</p>' +
            '<div class="adx-bar"><i></i></div>' +
            '<div class="adx-time">' + Math.ceil(total) + '초</div>' +
          '</div>' +
          '<div class="adx-foot"><button class="adx-btn ghost" data-act="close">닫기' + (isReward ? " (보상 없음)" : "") + '</button></div>' +
        '</div>';
      document.body.appendChild(back);

      var bar = back.querySelector(".adx-bar i");
      var timeEl = back.querySelector(".adx-time");
      var closeBtn = back.querySelector('[data-act="close"]');
      var started = Date.now();
      var finished = false;
      var tick = setInterval(function () {
        var t = Math.min(total, (Date.now() - started) / 1000);
        var pct = (t / total) * 100;
        bar.style.width = pct + "%";
        timeEl.textContent = Math.max(0, Math.ceil(total - t)) + "초";
        if (t >= total) { clearInterval(tick); onEnd(); }
      }, 80);

      function close(result) {
        if (finished) return;
        finished = true;
        clearInterval(tick);
        try { back.remove(); } catch (e) {}
        resolve(result);
      }
      function onEnd() {
        if (isReward) {
          closeBtn.textContent = "보상 받기 ✓";
          closeBtn.className = "adx-btn main";
          closeBtn.onclick = function () { close(true); };
          setTimeout(function () { if (!finished) close(true); }, 350);
        } else {
          closeBtn.textContent = "닫기 ✕";
          closeBtn.className = "adx-btn main";
          closeBtn.onclick = function () { close(true); };
          setTimeout(function () { if (!finished) close(true); }, 900);
        }
      }
      closeBtn.onclick = function () { close(false); };
    });
  }

  /* ------------------------------------------- 게임용 표준 훅 (AdMobHooks) */
  /**
   * 5종 게임이 공통으로 쓰는 훅.
   *   AdMobHooks.showRewarded(placement, cb) → Promise<{rewarded, reason}>
   *   cb(res) 는 res.rewarded === false 일 때만 실패로 보면 됩니다.
   */
  function hookShowRewarded(placement, cb) {
    var p = showRewarded(placement);
    var settled = false;
    function settle(res) {
      if (settled) return;
      settled = true;
      if (typeof cb === "function") { try { cb(res); } catch (e) { log("보상 콜백 오류:", e && e.message); } }
    }
    p.then(settle, function () { settle({ rewarded: false, reason: "error" }); });
    return p;
  }

  var AdMobHooks = {
    init: init,
    showRewarded: hookShowRewarded,
    showBanner: showBanner,
    hideBanner: hideBanner,
    showInterstitial: showInterstitial,
    isNative: function () { return S.native && !S.pluginMissing; },
    setPreviewSeconds: function (s) { CONFIG.preview.seconds = Math.max(0.3, Number(s) || 5); }
  };

  /* ---------------------------------------------------------------- 공개 */
  var ArcadeAds = {
    CONFIG: CONFIG,
    AD_UNITS: AD_UNITS,
    init: init,
    showBanner: showBanner,
    hideBanner: hideBanner,
    showInterstitial: showInterstitial,
    showRewarded: showRewarded,
    isNative: function () { return S.native && !S.pluginMissing; },
    state: S,
    /** 검수용: 미리보기 광고 길이를 줄인다 (예: ArcadeAds.setPreviewSeconds(0.6)) */
    setPreviewSeconds: function (s) { CONFIG.preview.seconds = Math.max(0.3, Number(s) || 5); }
  };

  global.ArcadeAds = ArcadeAds;
  global.AdMobHooks = AdMobHooks;
  if (typeof module !== "undefined" && module.exports) module.exports = ArcadeAds;
})(typeof window !== "undefined" ? window : this);

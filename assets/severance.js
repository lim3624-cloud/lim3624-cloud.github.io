/* ==========================================================================
   생활도구허브 — 퇴직금·실업급여 계산기 (도구 5)
   정적 호스팅용 스크립트 (외부 라이브러리 없음)

   구성
   1) 계산 규칙 상수 (근로자퇴직급여 보장법·근로기준법·고용보험법, 2026-11-28 기준)
   2) 순수 함수 (재직일수, 3개월 총일수, 퇴직금, 구직급여, 결과 렌더, 복사 문구)
   3) 화면 연결 (init)

   ※ 계산 범위: 법정 퇴직금(세전)과 구직급여(실업급여) 예상액.
     퇴직소득세·4대보험·수급 자격 심사는 포함하지 않습니다.
   ※ 모든 계산은 브라우저 안에서만 이루어지며 어디에도 저장하지 않습니다.
   ========================================================================== */
(function () {
  'use strict';

  /* ======================================================================
     1. 규칙 상수
     ====================================================================== */

  var RULES = {
    /* 근로자퇴직급여 보장법 제8조 — 계속근로기간 1년(365일) 이상 */
    minTenureDays: 365,
    /* 퇴직금 = 1일 평균임금 × 30일 × 재직일수 ÷ 365 (같은 법 시행령 제5조) */
    severanceDays: 30,
    yearDays: 365,
    /* 상여금·연차휴가수당은 연간액의 3/12를 임금총액에 더함
       (근로기준법 시행령 제2조 제2항) */
    annualShare: 3 / 12,
    /* 고용보험법 제46조 제1항 — 구직급여일액 = 기초일액의 60% */
    benefitRate: 0.6,
    /* 고용보험법 시행령 제68조(2025. 12. 23. 개정) — 2026. 1. 1. 이후 이직자
       기초일액(임금일액) 상한 113,500원, 구직급여일액 상한 113,500 × 60% = 68,100원 */
    baseCap2026: 113500,
    dailyUpper2026: 68100,
    /* 고용보험법 제46조 제1항 단서 — 하한 = 최저임금 × 80% × 1일 소정근로시간(8시간)
       2026년 최저임금 10,320원 → 66,048원 */
    dailyLower2026: 66048,
    minWage2026: 10320,
    /* 2025. 12. 31. 이전 이직자에게 적용되는 종전 상한액 */
    dailyUpperBefore2026: 66000,
    /* 고용보험법 제40조·제50조 — 이직 전 18개월 중 피보험단위기간 180일 이상 */
    minInsuredDays: 180,
    insuredWindowMonths: 18,
    /* 수급기간은 이직일 다음 날부터 12개월 (고용보험법 제50조 제2항) */
    benefitMonths: 12,
    benefitMonthDays: 30
  };

  /* 고용보험법 [별표 1] 소정급여일수 — 50세 미만 / 50세 이상·장애인 */
  var PAY_DAYS = {
    lt1: [120, 120],
    y1to3: [150, 180],
    y3to5: [180, 210],
    y5to10: [210, 240],
    gte10: [240, 270]
  };

  var INSURED_LABEL = {
    lt1: '1년 미만',
    y1to3: '1년 이상 ~ 3년 미만',
    y3to5: '3년 이상 ~ 5년 미만',
    y5to10: '5년 이상 ~ 10년 미만',
    gte10: '10년 이상'
  };

  var TODAY_LABEL = '2026년 11월 28일';

  /* ======================================================================
     2. 순수 함수
     ====================================================================== */

  function num(value) {
    var cleaned = String(value === null || value === undefined ? '' : value).replace(/[^0-9.-]/g, '');
    var n = Number(cleaned);
    return isFinite(n) ? n : 0;
  }

  function floorWon(n) {
    return Math.floor(n + 1e-7);
  }

  function comma(n) {
    var rounded = Math.round(Number(n) || 0);
    return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function won(n) {
    return comma(n) + '원';
  }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /** 'YYYY-MM-DD' → UTC 밀리초. 형식이 틀리면 null. */
  function parseISO(iso) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(iso === null || iso === undefined ? '' : iso).trim());
    if (!m) return null;
    var y = Number(m[1]);
    var mo = Number(m[2]);
    var d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var t = Date.UTC(y, mo - 1, d);
    var dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return t;
  }

  function daysBetween(a, b) {
    return Math.round((b - a) / 86400000);
  }

  /** 같은 날짜 기준 n개월 전(말일 보정). */
  function addMonthsUTC(t, n) {
    var d = new Date(t);
    var y = d.getUTCFullYear();
    var mo = d.getUTCMonth() + n;
    var day = d.getUTCDate();
    var first = new Date(Date.UTC(y, mo, 1));
    var lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(day, lastDay));
  }

  /** 퇴직일 이전 3개월의 달력 일수 (89~92일). */
  function threeMonthDays(leaveISO) {
    var t = parseISO(leaveISO);
    if (t === null) return 91;
    var days = daysBetween(addMonthsUTC(t, -3), t);
    return days > 0 ? days : 91;
  }

  /** 재직일수 = 퇴사일 − 입사일 (일 단위, 실제 경과 일수). */
  function tenureDays(hireISO, leaveISO) {
    var a = parseISO(hireISO);
    var b = parseISO(leaveISO);
    if (a === null || b === null) return null;
    return daysBetween(a, b);
  }

  function dateLabel(iso) {
    var t = parseISO(iso);
    if (t === null) return '';
    var d = new Date(t);
    return d.getUTCFullYear() + '년 ' + (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일';
  }

  /**
   * 퇴직금 계산 (순수 함수)
   * @param {object} state {hire, leave, payTotal, bonus, leaveAllowance, ordinaryWage}
   * @returns {null|object}  null = 계산 불가(금액 미입력), error = 날짜 오류
   */
  function computeSeverance(state) {
    var s = state || {};
    var hireT = parseISO(s.hire);
    var leaveT = parseISO(s.leave);

    if (hireT === null || leaveT === null) return { error: 'empty-date' };
    if (leaveT <= hireT) return { error: 'order' };

    var payTotal = Math.max(0, Math.round(num(s.payTotal)));
    var bonus = Math.max(0, Math.round(num(s.bonus)));
    var leaveAllowance = Math.max(0, Math.round(num(s.leaveAllowance)));
    var ordinary = Math.max(0, Math.round(num(s.ordinaryWage)));
    if (payTotal <= 0) return null;

    var days = daysBetween(hireT, leaveT);
    var span = threeMonthDays(s.leave);
    var bonusShare = bonus * RULES.annualShare;
    var leaveShare = leaveAllowance * RULES.annualShare;
    var wageTotal = payTotal + bonusShare + leaveShare;
    var avgDaily = wageTotal / span;
    var effective = avgDaily;
    var appliedOrdinary = false;
    if (ordinary > 0 && ordinary > avgDaily) {
      effective = ordinary;
      appliedOrdinary = true;
    }
    var eligible = days >= RULES.minTenureDays;
    var amount = eligible ? floorWon(effective * RULES.severanceDays * days / RULES.yearDays) : 0;
    var dailyWage = floorWon(effective * RULES.severanceDays * (1 / RULES.yearDays));

    return {
      hire: String(s.hire),
      leave: String(s.leave),
      days: days,
      span: span,
      payTotal: payTotal,
      bonus: bonus,
      bonusShare: bonusShare,
      leaveAllowance: leaveAllowance,
      leaveShare: leaveShare,
      wageTotal: wageTotal,
      avgDaily: avgDaily,
      avgDailyWon: floorWon(avgDaily),
      ordinary: ordinary,
      effective: effective,
      effectiveWon: floorWon(effective),
      appliedOrdinary: appliedOrdinary,
      eligible: eligible,
      amount: amount,
      dailyWage: dailyWage,
      ordinaryApplied: ordinary
    };
  }

  /**
   * 실업급여(구직급여) 계산 (순수 함수)
   * @param {object} state {monthlyWage, insured, age, leave}
   * @returns {null|object}
   */
  function computeBenefit(state) {
    var s = state || {};
    var monthly = Math.max(0, Math.round(num(s.monthlyWage)));
    if (monthly <= 0) return null;

    var insured = PAY_DAYS[s.insured] ? s.insured : 'y3to5';
    var over50 = s.age === 'over50';
    var span = threeMonthDays(s.leave);
    var total3 = monthly * 3;
    var base = floorWon(total3 / span);
    var capped = Math.min(base, RULES.baseCap2026);
    var sixty = floorWon(capped * RULES.benefitRate);
    var daily = sixty;
    var lowerApplied = false;
    var upperApplied = false;

    if (daily < RULES.dailyLower2026) {
      daily = RULES.dailyLower2026;
      lowerApplied = true;
    }
    if (daily > RULES.dailyUpper2026) {
      daily = RULES.dailyUpper2026;
      upperApplied = true;
    }
    /* 기초일액이 상한을 넘어 상한액이 된 경우도 ‘상한 적용’으로 알립니다. */
    if (base > RULES.baseCap2026) upperApplied = true;

    var days = PAY_DAYS[insured][over50 ? 1 : 0];

    return {
      monthly: monthly,
      span: span,
      total3: total3,
      base: base,
      capped: capped,
      sixty: sixty,
      daily: daily,
      lowerApplied: lowerApplied,
      upperApplied: upperApplied,
      insured: insured,
      insuredLabel: INSURED_LABEL[insured],
      over50: over50,
      days: days,
      monthBenefit: daily * RULES.benefitMonthDays,
      total: daily * days,
      leave: String(s.leave || '')
    };
  }

  /* ============================ 렌더 ============================ */

  function noteItem(tag, tone, text) {
    return '<div class="tax-note"><span class="tag tag--' + esc(tone) + '">' + esc(tag) + '</span><p>' + esc(text) + '</p></div>';
  }

  function renderSeveranceNotes(r) {
    var items = [];
    if (!r.eligible) {
      items.push(noteItem('1년 미만', 'warn',
        '재직일수가 ' + comma(r.days) + '일로 1년(365일)에 미치지 못해 법정 퇴직금 지급 대상이 아닙니다. 수습기간도 계속근로기간에 포함되므로 퇴사일을 다시 확인해 보세요.'));
    } else {
      items.push(noteItem('지급 요건', 'ok',
        '계속근로기간 ' + comma(r.days) + '일로 1년 이상 요건을 충족합니다(근로자퇴직급여 보장법 제8조). 퇴직일부터 14일 안에 지급해야 하며, 당사자 합의로 기한을 늘릴 수 있습니다.'));
    }
    if (r.appliedOrdinary) {
      items.push(noteItem('통상임금', 'warn',
        '1일 평균임금(' + won(r.avgDailyWon) + ')이 입력한 1일 통상임금(' + won(r.ordinary) +
        ')보다 낮아 통상임금을 기준으로 계산했습니다(근로기준법 제2조 제1항 제6호 단서).'));
    } else {
      items.push(noteItem('통상임금', 'law',
        '평균임금이 통상임금보다 낮으면 통상임금을 평균임금으로 봅니다. 정기상여·수당이 많은 사업장은 1일 통상임금을 넣어 두 값 중 큰 쪽으로 계산되는지 확인하세요.'));
    }
    items.push(noteItem('3/12 반영', 'law',
      '상여금과 미사용 연차수당은 연간 금액의 3/12을 3개월 임금총액에 더합니다(근로기준법 시행령 제2조 제2항). 연차수당은 퇴직으로 정산되는 미사용 연차분만 넣으세요.'));
    items.push(noteItem('제외 기간', 'warn',
      '퇴직 전 3개월 안에 실제로 일하지 않은 기간(휴업·병가·무급휴직)이 있으면 그 기간과 임금을 빼고 계산해야 합니다. 이 계산기는 3개월 달력 일수 전체를 그대로 사용합니다.'));
    items.push(noteItem('중간정산', 'warn',
      '퇴직금 중간정산을 받은 적이 있다면 정산일 다음 날부터의 기간만 계산합니다. 입사일 대신 마지막 정산일을 넣어 확인하세요.'));
    items.push(noteItem('15시간 미만', 'law',
      '4주간 평균 1주 소정근로시간이 15시간 미만인 근로자는 퇴직금 지급 대상이 아닙니다(같은 법 제4조). 이 계산기는 근로시간을 묻지 않으므로 계약서로 먼저 확인하세요.'));
    return '<section class="card card--wide">' +
      '<div class="card-head"><h3>확인해 두실 사항</h3><span class="count">' + items.length + '건</span></div>' +
      '<div class="tax-notes">' + items.join('') + '</div>' +
      '<p class="stmt-note">계산 기준 ' + esc(TODAY_LABEL) + ' · 근로기준법 제2조, 같은 법 시행령 제2조, 근로자퇴직급여 보장법 제8조·시행령 제5조.</p>' +
      '</section>';
  }

  function renderSeverance(r) {
    var badge = r.eligible ? '세전 퇴직금' : '지급 대상 아님';
    var chips = [
      '재직 <b>' + comma(r.days) + '일</b>',
      '3개월 <b>' + r.span + '일</b>',
      '1일 평균임금 <b>' + won(r.avgDailyWon) + '</b>',
      r.appliedOrdinary ? '통상임금 기준' : '상여·연차 3/12 반영'
    ];

    var kpi = '<section class="card--wide" aria-label="예상 퇴직금">' +
        '<div class="kpi">' +
          '<div class="kpi-head">' +
            '<span class="kpi-label">예상 퇴직금</span>' +
            '<span class="kpi-badge">' + esc(badge) + '</span>' +
          '</div>' +
          '<p class="kpi-value">' + comma(r.amount) + '<span class="won">원</span></p>' +
          '<p class="kpi-line">1일 평균임금 ' + won(r.effectiveWon) + ' × 30일 × ' +
            comma(r.days) + '일 ÷ 365' +
            (r.eligible ? ' — 퇴직소득세를 빼기 전 금액입니다.' : ' — 1년 미만이라 법정 퇴직금은 0원입니다.') + '</p>' +
          '<ul class="kpi-chips"><li>' + chips.join('</li><li>') + '</li></ul>' +
        '</div></section>';

    var bd = '<div class="bd">' +
      '<div class="bd-row"><span class="k">최근 3개월 임금총액 <em>기본급·수당·고정수당 합계</em></span><span class="v">' + esc(won(r.payTotal)) + '</span></div>' +
      (r.bonus > 0 ? '<div class="bd-row"><span class="k">(+) 상여금 3/12 <em>연간 ' + esc(won(r.bonus)) + ' 기준</em></span><span class="v">' + esc(won(r.bonusShare)) + '</span></div>' : '') +
      (r.leaveAllowance > 0 ? '<div class="bd-row"><span class="k">(+) 연차수당 3/12 <em>연간 ' + esc(won(r.leaveAllowance)) + ' 기준</em></span><span class="v">' + esc(won(r.leaveShare)) + '</span></div>' : '') +
      '<div class="bd-row"><span class="k">(=) 3개월 임금총액</span><span class="v">' + esc(won(r.wageTotal)) + '</span></div>' +
      '<div class="bd-row"><span class="k">(÷) 3개월 총일수 <em>퇴사일 기준 3개월 달력 일수</em></span><span class="v">' + r.span + '일</span></div>' +
      '<div class="bd-row"><span class="k">(=) 1일 평균임금</span><span class="v">' + esc(won(r.avgDailyWon)) + '</span></div>' +
      (r.ordinary > 0 ? '<div class="bd-row"><span class="k">1일 통상임금 <em>입력값</em></span><span class="v">' + esc(won(r.ordinary)) + '</span></div>' : '') +
      '<div class="bd-row"><span class="k">(=) 적용 1일 임금 <em>평균임금과 통상임금 중 큰 값</em></span><span class="v">' + esc(won(r.effectiveWon)) + '</span></div>' +
      '<div class="bd-row bd-row--total"><span class="k">예상 퇴직금 (세전)</span><span class="v">' + esc(won(r.amount)) + '</span></div>' +
      '</div>';

    var list = '<div class="bd">' +
      '<div class="bd-row"><span class="k">입사일</span><span class="v">' + esc(r.hire) + '</span></div>' +
      '<div class="bd-row"><span class="k">퇴사일</span><span class="v">' + esc(r.leave) + '</span></div>' +
      '<div class="bd-row"><span class="k">재직일수 <em>퇴사일 − 입사일</em></span><span class="v">' + comma(r.days) + '일</span></div>' +
      '<div class="bd-row"><span class="k">1년 요건 (365일)</span><span class="v">' + (r.eligible ? '충족' : '미달') + '</span></div>' +
      '<div class="bd-row"><span class="k">하루치 퇴직금 적립분 <em>1일 임금 × 30 ÷ 365</em></span><span class="v">' + esc(won(r.dailyWage)) + '</span></div>' +
      '</div>';

    return '<div class="result-bar">' +
        '<ul class="result-chips">' +
          '<li class="chip-lead">' + esc(dateLabel(r.hire)) + ' 입사</li>' +
          '<li>' + comma(r.days) + '일 재직</li>' +
          '<li>' + (r.eligible ? '1년 이상' : '1년 미만') + '</li>' +
        '</ul>' +
        '<p class="period"><span>산정 기준</span>3개월 ' + r.span + '일</p>' +
      '</div>' +
      '<div class="result-grid">' +
        kpi +
        '<section class="card"><div class="card-head"><h3>평균임금 계산</h3><span class="count">1일 기준</span></div>' + bd + '</section>' +
        '<section class="card"><div class="card-head"><h3>재직 기간</h3><span class="count">자동 산정</span></div>' + list + '</section>' +
        renderSeveranceNotes(r) +
      '</div>';
  }

  function benefitDaysTable(r) {
    var rows = [
      ['lt1', '1년 미만'],
      ['y1to3', '1년 이상 ~ 3년 미만'],
      ['y3to5', '3년 이상 ~ 5년 미만'],
      ['y5to10', '5년 이상 ~ 10년 미만'],
      ['gte10', '10년 이상']
    ];
    var body = rows.map(function (row) {
      var key = row[0];
      var on = key === r.insured;
      var cell = function (idx) {
        var v = PAY_DAYS[key][idx] + '일';
        return on && idx === (r.over50 ? 1 : 0) ? '<strong>' + v + '</strong>' : v;
      };
      return '<tr class="' + (on ? 'is-total' : '') + '"><th scope="row">' + esc(row[1]) + '</th>' +
        '<td>' + cell(0) + '</td><td>' + cell(1) + '</td></tr>';
    }).join('');

    return '<div class="stmt-wrap"><table class="stmt">' +
      '<thead><tr><th scope="col">고용보험 피보험기간</th><th scope="col">50세 미만</th><th scope="col">50세 이상·장애인</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table></div>' +
      '<p class="stmt-note">고용보험법 [별표 1] 소정급여일수입니다. 이직일 당시 만 나이와 고용보험 가입기간으로 정해지며, 선택한 조합은 <strong>' +
      esc(r.insuredLabel) + ' · ' + (r.over50 ? '50세 이상·장애인' : '50세 미만') + ' → ' + r.days + '일</strong>입니다.</p>';
  }

  function renderBenefitNotes(r) {
    var items = [];
    if (r.lowerApplied) {
      items.push(noteItem('하한 적용', 'ok',
        '평균임금의 60%(' + won(r.sixty) + ')가 2026년 하한액 ' + won(RULES.dailyLower2026) +
        '보다 낮아 하한액으로 올렸습니다. 하한액은 최저임금 ' + won(RULES.minWage2026) + ' × 80% × 8시간입니다.'));
    } else if (r.upperApplied) {
      items.push(noteItem('상한 적용', 'ok',
        '기초일액(' + won(r.base) + ')이 2026년 상한 ' + won(RULES.baseCap2026) +
        '을 넘어, 상한액 ' + won(RULES.dailyUpper2026) + '(기초일액 상한의 60%)으로 맞췄습니다.'));
    } else {
      items.push(noteItem('60% 적용', 'law',
        '기초일액 ' + won(r.capped) + '의 60%인 ' + won(r.sixty) + '를 그대로 적용했습니다. 상한 ' +
        won(RULES.dailyUpper2026) + '과 하한 ' + won(RULES.dailyLower2026) + ' 사이에 들어옵니다.'));
    }
    items.push(noteItem('2026년 기준', 'law',
      '2026년 1월 1일 이후 이직자 기준입니다. 2025년 12월 31일 이전에 이직했다면 종전 상한액 ' +
      won(RULES.dailyUpperBefore2026) + '이 적용됩니다.'));
    items.push(noteItem('수급 요건', 'warn',
      '이직일 이전 18개월 중 피보험단위기간이 180일 이상이어야 하고, 권고사직·계약만료처럼 비자발적 이직이어야 합니다. 자진 퇴사는 원칙적으로 수급 대상이 아닙니다.'));
    items.push(noteItem('수급기간', 'warn',
      '구직급여는 이직일 다음 날부터 12개월 안에 받아야 하며, 그 안에 다 받지 못한 일수는 소멸합니다. 재취업하면 남은 일수는 지급되지 않습니다.'));
    items.push(noteItem('단시간 근로', 'warn',
      '1일 소정근로시간이 8시간보다 짧으면 하한액도 그 시간 기준(최저임금 × 80% × 소정근로시간)으로 낮아집니다. 이 계산기는 8시간 기준입니다.'));
    items.push(noteItem('지급 방식', 'law',
      '구직급여는 원칙적으로 7일 단위(실업인정)로 지급합니다. 아래 월 예상액은 30일을 곱한 참고값입니다.'));
    return '<section class="card card--wide">' +
      '<div class="card-head"><h3>수급 전 확인사항</h3><span class="count">' + items.length + '건</span></div>' +
      '<div class="tax-notes">' + items.join('') + '</div>' +
      '<p class="stmt-note">계산 기준 ' + esc(TODAY_LABEL) + ' · 고용보험법 제45조·제46조·제50조 및 [별표 1], 같은 법 시행령 제68조, 2026년 적용 최저임금 고시(시급 10,320원).</p>' +
      '</section>';
  }

  function renderBenefit(r) {
    var chips = [
      (r.over50 ? '50세 이상·장애인' : '50세 미만'),
      '피보험 <b>' + esc(r.insuredLabel) + '</b>',
      '소정급여일수 <b>' + r.days + '일</b>',
      '2026년 기준'
    ];

    var kpi = '<section class="card--wide" aria-label="1일 구직급여">' +
        '<div class="kpi">' +
          '<div class="kpi-head">' +
            '<span class="kpi-label">1일 구직급여</span>' +
            '<span class="kpi-badge">' + r.days + '일 수급</span>' +
          '</div>' +
          '<p class="kpi-value">' + comma(r.daily) + '<span class="won">원</span></p>' +
          '<p class="kpi-line">기초일액 ' + won(r.capped) + ' × 60% = ' + won(r.sixty) +
            ' → 상한 ' + won(RULES.dailyUpper2026) + ' · 하한 ' + won(RULES.dailyLower2026) + ' 적용</p>' +
          '<ul class="kpi-chips"><li>' + chips.join('</li><li>') + '</li></ul>' +
        '</div></section>';

    var bd = '<div class="bd">' +
      '<div class="bd-row"><span class="k">퇴직 전 3개월 평균 월급</span><span class="v">' + esc(won(r.monthly)) + '</span></div>' +
      '<div class="bd-row"><span class="k">(=) 3개월 임금총액 <em>월급 × 3</em></span><span class="v">' + esc(won(r.total3)) + '</span></div>' +
      '<div class="bd-row"><span class="k">(÷) 3개월 총일수</span><span class="v">' + r.span + '일</span></div>' +
      '<div class="bd-row"><span class="k">(=) 기초일액 <em>1일 평균임금</em></span><span class="v">' + esc(won(r.base)) + '</span></div>' +
      '<div class="bd-row"><span class="k">기초일액 상한 적용 <em>2026년 ' + esc(won(RULES.baseCap2026)) + '</em></span><span class="v">' + esc(won(r.capped)) + '</span></div>' +
      '<div class="bd-row"><span class="k">(×) 60%</span><span class="v">' + esc(won(r.sixty)) + '</span></div>' +
      '<div class="bd-row"><span class="k">상한액 / 하한액</span><span class="v">' + esc(won(RULES.dailyUpper2026)) + ' / ' + esc(won(RULES.dailyLower2026)) + '</span></div>' +
      '<div class="bd-row bd-row--total"><span class="k">1일 구직급여</span><span class="v">' + esc(won(r.daily)) + '</span></div>' +
      '</div>';

    var sum = '<div class="bd">' +
      '<div class="bd-row"><span class="k">월 예상 수령액 <em>30일 기준</em></span><span class="v">' + esc(won(r.monthBenefit)) + '</span></div>' +
      '<div class="bd-row"><span class="k">소정급여일수</span><span class="v">' + r.days + '일</span></div>' +
      '<div class="bd-row bd-row--total"><span class="k">총 예상 수령액</span><span class="v">' + esc(won(r.total)) + '</span></div>' +
      '<div class="bd-row bd-row--zero"><span class="k">퇴직금과 별개 <em>두 제도는 각각 신청합니다</em></span><span class="v">—</span></div>' +
      '</div>';

    return '<div class="result-bar">' +
        '<ul class="result-chips">' +
          '<li class="chip-lead">1일 ' + esc(won(r.daily)) + '</li>' +
          '<li>' + r.days + '일 수급</li>' +
          '<li>총 ' + esc(won(r.total)) + '</li>' +
        '</ul>' +
        '<p class="period"><span>수급기간</span>이직일부터 12개월</p>' +
      '</div>' +
      '<div class="result-grid">' +
        kpi +
        '<section class="card"><div class="card-head"><h3>구직급여일액 계산</h3><span class="count">1일 기준</span></div>' + bd + '</section>' +
        '<section class="card"><div class="card-head"><h3>예상 수령액</h3><span class="count">' + r.days + '일</span></div>' + sum + '</section>' +
        '<section class="card card--wide"><div class="card-head"><h3>소정급여일수</h3><span class="count">별표 1</span></div>' + benefitDaysTable(r) + '</section>' +
        renderBenefitNotes(r) +
      '</div>';
  }

  /* ============================ 복사 문구 ============================ */

  function buildSeveranceText(r) {
    var lines = [];
    lines.push('[퇴직금 계산 결과]');
    lines.push('· 입사일 ' + r.hire + ' / 퇴사일 ' + r.leave + ' (재직 ' + comma(r.days) + '일)');
    lines.push('· 최근 3개월 임금총액 ' + won(r.wageTotal) +
      ' (기본 ' + won(r.payTotal) + (r.bonus > 0 ? ' + 상여 3/12 ' + won(r.bonusShare) : '') +
      (r.leaveAllowance > 0 ? ' + 연차수당 3/12 ' + won(r.leaveShare) : '') + ')');
    lines.push('· 3개월 총일수 ' + r.span + '일');
    lines.push('· 1일 평균임금 ' + won(r.avgDailyWon) + (r.appliedOrdinary ? ' → 통상임금 ' + won(r.ordinary) + ' 적용' : ''));
    lines.push('· 적용 1일 임금 ' + won(r.effectiveWon));
    lines.push('· 예상 퇴직금(세전) ' + won(r.amount) + (r.eligible ? '' : ' (1년 미만 — 지급 대상 아님)'));
    lines.push('');
    lines.push('※ 산식: 1일 평균임금 × 30일 × 재직일수 ÷ 365 (근로자퇴직급여 보장법 제8조, 시행령 제5조)');
    lines.push('※ 상여금·연차수당은 연간액의 3/12 반영 (근로기준법 시행령 제2조 제2항)');
    lines.push('※ 계산 기준 ' + TODAY_LABEL + ' · 참고용이며 퇴직소득세·중간정산은 반영하지 않았습니다.');
    return lines.join('\n');
  }

  function buildBenefitText(r) {
    var lines = [];
    lines.push('[실업급여(구직급여) 계산 결과]');
    lines.push('· 이직일 기준 연령: ' + (r.over50 ? '50세 이상 또는 장애인' : '50세 미만'));
    lines.push('· 고용보험 피보험기간: ' + r.insuredLabel + ' → 소정급여일수 ' + r.days + '일');
    lines.push('· 퇴직 전 3개월 평균 월급 ' + won(r.monthly) + ' (3개월 총일수 ' + r.span + '일)');
    lines.push('· 기초일액(1일 평균임금) ' + won(r.base) + ' → 상한 적용 ' + won(r.capped));
    lines.push('· 60% 계산액 ' + won(r.sixty) +
      (r.lowerApplied ? ' → 하한액 적용' : (r.upperApplied ? ' → 상한액 적용' : '')));
    lines.push('· 1일 구직급여 ' + won(r.daily));
    lines.push('· 월 예상(30일) ' + won(r.monthBenefit));
    lines.push('· 총 예상 수령액(' + r.days + '일) ' + won(r.total));
    lines.push('');
    lines.push('※ 상한 ' + won(RULES.dailyUpper2026) + ' / 하한 ' + won(RULES.dailyLower2026) + ' — 2026년 1월 1일 이후 이직자 기준');
    lines.push('※ 근거: 고용보험법 제45조·제46조·제50조 및 [별표 1], 같은 법 시행령 제68조, 2026년 최저임금 ' + won(RULES.minWage2026));
    lines.push('※ 계산 기준 ' + TODAY_LABEL + ' · 실제 수급 여부는 고용센터 심사로 정해집니다.');
    return lines.join('\n');
  }

  /* 테스트용 내보내기 (브라우저에서는 무시됨) */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      RULES: RULES,
      PAY_DAYS: PAY_DAYS,
      INSURED_LABEL: INSURED_LABEL,
      num: num,
      comma: comma,
      won: won,
      floorWon: floorWon,
      parseISO: parseISO,
      daysBetween: daysBetween,
      addMonthsUTC: addMonthsUTC,
      threeMonthDays: threeMonthDays,
      tenureDays: tenureDays,
      computeSeverance: computeSeverance,
      computeBenefit: computeBenefit,
      renderSeverance: renderSeverance,
      renderBenefit: renderBenefit,
      buildSeveranceText: buildSeveranceText,
      buildBenefitText: buildBenefitText
    };
  }

  /* ======================================================================
     3. 화면 연결
     ====================================================================== */

  if (typeof document === 'undefined') return;

  var els = {};
  var toastTimer = null;
  var sevHtml = '';
  var benHtml = '';

  function $(sel) { return document.querySelector(sel); }
  function $all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function formatMoneyInput(input) {
    var digits = input.value.replace(/[^0-9]/g, '').slice(0, 9);
    input.value = digits ? comma(Number(digits)) : '';
  }

  function selectedRadio(name, fallback) {
    var input = document.querySelector('input[name="' + name + '"]:checked');
    return input ? input.value : fallback;
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 3200);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(area);
    return ok;
  }

  function updateChips() {
    $all('.opt').forEach(function (label) {
      var input = label.querySelector('input');
      if (!input) return;
      var state = label.querySelector('.opt-state');
      label.classList.toggle('is-selected', input.checked);
      if (state) state.textContent = input.checked ? '선택됨' : '선택';
    });
  }

  function updateTenureHint() {
    if (!els.tenureOut) return;
    var days = tenureDays(els.hireDate.value, els.leaveDate.value);
    if (days === null) {
      els.tenureOut.textContent = '입사일과 퇴사일을 넣으면 재직일수가 자동으로 계산됩니다.';
      return;
    }
    if (days < 0) {
      els.tenureOut.textContent = '퇴사일이 입사일보다 빠릅니다. 날짜를 확인해 주세요.';
      return;
    }
    els.tenureOut.innerHTML = '재직 <strong>' + comma(days) + '일</strong> · 1년 요건 ' +
      (days >= RULES.minTenureDays ? '충족' : '미달');
  }

  function update() {
    updateChips();
    updateTenureHint();

    var leave = els.leaveDate.value;

    var sev = computeSeverance({
      hire: els.hireDate.value,
      leave: leave,
      payTotal: els.payTotal.value,
      bonus: els.bonus.value,
      leaveAllowance: els.leaveAllowance.value,
      ordinaryWage: els.ordinaryWage.value
    });

    if (!sev || sev.error) {
      els.sevEmpty.hidden = false;
      if (sevHtml !== '') {
        els.sevBody.innerHTML = '';
        sevHtml = '';
      }
      if (sev && sev.error === 'order') {
        els.sevEmptySub.textContent = '퇴사일이 입사일보다 빠릅니다. 날짜를 다시 확인해 주세요.';
      } else if (sev && sev.error === 'empty-date') {
        els.sevEmptySub.textContent = '입사일과 퇴사일을 모두 입력해 주세요.';
      } else {
        els.sevEmptySub.textContent = '최근 3개월 임금총액을 입력하면 퇴직금이 계산됩니다.';
      }
      els.sevLead.textContent = '입사일·퇴사일과 3개월 임금총액을 넣으면 예상 퇴직금이 표시됩니다.';
    } else {
      els.sevEmpty.hidden = true;
      var html = renderSeverance(sev);
      if (html !== sevHtml) {
        els.sevBody.innerHTML = html;
        sevHtml = html;
      }
      els.sevLead.textContent = '재직 ' + comma(sev.days) + '일 · 1일 평균임금 ' + won(sev.effectiveWon) +
        ' — 예상 퇴직금 ' + won(sev.amount) + (sev.eligible ? ' (세전)' : ' (1년 미만)');
    }

    var ben = computeBenefit({
      monthlyWage: els.avgMonthly.value,
      insured: selectedRadio('insured', 'y3to5'),
      age: selectedRadio('age', 'under50'),
      leave: leave
    });

    if (!ben) {
      els.benEmpty.hidden = false;
      if (benHtml !== '') {
        els.benBody.innerHTML = '';
        benHtml = '';
      }
      els.benLead.textContent = '퇴직 전 3개월 평균 월급을 넣으면 예상 수급액이 표시됩니다.';
    } else {
      els.benEmpty.hidden = true;
      var html2 = renderBenefit(ben);
      if (html2 !== benHtml) {
        els.benBody.innerHTML = html2;
        benHtml = html2;
      }
      els.benLead.textContent = '1일 ' + won(ben.daily) + ' × ' + ben.days + '일 — 총 예상 ' + won(ben.total) +
        ' (' + (ben.over50 ? '50세 이상·장애인' : '50세 미만') + ' · ' + ben.insuredLabel + ')';
    }
  }

  function currentSeverance() {
    return computeSeverance({
      hire: els.hireDate.value,
      leave: els.leaveDate.value,
      payTotal: els.payTotal.value,
      bonus: els.bonus.value,
      leaveAllowance: els.leaveAllowance.value,
      ordinaryWage: els.ordinaryWage.value
    });
  }

  function currentBenefit() {
    return computeBenefit({
      monthlyWage: els.avgMonthly.value,
      insured: selectedRadio('insured', 'y3to5'),
      age: selectedRadio('age', 'under50'),
      leave: els.leaveDate.value
    });
  }

  function handleCopy(kind) {
    var text = '';
    if (kind === 'sev') {
      var r = currentSeverance();
      if (!r || r.error) {
        showToast('입사일·퇴사일과 3개월 임금총액을 먼저 입력해 주세요.');
        return;
      }
      text = buildSeveranceText(r);
    } else {
      var b = currentBenefit();
      if (!b) {
        showToast('퇴직 전 3개월 평균 월급을 먼저 입력해 주세요.');
        return;
      }
      text = buildBenefitText(b);
    }
    copyText(text).then(function (ok) {
      showToast(ok ? (kind === 'sev' ? '퇴직금 계산 결과를 복사했습니다.' : '실업급여 계산 결과를 복사했습니다.')
        : '복사가 되지 않았습니다. 화면의 내용을 길게 눌러 직접 복사해 주세요.');
    });
  }

  function fillThreeMonths() {
    var monthly = Math.max(0, Math.round(num(els.monthlyWage.value)));
    if (!monthly) {
      showToast('월급을 먼저 입력해 주세요.');
      return;
    }
    els.payTotal.value = comma(monthly * 3);
    showToast('최근 3개월 급여 총액을 ' + won(monthly * 3) + '으로 채웠습니다.');
    update();
  }

  function resetAll() {
    els.hireDate.value = '2023-03-02';
    els.leaveDate.value = '2026-11-30';
    els.payTotal.value = comma(9000000);
    els.monthlyWage.value = comma(3000000);
    els.bonus.value = comma(3000000);
    els.leaveAllowance.value = comma(600000);
    els.ordinaryWage.value = '0';
    els.avgMonthly.value = comma(3400000);
    var insuredDefault = document.querySelector('input[name="insured"][value="y3to5"]');
    if (insuredDefault) insuredDefault.checked = true;
    var ageDefault = document.querySelector('input[name="age"][value="under50"]');
    if (ageDefault) ageDefault.checked = true;
    update();
    showToast('기본값으로 되돌렸습니다.');
  }

  function init() {
    els.hireDate = document.getElementById('hire-date');
    els.leaveDate = document.getElementById('leave-date');
    els.tenureOut = document.getElementById('tenure-out');
    els.monthlyWage = document.getElementById('monthly-wage');
    els.payTotal = document.getElementById('pay-total');
    els.bonus = document.getElementById('bonus');
    els.leaveAllowance = document.getElementById('leave-allowance');
    els.ordinaryWage = document.getElementById('ordinary-wage');
    els.avgMonthly = document.getElementById('avg-monthly');
    els.sevBody = document.getElementById('sev-body');
    els.sevEmpty = document.getElementById('sev-empty');
    els.sevEmptySub = document.getElementById('sev-empty-sub');
    els.sevLead = document.getElementById('sev-lead');
    els.benBody = document.getElementById('ben-body');
    els.benEmpty = document.getElementById('ben-empty');
    els.benLead = document.getElementById('ben-lead');
    els.toast = document.getElementById('toast');
    els.sevForm = document.getElementById('sev-form');
    els.benForm = document.getElementById('ben-form');

    if (!els.sevBody || !els.benBody) return;

    var moneyInputs = [els.payTotal, els.monthlyWage, els.bonus, els.leaveAllowance,
      els.ordinaryWage, els.avgMonthly];
    moneyInputs.forEach(function (input) {
      if (!input) return;
      input.addEventListener('input', function () { formatMoneyInput(input); update(); });
      input.addEventListener('change', function () { formatMoneyInput(input); update(); });
    });

    [els.hireDate, els.leaveDate].forEach(function (input) {
      if (!input) return;
      input.addEventListener('input', update);
      input.addEventListener('change', update);
    });

    [els.sevForm, els.benForm].forEach(function (form) {
      if (!form) return;
      form.addEventListener('submit', function (event) { event.preventDefault(); });
      form.addEventListener('change', update);
    });

    var fillBtn = document.getElementById('fill-three');
    if (fillBtn) fillBtn.addEventListener('click', fillThreeMonths);

    var resetBtn = document.getElementById('reset-btn');
    if (resetBtn) resetBtn.addEventListener('click', resetAll);

    $all('[data-avg]').forEach(function (button) {
      button.addEventListener('click', function () {
        els.avgMonthly.value = comma(Number(button.getAttribute('data-avg')));
        update();
      });
    });

    var sevCopy = document.getElementById('sev-copy');
    if (sevCopy) sevCopy.addEventListener('click', function () { handleCopy('sev'); });

    var benCopy = document.getElementById('ben-copy');
    if (benCopy) benCopy.addEventListener('click', function () { handleCopy('ben'); });

    var sevPrint = document.getElementById('sev-print');
    if (sevPrint) sevPrint.addEventListener('click', function () { window.print(); });

    update();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

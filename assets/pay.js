/* ==========================================================================
   생활도구허브 — 일용직·알바 급여·세금 계산기 (도구 3)
   정적 호스팅용 스크립트 (외부 라이브러리 없음)

   구성
   1) 계산 규칙 상수 (소득세법·지방세법·근로기준법, 2026-11-28 기준)
   2) 순수 함수 (일별 세액, 정산 계산, 주휴수당, 결과 렌더, 명세서 문구)
   3) 화면 연결 (init)

   ※ 계산 범위: 지급액·원천징수(소득세·지방소득세)·소개수수료·기타 공제,
     알바 주휴수당 참고 계산. 4대보험과 신고 대행은 포함하지 않습니다.
   ※ 모든 계산은 브라우저 안에서만 이루어지며 어디에도 저장하지 않습니다.
   ========================================================================== */
(function () {
  'use strict';

  /* ======================================================================
     1. 규칙 상수
     ====================================================================== */

  var RULES = {
    /* 소득세법 제47조 제2항 — 일용근로자 1일 근로소득공제 15만원 */
    dayDeduction: 150000,
    /* 소득세법 제129조 제1항 제4호 — 일용근로소득 원천징수세율 6% */
    withholdingRate: 0.06,
    /* 소득세법 제59조 제3항 — 산출세액의 55% 근로소득세액공제 */
    creditRate: 0.55,
    /* 지방세법 제103조의13 제1항 — 소득세의 10% 개인지방소득세 특별징수 */
    localRate: 0.1,
    /* 소득세법 제86조 제1호 — 1,000원 미만 소액부징수 */
    smallAmount: 1000,
    /* 사업소득(인적용역) — 소득세 3% + 지방소득세 0.3% */
    businessRate: 0.03,
    /* 국내유료직업소개요금 등 고시 — 구인자 30% (건설일용 10%), 구직자 1% */
    capOwner: 30,
    capOwnerConstruction: 10,
    capWorker: 1,
    standardHours: 8,
    /* 주휴수당 — 근로기준법 제55조, 시행령 제30조 */
    minWeeklyHours: 15,
    standardWeek: 40,
    weeksPerMonth: 4.345,
    /* 2026년 적용 최저임금 (고용노동부 고시 제2025-47호) */
    minWage2026: 10320
  };

  var TAX_LABEL = {
    daily: '일용근로소득 원천징수',
    business: '사업소득 3.3%',
    none: '비과세 · 세전 그대로'
  };

  var TAX_RATE_LABEL = {
    daily: '일용 2.7%',
    business: '사업소득 3.3%',
    none: '비과세'
  };

  var BASIS_LABEL = {
    lump: '일괄 지급',
    daily: '일별 지급'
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

  function clamp(n, min, max) {
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function floorWon(n) {
    return Math.floor(n + 1e-7);
  }

  function floor10(n) {
    return Math.floor(n / 10 + 1e-7) * 10;
  }

  function comma(n) {
    var rounded = Math.round(Number(n) || 0);
    return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function won(n) {
    return comma(n) + '원';
  }

  function neg(n) {
    var v = Math.round(Number(n) || 0);
    return v > 0 ? '-' + comma(v) + '원' : '0원';
  }

  function shareNum(s) {
    return Math.round(Number(s) * 100) / 100;
  }

  function shareLabel(s) {
    var v = shareNum(s);
    return (Number.isInteger(v) ? v.toFixed(1) : String(v)) + '공수';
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

  function shortDate(iso) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(iso || '').trim());
    if (!m) return '';
    return Number(m[2]) + '/' + Number(m[3]);
  }

  /**
   * 하루치 일용근로소득 세액 (순수 함수)
   * 소득세법 제47조(1일 15만원 공제) · 제129조(6%) · 제59조(55% 세액공제) · 제86조(소액부징수)
   * @param {number} grossTaxable 그날 과세 지급액(원)
   * @returns {{gross:number,deduction:number,base:number,computed:number,credit:number,incomeTax:number}}
   */
  function dailyStep(grossTaxable) {
    var gross = Math.max(0, Math.round(Number(grossTaxable) || 0));
    var deduction = Math.min(gross, RULES.dayDeduction);
    var base = Math.max(0, gross - deduction);
    var computed = floorWon(base * RULES.withholdingRate);
    var incomeTax = floorWon(base * RULES.withholdingRate * (1 - RULES.creditRate));
    return {
      gross: gross,
      deduction: deduction,
      base: base,
      computed: computed,
      credit: computed - incomeTax,
      incomeTax: incomeTax
    };
  }

  /** 하루치 사업소득(3%) 세액 (순수 함수) */
  function businessStep(grossTaxable) {
    var gross = Math.max(0, Math.round(Number(grossTaxable) || 0));
    var incomeTax = floorWon(gross * RULES.businessRate);
    return {
      gross: gross,
      deduction: 0,
      base: gross,
      computed: incomeTax,
      credit: 0,
      incomeTax: incomeTax
    };
  }

  function stepFor(taxMode, grossTaxable) {
    if (taxMode === 'business') return businessStep(grossTaxable);
    if (taxMode === 'daily') return dailyStep(grossTaxable);
    return {
      gross: Math.max(0, Math.round(Number(grossTaxable) || 0)),
      deduction: 0, base: 0, computed: 0, credit: 0, incomeTax: 0
    };
  }

  /**
   * 지급 단위별 원천징수 합계
   * 소액부징수는 실제 지급 단위(일별/일괄)의 소득자별 합계 기준으로 판단합니다.
   * (국세청: 일당을 한꺼번에 지급하는 경우 일별 세액 합계액으로 판단)
   */
  function settleTax(days, taxMode, payBasis) {
    var groups = [];
    if (payBasis === 'daily') {
      days.forEach(function (d) { groups.push([d]); });
    } else {
      groups.push(days);
    }

    var incomeTax = 0;
    var localTax = 0;
    var rawIncome = 0;
    var exempted = 0;

    groups.forEach(function (group) {
      var raw = 0;
      group.forEach(function (d) {
        raw += stepFor(taxMode, d.gross).incomeTax;
      });
      rawIncome += raw;
      var collected = raw;
      if (taxMode === 'daily' && raw > 0 && raw < RULES.smallAmount) {
        collected = 0;
        exempted += raw;
      }
      incomeTax += collected;
      if (taxMode !== 'none') localTax += floor10(collected * RULES.localRate);
    });

    return {
      rawIncome: rawIncome,
      incomeTax: incomeTax,
      localTax: localTax,
      taxTotal: incomeTax + localTax,
      exempted: exempted
    };
  }

  /**
   * 입력 상태 → 정산 결과 (순수 함수)
   * @param {object} state
   * @returns {null|object}
   */
  function compute(state) {
    var s = state || {};
    var dayWage = Math.max(0, Math.round(num(s.dayWage)));
    var taxMode = TAX_LABEL[s.tax] ? s.tax : 'daily';
    var payBasis = s.payBasis === 'daily' ? 'daily' : 'lump';
    var mode = s.mode === 'daily' ? 'daily' : 'simple';
    var shareVal = clamp(shareNum(num(s.share) || 1), 0.1, 4);
    var dayCount = clamp(Math.round(num(s.days) || 1), 1, 31);
    var nonTaxPerDay = Math.max(0, Math.round(num(s.nonTax)));
    var otherDeduction = Math.max(0, Math.round(num(s.otherDed)));
    var feePercent = clamp(Number(num(s.feePercent)), 0, 50);

    var days = [];
    if (mode === 'daily') {
      (s.rows || []).forEach(function (row) {
        var share = clamp(shareNum(num(row.share)), 0, 4);
        if (!(share > 0)) return;
        days.push({ date: String(row.date || ''), share: share, gross: Math.round(dayWage * share) });
      });
    } else {
      for (var i = 0; i < dayCount; i += 1) {
        days.push({ date: '', share: shareVal, gross: Math.round(dayWage * shareVal) });
      }
    }

    if (!dayWage || !days.length) return null;

    days.forEach(function (d) {
      d.nonTax = nonTaxPerDay;
      d.grossTotal = d.gross + d.nonTax;
    });

    var grossTaxable = 0;
    var nonTaxTotal = 0;
    var totalShare = 0;
    days.forEach(function (d) {
      grossTaxable += d.gross;
      nonTaxTotal += d.nonTax;
      totalShare += d.share;
    });
    totalShare = shareNum(totalShare);
    var grossTotal = grossTaxable + nonTaxTotal;

    var tax = settleTax(days, taxMode, payBasis);

    var feeAmount = floorWon(grossTotal * feePercent / 100);
    var netPay = grossTotal - tax.taxTotal - feeAmount - otherDeduction;

    /* 1일 기준(대표값) */
    var uniform = days.every(function (d) { return d.gross === days[0].gross; });
    var repGross = uniform ? days[0].gross : Math.round(grossTaxable / days.length);
    var rep = stepFor(taxMode, repGross);
    var repIncomeTax = rep.incomeTax;
    var repExempted = 0;
    if (taxMode === 'daily' && payBasis === 'daily' && repIncomeTax > 0 && repIncomeTax < RULES.smallAmount) {
      repExempted = repIncomeTax;
      repIncomeTax = 0;
    }
    var repLocalTax = taxMode === 'none' ? 0 : floor10(repIncomeTax * RULES.localRate);
    var repGrossTotal = repGross + nonTaxPerDay;

    /* 합계 기준 세액 구조 (표 누적 열) */
    var sumComputed = 0;
    var sumCredit = 0;
    var sumBase = 0;
    var sumDeduction = 0;
    days.forEach(function (d) {
      var st = stepFor(taxMode, d.gross);
      sumComputed += st.computed;
      sumCredit += st.credit;
      sumBase += st.base;
      sumDeduction += st.deduction;
    });

    var warnings = [];
    if (taxMode === 'business') {
      warnings.push({
        tag: '구분',
        tone: 'warn',
        text: '사업소득 3.3%는 사업자등록이 있는 프리랜서·인적용역 계약에 적용하는 방식입니다. 근로계약에 따라 일당·시간급으로 일하는 일용근로자라면 일용근로소득 원천징수(15만 원 공제 후 2.7%)가 맞습니다.'
      });
    }
    if (tax.exempted > 0) {
      warnings.push({
        tag: '소액부징수',
        tone: 'ok',
        text: '지급 단위 소득세가 1,000원 미만이라 ' + won(tax.exempted) + '을 징수하지 않았습니다(소득세법 제86조). 지급 방식을 ‘일별 지급’으로 바꾸면 날마다 따로 판단합니다.'
      });
    }
    if (taxMode === 'daily' && repExempted > 0) {
      warnings.push({
        tag: '소액부징수',
        tone: 'ok',
        text: '하루치 소득세가 1,000원 미만(' + won(repExempted) + ')이라 매일 지급하면 그날 세금은 0원입니다. 일당이 약 187,000원 이하일 때 해당합니다.'
      });
    }
    if (taxMode === 'daily' && rep.base === 0 && nonTaxPerDay === 0) {
      warnings.push({
        tag: '15만원 이하',
        tone: 'ok',
        text: '1일 지급액이 15만 원 이하라 근로소득공제로 전액 빠지고 소득세가 0원입니다. 그래도 일용근로소득 지급명세서는 제출 대상입니다.'
      });
    }
    if (feePercent > RULES.capOwnerConstruction) {
      warnings.push({
        tag: '수수료 상한',
        tone: 'warn',
        text: '소개수수료 ' + feePercent + '%는 건설일용 구인자 상한(10%)을 넘습니다. 일반 구인자는 30% 이하이지만, 건설일용은 10% 이하이고 구직자에게 직접 받는 요금은 1% 이하(사전 서면계약)입니다.'
      });
    } else if (feePercent > RULES.capWorker) {
      warnings.push({
        tag: '수수료 근거',
        tone: 'law',
        text: '구직자에게 직접 받는 소개요금 상한은 1% 이하입니다. 1%를 넘는 ' + feePercent + '%를 임금에서 빼려면 구인자 부담 요금을 대리수령 동의서로 받는 구조여야 합니다(건설일용 10% 이내).'
      });
    }
    if (nonTaxPerDay > 0) {
      warnings.push({
        tag: '비과세',
        tone: 'warn',
        text: '비과세 수당은 식대 월 20만 원 한도 등 법정 요건을 갖춘 금액만 비과세입니다. 요건을 넘는 금액은 과세 지급액에 더해 다시 계산해야 합니다.'
      });
    }
    if (otherDeduction > 0) {
      warnings.push({
        tag: '공제 근거',
        tone: 'warn',
        text: '임금은 전액 지급이 원칙이고, 공제는 법령이나 단체협약에 근거가 있을 때만 가능합니다(근로기준법 제43조). 장비·숙식 공제는 근거 서류를 남겨 두세요.'
      });
    }

    var cautions = [
      {
        tag: '전환',
        tone: 'law',
        text: '같은 고용주에게 3개월(건설공사는 1년) 이상 계속 고용되면 일용근로자가 아니라 일반근로자입니다. 그때는 근로소득 간이세액표로 원천징수하고 연말정산 대상이 되며 4대보험 요건도 달라집니다.'
      },
      {
        tag: '신고',
        tone: 'law',
        text: '일용근로소득 지급명세서는 지급일이 속하는 달의 다음 달 말일까지 홈택스에서 제출합니다. 세금이 0원이어도 제출 대상입니다.'
      },
      {
        tag: '4대보험',
        tone: 'warn',
        text: '이 계산에는 고용보험·산재보험 등 4대보험이 포함되지 않았습니다. 일용근로자의 가입 요건은 업종·근로일수에 따라 달라 근로복지공단 확인이 필요합니다.'
      }
    ];

    return {
      mode: mode,
      dayWage: dayWage,
      share: shareVal,
      dayCount: days.length,
      totalShare: totalShare,
      uniform: uniform,
      tax: taxMode,
      taxLabel: TAX_LABEL[taxMode],
      taxRateLabel: TAX_RATE_LABEL[taxMode],
      payBasis: payBasis,
      basisLabel: BASIS_LABEL[payBasis],
      nonTaxPerDay: nonTaxPerDay,
      otherDeduction: otherDeduction,
      feePercent: feePercent,
      feeAmount: feeAmount,
      days: days,
      grossTaxable: grossTaxable,
      nonTaxTotal: nonTaxTotal,
      grossTotal: grossTotal,
      sumBase: sumBase,
      sumDeduction: sumDeduction,
      sumComputed: sumComputed,
      sumCredit: sumCredit,
      rawIncome: tax.rawIncome,
      incomeTax: tax.incomeTax,
      localTax: tax.localTax,
      taxTotal: tax.taxTotal,
      exempted: tax.exempted,
      netPay: netPay,
      rep: {
        gross: repGross,
        deduction: rep.deduction,
        base: rep.base,
        computed: rep.computed,
        credit: rep.credit,
        incomeTaxRaw: rep.incomeTax,
        exempted: repExempted,
        incomeTax: repIncomeTax,
        localTax: repLocalTax,
        nonTax: nonTaxPerDay,
        grossTotal: repGrossTotal,
        net: repGrossTotal - repIncomeTax - repLocalTax
      },
      warnings: warnings,
      cautions: cautions,
      workerName: String(s.workerName || '').trim(),
      siteName: String(s.siteName || '').trim()
    };
  }

  /* ---------------------------------------------------------------------
     주휴수당 참고 계산 (근로기준법 제55조 · 시행령 제30조)
     - 조건: 4주 평균 1주 소정근로시간 15시간 이상 + 그 주 소정근로일 개근
     - 주 40시간 미만: (1주 소정근로시간 ÷ 40) × 8시간 × 시급
     - 주 40시간 이상: 8시간 × 시급
     --------------------------------------------------------------------- */
  function weeklyHoliday(state) {
    var s = state || {};
    var hourly = Math.max(0, Math.round(num(s.hourly)));
    var hours = Number(String(s.hours === undefined || s.hours === null ? '' : s.hours).replace(/[^0-9.]/g, '')) || 0;
    if (hours > 168) hours = 168;
    hours = Math.round(hours * 100) / 100;
    var eligible = hourly > 0 && hours >= RULES.minWeeklyHours;
    var paidHours = 0;
    if (eligible) paidHours = hours >= RULES.standardWeek ? 8 : (hours / RULES.standardWeek) * 8;
    var amount = floorWon(paidHours * hourly);
    var weeklyWorkPay = floorWon(hourly * hours);
    return {
      hourly: hourly,
      hours: hours,
      eligible: eligible,
      paidHours: shareNum(paidHours),
      amount: amount,
      monthly: floor10(amount * RULES.weeksPerMonth),
      weeklyTotal: weeklyWorkPay + amount,
      belowMinWage: hourly > 0 && hourly < RULES.minWage2026
    };
  }

  function hoursText(n) {
    var v = Math.round(Number(n) * 100) / 100;
    return String(v).replace(/\.0$/, '');
  }

  function renderWeekly(w) {
    if (!w || !w.hourly || !w.hours) {
      return '<p class="weekly-empty">시급과 1주 소정근로시간을 넣으면 주휴수당을 계산합니다.</p>';
    }
    if (!w.eligible) {
      return '<div class="weekly-kpi is-off">' +
          '<span class="weekly-k">주휴수당</span>' +
          '<strong class="weekly-v">0원</strong>' +
          '<em class="weekly-sub">1주 소정근로시간 ' + esc(hoursText(w.hours)) + '시간 — 15시간 미만</em>' +
        '</div>' +
        '<ul class="weekly-list">' +
          '<li><span>주급(근로분만)</span><b>' + esc(won(w.hourly * w.hours)) + '</b></li>' +
        '</ul>' +
        '<p class="weekly-note">주 15시간 미만이면 주휴수당이 발생하지 않습니다. 4주 평균으로 판단하므로 한 주만 15시간을 넘긴 경우에는 조건이 다를 수 있습니다.</p>';
    }
    var head = '<div class="weekly-kpi">' +
        '<span class="weekly-k">주휴수당 (1주)</span>' +
        '<strong class="weekly-v">' + esc(comma(w.amount)) + '<span class="won">원</span></strong>' +
        '<em class="weekly-sub">주 ' + esc(hoursText(w.hours)) + '시간 · 주휴 ' + esc(hoursText(w.paidHours)) +
        '시간분 · 시급 ' + esc(won(w.hourly)) + '</em>' +
      '</div>';
    var list = '<ul class="weekly-list">' +
        '<li><span>주급 (근로 + 주휴)</span><b>' + esc(won(w.weeklyTotal)) + '</b></li>' +
        '<li><span>월 환산 (4.345주)</span><b>' + esc(won(w.monthly)) + '</b></li>' +
      '</ul>';
    var warn = '';
    if (w.belowMinWage) {
      warn = '<p class="weekly-warn">입력한 시급이 2026년 최저임금 ' + esc(won(RULES.minWage2026)) + '보다 낮습니다. 최저임금 미만 여부는 수습 감액·산입 임금 범위에 따라 달라지므로 근로계약서를 확인하세요.</p>';
    }
    return head + list + warn +
      '<p class="weekly-note">그 주 소정근로일을 개근해야 발생하며, 결근이 있으면 그 주 주휴수당은 없습니다. 월 환산은 365÷7÷12(4.345주) 기준의 참고값입니다.</p>';
  }

  /* ============================ 렌더 ============================ */

  function row(label, note, perDay, total, cls) {
    return {
      label: label,
      note: note || '',
      perDay: perDay,
      total: total,
      cls: cls || ''
    };
  }

  function buildTableRows(r) {
    var rows = [];
    var rep = r.rep;
    var dash = '—';

    rows.push(row('과세 지급액', '', won(rep.gross), won(r.grossTaxable)));
    if (r.nonTaxPerDay > 0) {
      rows.push(row('비과세 수당', '요건 충족분', won(rep.nonTax), won(r.nonTaxTotal)));
      rows.push(row('지급액 합계', '세전', won(rep.grossTotal), won(r.grossTotal), 'is-sub'));
    }

    if (r.tax === 'daily') {
      rows.push(row('(-) 근로소득공제', '1일 15만 원', neg(rep.deduction), neg(r.sumDeduction)));
      rows.push(row('(=) 과세표준', '공제 후 금액', won(rep.base), won(r.sumBase)));
      rows.push(row('(×) 산출세액', '6%', won(rep.computed), won(r.sumComputed)));
      rows.push(row('(-) 근로소득세액공제', '산출세액의 55%', neg(rep.credit), neg(r.sumCredit)));
      if (rep.exempted > 0 || r.exempted > 0) {
        rows.push(row(
          '(-) 소액부징수',
          '1,000원 미만 미징수',
          rep.exempted > 0 ? neg(rep.exempted) : dash,
          r.exempted > 0 ? neg(r.exempted) : dash
        ));
      }
      rows.push(row('(=) 소득세', '초과분의 2.7%', won(rep.incomeTax), won(r.incomeTax), 'is-total'));
      rows.push(row('(+) 지방소득세', '소득세의 10%', won(rep.localTax), won(r.localTax)));
    } else if (r.tax === 'business') {
      rows.push(row('(×) 소득세', '지급액의 3%', won(rep.incomeTax), won(r.incomeTax), 'is-total'));
      rows.push(row('(+) 지방소득세', '소득세의 10%(0.3%)', won(rep.localTax), won(r.localTax)));
    }

    rows.push(row('세금 합계', r.tax === 'none' ? '세금 없음' : r.taxLabel, won(rep.incomeTax + rep.localTax), won(r.taxTotal), 'is-total'));

    if (r.feeAmount > 0) {
      rows.push(row('(-) 소개수수료', r.feePercent + '% · 임금 총액 기준', dash, neg(r.feeAmount)));
    }
    if (r.otherDeduction > 0) {
      rows.push(row('(-) 기타 공제', '장비·숙식 등', dash, neg(r.otherDeduction)));
    }

    rows.push(row('(=) 실수령액', r.feeAmount > 0 || r.otherDeduction > 0 ? '1일 값은 세금만 반영' : '', won(rep.net), won(r.netPay), 'is-net'));
    return rows;
  }

  function renderTable(r) {
    var perHead = r.mode === 'daily' && !r.uniform
      ? '1일 평균(참고)'
      : '1일 기준';
    var perNote = r.mode === 'daily' && !r.uniform
      ? '공수가 달라 1일 열은 평균값입니다. 세금은 날마다 따로 계산하므로 누적 값과 정확히 맞지 않습니다.'
      : (r.mode === 'daily' ? '날짜별 공수가 같아 1일 값 × 근무일수로 맞아떨어집니다.' : '공수 ' + shareLabel(r.share) + ' 하루 기준입니다.');

    var head = '<thead><tr><th scope="col">항목</th><th scope="col">' + esc(perHead) + '</th>' +
      '<th scope="col">누적<span class="th-sub">' + r.dayCount + '일 · ' + esc(shareLabel(r.totalShare)) + '</span></th></tr></thead>';

    var body = '<tbody>' + buildTableRows(r).map(function (item) {
      return '<tr class="' + esc(item.cls) + '"><th scope="row">' + esc(item.label) +
        (item.note ? '<br><span class="stmt-sub">' + esc(item.note) + '</span>' : '') +
        '</th><td>' + esc(item.perDay) + '</td><td>' + esc(item.total) + '</td></tr>';
    }).join('') + '</tbody>';

    return '<div class="stmt-wrap"><table class="stmt">' + head + body + '</table></div>' +
      '<p class="stmt-note">' + esc(perNote) + ' 소액부징수·10원 미만 절사 때문에 <strong>1일 값 × 근무일수</strong>와 누적 값이 몇 원 차이날 수 있습니다.' +
      (r.feeAmount > 0 || r.otherDeduction > 0 ? ' 소개수수료·기타 공제는 정산 총액에서 한 번만 뺍니다.' : '') + '</p>';
  }

  function renderBreakdown(r) {
    var rows = [];
    rows.push('<div class="bd-row"><span class="k">총 지급액 <em>세전 · 과세 ' + esc(won(r.grossTaxable)) +
      (r.nonTaxTotal > 0 ? ' + 비과세 ' + esc(won(r.nonTaxTotal)) : '') + '</em></span><span class="v">' + esc(won(r.grossTotal)) + '</span></div>');

    if (r.tax === 'daily') {
      rows.push('<div class="bd-row bd-row--minus"><span class="k">근로소득세 <em>1일 15만 원 공제 후 2.7%</em></span><span class="v">-' + esc(won(r.incomeTax)) + '</span></div>');
      rows.push('<div class="bd-row bd-row--minus"><span class="k">지방소득세 <em>소득세의 10%</em></span><span class="v">-' + esc(won(r.localTax)) + '</span></div>');
    } else if (r.tax === 'business') {
      rows.push('<div class="bd-row bd-row--minus"><span class="k">사업소득세 <em>지급액의 3%</em></span><span class="v">-' + esc(won(r.incomeTax)) + '</span></div>');
      rows.push('<div class="bd-row bd-row--minus"><span class="k">지방소득세 <em>0.3%</em></span><span class="v">-' + esc(won(r.localTax)) + '</span></div>');
    } else {
      rows.push('<div class="bd-row bd-row--zero"><span class="k">세금 <em>비과세 · 세전 그대로</em></span><span class="v">0원</span></div>');
    }

    if (r.feeAmount > 0) {
      rows.push('<div class="bd-row bd-row--minus"><span class="k">소개수수료 <em>' + esc(r.feePercent) + '% · 임금 총액 기준</em></span><span class="v">-' + esc(won(r.feeAmount)) + '</span></div>');
    }
    if (r.otherDeduction > 0) {
      rows.push('<div class="bd-row bd-row--minus"><span class="k">기타 공제 <em>장비·숙식 등</em></span><span class="v">-' + esc(won(r.otherDeduction)) + '</span></div>');
    }

    rows.push('<div class="bd-row"><span class="k">공제 합계</span><span class="v">' + esc(won(r.taxTotal + r.feeAmount + r.otherDeduction)) + '</span></div>');
    rows.push('<div class="bd-row bd-row--total"><span class="k">최종 실수령액</span><span class="v">' + esc(won(r.netPay)) + '</span></div>');

    return '<div class="bd">' + rows.join('') + '</div>';
  }

  function renderKpi(r) {
    var chips = [
      '일당 <b>' + esc(won(r.dayWage)) + '</b>',
      (r.mode === 'daily' ? '근무 <b>' + r.dayCount + '일</b>' : shareLabel(r.share) + ' × <b>' + r.dayCount + '일</b>'),
      '총 <b>' + esc(shareLabel(r.totalShare)) + '</b>',
      esc(r.basisLabel)
    ];

    var deductionLine = r.feeAmount + r.otherDeduction > 0
      ? '세전 ' + won(r.grossTotal) + ' − 세금 ' + won(r.taxTotal) + ' − 공제 ' + won(r.feeAmount + r.otherDeduction)
      : '세전 ' + won(r.grossTotal) + ' − 세금 ' + won(r.taxTotal);

    return '<section class="card--wide" aria-label="최종 실수령액">' +
      '<div class="kpi">' +
        '<div class="kpi-head">' +
          '<span class="kpi-label">최종 실수령액</span>' +
          '<span class="kpi-badge">' + esc(r.taxRateLabel) + '</span>' +
        '</div>' +
        '<p class="kpi-value">' + esc(comma(r.netPay)) + '<span class="won">원</span></p>' +
        '<p class="kpi-line">' + esc(deductionLine) + '</p>' +
        '<ul class="kpi-chips"><li>' + chips.join('</li><li>') + '</li></ul>' +
      '</div></section>';
  }

  function renderDays(r) {
    if (r.mode !== 'daily') return '';

    var body = r.days.map(function (d, i) {
      var st = stepFor(r.tax, d.gross);
      var tax = st.incomeTax;
      if (r.tax === 'daily' && r.payBasis === 'daily' && tax > 0 && tax < RULES.smallAmount) tax = 0;
      var local = r.tax === 'none' ? 0 : floor10(tax * RULES.localRate);
      return '<tr>' +
        '<th scope="row" style="text-align:left">' + esc(shortDate(d.date) || (i + 1) + '일차') + '</th>' +
        '<td>' + esc(shareLabel(d.share)) + '</td>' +
        '<td>' + esc(won(d.gross)) + '</td>' +
        '<td>' + esc(won(tax)) + '</td>' +
        '<td>' + esc(won(local)) + '</td>' +
        '<td>' + esc(won(d.grossTotal - tax - local)) + '</td>' +
        '</tr>';
    }).join('');

    return '<section class="card card--wide">' +
      '<div class="card-head"><h3>일자별 내역</h3><span class="count">' + r.dayCount + '일 · ' + esc(shareLabel(r.totalShare)) + '</span></div>' +
      '<div class="stmt-wrap"><table class="stmt days-table">' +
        '<thead><tr><th scope="col">날짜</th><th scope="col">공수</th><th scope="col">과세 지급액</th>' +
        '<th scope="col">소득세</th><th scope="col">지방세</th><th scope="col">당일 수령</th></tr></thead>' +
        '<tbody>' + body + '</tbody>' +
      '</table></div>' +
      '<p class="stmt-note">일괄 지급이면 지방소득세는 합계에 10%를 적용한 뒤 10원 미만을 버리므로, 날짜별 지방세를 더한 값과 몇 원 차이날 수 있습니다.</p>' +
      '</section>';
  }

  function renderNotes(r) {
    var items = r.warnings.concat(r.cautions).map(function (item) {
      return '<div class="tax-note"><span class="tag tag--' + esc(item.tone) + '">' + esc(item.tag) + '</span><p>' + esc(item.text) + '</p></div>';
    }).join('');

    return '<section class="card card--wide">' +
      '<div class="card-head"><h3>정산 전 확인사항</h3>' +
        '<span class="count">' + (r.warnings.length ? r.warnings.length + '건 주의 · ' : '') +
        r.cautions.length + '건 확인</span></div>' +
      '<div class="tax-notes">' + items + '</div>' +
      '<p class="stmt-note">본 계산기는 일반 참고용이며, 실제 4대보험 가입 요건·원천징수 신고는 관할 세무서 및 세무사 확인이 필요합니다. 기준일 ' + esc(TODAY_LABEL) + '.</p>' +
      '</section>';
  }

  function renderCopy(r) {
    return '<section class="card card--wide card--copy">' +
      '<div class="card-head"><h3>명세서 · 공유 문구</h3><span class="count">' + esc(r.basisLabel) + '</span></div>' +
      '<div class="copy-actions">' +
        '<button type="button" class="btn btn-navy" data-copy="sheet">정산 명세서 복사하기</button>' +
        '<button type="button" class="btn btn-primary" data-copy="share">문자(SMS)·카톡 공유용 텍스트 복사</button>' +
        '<button type="button" class="btn btn-outline btn--wide" data-copy="sms">문자 앱 열기 (본문 자동 입력)</button>' +
      '</div>' +
      '<p class="copy-hint">복사한 뒤 문자·카카오톡·엑셀에 붙여넣으세요. 명세서에는 일자별 내역까지 들어갑니다.</p>' +
      '</section>';
  }

  function renderResult(r) {
    var chips = [
      '<li class="chip-lead">' + esc(won(r.dayWage)) + ' / 1공수</li>',
      '<li>' + esc(shareLabel(r.totalShare)) + ' · ' + r.dayCount + '일</li>',
      '<li>' + esc(r.taxLabel) + '</li>',
      '<li>' + esc(r.basisLabel) + '</li>'
    ];

    return '<div class="result-bar">' +
        '<ul class="result-chips">' + chips.join('') + '</ul>' +
        '<p class="period"><span>총 공수</span>' + esc(shareLabel(r.totalShare)) + '</p>' +
      '</div>' +
      '<div class="result-grid">' +
        renderKpi(r) +
        '<section class="card"><div class="card-head"><h3>계산 내역</h3>' +
          '<span class="count">' + esc(r.taxRateLabel) + '</span></div>' + renderBreakdown(r) + '</section>' +
        '<section class="card"><div class="card-head"><h3>1일 · 누적 상세</h3>' +
          '<span class="count">' + r.dayCount + '일</span></div>' + renderTable(r) + '</section>' +
        renderDays(r) +
        renderNotes(r) +
        renderCopy(r) +
      '</div>';
  }

  /* ============================ 문구 생성 ============================ */

  function buildSheetText(r) {
    var lines = [];
    var date = todayISO();
    lines.push('[일용직 정산 명세서]');
    lines.push('작성일 ' + date);
    if (r.workerName) lines.push('· 성명: ' + r.workerName);
    if (r.siteName) lines.push('· 현장/업체: ' + r.siteName);
    lines.push('');
    lines.push('[근무 내역]');
    lines.push('· 기준 일당: ' + won(r.dayWage) + ' (1공수 ' + RULES.standardHours + '시간 기준)');
    lines.push('· 공수 합계: ' + shareLabel(r.totalShare) + ' · 근무 ' + r.dayCount + '일');
    lines.push('· 과세 지급액: ' + won(r.grossTaxable));
    if (r.nonTaxPerDay > 0) lines.push('· 비과세 수당: ' + won(r.nonTaxTotal) + ' (1일 ' + won(r.nonTaxPerDay) + ')');
    lines.push('· 지급액 합계(세전): ' + won(r.grossTotal));
    lines.push('');
    lines.push('[세액] ' + r.taxLabel + ' · ' + r.basisLabel);
    if (r.tax === 'daily') {
      lines.push('· 과세표준(1일 15만 원 공제 후): ' + won(r.sumBase));
      lines.push('· 산출세액(6%): ' + won(r.sumComputed));
      lines.push('· 근로소득세액공제(55%): -' + won(r.sumCredit));
      if (r.exempted > 0) lines.push('· 소액부징수(1,000원 미만): -' + won(r.exempted));
      lines.push('· 소득세: ' + won(r.incomeTax));
      lines.push('· 지방소득세(소득세의 10%): ' + won(r.localTax));
    } else if (r.tax === 'business') {
      lines.push('· 소득세(3%): ' + won(r.incomeTax));
      lines.push('· 지방소득세(0.3%): ' + won(r.localTax));
    } else {
      lines.push('· 비과세 · 세전 금액 그대로 정산');
    }
    lines.push('');
    lines.push('[공제]');
    lines.push('· 세금 합계: ' + won(r.taxTotal));
    if (r.feeAmount > 0) lines.push('· 소개수수료(' + r.feePercent + '%): ' + won(r.feeAmount));
    if (r.otherDeduction > 0) lines.push('· 기타 공제: ' + won(r.otherDeduction));
    lines.push('· 공제 합계: ' + won(r.taxTotal + r.feeAmount + r.otherDeduction));
    lines.push('');
    lines.push('[실수령액] ' + won(r.netPay));
    if (r.mode === 'daily') {
      lines.push('');
      lines.push('[일자별]');
      r.days.forEach(function (d, i) {
        var st = stepFor(r.tax, d.gross);
        var tax = st.incomeTax;
        if (r.tax === 'daily' && r.payBasis === 'daily' && tax > 0 && tax < RULES.smallAmount) tax = 0;
        lines.push('· ' + (shortDate(d.date) || (i + 1) + '일차') + ' ' + shareLabel(d.share) +
          ' ' + won(d.gross + d.nonTax) + ' (소득세 ' + won(tax) + ')');
      });
    }
    lines.push('');
    lines.push('※ 일용근로소득은 원천징수로 과세가 종료되고 연말정산 대상이 아닙니다.');
    lines.push('※ 계산 기준 ' + TODAY_LABEL + ' · 소득세법 제47조·제59조·제86조·제129조·제134조, 지방세법 제103조의13');
    lines.push('※ 참고용 계산이며 실제 신고는 세무사 확인이 필요합니다.');
    return lines.join('\n');
  }

  function buildShareText(r) {
    var lines = [];
    var head = '[일용 정산]';
    var who = [];
    if (r.workerName) who.push(r.workerName);
    if (r.siteName) who.push(r.siteName);
    if (who.length) head += ' ' + who.join(' · ');
    lines.push(head);
    lines.push('일당 ' + won(r.dayWage) + ' × ' + shareLabel(r.totalShare) + '(' + r.dayCount + '일) = ' + won(r.grossTotal));
    if (r.nonTaxPerDay > 0) lines.push('(비과세 수당 1일 ' + won(r.nonTaxPerDay) + ' 포함)');
    if (r.tax === 'daily') {
      lines.push('- 소득세 ' + won(r.incomeTax));
      lines.push('- 지방소득세 ' + won(r.localTax));
    } else if (r.tax === 'business') {
      lines.push('- 사업소득세(3.3%) ' + won(r.taxTotal));
    } else {
      lines.push('- 세금 없음(비과세)');
    }
    if (r.feeAmount > 0) lines.push('- 소개수수료 ' + won(r.feeAmount) + '(' + r.feePercent + '%)');
    if (r.otherDeduction > 0) lines.push('- 기타 공제 ' + won(r.otherDeduction));
    lines.push('= 실수령 ' + won(r.netPay));
    lines.push('(' + TODAY_LABEL + ' 기준 · ' + r.taxLabel + ')');
    return lines.join('\n');
  }

  function smsHref(body) {
    var ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    var isIOS = /iPad|iPhone|iPod/.test(ua);
    var separator = isIOS ? '&' : '?';
    return 'sms:' + separator + 'body=' + encodeURIComponent(body);
  }

  /* 테스트용 내보내기 (브라우저에서는 무시됨) */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      RULES: RULES,
      TAX_LABEL: TAX_LABEL,
      num: num,
      comma: comma,
      won: won,
      floorWon: floorWon,
      floor10: floor10,
      shareLabel: shareLabel,
      dailyStep: dailyStep,
      businessStep: businessStep,
      settleTax: settleTax,
      compute: compute,
      weeklyHoliday: weeklyHoliday,
      renderWeekly: renderWeekly,
      renderResult: renderResult,
      buildSheetText: buildSheetText,
      buildShareText: buildShareText,
      smsHref: smsHref,
      shortDate: shortDate
    };
  }

  /* ======================================================================
     3. 화면 연결
     ====================================================================== */

  if (typeof document === 'undefined') return;

  var STATE = {
    mode: 'simple',
    share: 1,
    days: 5,
    rows: [],
    tax: 'daily',
    payBasis: 'lump'
  };

  var els = {};
  var toastTimer = null;
  var lastHtml = '';

  function $(sel) { return document.querySelector(sel); }
  function $all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function readNumbers(input) {
    return Math.max(0, Math.round(num(input.value)));
  }

  function clampInput(input, min, max, fallback) {
    if (!input) return;
    var value = num(input.value);
    if (!isFinite(value) || value === 0) value = fallback;
    if (value < min) value = min;
    if (value > max) value = max;
    input.value = String(value);
  }

  function formatMoneyInput(input) {
    var digits = input.value.replace(/[^0-9]/g, '').slice(0, 9);
    input.value = digits ? comma(Number(digits)) : '';
    if (input.setSelectionRange) {
      var end = input.value.length;
      try { input.setSelectionRange(end, end); } catch (err) { /* noop */ }
    }
  }

  function stateFromDom() {
    var taxInput = document.querySelector('input[name="tax"]:checked');
    return {
      mode: STATE.mode,
      dayWage: readNumbers(els.wage),
      share: num(els.share.value) || 1,
      days: num(els.days.value) || 1,
      rows: STATE.rows,
      tax: taxInput ? taxInput.value : 'daily',
      payBasis: STATE.payBasis,
      feePercent: num(els.fee.value),
      nonTax: readNumbers(els.nonTax),
      otherDed: readNumbers(els.otherDed),
      workerName: els.workerName.value,
      siteName: els.siteName.value
    };
  }

  function updateChipStates() {
    var wage = readNumbers(els.wage);
    $all('[data-wage]').forEach(function (b) {
      b.classList.toggle('is-on', Number(b.getAttribute('data-wage')) === wage);
    });
    var share = shareNum(num(els.share.value));
    $all('[data-share]').forEach(function (b) {
      b.classList.toggle('is-on', shareNum(b.getAttribute('data-share')) === share);
    });
    var days = Math.round(num(els.days.value));
    $all('[data-days]').forEach(function (b) {
      b.classList.toggle('is-on', Number(b.getAttribute('data-days')) === days);
    });
  }

  function updateOptionUI() {
    $all('#opt-tax .opt').forEach(function (label) {
      var input = label.querySelector('input');
      var state = label.querySelector('.opt-state');
      if (!input) return;
      label.classList.toggle('is-selected', input.checked);
      if (state) state.textContent = input.checked ? '선택됨' : '선택';
    });
    $all('[data-basis]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-basis') === STATE.payBasis));
    });
    $all('[data-mode]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === STATE.mode));
    });
  }

  function renderDayRows() {
    if (!els.dayList) return;
    if (!STATE.rows.length) {
      els.dayList.innerHTML = '<p class="day-empty">아직 행이 없습니다. ‘날짜 행 추가’를 눌러 날마다 공수를 넣으세요.</p>';
      updateDaySum();
      return;
    }
    els.dayList.innerHTML = STATE.rows.map(function (r, i) {
      return '<div class="day-row" data-row="' + i + '">' +
        '<input type="date" data-row-date="' + i + '" aria-label="' + (i + 1) + '번째 근무 날짜" value="' + esc(r.date || '') + '">' +
        '<input type="number" inputmode="decimal" step="0.1" min="0" max="4" data-row-share="' + i + '" aria-label="' + (i + 1) + '번째 공수" value="' + esc(r.share) + '">' +
        '<button type="button" class="row-del" data-row-del="' + i + '" aria-label="' + (i + 1) + '번째 행 삭제">✕</button>' +
        '</div>';
    }).join('');
    updateDaySum();
  }

  function updateDaySum() {
    if (!els.daySum) return;
    var wage = readNumbers(els.wage);
    var shares = 0;
    var count = 0;
    STATE.rows.forEach(function (r) {
      var s = clamp(shareNum(num(r.share)), 0, 4);
      if (!(s > 0)) return;
      shares += s;
      count += 1;
    });
    shares = shareNum(shares);
    var gross = Math.round(wage * shares);
    els.daySum.innerHTML = '<span>총 <strong>' + esc(shareLabel(shares)) + '</strong></span>' +
      '<span class="day-sum-sep">|</span><span>근무 <strong>' + count + '일</strong></span>' +
      '<span class="day-sum-sep">|</span><span>과세 지급액 <strong>' + esc(won(gross)) + '</strong></span>';
  }

  function update() {
    var state = stateFromDom();
    var result = compute(state);

    updateChipStates();
    updateOptionUI();

    if (els.basisBox) els.basisBox.hidden = state.tax !== 'daily';
    if (els.paneSimple) els.paneSimple.hidden = STATE.mode === 'daily';
    if (els.paneDaily) els.paneDaily.hidden = STATE.mode !== 'daily';

    if (!result) {
      if (lastHtml !== '') {
        els.resultBody.innerHTML = '';
        lastHtml = '';
      }
      els.resultEmpty.hidden = false;
      els.lead.textContent = '기준 일당과 공수·근무일수를 확인하면 실수령액이 계산됩니다.';
      return;
    }

    els.resultEmpty.hidden = true;
    /* 같은 내용이면 DOM을 다시 그리지 않습니다.
       입력칸에서 포커스가 빠질 때(change) 재렌더가 일어나면
       결과 영역 버튼의 mousedown 대상이 사라져 클릭이 먹히지 않습니다. */
    var html = renderResult(result);
    if (html !== lastHtml) {
      els.resultBody.innerHTML = html;
      lastHtml = html;
    }
    els.lead.textContent = result.dayCount + '일 · ' + shareLabel(result.totalShare) +
      ' 정산 — 실수령 ' + won(result.netPay) + ' (' + result.taxLabel + ' · ' + result.basisLabel + ')';
    if (STATE.mode === 'daily') updateDaySum();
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

  function currentResult() {
    return compute(stateFromDom());
  }

  function handleCopy(kind) {
    var r = currentResult();
    if (!r) {
      showToast('먼저 일당과 공수를 입력해 주세요.');
      return;
    }
    var text = kind === 'share' || kind === 'sms' ? buildShareText(r) : buildSheetText(r);
    if (kind === 'sms') {
      window.location.href = smsHref(text);
      showToast('문자 앱을 열었습니다. 받는 사람을 넣고 전송해 주세요.');
      return;
    }
    copyText(text).then(function (ok) {
      if (ok) {
        showToast(kind === 'share' ? '문자·카톡용 문구를 복사했습니다.' : '정산 명세서를 복사했습니다.');
      } else {
        showToast('복사가 되지 않았습니다. 화면의 내용을 길게 눌러 직접 복사해 주세요.');
      }
    });
  }

  function defaultRows() {
    var d = new Date();
    var rows = [];
    for (var i = 4; i >= 0; i -= 1) {
      var dt = new Date(d.getTime() - i * 86400000);
      rows.push({
        date: dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()),
        share: 1
      });
    }
    return rows;
  }

  function resetAll() {
    els.wage.value = comma(200000);
    els.share.value = '1';
    els.days.value = '5';
    els.fee.value = '0';
    els.nonTax.value = '0';
    els.otherDed.value = '0';
    els.workerName.value = '';
    els.siteName.value = '';
    STATE.mode = 'simple';
    STATE.rows = [];
    STATE.payBasis = 'lump';
    var dailyRadio = document.querySelector('input[name="tax"][value="daily"]');
    if (dailyRadio) dailyRadio.checked = true;
    renderDayRows();
    update();
    showToast('기본값으로 되돌렸습니다.');
  }

  function init() {
    els.wage = document.getElementById('wage');
    els.share = document.getElementById('share');
    els.days = document.getElementById('days');
    els.fee = document.getElementById('fee');
    els.nonTax = document.getElementById('non-tax');
    els.otherDed = document.getElementById('other-ded');
    els.workerName = document.getElementById('worker-name');
    els.siteName = document.getElementById('site-name');
    els.paneSimple = document.getElementById('pane-simple');
    els.paneDaily = document.getElementById('pane-daily');
    els.dayList = document.getElementById('day-list');
    els.daySum = document.getElementById('day-sum');
    els.basisBox = document.getElementById('basis-box');
    els.resultBody = document.getElementById('result-body');
    els.resultEmpty = document.getElementById('result-empty');
    els.lead = document.getElementById('result-lead');
    els.toast = document.getElementById('toast');
    els.form = document.getElementById('calc-form');

    if (!els.wage || !els.resultBody) return;

    [els.wage, els.nonTax, els.otherDed].forEach(function (input) {
      if (!input) return;
      input.addEventListener('input', function () { formatMoneyInput(input); });
    });

    if (els.form) {
      els.form.addEventListener('submit', function (event) { event.preventDefault(); });
      els.form.addEventListener('input', function (event) {
        var target = event.target;
        if (target === els.wage || target === els.nonTax || target === els.otherDed) {
          formatMoneyInput(target);
        }
        var shareIdx = target.getAttribute ? target.getAttribute('data-row-share') : null;
        if (shareIdx !== null && STATE.rows[Number(shareIdx)]) {
          STATE.rows[Number(shareIdx)].share = target.value;
        }
        var dateIdx = target.getAttribute ? target.getAttribute('data-row-date') : null;
        if (dateIdx !== null && STATE.rows[Number(dateIdx)]) {
          STATE.rows[Number(dateIdx)].date = target.value;
        }
        update();
      });
      els.form.addEventListener('change', function () {
        clampInput(els.days, 1, 31, 1);
        clampInput(els.share, 0.1, 4, 1);
        update();
      });
    }

    $all('[data-wage]').forEach(function (button) {
      button.addEventListener('click', function () {
        els.wage.value = comma(Number(button.getAttribute('data-wage')));
        update();
      });
    });

    $all('[data-share]').forEach(function (button) {
      button.addEventListener('click', function () {
        els.share.value = button.getAttribute('data-share');
        STATE.share = Number(button.getAttribute('data-share'));
        update();
      });
    });

    $all('[data-days]').forEach(function (button) {
      button.addEventListener('click', function () {
        els.days.value = button.getAttribute('data-days');
        STATE.days = Number(button.getAttribute('data-days'));
        update();
      });
    });

    $all('[data-mode]').forEach(function (button) {
      button.addEventListener('click', function () {
        STATE.mode = button.getAttribute('data-mode');
        if (STATE.mode === 'daily' && !STATE.rows.length) {
          STATE.rows = defaultRows();
          renderDayRows();
        }
        update();
      });
    });

    $all('[data-basis]').forEach(function (button) {
      button.addEventListener('click', function () {
        STATE.payBasis = button.getAttribute('data-basis');
        update();
      });
    });

    var addRow = document.getElementById('add-row');
    if (addRow) addRow.addEventListener('click', function () {
      STATE.rows.push({ date: '', share: 1 });
      renderDayRows();
      update();
    });

    var addToday = document.getElementById('add-row-today');
    if (addToday) addToday.addEventListener('click', function () {
      STATE.rows.push({ date: todayISO(), share: 1 });
      renderDayRows();
      update();
    });

    var clearRows = document.getElementById('clear-rows');
    if (clearRows) clearRows.addEventListener('click', function () {
      STATE.rows = [];
      renderDayRows();
      update();
    });

    if (els.dayList) {
      els.dayList.addEventListener('click', function (event) {
        var btn = event.target.closest ? event.target.closest('[data-row-del]') : null;
        if (!btn) return;
        var idx = Number(btn.getAttribute('data-row-del'));
        STATE.rows.splice(idx, 1);
        renderDayRows();
        update();
      });
    }

    els.resultBody.addEventListener('click', function (event) {
      var target = event.target.closest ? event.target.closest('[data-copy]') : null;
      if (!target) return;
      handleCopy(target.getAttribute('data-copy'));
    });

    var printBtn = document.getElementById('print-btn');
    if (printBtn) printBtn.addEventListener('click', function () { window.print(); });

    var resetBtn = document.getElementById('reset-btn');
    if (resetBtn) resetBtn.addEventListener('click', resetAll);

    var weeklyHourly = document.getElementById('weekly-hourly');
    var weeklyHours = document.getElementById('weekly-hours');
    var weeklyResult = document.getElementById('weekly-result');
    if (weeklyHourly && weeklyHours && weeklyResult) {
      var paintWeekly = function () {
        var value = Number(weeklyHours.value);
        $all('[data-weekly-hours]').forEach(function (button) {
          button.classList.toggle('is-on', Number(button.getAttribute('data-weekly-hours')) === value);
        });
        weeklyResult.innerHTML = renderWeekly(weeklyHoliday({
          hourly: weeklyHourly.value,
          hours: weeklyHours.value
        }));
      };
      [weeklyHourly, weeklyHours].forEach(function (input) {
        input.addEventListener('input', function () {
          if (input === weeklyHourly) formatMoneyInput(input);
          paintWeekly();
        });
        input.addEventListener('change', paintWeekly);
      });
      $all('[data-weekly-hours]').forEach(function (button) {
        button.addEventListener('click', function () {
          weeklyHours.value = button.getAttribute('data-weekly-hours');
          paintWeekly();
        });
      });
      paintWeekly();
    }

    renderDayRows();
    update();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

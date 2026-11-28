/* ==========================================================================
   생활도구허브 — 영업정지·행정처분 대응 진단 (도구 2)
   정적 호스팅용 스크립트 (외부 라이브러리 없음)

   구성
   1) 상수·진단 데이터 (분야 4종 · 단계 3종 · 증빙 체크리스트)
   2) 순수 함수 (기한 계산, 진단, 결과 렌더, 결과 텍스트)
   3) 화면 연결 (init)

   ※ 안내 범위: 행정청에 대한 구제 절차(의견제출·청문·행정심판·집행정지).
     법원 소송(행정소송)은 변호사 확인이 필요한 영역으로 안내만 합니다.
   ※ 모든 계산은 브라우저 안에서만 이루어지며 어디에도 저장하지 않습니다.
   ========================================================================== */
(function () {
  'use strict';

  /* ======================================================================
     1. 상수 · 데이터
     ====================================================================== */

  var SITE = {
    name: '생활도구허브',
    email: 'lim3624@naver.com',
    simpan: 'https://www.simpan.go.kr',
    basisDate: '2026년 11월 28일'
  };

  var STAGES = {
    pre: {
      label: '사전통지서(의견제출 안내) 수령',
      short: '사전통지',
      headline: '아직 처분 전입니다 — 의견을 내는 단계',
      bars: '행정절차법 제21조·제22조·제27조',
      nextStep: '오늘 할 일 — 사전통지서에 적힌 의견제출 기한과 위반 조항을 확인하고, 기한 안에 낼 의견서 초안을 시작하세요. 과징금 전환은 이 단계에서 요청할수록 실효가 큽니다.',
      cautions: [
        '의견제출 기한은 사전통지서에 적힌 날짜가 기준입니다. 법정 최소 10일이지만 실제 기한을 먼저 확인하세요.',
        '기한 안에 의견을 내지 않으면 "의견 없음"으로 처리되어 통지서대로 처분이 내려집니다.',
        '이 단계에서는 아직 행정심판 대상이 아닙니다. 처분이 나온 뒤 90일이 시작됩니다.'
      ]
    },
    main: {
      label: '본 처분서(영업정지·과징금·취소 등) 수령',
      short: '본 처분',
      headline: '처분이 내려졌습니다 — 90일이 시작됐습니다',
      bars: '행정심판법 제27조·제30조',
      nextStep: '오늘 할 일 — 통지서를 받은 날을 기산점으로 90일·180일을 계산하고, 영업정지 집행일 전에 행정심판 청구와 집행정지 신청을 함께 준비하세요.',
      cautions: [
        '90일은 불변기간입니다. 하루라도 넘기면 청구 자체가 각하됩니다.',
        '180일은 처분이 있었던 날 기준이라, 통지서를 늦게 받았으면 실제 남은 기간이 90일보다 짧습니다.',
        '심판청구만으로 영업정지 집행이 멈추지 않습니다. 집행정지 신청을 함께 검토하세요.'
      ]
    },
    unknown: {
      label: '기간 경과 여부 확인 필요',
      short: '기한 미확인',
      headline: '기산점부터 확인해야 합니다',
      bars: '행정심판법 제27조 제1항',
      nextStep: '먼저 할 일 — 통지서 봉투·등기 수령증·처분일자를 찾아 "처분을 안 날"을 특정하세요. 날짜를 넣으면 남은 기한을 계산해 드립니다.',
      cautions: [
        '기산점을 모르면 기한을 놓칩니다. 통지서 우편 봉투와 등기 수령증부터 찾으세요.',
        '기간이 지난 뒤에도 무효확인심판(기간 제한 없음)이나 처분청 직권취소 요청은 가능합니다.',
        '다만 그 사이 영업정지는 그대로 집행될 수 있어, 집행 개시일 확인이 먼저입니다.'
      ]
    }
  };

  var FIELDS = {
    food: {
      label: '식품위생 · 일반음식점',
      short: '식품위생',
      scope: '일반·휴게음식점, 카페, 제과점, 미성년자 주류 제공 등',
      authority: [
        '관할 시·군·구청 위생(식품위생) 담당 부서 — 처분·의견제출 접수',
        '보건소 — 위생 지도점검·단속',
        '시·도지사 — 영업정지가 무거운 사건의 처분·행정심판 재결청'
      ],
      basis: '식품위생법 제75조 제1항(영업정지 6개월 이내) · 같은 법 시행규칙 별표 23(행정처분 기준)',
      swap: '영업정지 대신 10억 원 이하 과징금으로 갈음할 수 있습니다(식품위생법 제82조). 다만 제6조 위반과 시행규칙 별표 23이 정한 중대한 위반은 전환 대상에서 빠집니다.',
      cautions: [
        '미성년자 주류 제공은 처분기준상 영업정지와 과징금 전환 제외 여부를 먼저 확인해야 합니다. 통지서에 적힌 위반 조항(예: 제44조·제75조)을 그대로 보세요.',
        '같은 위반도 적발 횟수(1차·2차·3차)에 따라 정지 기간이 크게 달라집니다. 과거 처분 이력이 처분기준 표의 몇 차에 해당하는지 확인해야 합니다.'
      ],
      docs: [
        { name: '위생점검표 · 보존식 기록', note: '평소 위생 관리 노력 소명' },
        { name: 'POS 매출자료 · 원가 자료', note: '과징금 산정·영업 손실 비교' }
      ],
      procs: {
        pre: [
          { title: '과징금 전환 요청', law: '식품위생법 제82조', text: '의견제출서에 "영업정지에 갈음하는 과징금 부과"를 함께 적습니다. 통지서에 적힌 정지 기간과 예상 매출·손실을 나란히 제시하면 판단 근거가 됩니다.' }
        ],
        main: [
          { title: '과징금 갈음 · 감경 다툼', law: '식품위생법 제82조 · 시행령 별표 1', text: '이미 영업정지가 나왔다면 심판에서 과징금 갈음이나 기간 감경을 다툽니다. 매출 규모와 정지로 인한 손실(재고·예약·직원)을 함께 계산해 제시합니다.' }
        ]
      }
    },
    hygiene: {
      label: '공중위생 · 미용 · 숙박',
      short: '공중위생',
      scope: '미용업, 숙박업, 목욕장업, 이용업, 세탁업',
      authority: [
        '관할 시·군·구청 보건(위생) 담당 부서 — 영업정지·폐쇄 처분',
        '보건소 — 시설·위생 지도점검',
        '시·도지사 — 재결청(심판 청구 시)'
      ],
      basis: '공중위생관리법 제11조 제1항(영업정지 6개월 이내) · 같은 법 시행규칙 별표(행정처분 기준)',
      swap: '영업정지가 이용자에게 심한 불편을 주거나 공익을 해할 우려가 있으면 1억 원 이하 과징금으로 갈음할 수 있습니다(공중위생관리법 제11조의2).',
      cautions: [
        '영업정지·일부 시설 사용중지·영업소 폐쇄는 청문을 거쳐야 합니다(공중위생관리법 제12조 제4호). 청문기일 통지를 받으면 출석 여부를 먼저 정하세요.',
        '성매매·청소년 보호·마약류 관련 위반은 과징금 전환 대상에서 제외됩니다(같은 법 제11조의2 제1항 단서).'
      ],
      docs: [
        { name: '기구 소독 기록 · 위생교육 수료증', note: '시설·위생 기준 준수 소명' },
        { name: '미용사 면허증 · 시설 배치 도면', note: '자격·시설 요건 확인' }
      ],
      procs: {
        pre: [
          { title: '청문 의견서 준비', law: '공중위생관리법 제12조 · 행정절차법 제31조', text: '영업정지·폐쇄는 청문이 필수입니다. 청문 주재자에게 위반 경위, 자진 시정 내용, 이용자 불편 사정을 정리해 제출하고 필요하면 직접 진술합니다.' }
        ],
        main: [
          { title: '과징금 갈음 요청 · 감경', law: '공중위생관리법 제11조의2', text: '이용자 불편·공익 우려를 근거로 영업정지 대신 과징금을 요청합니다. 전환 제외 위반에 해당하지 않는지 통지서의 근거 조항으로 먼저 확인합니다.' }
        ]
      }
    },
    transport: {
      label: '운수 · 화물 · 주정차',
      short: '운수·주정차',
      scope: '택시·버스·화물 운송사업, 개인 화물차, 주정차 위반',
      authority: [
        '관할 시·도 교통·운수 담당 부서 — 사업정지·감차·등록취소',
        '시·군·구 교통 담당 부서 — 운송사업·주정차 단속',
        '경찰서 — 주정차·운행 위반 단속'
      ],
      basis: '여객자동차 운수사업법 · 화물자동차 운수사업법(사업정지·감차·등록취소) · 도로교통법(과태료)',
      swap: '운수 분야는 개별 법령에 과징금·감경 규정이 있는지 확인해야 합니다. 주정차 등 과태료는 질서위반행위규제법 제20조에 따라 60일 이내 서면 이의제기가 가능합니다.',
      cautions: [
        '운수사업 처분은 사업정지와 함께 감차·등록취소가 함께 나올 수 있습니다. 통지서의 처분 종류를 구분해 보세요.',
        '주정차 과태료는 사전통지(의견제출 10일 이상)와 본 고지(이의제기 60일)의 기한이 서로 다릅니다.'
      ],
      docs: [
        { name: '운행기록 · 차량 점검 기록', note: '운행 실태·관리 노력 소명' },
        { name: '위반 장소 사진 · 블랙박스 영상', note: '주정차·운행 위반 사실 다툼' }
      ],
      procs: {
        pre: [
          { title: '과태료 의견제출(10일 이상)', law: '질서위반행위규제법 제16조', text: '과태료 사전통지라면 10일 이상 기간이 주어집니다. 이 단계에서 사진·영상으로 위반 사실을 다투면 부과 자체가 바뀔 수 있습니다.' }
        ],
        main: [
          { title: '과태료 이의제기(60일)', law: '질서위반행위규제법 제20조', text: '과태료 고지서를 받은 날부터 60일 이내 서면 이의제기. 이의제기 자체로 부과처분 효력이 상실되고 관할 법원의 과태료 재판으로 넘어갑니다.' },
          { title: '사업정지 · 감차 처분 다툼', law: '여객자동차 운수사업법 · 화물자동차 운수사업법', text: '사업정지·감차는 매출과 생계에 직결됩니다. 위반 경위, 운행 실적, 종사자 고용 사정을 근거로 감경을 다툽니다.' }
        ]
      }
    },
    other: {
      label: '기타 인허가 · 등록업',
      short: '기타 업종',
      scope: '학원·노래연습장·직업소개소·공장·기타 신고·등록업',
      authority: [
        '업종별 소관 부서(구청 위생·건축·일자리·문화 등)',
        '시·도지사 또는 중앙부처 — 처분 주체 확인',
        '시·도지사 — 재결청(심판 청구 시)'
      ],
      basis: '업종별 개별 법령의 영업정지·등록취소·과징금 규정',
      swap: '과징금 갈음 규정은 업종별 법령에 따라 다릅니다. 통지서에 적힌 근거 조문으로 확인한 뒤 전환 가능 여부를 판단합니다.',
      cautions: [
        '업종마다 처분 주체와 근거 법령이 달라, 같은 내용의 위반이라도 기한·절차가 다를 수 있습니다.',
        '등록취소는 영업정지와 달리 되돌리기 어렵습니다. 통지서의 "처분의 종류"를 먼저 구분하세요.'
      ],
      docs: [
        { name: '인허가(등록)증 사본', note: '처분 대상 사업·업종 확인' },
        { name: '업종별 시설·인력 기준 자료', note: '처분기준 감경 사유 소명' }
      ],
      procs: {
        pre: [
          { title: '과징금 · 감경 규정 확인', law: '업종별 개별 법령', text: '해당 업종 법령에 과징금 갈음이나 감경 규정이 있는지 확인하고, 있으면 의견제출서에 함께 요청합니다.' }
        ],
        main: [
          { title: '처분 종류별 대응 구분', law: '업종별 개별 법령 · 행정심판법 제27조', text: '영업정지·과징금·등록취소에 따라 다투는 지점이 다릅니다. 처분 종류와 근거 조문을 확인한 뒤 심판 취지를 정합니다.' }
        ]
      }
    }
  };

  var COMMON_DOCS = [
    { name: '사전통지서 · 본 처분서 원본', note: '처분일·기한·근거 조항 확인' },
    { name: '등기우편 봉투 · 수령증', note: '기산점(처분을 안 날) 증명' },
    { name: '위반사실 통보서 · 단속조서', note: '적발 경위와 조사 내용' },
    { name: 'CCTV · 블랙박스 · POS 내역', note: '위반 사실을 다투는 핵심 증거' },
    { name: '신분증 확인 기록 · 진술서', note: '미성년자 확인 노력 등' },
    { name: '시정 · 개선 완료 자료', note: '교육 수료증, 시설 보완 사진, 재발방지 계획' },
    { name: '매출 · 원가 · 급여 · 임대료 자료', note: '영업정지 손실과 과징금 비교' },
    { name: '과거 행정처분 이력', note: '처분기준 차수(1·2·3차) 확인' },
    { name: '사업자등록증 · 영업신고증(등록증)', note: '처분 대상 사업 확인' },
    { name: '위임장 · 인감(서명)', note: '대리 제출·청구 시' }
  ];

  var STAGE_DOCS = {
    pre: [{ name: '의견제출서 · 청문 의견서', note: '위반 경위·정상·감경 사유 정리' }],
    main: [{ name: '행정심판청구서 · 집행정지 신청서', note: '취지와 이유, 신청 원인' }],
    unknown: [{ name: '우체국 배송조회 · 처분일자 확인서', note: '수령일·처분일 특정' }]
  };

  /* ======================================================================
     2. 순수 함수
     ====================================================================== */

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  function parseDate(text) {
    if (!text) return null;
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(text).trim());
    if (!m) return null;
    var y = Number(m[1]);
    var mo = Number(m[2]);
    var d = Number(m[3]);
    if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return { y: y, m: mo, d: d };
  }

  function utcMs(parts) {
    return Date.UTC(parts.y, parts.m - 1, parts.d);
  }

  function addDays(parts, days) {
    var dt = new Date(utcMs(parts) + days * 86400000);
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }

  function diffDays(from, to) {
    return Math.round((utcMs(to) - utcMs(from)) / 86400000);
  }

  function todayParts() {
    var now = new Date();
    return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
  }

  function todayString() {
    var t = todayParts();
    return t.y + '-' + pad2(t.m) + '-' + pad2(t.d);
  }

  function isoDate(parts) {
    return parts.y + '-' + pad2(parts.m) + '-' + pad2(parts.d);
  }

  function koreanDate(parts) {
    return parts.y + '년 ' + parts.m + '월 ' + parts.d + '일(' + WEEKDAYS[new Date(utcMs(parts)).getUTCDay()] + ')';
  }

  function ddayLabel(days) {
    if (days > 0) return 'D-' + days;
    if (days === 0) return 'D-DAY';
    return 'D+' + Math.abs(days);
  }

  function deadlineStatus(days) {
    if (days < 0) return 'past';
    if (days === 0) return 'today';
    if (days <= 7) return 'soon';
    return 'ok';
  }

  /**
   * 기한 목록 계산 (순수 함수)
   * @param {string} receivedText 'YYYY-MM-DD' 통지서 받은 날
   * @param {string} stageKey pre | main | unknown
   * @param {string} fieldKey food | hygiene | transport | other
   * @param {string} [todayText] 기준일(테스트용). 없으면 오늘.
   * @returns {Array} 기한 객체 배열
   */
  function deadlines(receivedText, stageKey, fieldKey, todayText) {
    var base = parseDate(receivedText);
    if (!base) return [];
    var today = parseDate(todayText) || todayParts();

    function push(key, label, offset, law, note) {
      var date = addDays(base, offset);
      var days = diffDays(today, date);
      return {
        key: key,
        label: label,
        date: isoDate(date),
        dateLabel: koreanDate(date),
        days: days,
        dday: ddayLabel(days),
        status: deadlineStatus(days),
        law: law,
        note: note
      };
    }

    if (stageKey === 'pre') {
      return [
        push('opinion', '의견제출 기한 (법정 최소 10일)', 10, '행정절차법 제21조 제3항',
          '통지서에 적힌 기한이 우선입니다. 실무에서는 10~14일 안팎으로 적혀 옵니다.'),
        push('opinion14', '의견제출 여유선 (통상 14일)', 14, '통지서 기재 기한 확인',
          '14일로 적힌 경우가 많아 함께 계산했습니다. 통지서와 다르면 통지서 날짜를 따르세요.')
      ];
    }

    var list = [
      push('appeal90', '행정심판 청구 90일', 90, '행정심판법 제27조 제1항',
        '처분이 있음을 안 날부터 90일. 불변기간이라 넘기면 청구가 각하됩니다.'),
      push('appeal180', '행정심판 청구 180일', 180, '행정심판법 제27조 제3항',
        '처분이 있었던 날부터 180일. 수령이 늦었으면 남은 기간이 90일보다 짧을 수 있습니다.')
    ];
    if (fieldKey === 'transport' || fieldKey === 'other') {
      list.push(push('fine60', '과태료 이의제기 60일', 60, '질서위반행위규제법 제20조',
        '과태료 고지서를 함께 받은 경우. 이의제기하면 부과처분 효력이 상실되고 법원 과태료 재판으로 넘어갑니다.'));
    }
    return list;
  }

  function closestDeadline(list) {
    if (!list || !list.length) return null;
    var best = list[0];
    list.forEach(function (item) {
      if (item.days < best.days) best = item;
    });
    return best;
  }

  function urgencyOf(list, hasDate) {
    if (!hasDate) return 'nodate';
    if (!list.length) return 'nodate';
    var min = null;
    list.forEach(function (item) {
      if (min === null || item.days < min) min = item.days;
    });
    if (min < 0) return 'past';
    if (min === 0) return 'today';
    if (min <= 3) return 'd3';
    if (min <= 7) return 'd7';
    return 'ok';
  }

  function urgencyNote(urgency, stageKey) {
    if (urgency === 'nodate') {
      return '통지서 받은 날짜를 넣으면 남은 기한과 D-day를 자동으로 계산합니다.';
    }
    if (urgency === 'past') {
      return '기한이 지난 항목이 있습니다. 무효확인심판(기간 제한 없음)이나 처분청 직권취소 요청 등 남은 경로를 바로 확인해야 합니다.';
    }
    if (urgency === 'today') {
      return '오늘 마감입니다. 서면을 오늘 접수(방문·등기·온라인)해야 기한을 지킬 수 있습니다.';
    }
    if (urgency === 'd3') {
      return '3일 이내 마감입니다. 오늘 초안을 만들고 내일 접수하는 일정으로 움직이세요.';
    }
    if (urgency === 'd7') {
      return '7일 이내 마감입니다. 증거자료 확보와 서면 작성을 이번 주 안에 끝내야 합니다.';
    }
    return stageKey === 'pre'
      ? '기한까지 여유가 있어도 증거 확보를 먼저 하세요. CCTV 영상은 보관 기간(통상 30일)이 지나면 사라집니다.'
      : '기한까지 여유가 있어도 집행정지는 처분 집행 전에 신청해야 실효가 있습니다. 집행 개시일을 먼저 확인하세요.';
  }

  function buildDocs(fieldKey, stageKey) {
    var docs = [];
    var seen = {};

    function add(doc) {
      if (!doc || !doc.name || seen[doc.name]) return;
      seen[doc.name] = true;
      docs.push({ name: doc.name, note: doc.note || '' });
    }

    (STAGE_DOCS[stageKey] || []).forEach(add);
    COMMON_DOCS.forEach(add);
    (FIELDS[fieldKey].docs || []).forEach(add);
    return docs;
  }

  function buildProcedures(fieldKey, stageKey) {
    var field = FIELDS[fieldKey];
    var list = [];
    var key = stageKey === 'unknown' ? 'main' : stageKey;

    if (stageKey === 'pre') {
      list.push({
        title: '의견제출서 제출',
        law: '행정절차법 제27조 · 제21조 제3항',
        text: '통지서에 적힌 기한(법령상 10일 이상) 안에 위반 경위, 정상, 자진 시정, 감경 사유를 서면으로 냅니다. 증거자료를 붙일 수 있고, 기한 안에 내지 않으면 의견이 없는 것으로 봅니다.'
      });
      list.push({
        title: '청문 출석 · 의견서 제출',
        law: '행정절차법 제22조 · 제31조',
        text: '인허가 취소·자격 박탈 등은 청문 대상이고, 공중위생은 영업정지·폐쇄도 청문을 거쳐야 합니다. 청문기일 10일 전까지 통지가 오며, 불출석하면 불리하게 진행될 수 있어 의견서라도 제출합니다.'
      });
      list.push({
        title: '처분기준 · 감경 사유 확인',
        law: '업종별 처분기준(식품위생법 시행규칙 별표 23 등)',
        text: '위반 조항의 1·2·3차 기준과 감경·면제 사유(자진 시정, 위반 정도 경미, 단속 후 즉시 보완)를 표에서 찾아 의견서 근거로 적습니다.'
      });
    } else if (stageKey === 'main') {
      list.push({
        title: '행정심판 청구',
        law: '행정심판법 제27조 · 제23조',
        text: '처분을 안 날부터 90일, 처분이 있었던 날부터 180일 안에 청구합니다. 수수료가 없고, 온라인행정심판(simpan.go.kr) 또는 처분청·행정심판위원회에 청구서를 냅니다.'
      });
      list.push({
        title: '집행정지 신청',
        law: '행정심판법 제30조',
        text: '심판을 청구해도 처분은 원칙적으로 그대로 집행됩니다. 영업정지로 중대한 손해가 생길 우려가 있으면 청구와 동시에, 늦어도 위원회 의결 전까지 집행정지를 신청합니다.'
      });
      list.push({
        title: '처분청에 직권취소 · 감경 요청',
        law: '행정심판법 제25조',
        text: '청구서를 받은 처분청이 청구 이유가 있다고 인정하면 스스로 처분을 취소·변경할 수 있습니다. 사실관계 오류나 절차 하자를 정확히 짚는 것이 핵심입니다.'
      });
    } else {
      list.push({
        title: '기산점(처분을 안 날) 특정',
        law: '행정심판법 제27조 제1항',
        text: '통지서의 처분일·발송일과 등기 수령일을 확인합니다. "안 날"은 통지서를 받은 날이 기준이지만, 처분이 있었던 날부터 180일이 지나면 청구할 수 없습니다.'
      });
      list.push({
        title: '90일 · 180일 남은 기간 계산',
        law: '행정심판법 제27조',
        text: '수령일을 넣으면 위 기한 카드에서 두 기한을 함께 계산합니다. 두 기한 중 먼저 오는 쪽이 실제 마감입니다.'
      });
      list.push({
        title: '행정심판 청구 · 집행정지 신청',
        law: '행정심판법 제27조 · 제30조',
        text: '아직 기한이 남아 있다면 청구서 제출과 집행정지 신청을 함께 준비합니다. 수수료가 없고 온라인(simpan.go.kr) 또는 처분청·위원회에 낼 수 있습니다.'
      });
      list.push({
        title: '기간이 지났다면 남은 경로',
        law: '행정심판법 제27조 제7항',
        text: '무효등확인심판은 청구기간 제한이 없고, 처분청에 직권취소를 요청하는 방법도 있습니다. 다만 그 사이 영업정지 집행은 계속될 수 있습니다.'
      });
    }

    if (key === 'main' && stageKey === 'main') {
      list.push({
        title: '과징금 납부기한 연기 · 분할납부',
        law: '행정기본법 제29조 · 업종별 시행령',
        text: '영업정지 대신 과징금이 부과됐다면 납부기한 연기나 분할납부를 신청할 수 있는지 확인합니다. 기한 안에 내지 않으면 과징금 처분이 취소되고 영업정지로 돌아갈 수 있습니다.'
      });
    }

    (field.procs[key] || []).forEach(function (item) { list.push(item); });
    return list;
  }

  /**
   * @param {{stage:string, field:string, received:string, today:string, docs:Object}} state
   * @returns {null|Object} 단계·분야가 선택되면 진단 결과
   */
  function diagnose(state) {
    if (!state) return null;
    var stage = STAGES[state.stage];
    var field = FIELDS[state.field];
    if (!stage || !field) return null;

    var received = parseDate(state.received);
    var today = parseDate(state.today) || todayParts();
    var receivedFuture = !!(received && diffDays(today, received) > 0);
    var list = receivedFuture ? [] : deadlines(state.received, state.stage, state.field, state.today);
    var urgency = urgencyOf(list, !!received && !receivedFuture);

    var docs = buildDocs(state.field, state.stage);
    var checked = 0;
    docs.forEach(function (doc) {
      if (state.docs && state.docs[doc.name]) checked += 1;
    });

    var cautions = [];
    stage.cautions.forEach(function (text) {
      cautions.push({ tag: '단계', tone: 'stage', text: text });
    });
    field.cautions.forEach(function (text) {
      cautions.push({ tag: '분야', tone: 'industry', text: text });
    });
    cautions.push({ tag: '기한', tone: 'area', text: urgencyNote(urgency, state.stage) });

    return {
      stage: state.stage,
      field: state.field,
      stageLabel: stage.label,
      stageShort: stage.short,
      fieldLabel: field.label,
      fieldShort: field.short,
      headline: stage.headline,
      bars: stage.bars,
      authority: field.authority.slice(),
      basis: field.basis,
      swap: field.swap,
      received: received ? isoDate(received) : '',
      receivedLabel: received ? koreanDate(received) : '',
      receivedFuture: receivedFuture,
      todayLabel: koreanDate(today),
      deadlines: list,
      urgency: urgency,
      urgencyNote: urgencyNote(urgency, state.stage),
      procedures: buildProcedures(state.field, state.stage),
      cautions: cautions,
      docs: docs,
      docChecked: checked,
      nextStep: stage.nextStep,
      summaryLine: field.short + ' · ' + stage.short + ' — ' +
        (received ? (list.length ? '가장 가까운 기한 ' + closestDeadline(list).dday : '기한 계산 불가') : '수령일 미입력')
    };
  }

  function renderDeadlines(r) {
    if (!r.deadlines.length) {
      var message = r.receivedFuture
        ? '수령일이 오늘보다 뒤입니다. 통지서에 적힌 날짜를 다시 확인해 주세요.'
        : '통지서 받은 날짜를 넣으면 기한을 계산합니다.';
      return '<div class="dl-empty"><strong>기한을 계산하지 못했습니다</strong><p>' + esc(message) + '</p></div>';
    }

    var items = r.deadlines.map(function (item) {
      return '<li class="dl dl--' + esc(item.status) + '">' +
        '<div class="dl-main">' +
          '<strong>' + esc(item.label) + '</strong>' +
          '<em>' + esc(item.dateLabel) + ' · ' + esc(item.law) + '</em>' +
          '<p>' + esc(item.note) + '</p>' +
        '</div>' +
        '<span class="dl-badge">' + esc(item.dday) + '</span>' +
      '</li>';
    }).join('');

    return '<div class="dl-basis">' + esc(r.receivedLabel) + ' 수령 기준 · ' + esc(r.todayLabel) + ' 현재</div>' +
      '<ul class="dl-list">' + items + '</ul>' +
      '<p class="dl-foot">처분이 있었던 날(180일 기산점)은 통지서 발송일·처분일 기준이라 수령일과 다를 수 있습니다. 계산은 수령일을 기산점으로 놓은 보수적 추정입니다.</p>';
  }

  function renderProcedures(r) {
    return r.procedures.map(function (item, index) {
      return '<div class="proc">' +
        '<span class="proc-num" aria-hidden="true">' + (index + 1) + '</span>' +
        '<div class="proc-body">' +
          '<strong>' + esc(item.title) + '</strong>' +
          '<span class="law">' + esc(item.law) + '</span>' +
          '<p>' + esc(item.text) + '</p>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderResult(r, state) {
    var chips = [
      '<li class="chip-lead">' + esc(r.fieldLabel) + '</li>',
      '<li>' + esc(r.stageShort) + '</li>',
      r.received ? '<li>' + esc(r.received) + ' 수령</li>' : '<li>수령일 미입력</li>'
    ].join('');

    var authority = r.authority.map(function (line) {
      return '<li>' + esc(line) + '</li>';
    }).join('');

    var cautions = r.cautions.map(function (item) {
      return '<div class="caution">' +
        '<span class="tag tag--' + esc(item.tone) + '">' + esc(item.tag) + '</span>' +
        '<p>' + esc(item.text) + '</p>' +
        '</div>';
    }).join('');

    var docs = r.docs.map(function (doc, index) {
      var done = !!(state && state.docs && state.docs[doc.name]);
      return '<label class="doc' + (done ? ' is-done' : '') + '">' +
        '<input type="checkbox" data-doc-index="' + index + '"' + (done ? ' checked' : '') + '>' +
        '<span class="doc-body"><strong>' + esc(doc.name) + '</strong>' +
        (doc.note ? '<em>' + esc(doc.note) + '</em>' : '') +
        '</span></label>';
    }).join('');

    var done = r.docChecked;
    var total = r.docs.length;
    var percent = total ? Math.round((done / total) * 100) : 0;
    var periodText = r.deadlines.length ? closestDeadline(r.deadlines).dday : (r.received ? '기한 확인' : '날짜 입력 전');

    return '' +
      '<div class="result-bar">' +
        '<ul class="result-chips">' + chips + '</ul>' +
        '<p class="period"><span>가장 가까운 기한</span>' + esc(periodText) + '</p>' +
      '</div>' +
      '<p class="result-headline">' + esc(r.headline) + '</p>' +
      '<div class="result-grid">' +
        '<section class="card card--wide card--dday">' +
          '<div class="card-head"><h3>기한 D-day</h3>' +
            '<span class="count">' + (r.deadlines.length ? r.deadlines.length + '개 기한' : '계산 전') + '</span></div>' +
          renderDeadlines(r) +
        '</section>' +
        '<section class="card">' +
          '<div class="card-head"><h3>적용 법령 · 관할</h3></div>' +
          '<p class="permit-name">' + esc(r.fieldLabel) + '</p>' +
          '<span class="law">' + esc(r.basis) + '</span>' +
          '<ul class="authority">' + authority + '</ul>' +
        '</section>' +
        '<section class="card">' +
          '<div class="card-head"><h3>과징금 전환 · 감경</h3></div>' +
          '<p class="swap-note">' + esc(r.swap) + '</p>' +
        '</section>' +
        '<section class="card card--wide">' +
          '<div class="card-head"><h3>지금 단계에서 할 수 있는 절차</h3>' +
            '<span class="count">' + r.procedures.length + '단계</span></div>' +
          '<div class="procs">' + renderProcedures(r) + '</div>' +
        '</section>' +
        '<section class="card card--wide">' +
          '<div class="card-head"><h3>준비해야 할 증빙자료</h3>' +
            '<span class="count" id="doc-count">' + done + '/' + total + ' 확인</span></div>' +
          '<div class="doc-progress">' +
            '<div class="progress"><div class="progress-bar" id="doc-bar" style="width:' + percent + '%"></div></div>' +
          '</div>' +
          '<div class="doc-list">' + docs + '</div>' +
        '</section>' +
        '<section class="card card--wide">' +
          '<div class="card-head"><h3>놓치면 안 되는 기한 · 골든타임</h3>' +
            '<span class="count">' + esc(r.bars) + '</span></div>' +
          '<div class="cautions">' + cautions + '</div>' +
        '</section>' +
        '<section class="card card--wide next-step">' +
          '<h3>다음 단계</h3>' +
          '<p>' + esc(r.nextStep) + '</p>' +
          '<p class="next-note">※ 행정소송 등 법원 소송 절차는 변호사 확인이 필요합니다. 이 도구는 의견제출·청문·행정심판 등 행정청에 대한 구제 절차만 안내합니다.</p>' +
        '</section>' +
      '</div>';
  }

  function buildResultText(r) {
    if (!r) return '';
    var lines = [];
    lines.push('[영업정지·행정처분 대응 진단 결과]');
    lines.push('· 분야: ' + r.fieldLabel);
    lines.push('· 단계: ' + r.stageLabel);
    lines.push('· 수령일: ' + (r.received || '(미입력)'));
    lines.push('');
    lines.push('[기한]');
    if (r.deadlines.length) {
      r.deadlines.forEach(function (item) {
        lines.push('· ' + item.label + ' — ' + item.date + ' (' + item.dday + ') · ' + item.law);
      });
    } else {
      lines.push('· 수령일을 입력하면 90일·180일 기한을 계산합니다.');
    }
    lines.push('');
    lines.push('[가능한 절차]');
    r.procedures.forEach(function (item, index) {
      lines.push((index + 1) + '. ' + item.title + ' (' + item.law + ') — ' + item.text);
    });
    lines.push('');
    lines.push('[증빙자료 ' + r.docs.length + '종]');
    r.docs.forEach(function (doc) {
      lines.push('· ' + doc.name + (doc.note ? ' — ' + doc.note : ''));
    });
    lines.push('');
    lines.push('[골든타임] ' + r.urgencyNote);
    lines.push('[다음 단계] ' + r.nextStep);
    lines.push('');
    lines.push('※ 행정소송 등 법원 소송 절차는 변호사 확인이 필요합니다.');
    lines.push('· 온라인 행정심판: ' + SITE.simpan);
    lines.push('— ' + SITE.name + ' · 대응 진단 결과 (기준일 ' + SITE.basisDate + ')');
    return lines.join('\n');
  }

  /* 테스트용 내보내기 (브라우저에서는 무시됨) */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      SITE: SITE,
      STAGES: STAGES,
      FIELDS: FIELDS,
      COMMON_DOCS: COMMON_DOCS,
      STAGE_DOCS: STAGE_DOCS,
      parseDate: parseDate,
      addDays: addDays,
      diffDays: diffDays,
      ddayLabel: ddayLabel,
      koreanDate: koreanDate,
      deadlines: deadlines,
      closestDeadline: closestDeadline,
      urgencyOf: urgencyOf,
      diagnose: diagnose,
      renderResult: renderResult,
      buildResultText: buildResultText
    };
  }

  /* ======================================================================
     3. 화면 연결
     ====================================================================== */
  if (typeof document === 'undefined') return;

  var STATE = {
    stage: null,
    field: null,
    received: '',
    docs: {}
  };

  function $(selector) {
    return document.querySelector(selector);
  }

  function $all(selector) {
    return Array.prototype.slice.call(document.querySelectorAll(selector));
  }

  var els = {};
  var toastTimer = null;

  function readState() {
    var stage = document.querySelector('input[name="stage"]:checked');
    var field = document.querySelector('input[name="field"]:checked');
    STATE.stage = stage ? stage.value : null;
    STATE.field = field ? field.value : null;
    if (els.date) STATE.received = els.date.value || '';
    return STATE;
  }

  function updateOptionUI() {
    $all('.opt').forEach(function (label) {
      var input = label.querySelector('input');
      var box = label.querySelector('.opt-state');
      if (!input) return;
      var on = input.checked;
      label.classList.toggle('is-selected', on);
      if (box) box.textContent = on ? '선택됨' : '선택';
    });
  }

  function updateSteps(hasResult) {
    var steps = $all('.steps li');
    if (!steps.length) return;
    steps[0].classList.toggle('is-active', !!STATE.stage);
    steps[1].classList.toggle('is-active', !!STATE.field);
    steps[2].classList.toggle('is-active', hasResult);
  }

  function missingText() {
    var missing = [];
    if (!STATE.stage) missing.push('처분 단계');
    if (!STATE.field) missing.push('분야');
    if (!missing.length) return '';
    return missing.join(', ') + '를 선택하면 대응 절차와 기한이 바로 정리됩니다.';
  }

  function updateDateError() {
    if (!els.dateError) return;
    var parts = parseDate(els.date.value);
    var today = todayParts();
    if (parts && diffDays(today, parts) > 0) {
      els.dateError.textContent = '오늘보다 뒤 날짜입니다. 통지서에 적힌 날짜를 다시 확인해 주세요.';
      els.dateError.hidden = false;
      els.date.classList.add('is-invalid');
    } else {
      els.dateError.hidden = true;
      els.dateError.textContent = '';
      els.date.classList.remove('is-invalid');
    }
  }

  function update() {
    readState();
    var r = diagnose(STATE);
    updateOptionUI();
    updateSteps(!!r);

    if (r) {
      els.resultBody.innerHTML = renderResult(r, STATE);
      els.resultBody.hidden = false;
      els.resultEmpty.hidden = true;
      els.lead.textContent = r.summaryLine;
    } else {
      els.resultBody.hidden = true;
      els.resultBody.innerHTML = '';
      els.resultEmpty.hidden = false;
      els.lead.textContent = '처분 단계와 분야를 선택하면 지금 할 수 있는 절차와 기한이 여기에 표시됩니다.';
      els.emptySub.textContent = missingText();
    }
  }

  function updateDocProgress() {
    var r = diagnose(STATE);
    if (!r) return;
    var done = 0;
    r.docs.forEach(function (doc) {
      if (STATE.docs[doc.name]) done += 1;
    });
    var total = r.docs.length;
    var percent = total ? Math.round((done / total) * 100) : 0;
    var count = document.getElementById('doc-count');
    var bar = document.getElementById('doc-bar');
    if (count) count.textContent = done + '/' + total + ' 확인';
    if (bar) bar.style.width = percent + '%';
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

  function copyResult() {
    var r = diagnose(STATE);
    if (!r) {
      showToast('먼저 처분 단계와 분야를 선택해 주세요.');
      document.getElementById('diagnose').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    var text = buildResultText(r);
    copyText(text).then(function (ok) {
      showToast(ok ? '진단 결과를 복사했습니다.' : '복사가 되지 않았습니다. 화면의 내용을 직접 선택해 주세요.');
    });
  }

  function selectValue(name, value) {
    var input = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
    if (input) input.checked = true;
  }

  function setDate(daysAgo) {
    var date = addDays(todayParts(), -daysAgo);
    els.date.value = isoDate(date);
    updateDateError();
    update();
  }

  function fillSample() {
    selectValue('stage', 'main');
    selectValue('field', 'food');
    setDate(9);
  }

  function resetAll() {
    $all('#diag-form input[type="radio"], #diag-form input[type="checkbox"]').forEach(function (input) {
      input.checked = false;
    });
    if (els.date) els.date.value = '';
    STATE.docs = {};
    updateDateError();
    update();
    var first = document.querySelector('#opt-stage input');
    if (first) first.focus();
  }

  function init() {
    els.resultBody = document.getElementById('result-body');
    els.resultEmpty = document.getElementById('result-empty');
    els.emptySub = document.getElementById('empty-sub');
    els.lead = document.getElementById('result-lead');
    els.date = document.getElementById('notice-date');
    els.dateError = document.getElementById('date-error');
    els.toast = document.getElementById('toast');

    if (!els.resultBody) return;

    var form = document.getElementById('diag-form');
    if (form) {
      form.addEventListener('change', function (event) {
        if (event.target === els.date) updateDateError();
        update();
      });
      form.addEventListener('submit', function (event) { event.preventDefault(); });
    }

    $all('[data-days]').forEach(function (button) {
      button.addEventListener('click', function () {
        setDate(Number(button.getAttribute('data-days')));
      });
    });

    var sampleBtn = document.getElementById('sample-btn');
    if (sampleBtn) sampleBtn.addEventListener('click', fillSample);

    var resetBtn = document.getElementById('reset-btn');
    if (resetBtn) resetBtn.addEventListener('click', resetAll);

    els.resultBody.addEventListener('change', function (event) {
      var input = event.target;
      if (!input || !input.getAttribute || input.getAttribute('data-doc-index') === null) return;
      var r = diagnose(STATE);
      if (!r) return;
      var doc = r.docs[Number(input.getAttribute('data-doc-index'))];
      if (!doc) return;
      STATE.docs[doc.name] = input.checked;
      var row = input.parentNode;
      if (row && row.classList) row.classList.toggle('is-done', input.checked);
      updateDocProgress();
    });

    var resultCopy = document.getElementById('result-copy');
    if (resultCopy) resultCopy.addEventListener('click', copyResult);

    updateDateError();
    update();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

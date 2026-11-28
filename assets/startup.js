/* ==========================================================================
   생활도구허브 — 창업 인허가 준비 자가진단 (도구 1)
   정적 호스팅용 스크립트 (외부 라이브러리 없음)

   구성
   1) 상수·진단 데이터 (업종 5종 · 면적 5구간 · 단계 3종 · 준비 체크 3항목)
   2) 순수 함수 (진단 계산, 결과 렌더, 결과 텍스트 생성)
   3) 화면 연결 (init)

   ※ 모든 계산은 브라우저 안에서만 이루어지며 어디에도 저장하지 않습니다.
   ※ 이 도구는 일반적인 준비 방향을 안내하며, 실제 인허가 가능 여부와
     구비서류는 관할 기관의 확인이 우선입니다.
   ========================================================================== */
(function () {
  'use strict';

  /* ======================================================================
     1. 상수 · 데이터
     ====================================================================== */

  var SITE = {
    name: '생활도구허브',
    email: 'lim3624@naver.com',
    basisDate: '2026년 11월 28일'
  };

  var INDUSTRIES = {
    food: {
      label: '일반·휴게음식점 / 카페',
      short: '음식점·카페',
      permit: '일반음식점(휴게음식점·제과점) 영업신고',
      law: '식품위생법 제37조',
      authority: [
        '관할 시·군·구청 위생(식품위생) 담당 부서',
        '보건소 — 시설·위생 지도점검',
        '소방서 — 다중이용업 안전시설 완비증명(해당 시)'
      ],
      cautions: [
        '주류를 판매하고 식사와 함께 음주가 가능한 형태면 일반음식점, 주류 없이 음료·간단한 음식 위주면 휴게음식점·제과점으로 신고 업종이 달라집니다.',
        '조리장·객실·화장실·급배수·환기 등 시설기준은 인테리어 전에 도면으로 확인해야 사후 보완 비용을 줄일 수 있습니다.',
        '영업자와 종업원의 건강진단(보건증)을 영업 전에 받고, 신규 위생교육을 이수한 뒤 신고하는 것이 원칙입니다.',
        '영업신고증을 받기 전에 영업을 시작하면 무허가 영업으로 과태료·영업정지 처분을 받을 수 있습니다.'
      ],
      docs: [
        { name: '영업신고서', note: '관할 구청 서식 · 영업장 면적 기재' },
        { name: '위생교육 수료증', note: '신규 교육 이수 후 발급' },
        { name: '영업시설·설비 개요서', note: '도면과 함께 제출' },
        { name: '임대차계약서 사본 · 건축물대장', note: '영업장 사용 권리 확인' },
        { name: '건강진단(보건증) 결과', note: '영업자·종업원' },
        { name: '소방 안전시설 완비증명서', note: '다중이용업 해당 시 · 소방서' }
      ],
      period: '3~7일'
    },
    beauty: {
      label: '미용업',
      short: '미용업',
      permit: '미용업 영업신고',
      law: '공중위생관리법 제3조',
      authority: [
        '관할 시·군·구청 보건(위생) 담당 부서',
        '보건소 — 시설·위생 지도점검'
      ],
      cautions: [
        '일반·피부·네일 등 업종에 맞는 미용사 면허가 필요하고, 1개의 면허로 두 곳에 영업 신고를 할 수 없습니다.',
        '위생교육 3시간을 영업 전에 이수해야 하며, 부득이한 사유가 있으면 신고 후 6개월 이내에 받을 수 있습니다.',
        '기구 소독장비와 소독·미소독 기구 분리 보관 등 시설·설비기준(공중위생관리법 시행규칙 별표 1)을 갖춰야 합니다.',
        '점 빼기·문신·쌍꺼풀 수술 등 의료행위로 보이는 시술은 미용업으로 할 수 없습니다.',
        '건축물 용도가 근린생활시설·판매시설 등이어야 신고가 가능합니다.'
      ],
      docs: [
        { name: '영업신고서', note: '관할 구청 서식' },
        { name: '위생교육 수료증', note: '3시간 이수' },
        { name: '영업시설·설비 개요서', note: '시설기준 확인용' },
        { name: '미용사 면허증', note: '업종에 맞는 면허' },
        { name: '임대차계약서 · 건축물대장', note: '영업장 사용 권리 확인' },
        { name: '대표자 신분증', note: '본인 확인' }
      ],
      period: '즉시~3일'
    },
    factory: {
      label: '소규모 제조업 / 공장등록',
      short: '제조업·공장',
      permit: '공장설립승인 또는 공장등록',
      law: '산업집적활성화 및 공장설립에 관한 법률 제13조·제16조',
      authority: [
        '관할 시·군·구청 공장(기업지원) 담당 부서',
        '공장설립지원센터 — 인허가 의제 협의',
        '환경·소방 부서 — 업종별 배출시설·위험물 협의'
      ],
      cautions: [
        '공장건축면적 500㎡ 이상이면 공장설립승인 대상이고, 500㎡ 미만은 공장등록 신청이나 인허가 의제(승인) 중에서 방식을 정합니다.',
        '수도권 과밀억제권역에서는 공장건축면적 500㎡ 이상 공장의 신설·증설·이전이 원칙적으로 제한됩니다. 인천 계양·서해구는 권역 확인이 먼저입니다.',
        '건축물 용도(공장·제조업소), 공장입지기준, 업종별 기준공장면적률을 함께 확인해야 합니다.',
        '업종에 따라 대기·폐수 배출시설 신고, 위험물 저장소, 소방시설 설치가 별도로 필요합니다.'
      ],
      docs: [
        { name: '공장설립승인 신청서', note: '500㎡ 미만은 공장등록 신청서' },
        { name: '사업계획서', note: '업종·규모·공정 정리' },
        { name: '토지이용계획확인서', note: '용도지역·규제 확인' },
        { name: '건축물대장 · 건축허가 서류', note: '건축면적·용도 확인' },
        { name: '공장입지 확인 서류', note: '입지기준 적합 여부' },
        { name: '환경 배출시설 신고서류', note: '업종에 따라 해당' }
      ],
      period: '3~6주'
    },
    job: {
      label: '유료직업소개소',
      short: '직업소개소',
      permit: '국내 유료직업소개사업 등록',
      law: '직업안정법 제19조',
      authority: [
        '관할 시·군·구청 일자리(고용) 담당 부서',
        '고용센터 — 등록·지도점검 협업'
      ],
      cautions: [
        '대표자 자격(직업상담사 1·2급, 직업소개 관련 상담업무 2년, 공인노무사, 공무원 2년, 사회복지사 등) 중 하나를 갖춰야 합니다.',
        '전용면적 10㎡ 이상의 사무실을 확보하고, 건축물대장상 용도가 사무실 등으로 맞아야 합니다.',
        '사업소마다 자격을 갖춘 직업상담원 1명 이상이 필요합니다. 대표자가 자격을 갖추고 상시 근무하면 대체할 수 있습니다.',
        '국내 사업소별 1천만 원 보증보험(또는 예치)에 가입한 뒤 등록증이 나옵니다.',
        '식품접객업·숙박업·결혼중개업은 겸업할 수 없습니다.'
      ],
      docs: [
        { name: '등록신청서', note: '관할 구청 서식' },
        { name: '대표자 자격 증명서류', note: '자격증 또는 경력증명' },
        { name: '직업상담원 자격 서류 · 종사자 명부', note: '상담원 1명 이상' },
        { name: '임대차계약서 · 건축물대장', note: '전용면적 10㎡ 이상·사무실 용도' },
        { name: '보증보험증권', note: '국내 1천만 원' },
        { name: '신분증 · 사진', note: '대표자·상담원' }
      ],
      period: '3~7일'
    },
    other: {
      label: '기타 자유업 · 신고업',
      short: '기타 업종',
      permit: '업종별 신고·등록·허가',
      law: '업종별 개별 법령',
      authority: [
        '업종별 소관 부서(구청 위생·건축·일자리·문화 등)',
        '소방서·경찰서 등 별도 협의 대상 확인'
      ],
      cautions: [
        '같은 매장이라도 학원·숙박·노래연습장·세탁·사진관 등 업종에 따라 신고처와 시설기준이 완전히 달라집니다.',
        '신고가 없는 자유업이라도 건축물 용도, 소방시설, 옥외광고물(간판) 신고는 별도로 확인해야 합니다.',
        '온라인 판매, 주류·식품 취급, 프랜차이즈 여부에 따라 추가 인허가가 생길 수 있습니다.',
        '업종이 확정되지 않았다면 사업 내용을 한 장으로 정리해 상담받는 것이 가장 빠릅니다.'
      ],
      docs: [
        { name: '사업계획서', note: '업종·운영 방식 정리' },
        { name: '임대차계약서 · 건축물대장', note: '용도·면적 확인' },
        { name: '대표자 신분증', note: '본인 확인' },
        { name: '업종별 요건 확인 서류', note: '업종 확정 후 준비' },
        { name: '옥외광고물 신고서', note: '간판 설치 시' }
      ],
      period: '1~4주'
    }
  };

  var AREAS = {
    lt100: { label: '100㎡ 미만', short: '100㎡ 미만' },
    a100: { label: '100~300㎡ 미만', short: '100~300㎡' },
    a300: { label: '300~500㎡ 미만', short: '300~500㎡' },
    gt500: { label: '500㎡ 이상', short: '500㎡ 이상' },
    unknown: { label: '모름 (확인 필요)', short: '면적 미확인' }
  };

  var AREA_NOTES = {
    lt100: {
      def: '영업장 100㎡ 미만이면 소방 다중이용업 기준 아래일 수 있지만, 지하에 있으면 66㎡부터 적용되고 지상 1층 여부에 따라 달라집니다. 층 위치까지 확인하세요.',
      food: '영업장 100㎡ 미만이면 다중이용업 기준 아래일 수 있습니다. 다만 지하에 있으면 66㎡부터 적용되고, 지상 1층·지상과 직접 접하는 층은 제외됩니다.',
      beauty: '소규모 매장이라도 기구 소독장비와 소독·미소독 기구 분리 보관 등 시설기준은 동일하게 적용됩니다.',
      job: '직업소개소는 전용면적 10㎡ 이상이면 되므로 소규모 사무실도 가능합니다. 사무실 용도와 상담 공간을 확인하세요.',
      factory: '500㎡ 미만은 공장설립승인 대상이 아니어도 공장등록이나 건축물 용도 확인이 필요할 수 있습니다.'
    },
    a100: {
      def: '100㎡를 넘으면 소방·위생 설비 기준이 한 단계 올라갑니다. 도면상 면적과 대장 면적이 같은지 확인하세요.',
      food: '영업장 100㎡ 이상이면 다중이용업에 해당할 수 있어 소방 안전시설 완비증명과 화재보험 가입이 필요합니다(지상 1층 등 제외 요건 확인).',
      beauty: '객석과 시술 공간 구획, 급배수·환기 시설을 도면에서 함께 확인하세요.',
      job: '면적은 충분합니다. 건축물대장상 사무실 용도와 출입 구조를 확인하세요.',
      factory: '공장건축면적 500㎡ 미만 구간입니다. 공장등록 신청과 인허가 의제 중 어느 방식이 맞는지 확인해야 합니다.'
    },
    a300: {
      def: '300㎡를 넘으면 부설주차장 대수, 소방·전기 용량, 위생설비 기준이 함께 달라집니다.',
      food: '300㎡를 넘으면 근린생활시설 허용 범위와 부설주차장 대수, 소방·전기 용량을 다시 확인해야 합니다. 지자체 도시계획조례도 함께 보세요.',
      beauty: '면적이 넓어지면 소방시설과 주차 대수 기준이 올라갑니다. 층 전체를 쓰면 방화구획도 확인하세요.',
      job: '등록 요건은 전용면적 10㎡ 이상으로 같습니다. 임대차계약서상 전용면적과 용도를 확인하세요.',
      factory: '500㎡에 가까워질수록 공장설립승인 대상 여부를 미리 계산해야 합니다. 기준은 건축면적입니다.'
    },
    gt500: {
      def: '500㎡ 이상은 소방시설(스프링클러 등)과 주차·편의시설 기준이 크게 강화됩니다. 건축·소방 협의를 먼저 하세요.',
      food: '500㎡ 이상 매장은 스프링클러 등 소방시설과 주차·편의시설 기준이 강화됩니다. 인테리어 전 소방 협의가 필수입니다.',
      beauty: '대형 매장은 소방시설과 피난 동선, 주차 대수까지 건축 단계에서 확인해야 합니다.',
      job: '면적이 넓어도 등록 요건은 전용면적 10㎡ 이상으로 같습니다. 사무실 용도와 계약 내용을 확인하세요.',
      factory: '공장건축면적 500㎡ 이상이면 공장설립승인 대상이고, 과밀억제권역에서는 신설·증설이 제한됩니다. 입지 확인이 먼저입니다.'
    },
    unknown: {
      def: '건축물대장 전유면적과 계약서상 전용면적이 다를 수 있습니다. 대장 확인 후 다시 진단하세요.'
    }
  };

  var STAGES = {
    s1: {
      label: '임대차 계약 전',
      short: '계약 전',
      headline: '계약 전 확인이 가장 중요합니다',
      cautions: [
        '계약 전에 건축물대장 용도·위반건축물 표시·권리관계(근저당·가압류)를 확인하세요.',
        '업종 제한, 원상복구, 권리금, 잔여 임대기간을 특약으로 남기세요.',
        '용도가 맞지 않으면 계약 후 용도변경 비용과 기간이 발생합니다.'
      ],
      action: '오늘 할 일 — 후보 건물 2~3곳의 건축물대장을 떼어 용도와 위반건축물 표시를 비교하세요.',
      docs: [
        { name: '건축물대장 · 토지이용계획확인서', note: '계약 전 용도·규제 확인' }
      ]
    },
    s2: {
      label: '계약 완료 · 인테리어 전',
      short: '인테리어 전',
      headline: '공사 전 도면·설비 점검이 핵심입니다',
      cautions: [
        '시설기준에 맞춘 도면을 먼저 확정한 뒤 공사하세요. 사후 보완은 비용이 크게 늘어납니다.',
        '소방·전기·가스 증설이 필요한지 공사 전에 확인하세요.',
        '용도변경이나 경미한 변경 신고가 필요하면 인테리어 착공 전에 접수하세요.'
      ],
      action: '이번 주 할 일 — 도면과 건축물대장을 들고 관할 부서에 사전 상담을 다녀오세요.',
      docs: [
        { name: '영업장 도면(시설 배치도)', note: '시설기준·소방 협의용' }
      ]
    },
    s3: {
      label: '오픈 임박',
      short: '오픈 임박',
      headline: '사전 요건을 끝내고 접수일을 먼저 잡으세요',
      cautions: [
        '위생교육·건강진단·보증보험 등 사전 요건을 먼저 끝내야 신고가 처리됩니다.',
        '신고·등록증 없이 영업하면 무허가 영업으로 과태료·영업정지 대상입니다. 오픈일을 처리 완료일 이후로 잡으세요.',
        '간판(옥외광고물) 신고와 카드 단말·POS 세팅도 함께 확인하세요.'
      ],
      action: '바로 할 일 — 사전 요건 서류를 챙겨 접수 가능일을 확인하고, 오픈일을 조정하세요.',
      docs: []
    }
  };

  var AREA_DOCS = {
    a300: [{ name: '영업장 도면(시설 배치도)', note: '구획·면적 확인', only: ['food', 'beauty', 'other'] }],
    gt500: [{ name: '소방시설·전기 설비 확인서', note: '500㎡ 이상 규모 기준', only: ['food', 'beauty', 'factory', 'other'] }],
    unknown: [{ name: '건축물대장(전유면적 확인)', note: '면적 확정 후 재진단' }]
  };

  var CHECKS = [
    { key: 'building', label: '건축물대장 용도', short: '대장 용도' },
    { key: 'education', label: '위생·법정교육', short: '교육' },
    { key: 'qualification', label: '대표자 자격·보건증', short: '자격·보건증' }
  ];

  var CHECK_NOTES = {
    food: {
      building: '건축물대장 용도(제1·2종 근린생활시설 여부)',
      education: '신규 위생교육(한국외식업중앙회 등) 이수',
      qualification: '대표자·종업원 건강진단(보건증)'
    },
    beauty: {
      building: '건축물대장 용도(근린생활시설·판매시설)',
      education: '공중위생 위생교육 3시간',
      qualification: '미용사 면허(일반·피부·네일)'
    },
    factory: {
      building: '건축물대장 용도(공장·제조업소)',
      education: '업종별 법정교육·환경 교육',
      qualification: '업종별 기술인력·시설 요건'
    },
    job: {
      building: '사무실 용도(건축물대장)',
      education: '직업소개 종사자 교육',
      qualification: '대표자 자격(직업상담사 등)·직업상담원'
    },
    other: {
      building: '건축물대장 용도',
      education: '업종별 사전교육',
      qualification: '대표자 자격·면허'
    }
  };

  /* ======================================================================
     2. 순수 함수
     ====================================================================== */

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function areaNote(industryKey, areaKey) {
    var table = AREA_NOTES[areaKey] || AREA_NOTES.unknown;
    return table[industryKey] || table.def;
  }

  function buildCautions(industryKey, areaKey, stageKey) {
    var list = [];
    var industry = INDUSTRIES[industryKey];
    industry.cautions.slice(0, 3).forEach(function (text) {
      list.push({ tag: '업종', tone: 'industry', text: text });
    });
    list.push({ tag: '면적', tone: 'area', text: areaNote(industryKey, areaKey) });
    STAGES[stageKey].cautions.slice(0, 2).forEach(function (text) {
      list.push({ tag: '단계', tone: 'stage', text: text });
    });
    return list;
  }

  function buildDocs(industryKey, areaKey, stageKey) {
    var docs = [];
    var seen = {};

    function add(doc) {
      if (!doc || !doc.name || seen[doc.name]) return;
      seen[doc.name] = true;
      docs.push({ name: doc.name, note: doc.note || '' });
    }

    INDUSTRIES[industryKey].docs.forEach(add);
    (AREA_DOCS[areaKey] || []).forEach(function (doc) {
      if (!doc.only || doc.only.indexOf(industryKey) !== -1) add(doc);
    });
    (STAGES[stageKey].docs || []).forEach(add);
    return docs;
  }

  /**
   * @param {{industry:string, area:string, stage:string, checks:Object, docs:Object}} state
   * @returns {null|Object} 필수 3항목이 모두 선택되면 진단 결과, 아니면 null
   */
  function diagnose(state) {
    if (!state) return null;
    var industry = INDUSTRIES[state.industry];
    var area = AREAS[state.area];
    var stage = STAGES[state.stage];
    if (!industry || !area || !stage) return null;

    var checks = state.checks || {};
    var pending = CHECKS.filter(function (item) { return !checks[item.key]; }).map(function (item) {
      return {
        key: item.key,
        label: item.label,
        note: (CHECK_NOTES[state.industry] || {})[item.key] || ''
      };
    });

    if (state.area === 'unknown') {
      pending.push({
        key: 'area',
        label: '영업장 면적',
        note: '건축물대장 전유면적으로 확인 후 다시 진단하세요'
      });
    }

    var docs = buildDocs(state.industry, state.area, state.stage);
    var checkedDocs = 0;
    docs.forEach(function (doc) {
      if (state.docs && state.docs[doc.name]) checkedDocs += 1;
    });

    return {
      industry: state.industry,
      area: state.area,
      stage: state.stage,
      industryLabel: industry.label,
      areaLabel: area.label,
      stageLabel: stage.label,
      permit: industry.permit,
      law: industry.law,
      authority: industry.authority.slice(),
      cautions: buildCautions(state.industry, state.area, state.stage),
      docs: docs,
      docChecked: checkedDocs,
      period: industry.period,
      periodNote: stage.action,
      headline: stage.headline,
      nextStep: stage.action,
      pending: pending,
      checksDone: CHECKS.length - pending.filter(function (p) { return p.key !== 'area'; }).length,
      summaryLine: industry.label + ' · ' + area.label + ' · ' + stage.label + ' — ' + stage.headline + '.'
    };
  }

  function renderResult(r, state) {
    var chips = [
      '<li class="chip-lead">' + esc(r.industryLabel) + '</li>',
      '<li>' + esc(r.areaLabel) + '</li>',
      '<li>' + esc(r.stageLabel) + '</li>'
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

    var pendingHtml;
    if (r.pending.length === 0) {
      pendingHtml = '<div class="all-done"><span aria-hidden="true">✓</span>세 항목 모두 확인하셨습니다. 바로 접수를 준비하세요.</div>';
    } else {
      pendingHtml = '<ul class="checklist">' + r.pending.map(function (item) {
        return '<li><span class="dot todo" aria-hidden="true">!</span><span>' +
          '<strong>' + esc(item.label) + ' — 아직 확인 필요</strong>' +
          (item.note ? '<em>' + esc(item.note) + '</em>' : '') +
          '</span></li>';
      }).join('') + '</ul>';
    }

    return '' +
      '<div class="result-bar">' +
        '<ul class="result-chips">' + chips + '</ul>' +
        '<p class="period"><span>예상 소요</span>' + esc(r.period) + '</p>' +
      '</div>' +
      '<div class="result-grid">' +
        '<section class="card">' +
          '<div class="card-head"><h3>인허가 유형 · 관할</h3></div>' +
          '<p class="permit-name">' + esc(r.permit) + '</p>' +
          '<span class="law">' + esc(r.law) + '</span>' +
          '<ul class="authority">' + authority + '</ul>' +
        '</section>' +
        '<section class="card">' +
          '<div class="card-head"><h3>사전 준비 확인</h3>' +
            '<span class="count">' + r.checksDone + '/' + CHECKS.length + '</span></div>' +
          pendingHtml +
        '</section>' +
        '<section class="card card--wide">' +
          '<div class="card-head"><h3>핵심 주의사항</h3>' +
            '<span class="count">' + r.cautions.length + '가지</span></div>' +
          '<div class="cautions">' + cautions + '</div>' +
        '</section>' +
        '<section class="card card--wide">' +
          '<div class="card-head"><h3>구비서류</h3>' +
            '<span class="count" id="doc-count">' + done + '/' + total + ' 확인</span></div>' +
          '<div class="doc-progress">' +
            '<div class="progress"><div class="progress-bar" id="doc-bar" style="width:' + percent + '%"></div></div>' +
          '</div>' +
          '<div class="doc-list">' + docs + '</div>' +
        '</section>' +
        '<section class="card card--wide next-step">' +
          '<h3>다음 단계</h3>' +
          '<p>' + esc(r.nextStep) + '</p>' +
          '<p class="next-note">※ 예상 기간은 접수 후 처리 기간입니다. 계약·인테리어·시설 공사 기간은 별도이고, 관할 기관의 보완 요청에 따라 달라집니다.</p>' +
        '</section>' +
      '</div>';
  }

  function buildResultText(r) {
    if (!r) return '';
    var lines = [];
    lines.push('[창업 인허가 자가진단 결과]');
    lines.push('· 업종: ' + r.industryLabel);
    lines.push('· 면적: ' + r.areaLabel);
    lines.push('· 단계: ' + r.stageLabel);
    lines.push('· 인허가 유형: ' + r.permit + ' (' + r.law + ')');
    lines.push('· 관할: ' + r.authority.join(' / '));
    lines.push('· 예상 기간: ' + r.period);
    lines.push('');
    lines.push('[핵심 주의사항]');
    r.cautions.forEach(function (item, index) {
      lines.push((index + 1) + '. (' + item.tag + ') ' + item.text);
    });
    lines.push('');
    lines.push('[구비서류 ' + r.docs.length + '종]');
    r.docs.forEach(function (doc) {
      lines.push('· ' + doc.name + (doc.note ? ' — ' + doc.note : ''));
    });
    lines.push('');
    lines.push('[다음 단계] ' + r.nextStep);
    if (r.pending.length) {
      lines.push('[미확인] ' + r.pending.map(function (p) { return p.label; }).join(', '));
    }
    lines.push('');
    lines.push('— ' + SITE.name + ' · 자가진단 결과 (기준일 ' + SITE.basisDate + ')');
    return lines.join('\n');
  }

  /* 테스트용 내보내기 (브라우저에서는 무시됨) */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      SITE: SITE,
      INDUSTRIES: INDUSTRIES,
      AREAS: AREAS,
      STAGES: STAGES,
      CHECKS: CHECKS,
      AREA_NOTES: AREA_NOTES,
      AREA_DOCS: AREA_DOCS,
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
    industry: null,
    area: null,
    stage: null,
    checks: { building: false, education: false, qualification: false },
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
    var industry = document.querySelector('input[name="industry"]:checked');
    var area = document.querySelector('input[name="area"]:checked');
    var stage = document.querySelector('input[name="stage"]:checked');
    STATE.industry = industry ? industry.value : null;
    STATE.area = area ? area.value : null;
    STATE.stage = stage ? stage.value : null;
    CHECKS.forEach(function (item) {
      var box = document.querySelector('input[name="check"][value="' + item.key + '"]');
      STATE.checks[item.key] = !!(box && box.checked);
    });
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
    $all('.check-row').forEach(function (row) {
      var input = row.querySelector('input');
      var state = row.querySelector('[data-state]');
      if (!input) return;
      row.classList.toggle('is-checked', input.checked);
      if (state) state.textContent = input.checked ? '확인' : '미확인';
    });
  }

  function updateSteps(hasResult) {
    var steps = $all('.steps li');
    if (!steps.length) return;
    var anyCheck = CHECKS.some(function (item) { return STATE.checks[item.key]; });
    steps[0].classList.add('is-active');
    steps[1].classList.toggle('is-active', anyCheck || hasResult);
    steps[2].classList.toggle('is-active', hasResult);
  }

  function missingText() {
    var missing = [];
    if (!STATE.industry) missing.push('업종');
    if (!STATE.area) missing.push('면적');
    if (!STATE.stage) missing.push('현재 단계');
    if (!missing.length) return '';
    if (missing.length === 1) return missing[0] + '을(를) 선택하면 결과가 바로 표시됩니다.';
    return missing.join(', ') + '를 선택하면 결과가 바로 표시됩니다.';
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
      els.lead.textContent = '업종·면적·단계를 선택하면 결과가 여기에 표시됩니다.';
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
    r.docChecked = done;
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
      showToast('먼저 업종·면적·단계를 선택해 주세요.');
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

  function fillSample() {
    selectValue('industry', 'food');
    selectValue('area', 'a100');
    selectValue('stage', 's2');
    var building = document.querySelector('input[name="check"][value="building"]');
    if (building) building.checked = true;
    update();
  }

  function resetAll() {
    $all('#diag-form input[type="radio"], #diag-form input[type="checkbox"]').forEach(function (input) {
      input.checked = false;
    });
    STATE.docs = {};
    update();
    var first = document.querySelector('#opt-industry input');
    if (first) first.focus();
  }

  function init() {
    els.resultBody = document.getElementById('result-body');
    els.resultEmpty = document.getElementById('result-empty');
    els.emptySub = document.getElementById('empty-sub');
    els.lead = document.getElementById('result-lead');
    els.toast = document.getElementById('toast');

    if (!els.resultBody) return;

    var form = document.getElementById('diag-form');
    if (form) {
      form.addEventListener('change', update);
      form.addEventListener('submit', function (event) { event.preventDefault(); });
    }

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

    update();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

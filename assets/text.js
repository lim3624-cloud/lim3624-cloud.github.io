/* ==========================================================================
   생활도구허브 — 글자수 세기 · 문서 서식 도구 (도구 4)
   정적 호스팅용 스크립트 (외부 라이브러리 없음)

   구성
   1) 상수·데이터 (목적별 기준 · 서식 템플릿 · 금지어)
   2) 순수 함수 (글자·단어·문장·원고지·바이트 계산, 정리 도구, 템플릿, 렌더)
   3) 화면 연결 (init)

   ※ 모든 계산은 브라우저 안에서만 이루어지며 어디에도 저장하지 않습니다.
   ========================================================================== */
(function () {
  'use strict';

  /* ======================================================================
     1. 상수 · 데이터
     ====================================================================== */

  var SITE = {
    name: '생활도구허브',
    email: 'lim3624@naver.com'
  };

  var RULES = {
    charsPerMinute: 500,   // 한국어 성인 묵독 기준 (어림값)
    manuscriptChars: 200,  // 200자 원고지 1매
    basisDate: '2026년 11월 28일'
  };

  /* 특수문자 제거에서 남기는 기본 문장부호 */
  var KEEP_PUNCT = ".,!?'\"()-~:;/·…%&+@[]{}<>";

  /* 반복 단어 집계에서 빼는 흔한 기능어 */
  var STOPWORDS = {
    '그리고': 1, '그러나': 1, '하지만': 1, '그래서': 1, '그러면': 1, '또한': 1,
    '때문에': 1, '위해': 1, '위하여': 1, '대해': 1, '대한': 1, '통해': 1, '따라': 1,
    '이렇게': 1, '그렇게': 1, '저렇게': 1, '이것': 1, '그것': 1, '저것': 1,
    '있습니다': 1, '없습니다': 1, '합니다': 1, '했습니다': 1, '입니다': 1,
    '되는': 1, '있는': 1, '하는': 1, '같은': 1, '모든': 1, '각각': 1,
    '정도': 1, '경우': 1, '대하여': 1, '관하여': 1, '또는': 1, '대해': 1
  };

  /* 목적별 기준 (basis: withSpace = 공백 포함 글자수 기준) */
  var PURPOSES = [
    { id: 'resume500', label: '자기소개서', note: '500자 기준', target: 500, kind: 'max', basis: 'withSpace' },
    { id: 'resume1000', label: '자기소개서', note: '1,000자 기준', target: 1000, kind: 'max', basis: 'withSpace' },
    { id: 'blog', label: '네이버 블로그 정보글', note: '1,500~2,500자 적정', min: 1500, max: 2500, kind: 'range', basis: 'withSpace' },
    { id: 'x', label: 'X(트위터)', note: '280자 기준', target: 280, kind: 'max', basis: 'withSpace' },
    { id: 'instagram', label: '인스타그램 캡션', note: '2,200자 기준', target: 2200, kind: 'max', basis: 'withSpace' },
    { id: 'document', label: '보고서 · 내용증명', note: 'A4 1장 약 1,500자', target: 1500, kind: 'max', basis: 'withSpace' }
  ];

  var STATUS_LABEL = {
    empty: '입력 대기',
    ok: '여유',
    near: '기준 근접',
    full: '기준 도달',
    over: '기준 초과',
    under: '분량 부족',
    in: '적정 구간'
  };

  /* 원클릭 실무 템플릿 4종 — 구조 예시(대괄호 안을 직접 채움) */
  var TEMPLATES = [
    {
      id: 'proof',
      name: '내용증명 기본 양식 틀',
      tag: '문서',
      desc: '발신인·수신인, 사실관계, 요구 사항, 회신 기한까지 4단 구성. 우체국 내용증명 발송 전 초안으로 쓰는 틀입니다.',
      tips: [
        '내용증명은 같은 내용의 문서 2통을 만들어 우체국에서 발송하고, 1통은 발송 사실 확인용으로 보관합니다.',
        '사실관계는 감정 표현보다 날짜·금액·행위 중심으로 적을수록 읽는 사람이 판단하기 쉽습니다.',
        '법적 효력이 문제되는 문서는 발송 전 법무사·변호사 등 전문가 검토를 권장합니다.'
      ],
      body: [
        '내 용 증 명',
        '',
        '발신인: [성명]  (주소: [주소]  연락처: [전화번호])',
        '수신인: [성명 또는 상호]  (주소: [주소])',
        '',
        '1. 사실관계',
        '   [언제, 누구와 어떤 계약이나 약속을 했는지 시간 순서대로 적습니다.]',
        '   예) 2026년 0월 0일 ○○와 ○○에 관한 계약을 체결하고 계약금 ○○원을 지급하였다.',
        '',
        '2. 현재 상황',
        '   [상대방이 어떤 의무를 이행하지 않았는지, 그로 인해 어떤 손해가 발생했는지 적습니다.]',
        '   예) 상대방은 약속한 0월 0일까지 ○○을 이행하지 않았고, 이로 인해 ○○의 손해가 발생하였다.',
        '',
        '3. 요구 사항',
        '   [이행을 요구하는 내용과 기한을 구체적으로 적습니다.]',
        '   예) 2026년 0월 0일까지 ○○원을 지급하거나 약속한 ○○을 이행할 것을 요구한다.',
        '',
        '4. 회신 및 후속 조치 안내',
        '   위 기한까지 이행 또는 회신이 없으면 [내용증명 추가 발송, 민사 조정 신청, 소송 제기 등]을',
        '   검토할 예정임을 알린다.',
        '',
        '20○○년 ○월 ○일',
        '',
        '발신인: [성명]  (서명 또는 인)'
      ].join('\n')
    },
    {
      id: 'email',
      name: '업무 이메일 · 요청 메시지 구조 틀',
      tag: '이메일',
      desc: '제목 – 용건 – 배경 – 요청 – 기한 – 첨부. 회사·학교·거래처에 보내는 요청 메일을 짧고 분명하게 만드는 6단 구성입니다.',
      tips: [
        '제목에 용건과 기한을 함께 적으면 받는 사람이 우선순위를 정하기 쉽습니다. 예) 11/29까지 견적서 회신 요청',
        '첫 세 줄 안에 무엇을 원하는지 밝히세요. 인사말이 길면 요청이 묻힙니다.',
        '요청은 번호로 나누고, 기한과 회신 방법을 마지막에 한 번 더 적습니다.'
      ],
      body: [
        '제목: [용건 + 기한]  예) ○○건 자료 요청 (11/29까지 회신)',
        '',
        '받는 사람: [이름 · 부서]',
        '참조: [필요한 사람]',
        '',
        '1. 용건',
        '   [무엇을 요청하거나 알리는지 첫 문장에 씁니다.]',
        '',
        '2. 배경',
        '   [왜 이 요청이 필요한지 2~3문장. 날짜·문서번호·금액은 정확히 적습니다.]',
        '   예) 11월 20일 협의한 일정에 따라 12월 1일 착수를 준비하고 있습니다.',
        '',
        '3. 요청 사항',
        '   1) [무엇을 — 언제까지]',
        '   2) [무엇을 — 어떤 형식으로]',
        '',
        '4. 회신 기한',
        '   [날짜]까지 회신 부탁드립니다. 일정이 어려우시면 가능한 날짜를 알려 주세요.',
        '',
        '5. 첨부',
        '   □ [파일명]',
        '',
        '[이름]',
        '[소속 · 직책]',
        '[연락처 · 이메일]'
      ].join('\n')
    },
    {
      id: 'blog',
      name: '네이버 블로그 정보글 구조 틀',
      tag: '블로그',
      desc: '도입 – 핵심 3개 – 체크리스트 – FAQ – 마무리. 검색 유입을 노리는 정보글의 기본 골격입니다.',
      tips: [
        '도입에서 결론을 미루면 이탈이 빨라집니다. 첫 3문장 안에 "이 글에서 얻는 것"을 밝히세요.',
        '같은 문장 구조가 반복되면 오른쪽 반복 단어 지표에 그대로 나타납니다.',
        '정보글은 이 도구에서 1,500~2,500자를 적정 구간으로 안내합니다. 짧으면 설명이 부족하기 쉽고, 길면 핵심이 흐려질 수 있습니다.'
      ],
      body: [
        '제목: [핵심 검색어 + 독자가 얻는 것]',
        '예) 겨울 전기요금, 이번 달에 바꿀 3가지',
        '',
        '[도입 — 3~4문장]',
        '독자가 지금 겪는 상황을 한 문장으로 짚고, 이 글에서 무엇을 얻는지 약속합니다.',
        '',
        '[핵심 1 — 무엇을, 왜]',
        '소제목: [첫 번째 궁금증]',
        '첫 줄에 결론을 쓰고, 그다음에 이유와 사례를 붙입니다.',
        '',
        '[핵심 2 — 절차와 기준]',
        '소제목: [두 번째 궁금증]',
        '순서대로 번호를 매기고, 각 단계에서 필요한 서류·기간을 함께 적습니다.',
        '',
        '[핵심 3 — 비용과 주의점]',
        '소제목: [세 번째 궁금증]',
        '숫자는 기준일과 출처를 함께 적습니다. 예) 2026년 11월 기준 ○○원',
        '',
        '[체크리스트]',
        '□ [준비물 1]',
        '□ [준비물 2]',
        '□ [확인할 사항]',
        '',
        '[자주 묻는 질문]',
        'Q. [질문 1]',
        'A. [답변 1]',
        '',
        '[마무리]',
        '핵심 3줄 요약 + 다음에 할 일 + 문의 안내',
        '',
        '※ 사진 2~3장과 표 1개를 넣고, 소제목마다 첫 줄에 결론을 배치하면 체류 시간이 늘어납니다.'
      ].join('\n')
    },
    {
      id: 'resume',
      name: '자기소개서 지원동기 구조 틀',
      tag: '자기소개서',
      desc: '지원하는 곳 – 계기 – 준비 – 연결 – 한 문장 마무리. 500자·1,000자 어느 쪽에도 맞춰 줄일 수 있는 5문단 구조입니다.',
      tips: [
        '"열정이 있습니다" 같은 표현은 경험으로 바꿔 쓰세요. 숫자와 행동이 남습니다.',
        '1,000자 기준이면 3·4번 문단을, 500자 기준이면 2·3번 문단을 줄이는 방식이 자연스럽습니다.',
        '문항에서 물은 것과 다른 이야기를 하면 감점 요인이 됩니다. 문항의 동사를 먼저 확인하세요.'
      ],
      body: [
        '[지원동기]',
        '',
        '1. 지원하는 곳과 직무',
        '   [기관·회사명, 지원 직무, 공고에서 강조한 요건을 한 문장으로 정리합니다.]',
        '   예) ○○에서 ○○ 업무를 맡는 자리에 지원했습니다. 공고에서 강조한 ○○을 가장 중요하게 봤습니다.',
        '',
        '2. 계기 — 왜 이 일인가',
        '   [구체적인 경험 한 가지. 언제, 어디서, 무엇을 하며 무엇을 느꼈는지]',
        '   예) 2026년 ○○에서 ○○을 하며 ○○을 직접 겪었습니다.',
        '',
        '3. 준비 — 무엇을 해왔는가',
        '   [직무와 연결되는 경험·자격·성과를 숫자와 함께]',
        '   예) ○○ 자격을 취득했고, ○○을 ○회 진행해 ○○이라는 결과를 냈습니다.',
        '',
        '4. 연결 — 그래서 이곳에서 무엇을 할 수 있는가',
        '   [지원하는 곳의 업무와 내 경험을 연결해 기여 방안을 구체적으로]',
        '   예) ○○ 경험을 살려 ○○ 업무에서 ○○을 개선하겠습니다.',
        '',
        '5. 마무리 — 한 문장',
        '   [포부를 행동 중심으로 짧게]',
        '',
        '※ 분량: 공백 포함 500자 또는 1,000자. 문단 3~5개, 한 문단 3~4문장이 읽기 좋습니다.'
      ].join('\n')
    }
  ];

  /* ======================================================================
     2. 순수 함수
     ====================================================================== */

  function normalizeText(text) {
    return String(text === null || text === undefined ? '' : text).replace(/\r\n?/g, '\n');
  }

  function toChars(text) {
    return Array.from(text);
  }

  /* 문자 종류: digit / letter(라틴·한자·가나) / hangul / space / other(기호·이모지) */
  function charKind(ch) {
    var cp = ch.codePointAt(0);
    if (cp === 32 || cp === 9 || cp === 10 || cp === 13 || cp === 0xA0 || cp === 0x3000 ||
        cp === 0x1680 || cp === 0x180E || cp === 0x2028 || cp === 0x2029 || cp === 0x202F ||
        cp === 0x205F || (cp >= 0x2000 && cp <= 0x200B)) {
      return 'space';
    }
    if (cp >= 0x30 && cp <= 0x39) return 'digit';
    if (cp >= 0x41 && cp <= 0x5A) return 'letter';
    if (cp >= 0x61 && cp <= 0x7A) return 'letter';
    if (cp >= 0xC0 && cp <= 0x24F && cp !== 0xD7 && cp !== 0xF7) return 'letter';
    if (cp >= 0xAC00 && cp <= 0xD7A3) return 'hangul';
    if (cp >= 0x1100 && cp <= 0x11FF) return 'hangul';
    if (cp >= 0x3131 && cp <= 0x318E) return 'hangul';
    if (cp >= 0x3040 && cp <= 0x30FF) return 'letter';
    if (cp >= 0x4E00 && cp <= 0x9FFF) return 'letter';
    return 'other';
  }

  function isWordChar(ch) {
    var kind = charKind(ch);
    return kind === 'digit' || kind === 'letter' || kind === 'hangul';
  }

  function isSpaceChar(ch) {
    if (charKind(ch) === 'space') return true;
    return /\s/.test(ch);
  }

  function countSentences(text) {
    var lines = normalizeText(text).split('\n');
    var total = 0;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      var re = /[.!?。！？…]+(?=\s|$)/g;
      var count = 0;
      var lastEnd = -1;
      var match = re.exec(line);
      while (match) {
        count++;
        lastEnd = match.index + match[0].length;
        match = re.exec(line);
      }
      if (lastEnd < 0 || line.slice(lastEnd).trim()) count++;
      total += count;
    }
    return total;
  }

  function utf8Bytes(text) {
    var chars = toChars(normalizeText(text));
    var bytes = 0;
    for (var i = 0; i < chars.length; i++) {
      var cp = chars[i].codePointAt(0);
      if (cp < 0x80) bytes += 1;
      else if (cp < 0x800) bytes += 2;
      else if (cp < 0x10000) bytes += 3;
      else bytes += 4;
    }
    return bytes;
  }

  function countText(text) {
    var t = normalizeText(text);
    var chars = toChars(t);
    var noSpace = 0;
    for (var i = 0; i < chars.length; i++) {
      if (!isSpaceChar(chars[i])) noSpace++;
    }
    var trimmed = t.trim();
    var words = trimmed ? trimmed.split(/\s+/).length : 0;
    var lines = t === '' ? 0 : t.split('\n').length;
    return {
      withSpace: chars.length,
      noSpace: noSpace,
      words: words,
      sentences: countSentences(t),
      lines: lines,
      manuscript: noSpace / RULES.manuscriptChars,
      readSeconds: Math.ceil((noSpace * 60) / RULES.charsPerMinute),
      bytes: utf8Bytes(t)
    };
  }

  function formatNumber(value) {
    var n = Number(value);
    if (!isFinite(n)) return '0';
    var negative = n < 0;
    var parts = String(Math.abs(Math.round(n))).split('');
    var out = '';
    for (var i = 0; i < parts.length; i++) {
      if (i > 0 && (parts.length - i) % 3 === 0) out += ',';
      out += parts[i];
    }
    return (negative ? '-' : '') + out;
  }

  /* 원고지 매수: 0.1매 단위로 올림 (빈 글이면 0) */
  function formatManuscript(pages) {
    var p = Number(pages);
    if (!isFinite(p) || p <= 0) return '0';
    var rounded = Math.ceil(p * 10) / 10;
    return rounded.toFixed(1).replace(/\.0$/, '');
  }

  function formatReadTime(seconds) {
    var s = Math.max(0, Math.round(Number(seconds) || 0));
    if (s === 0) return '0초';
    if (s < 60) return s + '초';
    var minutes = Math.floor(s / 60);
    var rest = s % 60;
    return minutes + '분' + (rest ? ' ' + rest + '초' : '');
  }

  function purposeProgress(metrics, purpose) {
    var value = purpose.basis === 'noSpace' ? metrics.noSpace : metrics.withSpace;
    var ratio;
    var percent;
    var status;
    var remaining = 0;
    var over = 0;
    if (purpose.kind === 'range') {
      var min = Number(purpose.min) || 0;
      var max = Number(purpose.max) || 0;
      ratio = max > 0 ? Math.min(1, value / max) : 0;
      percent = max > 0 ? Math.round((value / max) * 1000) / 10 : 0;
      status = value === 0 ? 'empty' : value < min ? 'under' : value <= max ? 'in' : 'over';
      remaining = value < min ? min - value : 0;
      over = value > max ? value - max : 0;
      return {
        value: value, ratio: ratio, percent: percent, status: status,
        remaining: remaining, over: over, minRatio: max > 0 ? min / max : 0
      };
    }
    var target = Number(purpose.target) || 0;
    ratio = target > 0 ? Math.min(1, value / target) : 0;
    percent = target > 0 ? Math.round((value / target) * 1000) / 10 : 0;
    status = value === 0 ? 'empty' : value > target ? 'over' : value === target ? 'full' : value >= target * 0.9 ? 'near' : 'ok';
    return {
      value: value, ratio: ratio, percent: percent, status: status,
      remaining: Math.max(0, target - value), over: Math.max(0, value - target), minRatio: 0
    };
  }

  function escapeHtml(text) {
    return String(text === null || text === undefined ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function purposeHeading(purpose) {
    var note = purpose.note ? '<small>' + escapeHtml(purpose.note) + '</small>' : '';
    return '<h3 class="purpose-title">' + escapeHtml(purpose.label) + note + '</h3>';
  }

  function renderPurpose(metrics, purpose) {
    var view = purposeProgress(metrics, purpose);
    var valueText = formatNumber(view.value);
    var metaLeft;
    var metaRight;
    if (purpose.kind === 'range') {
      metaLeft = '현재 <strong>' + valueText + '자</strong> / 적정 ' +
        formatNumber(purpose.min) + '~' + formatNumber(purpose.max) + '자';
      if (view.status === 'empty') metaRight = '<span>' + formatNumber(purpose.min) + '자부터 적정</span>';
      else if (view.status === 'under') metaRight = '<span>최소까지 ' + formatNumber(view.remaining) + '자 부족</span>';
      else if (view.status === 'over') metaRight = '<span class="over">최대보다 ' + formatNumber(view.over) + '자 초과</span>';
      else metaRight = '<span>적정 구간 · ' + view.percent + '%</span>';
    } else {
      metaLeft = '현재 <strong>' + valueText + '자</strong> / 기준 ' + formatNumber(purpose.target) + '자';
      if (view.status === 'over') metaRight = '<span class="over">' + formatNumber(view.over) + '자 초과 · ' + view.percent + '%</span>';
      else if (view.status === 'empty') metaRight = '<span>' + formatNumber(purpose.target) + '자 남음</span>';
      else metaRight = '<span>' + formatNumber(view.remaining) + '자 남음 · ' + view.percent + '%</span>';
    }
    var statusClass = 'purpose-status' + (view.status === 'empty' ? '' : ' is-' + view.status);
    var articleClass = 'purpose' + (view.status === 'empty' ? '' : ' is-' + view.status);
    var mark = view.minRatio > 0 && view.minRatio < 1
      ? '<span class="bar-mark" style="left:' + (view.minRatio * 100).toFixed(1) + '%" aria-hidden="true"></span>'
      : '';
    var label = purpose.label + (purpose.note ? ' ' + purpose.note : '') + ' 진행률';
    return '<article class="' + articleClass + '" data-purpose="' + escapeHtml(purpose.id) + '">' +
      '<div class="purpose-head">' + purposeHeading(purpose) +
      '<span class="' + statusClass + '">' + STATUS_LABEL[view.status] + '</span></div>' +
      '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
      Math.min(100, Math.round(view.percent)) + '" aria-label="' + escapeHtml(label) + '">' +
      '<span class="bar-fill" style="width:' + Math.min(100, view.percent).toFixed(1) + '%"></span>' + mark + '</div>' +
      '<div class="purpose-meta"><span>' + metaLeft + '</span>' + metaRight + '</div>' +
      '</article>';
  }

  function renderPurposes(metrics, customTarget) {
    var list = PURPOSES.slice();
    var target = Number(customTarget) || 0;
    if (target > 0) {
      list = [{ id: 'custom', label: '내 목표', note: formatNumber(target) + '자 기준', target: target, kind: 'max', basis: 'withSpace' }]
        .concat(list);
    }
    var html = '';
    for (var i = 0; i < list.length; i++) html += renderPurpose(metrics, list[i]);
    return html;
  }

  /* 문서 정리: 연속 공백·과도한 빈 줄 정리 */
  function tidyText(text) {
    var lines = normalizeText(text).split('\n');
    var out = [];
    var blankStreak = 0;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i]
        .replace(/[\u00a0\u3000]/g, ' ')
        .replace(/\t/g, ' ')
        .replace(/ {2,}/g, ' ')
        .replace(/ +$/, '');
      if (line.trim() === '') {
        blankStreak++;
        if (blankStreak > 1) continue;
        out.push('');
      } else {
        blankStreak = 0;
        out.push(line);
      }
    }
    while (out.length && out[0].trim() === '') out.shift();
    while (out.length && out[out.length - 1].trim() === '') out.pop();
    return out.join('\n').trim();
  }

  /* 특수문자 제거: 한글·영문·숫자·공백과 기본 문장부호만 남김 */
  function removeSpecialChars(text) {
    var chars = toChars(normalizeText(text));
    var out = '';
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var kind = charKind(ch);
      if (kind === 'other' && KEEP_PUNCT.indexOf(ch) === -1) continue;
      out += ch;
    }
    return out;
  }

  /* 모든 공백·줄바꿈 제거 */
  function removeSpaces(text) {
    var chars = toChars(normalizeText(text));
    var out = '';
    for (var i = 0; i < chars.length; i++) {
      if (isSpaceChar(chars[i])) continue;
      out += chars[i];
    }
    return out;
  }

  function trimPunct(token) {
    var chars = toChars(token);
    var start = 0;
    var end = chars.length;
    while (start < end && !isWordChar(chars[start])) start++;
    while (end > start && !isWordChar(chars[end - 1])) end--;
    return chars.slice(start, end).join('');
  }

  function isStopword(word) {
    return !!STOPWORDS[word];
  }

  function topWords(text, limit) {
    var max = Number(limit) > 0 ? Number(limit) : 5;
    var tokens = normalizeText(text).split(/\s+/);
    var seen = {};
    var stats = [];
    for (var i = 0; i < tokens.length; i++) {
      var word = trimPunct(tokens[i]);
      if (!word) continue;
      var key = word.toLowerCase();
      if (isStopword(key)) continue;
      if (toChars(key).length < 2) continue;
      if (!seen[key]) {
        seen[key] = { word: word, key: key, count: 0, first: stats.length };
        stats.push(seen[key]);
      }
      seen[key].count++;
    }
    stats.sort(function (a, b) {
      return b.count - a.count || a.first - b.first;
    });
    var top = Math.min(max, stats.length);
    var out = [];
    var peak = stats.length ? stats[0].count : 0;
    for (var j = 0; j < top; j++) {
      out.push({
        word: stats[j].word,
        count: stats[j].count,
        ratio: peak > 0 ? stats[j].count / peak : 0
      });
    }
    return out;
  }

  function renderWords(words) {
    if (!words || !words.length) {
      return '<li class="word-empty">아직 분석할 단어가 없습니다. 두 글자 이상 단어를 공백 기준으로 셉니다.</li>';
    }
    var html = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      html += '<li class="word-item">' +
        '<span class="word-rank" aria-hidden="true">' + (i + 1) + '</span>' +
        '<div class="word-body"><strong>' + escapeHtml(w.word) + '</strong>' +
        '<div class="word-bar"><span style="width:' + (Math.max(6, w.ratio * 100)).toFixed(0) + '%"></span></div></div>' +
        '<span class="word-count">' + w.count + '회</span>' +
        '</li>';
    }
    return html;
  }

  function templateById(id) {
    for (var i = 0; i < TEMPLATES.length; i++) {
      if (TEMPLATES[i].id === id) return TEMPLATES[i];
    }
    return null;
  }

  function renderTemplates() {
    var html = '';
    for (var i = 0; i < TEMPLATES.length; i++) {
      var tpl = TEMPLATES[i];
      var chars = countText(tpl.body).withSpace;
      var tips = '';
      for (var j = 0; j < tpl.tips.length; j++) tips += '<li>' + escapeHtml(tpl.tips[j]) + '</li>';
      html += '<article class="tpl" data-template-card="' + escapeHtml(tpl.id) + '">' +
        '<div class="tpl-head"><h3>' + escapeHtml(tpl.name) + '</h3>' +
        '<span class="tpl-tag">' + escapeHtml(tpl.tag) + '</span></div>' +
        '<p class="tpl-desc">' + escapeHtml(tpl.desc) + '</p>' +
        '<p class="tpl-meta"><span>템플릿 ' + formatNumber(chars) + '자</span>' +
        '<span>빈칸 [ ] ' + countPlaceholders(tpl.body) + '곳</span></p>' +
        '<details><summary>구성 미리 보기 · 쓰는 요령</summary>' +
        '<pre>' + escapeHtml(tpl.body) + '</pre>' +
        '<ul class="tpl-tips">' + tips + '</ul></details>' +
        '<div class="tpl-actions">' +
        '<button type="button" class="btn btn-soft" data-template="' + escapeHtml(tpl.id) + '">이 템플릿 불러오기</button>' +
        '<button type="button" class="btn btn-outline" data-copy-template="' + escapeHtml(tpl.id) + '">템플릿 복사</button>' +
        '</div></article>';
    }
    return html;
  }

  function countPlaceholders(text) {
    var match = String(text).match(/\[[^\]]+\]/g);
    return match ? match.length : 0;
  }

  function buildTxtFilename(date) {
    var d = date instanceof Date ? date : new Date();
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return '글자수_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
      '_' + pad(d.getHours()) + pad(d.getMinutes()) + '.txt';
  }

  /* 테스트용 내보내기 (브라우저에서는 무시됨) */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      SITE: SITE,
      RULES: RULES,
      TEMPLATES: TEMPLATES,
      PURPOSES: PURPOSES,
      STATUS_LABEL: STATUS_LABEL,
      KEEP_PUNCT: KEEP_PUNCT,
      normalizeText: normalizeText,
      charKind: charKind,
      countText: countText,
      countSentences: countSentences,
      utf8Bytes: utf8Bytes,
      formatNumber: formatNumber,
      formatManuscript: formatManuscript,
      formatReadTime: formatReadTime,
      purposeProgress: purposeProgress,
      renderPurposes: renderPurposes,
      tidyText: tidyText,
      removeSpecialChars: removeSpecialChars,
      removeSpaces: removeSpaces,
      topWords: topWords,
      renderWords: renderWords,
      renderTemplates: renderTemplates,
      templateById: templateById,
      escapeHtml: escapeHtml,
      buildTxtFilename: buildTxtFilename
    };
  }

  /* ======================================================================
     3. 화면 연결
     ====================================================================== */
  if (typeof document === 'undefined') return;

  var STATE = {
    lastText: null,
    customTarget: 0,
    wordTimer: null,
    toastTimer: null
  };

  var els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function toast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    if (STATE.toastTimer) window.clearTimeout(STATE.toastTimer);
    STATE.toastTimer = window.setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 2600);
  }

  function paintStats(metrics) {
    if (els.vWith) els.vWith.textContent = formatNumber(metrics.withSpace);
    if (els.vNoSpace) els.vNoSpace.textContent = formatNumber(metrics.noSpace);
    if (els.vWords) els.vWords.textContent = formatNumber(metrics.words);
    if (els.vSentences) els.vSentences.textContent = formatNumber(metrics.sentences);
    if (els.vLines) els.vLines.textContent = formatNumber(metrics.lines);
    if (els.vManuscript) els.vManuscript.textContent = formatManuscript(metrics.manuscript);
    if (els.vRead) els.vRead.textContent = formatReadTime(metrics.readSeconds);
    if (els.vBytes) els.vBytes.textContent = formatNumber(metrics.bytes);
    if (els.footLive) {
      els.footLive.innerHTML = '현재 <strong>' + formatNumber(metrics.withSpace) + '자</strong>' +
        ' · 공백 제외 ' + formatNumber(metrics.noSpace) + '자' +
        ' · ' + formatNumber(metrics.words) + '단어';
    }
  }

  function paintPurposes(metrics) {
    if (!els.purposeList) return;
    els.purposeList.innerHTML = renderPurposes(metrics, STATE.customTarget);
  }

  function paintWords() {
    if (!els.wordList) return;
    var words = topWords(els.input.value, 5);
    els.wordList.innerHTML = renderWords(words);
    if (els.wordNote) {
      if (!words.length) {
        els.wordNote.textContent = '입력하면 자주 쓴 단어 5개를 보여드립니다.';
      } else {
        els.wordNote.textContent = '가장 많이 쓴 단어 ' + words[0].count + '회 · ' +
          words.length + '개 단어를 보여줍니다. 반복이 많으면 문장 구조가 단조롭다는 신호입니다.';
      }
    }
  }

  function scheduleWords() {
    if (STATE.wordTimer) window.clearTimeout(STATE.wordTimer);
    STATE.wordTimer = window.setTimeout(paintWords, 160);
  }

  function updateAll() {
    var metrics = countText(els.input.value);
    paintStats(metrics);
    paintPurposes(metrics);
    scheduleWords();
    if (els.undo) els.undo.disabled = STATE.lastText === null;
  }

  function applyText(next, message) {
    STATE.lastText = els.input.value;
    els.input.value = next;
    updateAll();
    if (message) toast(message);
  }

  function restorePrevious() {
    if (STATE.lastText === null) return;
    var previous = STATE.lastText;
    STATE.lastText = null;
    els.input.value = previous;
    updateAll();
    toast('직전 내용으로 되돌렸습니다.');
    els.input.focus();
  }

  function copyText(text, successMessage) {
    if (!text || !text.trim()) {
      toast('복사할 내용이 없습니다.');
      return;
    }
    function done() { toast(successMessage); }
    function fallback() {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      var copied = false;
      try {
        area.select();
        copied = document.execCommand('copy');
      } catch (error) {
        copied = false;
      }
      document.body.removeChild(area);
      if (copied) done();
      else toast('브라우저가 복사를 막았습니다. 내용을 선택해 직접 복사해 주세요.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  }

  function saveTxt() {
    var text = els.input.value;
    if (!text.trim()) {
      toast('저장할 내용이 없습니다.');
      return;
    }
    var name = buildTxtFilename(new Date());
    try {
      var blob = new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast(name + ' 파일로 저장했습니다.');
    } catch (error) {
      toast('이 브라우저에서는 파일 저장을 지원하지 않습니다.');
    }
  }

  function handleEdit(action) {
    var current = els.input.value;
    if (action === 'undo') {
      restorePrevious();
      return;
    }
    if (action === 'sample') {
      applyText(SAMPLE_TEXT, '예시 문장을 넣었습니다. 내용을 바꿔 보세요.');
      return;
    }
    if (!current.trim()) {
      toast('먼저 내용을 입력해 주세요.');
      return;
    }
    if (action === 'tidy') {
      applyText(tidyText(current), '빈 줄과 연속 공백을 정리했습니다.');
    } else if (action === 'special') {
      applyText(removeSpecialChars(current), '특수문자를 정리했습니다. 되돌리기로 복구할 수 있습니다.');
    } else if (action === 'spaces') {
      applyText(removeSpaces(current), '공백을 모두 지웠습니다. 되돌리기로 복구할 수 있습니다.');
    } else if (action === 'clear') {
      applyText('', '내용을 모두 지웠습니다. 되돌리기로 복구할 수 있습니다.');
    }
  }

  var SAMPLE_TEXT = [
    '지원동기: 데이터를 근거로 더 나은 결정을 만드는 일을 하고 싶어 지원했습니다.',
    '',
    '대학교 3학년 때 동아리 회비 관리 엑셀을 새로 만들며, 규칙을 세우면 반복 업무가 줄어든다는 것을 배웠습니다. 그 경험을 살려 매장 매출 정리 아르바이트에서도 기준표를 만들어 인수인계 시간을 줄였습니다.',
    '',
    '귀사에서도 현장의 작은 불편을 숫자로 정리해 개선하는 사람이 되겠습니다.'
  ].join('\n');

  function parseTarget(value) {
    var n = parseInt(String(value).replace(/[^0-9]/g, ''), 10);
    if (!isFinite(n) || n <= 0) return 0;
    return Math.min(100000, n);
  }

  function init() {
    els.input = $('text-input');
    if (!els.input) return;
    els.vWith = $('v-with');
    els.vNoSpace = $('v-nospace');
    els.vWords = $('v-words');
    els.vSentences = $('v-sentences');
    els.vLines = $('v-lines');
    els.vManuscript = $('v-manuscript');
    els.vRead = $('v-read');
    els.vBytes = $('v-bytes');
    els.footLive = $('foot-live');
    els.wordList = $('word-list');
    els.wordNote = $('word-note');
    els.purposeList = $('purpose-list');
    els.templateList = $('template-list');
    els.undo = $('undo-btn');
    els.toast = $('toast');

    if (els.templateList) els.templateList.innerHTML = renderTemplates();

    els.input.addEventListener('input', function () {
      var metrics = countText(els.input.value);
      paintStats(metrics);
      paintPurposes(metrics);
      scheduleWords();
    });

    var toolbar = document.querySelector('.toolbar');
    if (toolbar) {
      toolbar.addEventListener('click', function (event) {
        var button = event.target.closest('[data-edit]');
        if (!button || button.disabled) return;
        handleEdit(button.getAttribute('data-edit'));
      });
    }

    if (els.templateList) {
      els.templateList.addEventListener('click', function (event) {
        var loadBtn = event.target.closest('[data-template]');
        if (loadBtn) {
          var tpl = templateById(loadBtn.getAttribute('data-template'));
          if (tpl) applyText(tpl.body, '「' + tpl.name + '」을 불러왔습니다. 직전 내용은 되돌리기로 복구할 수 있습니다.');
          return;
        }
        var copyBtn = event.target.closest('[data-copy-template]');
        if (copyBtn) {
          var target = templateById(copyBtn.getAttribute('data-copy-template'));
          if (target) copyText(target.body, '템플릿을 복사했습니다. 새 문서에 붙여넣으세요.');
        }
      });
    }

    var copyBtn = $('copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var text = els.input.value;
        copyText(text, '전체 내용(' + formatNumber(countText(text).withSpace) + '자)을 복사했습니다.');
      });
    }

    var saveBtn = $('save-btn');
    if (saveBtn) saveBtn.addEventListener('click', saveTxt);

    var clearBtn = $('clear-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (!els.input.value.trim()) {
          toast('지울 내용이 없습니다.');
          return;
        }
        handleEdit('clear');
      });
    }

    var sampleBtn = $('sample-btn');
    if (sampleBtn) sampleBtn.addEventListener('click', function () { handleEdit('sample'); });

    var customInput = $('custom-target');
    if (customInput) {
      customInput.addEventListener('input', function () {
        STATE.customTarget = parseTarget(customInput.value);
        paintPurposes(countText(els.input.value));
      });
      customInput.addEventListener('change', function () {
        var target = parseTarget(customInput.value);
        customInput.value = target ? String(target) : '';
        STATE.customTarget = target;
        paintPurposes(countText(els.input.value));
      });
    }

    /* 되돌리기는 툴바 위임(data-edit="undo")에서 처리합니다. */
    /* 좁은 화면에서 현재 탭이 잘리지 않게 최소한으로만 탭 줄을 밀어 둠 */
    var nav = document.querySelector('.nav');
    var currentTab = nav ? nav.querySelector('.is-current') : null;
    if (nav && currentTab && nav.scrollWidth > nav.clientWidth + 1) {
      var navBox = nav.getBoundingClientRect();
      var tabBox = currentTab.getBoundingClientRect();
      if (tabBox.right > navBox.right - 4) {
        nav.scrollLeft += tabBox.right - navBox.right + 8;
      }
    }

    updateAll();
    paintWords();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

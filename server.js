/* ============================================================
 * 다시찾음 (DASI) — Solar Pro 4 호출 서버
 * ============================================================
 * - 환경변수 SOLAR_API_KEY 에서만 API 키를 읽습니다 (클라이언트에는 전달되지 않음).
 * - 클라이언트가 전송한 신고 데이터에서 개인정보·사진 일부는 서버에서 제거 후 호출.
 * - API 키가 없으면 데모 응답만 반환합니다.
 * - 다른 모델·임베딩·보조 에이전트·타 LLM으로의 자동 전환은 사용하지 않습니다.
 * ============================================================ */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

// ===== 데이터 동적 로드 (서버 시작 시 한 번만) =====
// data.js를 읽어와 DASI_DEMO_DATA를 파싱. 매칭에 실제 데이터 사용.
// data.js를 vm 샌드박스에서 실행하되, DASI_DEMO_DATA가 sandbox에 설정되도록
// 코드 앞부분에 sandbox 할당문을 삽입하여 추출.
let DASI_DEMO_DATA;
try {
  const dataSrc = fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8');
  // data.js가 const DASI_DEMO_DATA = { ... }; 형태라고 가정.
  // vm 컨텍스트에서 실행되도록 앞에 "const $d = {}; $d.DASI_DEMO_DATA =" 접두사를 붙이거나
  // 전체를 새 컨텍스트로 실행하여 전역 binding을 얻는다.
  const wrapped = '(function() { ' + dataSrc + ' return DASI_DEMO_DATA; })()';
  const result = require('vm').runInNewContext(wrapped, {});
  DASI_DEMO_DATA = result || null;
  if (!DASI_DEMO_DATA) {
    console.warn('[DASI-server] data.js 실행했으나 DASI_DEMO_DATA를 찾지 못했습니다.');
  }
} catch (e) {
  console.error('[DASI-server] data.js 로드/실행 실패:', e.message);
  DASI_DEMO_DATA = null;
}

function loadDemoData() { return DASI_DEMO_DATA; }

// ===== 환경변수에서 키 읽기 (클라이언트에는 절대 전달되지 않음) =====
const SOLAR_API_KEY = process.env.SOLAR_API_KEY || '';
const SOLAR_BASE_URL = process.env.SOLAR_BASE_URL || 'https://api.upstage.ai/v1';
const SOLAR_MODEL = 'solar-pro-4';  // Solar Pro 4 단일 고정 (환경변수 재정의 제거)
const PORT = process.env.PORT || 3000;
const CALL_TIMEOUT_MS = Number(process.env.SOLARIO_TIMEOUT_MS || 30000);

console.log('[DASI-server] 시작');
console.log(`[DASI-server] PORT=${PORT}`);
console.log(`[DASI-server] SOLAR_BASE_URL=${SOLAR_BASE_URL}`);
console.log(`[DASI-server] SOLAR_MODEL=${SOLAR_MODEL}`);
console.log(`[DASI-server] API 키 설정 여부: ${SOLAR_API_KEY ? '있음 (실제 호출 가능)' : '없음 (데모 모드만 제공)'}`);

// server.js가 위치한 DASI_Solar4/ 폴더를 정적 파일 루트로 사용
// (상위 폴더·서버 코드·비밀 파일은 절대 서빙하지 않음)
const STATIC_ROOT = path.resolve(__dirname);

function serveStatic(req, res) {
  const parsed = url.parse(req.url, true);
  let pathname = normalizePathname(decodedPath(parsed.pathname));

  // 보안: 경로 조작 방지
  if (pathname.includes('..') || pathname.startsWith('/..')) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  // API경로는 이미 위에서 처리되었으므로 여기선 정적 파일만
  if (pathname.startsWith('/api/')) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'API 경로는 POST/GET 메서드로 직접 호출하세요.' }));
    return;
  }

  if (pathname === '' || pathname === 'index.html') pathname = 'index.html';

  // 홈페이지 필수 정적 파일 5개만 허용 (그 외 404)
  const allowed = ['index.html', 'style.css', 'app.js', 'matching.js', 'data.js'];
  if (!allowed.includes(pathname)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
    return;
  }

  const filePath = path.join(STATIC_ROOT, pathname);

  // 요청한 파일이 STATIC_ROOT 바깥이면 거부 (상위 폴더·git 등 비공개)
  if (!filePath.startsWith(STATIC_ROOT + path.sep) && filePath !== STATIC_ROOT) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  // 서버 코드·서버 전용 모듈은 절대 서빙하지 않음 (클라이언트 노출 금지)
  const fileName = path.basename(filePath);
  if (fileName === 'server.js' || fileName === 'solar-api.js') {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Internal Server Error');
      }
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime = {
      '.html': 'text/html; charset=utf-8',
      '.css':  'text/css; charset=utf-8',
      '.js':   'application/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.png':  'image/png',
      '.jpg':  'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif':  'image/gif',
      '.svg':  'image/svg+xml',
      '.ico':  'image/x-icon',
      '.wasm': 'application/wasm',
    }[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  });
}

function decodedPath(name) {
  try { return decodeURIComponent(name); } catch { return name; }
}

// pathname 첫 글자/연속 '/' 제거 (path.join이 절대경로로 오인하지 않도록)
function normalizePathname(name) {
  return name.replace(/^\/+/, '');
}

// ===== Solar Pro 4 호출 =====
async function callSolarPro4(msgs, options = {}) {
  const { temperature = 0.7, maxTokens = 1024 } = options;

  if (!SOLAR_API_KEY) {
    return { demo: true, reason: '환경변수에 SOLAR_API_KEY가 설정되지 않아 실제 호출을 수행하지 않았습니다.' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CALL_TIMEOUT_MS);

  try {
    const response = await fetch(`${SOLAR_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // 키는 Authorization 헤더로만 전달. URL·쿼리·로깅·응답에 포함 금지.
        'Authorization': `Bearer ${SOLAR_API_KEY}`
      },
      body: JSON.stringify({
        model: SOLAR_MODEL,
        messages: msgs,
        temperature,
        max_tokens: maxTokens,
        top_p: 0.9,
        stream: false
      }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      // 응답 본문은 개인정보/키 포함 가능 → 로깅 시 주의 (여기서는 요약만 남김)
      const summary = body.slice(0, 200).replace(/[\\"]/g, '');
      throw new Error(`Solar API 오류 (HTTP ${response.status}): ${summary}`);
    }

    const data = await response.json();

    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error('Solar 응답에 콘텐츠가 없습니다.');

    // JSON 파싱 (코드펜스 대응)
    let parsed;
    try {
      const fence = content.match(/```(?:json)?\s*([\s\S]*?)```/);
      parsed = JSON.parse((fence ? fence[1] : content).trim());
    } catch {
      parsed = { rawResponse: content, parseAttempted: true };
    }

    return { demo: false, result: parsed };
  } catch (err) {
    if (err.name === 'AbortError' || err.code === 'ABORT_ERR') {
      throw new Error('Solar 호출 타임아웃');
    }
    throw err;
  }
}

// ===== 서버 측 개인정보 필터링 (예시) =====
// 실제 서비스에서는 사진·개인정보 처리 방침을 별도로 수립하세요.
// 여기서는 클라이언트가 보낸 데이터 중 "photos" 키를 제거하고,
// description/features 등에서 잠재적 개인정보 패턴을 마스킹하는 예시입니다.
function sanitizeForSolar(payload) {
  const { photos, ...rest } = payload;
  // photos 제거 (클라이언트에서 이미 처리하지만, 서버 측에서도 재확인)
  let description = rest.description || '';
  let features = rest.features || '';

  // 간단한 마스킹 예시 (실제 서비스용 정규식은 별도 수립 필요)
  // 전화번호 패턴 예시 제거 (모델 호출 전 개인정보 유입 방지)
  const phoneRe = /\b\d{2,3}-\d{3,4}-\d{4}\b/g;
  description = description.replace(phoneRe, '[연락처 제거]');
  features = features.replace(phoneRe, '[연락처 제거]');

  return { ...rest, description, features, photos: undefined };
}

// ===== 매칭 요청 처리 =====
// data.js에서 실제 데이터를 읽어 매칭을 수행한 뒤,
// Solar Pro 4 호출 결과와 결합하여 응답합니다.
// 하드코딩된 고정 후보는 사용하지 않습니다.

/** 색상 유사도 맵 (data.js COLOR_SIMILARITY 기반) */
const COLOR_SIM = {
  '흰색': ['흰색', '아이보리색/베이지', '은색/메탈'],
  '아이보리색/베이지': ['아이보리색/베이지', '흰색', '은색/메탈', '회색'],
  '검은색': ['검은색', '회색'],
  '회색': ['회색', '검은색', '은색/메탈'],
  '은색/메탈': ['은색/메탈', '회색', '흰색'],
  '남색': ['남색'],
  '빨간색': ['빨간색'],
  '노란색': ['노란색'],
  '초록색': ['초록색'],
  '분홍색': ['분홍색']
};

/** 장소 그룹 (data.js PLACE_GROUPS 기반) */
const PLACE_GROUPS = {
  '아산도서관': ['아산도서관 1층', '아산도서관 2층', '아산도서관 열람실', '도서관 앞 광장'],
  '학생회관': ['학생회관', '학생회관 앞', '중앙식당', '중앙식당 앞'],
  '공과대학': ['공과대학 로비', '공과대학'],
  '기숙사': ['기숙사', '기숙사 로비'],
  '운동장': ['운동장'],
  '편의점': ['편의점']
};

/** 설명에서 키워드 추출 (2글자 이상, 불용어 제외) */
function extractKeywords(text) {
  if (!text) return [];
  const words = text.match(/[가-힣a-zA-Z]{2,}/g);
  if (!words) return [];
  const stopwords = ['어요','했어요','입니다','에요','예요','이에요','입니다','에서','으로','에','는','가','을','를','의','가','과','와','하고','다','어요','했어요'];
  return words.filter(w => !stopwords.includes(w) && w.length >= 2);
}

/** 자연어 설명에서 특징 추출 */
function extractFeatures(text) {
  const f = { color: null, category: null, placeKeywords: [], timeRef: null, itemKeywords: [] };
  if (!text) return f;
  const lower = text.toLowerCase();
  const colorMap = {
    '흰색':'흰색','하얀':'흰색','블랙':'검은색','검정':'검은색','까만':'검은색',
    '아이보리':'아이보리색/베이지','베이지':'아이보리색/베이지','회색':'회색','그레이':'회색',
    '은색':'은색/메탈','실버':'은색/메탈','네이비':'남색','남색':'남색',
    '빨강':'빨간색','레드':'빨간색','노랑':'노란색','옐로':'노란색',
    '초록':'초록색','그린':'초록색','핑크':'분홍색','분홍':'분홍색'
  };
  for (const kw in colorMap) { if (lower.includes(kw)) { f.color = colorMap[kw]; break; } }
  const catMap = {
    '에어팟':'이어폰/헤드폰','이어폰':'이어폰/헤드폰','무선 이어폰':'이어폰/헤드폰',
    '헤드폰':'이어폰/헤드폰','헤드셋':'이어폰/헤드폰','갤럭시 버즈':'이어폰/헤드폰',
    '지갑':'지갑/카드지갑','카드지갑':'지갑/카드지갑',
    '가방':'가방/ backpack','백팩':'가방/ backpack','배낭':'가방/ backpack','토트백':'가방/ backpack',
    '우산':'우산','노트북':'노트북/태블릿','맥북':'노트북/태블릿','태블릿':'노트북/태블릿',
    '아이패드':'노트북/태블릿','휴대폰':'휴대폰','핸드폰':'휴대폰','스마트폰':'휴대폰',
    '책':'책/노트','노트':'책/노트','화장품':'화장품/파우치','파우치':'화장품/파우치',
    '열쇠':'열쇠','시계':'시계','옷':'옷/의류','점퍼':'옷/의류','자켓':'옷/의류','티셔츠':'옷/의류'
  };
  for (const kw in catMap) { if (lower.includes(kw)) { f.category = catMap[kw]; break; } }
  const placeTerms = ['아산도서관','학생회관','중앙식당','공과대학','기숙사','운동장','편의점','도서관','로비','앞','광장','식당'];
  for (const t of placeTerms) { if (lower.includes(t)) f.placeKeywords.push(t); }
  if (lower.includes('어제')) f.timeRef = '어제';
  else if (lower.includes('오늘')) f.timeRef = '오늘';
  else if (lower.includes('방금')||lower.includes('아까')) f.timeRef = '최근';
  const itemTerms = ['에어팟','케이스','충전','무선','이어폰','커널형','정품','애플','갤럭시'];
  for (const t of itemTerms) { if (lower.includes(t)) f.itemKeywords.push(t); }
  return f;
}

/** 두 물건 간 매칭 점수 계산 (0~100) */
function calcScore(lost, found) {
  let score = 0;
  const b = { category:0, color:0, place:0, time:0, desc:0, feat:0 };

  // 카테고리 (30점)
  if (lost.category && found.category) {
    if (lost.category === found.category) { score += 30; b.category = 30; }
    else if (areCatsRelated(lost.category, found.category)) { score += 15; b.category = 15; }
  }

  // 색상 (20점)
  if (lost.color && found.color) {
    if (lost.color === found.color) { score += 20; b.color = 20; }
    else if (areColorsSimilar(lost.color, found.color)) { score += 12; b.color = 12; }
  }

  // 장소 (20점)
  if (lost.place && found.place) {
    if (lost.place === found.place) { score += 20; b.place = 20; }
    else if (arePlacesRelated(lost.place, found.place)) { score += 12; b.place = 12; }
  }

  // 시간 (15점)
  if (lost.time && found.time) {
    const ld = new Date(lost.time), fd = new Date(found.time);
    if (!isNaN(ld) && !isNaN(fd)) {
      const h = Math.abs((fd - ld) / 3600000);
      if (h <= 1) { score += 15; b.time = 15; }
      else if (h <= 6) { score += 12; b.time = 12; }
      else if (h <= 24) { score += 8; b.time = 8; }
      else if (h <= 72) { score += 4; b.time = 4; }
    }
  }

  // 설명 키워드 (10점)
  const lw = extractKeywords(lost.description);
  const fw = extractKeywords(found.description);
  const common = lw.filter(w => fw.includes(w));
  const ds = Math.min(10, common.length * 3);
  score += ds; b.desc = ds;

  // 특징 (5점)
  if (lost.features && found.features) {
    const lf = extractKeywords(lost.features);
    const ff = extractKeywords(found.features);
    const cf = lf.filter(x => ff.includes(x));
    if (cf.length > 0) { score += Math.min(5, cf.length * 2); b.feat = Math.min(5, cf.length * 2); }
  }

  return { score: Math.min(100, score), breakdown: b };
}

function areCatsRelated(a, b) {
  const rel = [['이어폰/헤드폰','이어폰/헤드폰'],['지갑/카드지갑','지갑/카드지갑'],['가방/ backpack','가방/ backpack']];
  for (const [x,y] of rel) { if ((a===x&&b===y)||(a===y&&b===x)) return true; }
  return false;
}
function areColorsSimilar(a, b) {
  if (a === b) return true;
  if (COLOR_SIM[a] && COLOR_SIM[a].includes(b)) return true;
  if (COLOR_SIM[b] && COLOR_SIM[b].includes(a)) return true;
  return false;
}
function arePlacesRelated(a, b) {
  if (a === b) return true;
  for (const [, places] of Object.entries(PLACE_GROUPS)) {
    if (places.includes(a) && places.includes(b)) return true;
  }
  const pa = extractKeywords(a), pb = extractKeywords(b);
  for (const kw of pa) { if (pb.includes(kw) && kw.length > 1) return true; }
  for (const kw of pb) { if (pa.includes(kw) && kw.length > 1) return true; }
  return false;
}

/** 분실 신고에 대해 실제 데이터에서 후보 검색 */
function findCandidatesFromData(lostItem, pool) {
  // 습득물만 후보로, 사용자가 새로 등록한 습득물도 pool에 포함
  const candidates = pool
    .filter(item => item.type === 'found')
    .map(item => {
      const r = calcScore(lostItem, item);
      return {
        id: item.id || ('found-' + item.description.substring(0, 20) + Math.random().toString(36).slice(2,6)),
        type: 'found',
        description: item.description,
        color: item.color || '',
        category: item.category || '',
        place: item.place || '',
        time: item.time || '',
        features: item.features || '',
        matchScore: r.score,
        breakdown: r.breakdown
      };
    })
    .filter(c => c.matchScore > 5)
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 3);

  return candidates;
}

/** Solar 호출용 메시지 구성 (실제 데이터 기반, 하드코딩 없음) */
function buildSolarMessages(lostItem, candidates, demoData) {
  const candidateLines = candidates.length > 0
    ? candidates.map(c => {
        // 후보 ID를 포함하여 Solar가 ID로 참조할 수 있게 함
        const idStr = c.id ? ` (ID: ${c.id})` : '';
        return `- [${c.matchScore}점] ${c.description}${idStr}
  색상: ${c.color || '미지정'}, 종류: ${c.category || '미지정'}
  장소: ${c.place || '미지정'}, 시기: ${c.time ? new Date(c.time).toLocaleString('ko-KR') : '미정'}
  특징: ${c.features || '없음'}`;
      }).join('\n')
    : '등록된 습득물이 없습니다.';

  const timeStr = lostItem.time ? new Date(lostItem.time).toLocaleString('ko-KR') : '미지정';

  return [
    { role: 'system', content: `당신은 울산대학교 분실물 매칭 보조 AI "다시찾음(DASI)"이에요.
사용자가 잃어버린 물건 설명과 등록된 습득물 정보를 보고,
가장 비슷한 후보를 찾아주고 왜 비슷한지/어디가 다른지 친절하게 설명해줘요.
최대 3개까지만 추천하고, 각 후보마다 일치점과 차이점을 구체적으로 알려주세요.
추가로 확인해보면 좋을 질문을 1~2개 제안해줘요.
형식은 아래 JSON으로 응답해주세요 (다른 말 없이 JSON만, 키 포함 금지):
{"candidates":[{"id":"후보ID","score":85,"reason":"이유","same":["일치점"],"different":["차이점"],"note":"참고","suggestedQuestion":"추가질문"}],"noMatch":false,"followUp":["질문"]}` },
    { role: 'user', content: `【분실 신고 내용】
설명: ${lostItem.description}
색상: ${lostItem.color || '미지정'}
종류: ${lostItem.category || '미지정'}
잃은 장소: ${lostItem.place || '미지정'}
잃은 시기: ${timeStr}
특징: ${lostItem.features || '없음'}

【등록된 습득물 후보 (상위 ${candidates.length}개)】
${candidateLines}

위 내용을 바탕으로 가장 비슷한 습득물 후보를 최대 3개까지 골라 이유와 일치·차이점을 설명해줘.
실제로 주인을 찾을 때 도움이 될 추가 질문도 1~2개 제안해줘.` }
  ];
}

async function handleMatch(req, res, body) {
  try {
    const data = typeof body === 'string' ? JSON.parse(body) : body;

    if (!data || !data.description || typeof data.description !== 'string') {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'description이 필요합니다.' }));
      return;
    }

    const clean = sanitizeForSolar(data);

    // 서버에서 사용할 데이터 준비
    const demoData = DASI_DEMO_DATA || null;
    // pool: demo 데이터 + (선택) 사용자가 이전에 등록한 습득물
    // 클라이언트에서 보낸 이전 등록 습득물도 함께 고려 가능 (data.previousFoundItems)
    const previousFound = (data.previousFoundItems && Array.isArray(data.previousFoundItems))
      ? data.previousFoundItems.filter(it => it && it.type === 'found')
      : [];

    let pool;
    if (demoData && demoData.matchPool) {
      pool = [...demoData.matchPool];
    } else {
      pool = [];
    }
    // 사용자가 이전 신고에서 등록한 습득물도 풀에 추가 (중복 제거)
    for (const pf of previousFound) {
      if (!pool.some(p => p.id === pf.id)) pool.push(pf);
    }

    // 분실물 특징 추출
    const lostItem = {
      description: clean.description,
      color: clean.color || '',
      category: clean.category || '',
      place: clean.place || '',
      time: clean.time || '',
      features: clean.features || ''
    };

    // 실제 데이터에서 후보 검색
    const candidates = findCandidatesFromData(lostItem, pool);

    // Solar 호출 준비 (키 있을 때만)
    let solarResult = { demo: true };
    if (SOLAR_API_KEY) {
      try {
        const msgs = buildSolarMessages(lostItem, candidates, demoData);
        solarResult = await callSolarPro4(msgs, { temperature: 0.7, maxTokens: 1024 });
      } catch (e) {
        console.error('[DASI-server] Solar 호출 오류:', e.message);
        solarResult = { demo: true, reason: 'Solar 호출 중 오류가 발생했습니다: ' + e.message };
      }
    }

    // 서버 응답 구성
    const hasSolarCandidates = !solarResult.demo && solarResult.result && solarResult.result.candidates && solarResult.result.candidates.length > 0;

    // Solar 응답이 있으면 실제 데이터와 ID 기준으로 결합
    // Solar이 추천한 후보의 ID와 실제 후보 ID를 매칭하여 결합.
    // Solar이 ID를 알 수 없는 후보는 추가하지 않음 (임의 추가 금지).
    let finalCandidates = [];
    if (hasSolarCandidates) {
      const solarCands = solarResult.result.candidates || [];
      // 실제 후보 목록을 ID를 키로 하는 맵으로 구성
      const realById = {};
      candidates.forEach(function(real) {
        if (real && real.id) realById[real.id] = real;
      });
      // Solar 응답 후보를 순회하며 실제 후보와 ID로 매칭
      solarCands.forEach(function(sc) {
        if (!sc || !sc.id) return;  // ID가 없는 Solar 후보는 제외
        const real = realById[sc.id];
        if (!real) return;  // 실제 데이터에 해당 ID가 없으면 제외 (임의 추가 금지)
        finalCandidates.push({
          id: real.id,
          description: real.description,
          color: real.color,
          category: real.category,
          place: real.place,
          time: real.time,
          features: real.features,
          score: sc.score != null ? sc.score : real.matchScore,
          reason: typeof sc.reason === 'string' ? sc.reason : '',
          same: Array.isArray(sc.same) ? sc.same : [],
          different: Array.isArray(sc.different) ? sc.different : [],
          note: typeof sc.note === 'string' ? sc.note : '',
          suggestedQuestion: typeof sc.suggestedQuestion === 'string' ? sc.suggestedQuestion : ''
        });
      });
      // top 3 제한
      finalCandidates = finalCandidates.slice(0, 3);
    } else {
      // Solar 호출이 없었거나 데모 모드 → 실제 데이터 후보만 사용
      finalCandidates = candidates.filter(function(c) { return c && c.id; }).map(function(c) {
        return {
          id: c.id,
          description: c.description || '',
          color: c.color || '',
          category: c.category || '',
          place: c.place || '',
          time: c.time || '',
          features: c.features || '',
          score: c.matchScore || 0,
          reason: '',
          same: [],
          different: [],
          note: '',
          suggestedQuestion: ''
        };
      });
    }

    // 유효한 후보가 없으면 억지 추천 금지
    const noMatch = finalCandidates.length === 0;

    // 후속 질문
    let followUps = [];
    if (!noMatch && solarResult.demo && candidates.length > 0) {
      // 데모 모드: 간단한 후속 질문 생성
      const top = finalCandidates[0];
      if (top && top.score < 70) {
        followUps = [`"${lostItem.description}"의 색상이 정확한가요?`];
        if (top.place && top.place !== lostItem.place) {
          followUps.push(`잃어버린 장소가 "${lostItem.place}"이 맞나요?`);
        }
      }
    } else if (!noMatch && !solarResult.demo && solarResult.result && solarResult.result.followUp) {
      followUps = solarResult.result.followUp || [];
    }

    const mode = solarResult.demo ? 'demo' : 'solar';
    const note = solarResult.demo
      ? '실제 Solar Pro 4 호출이 수행되지 않았습니다. 서버에 SOLAR_API_KEY가 설정되지 않았거나 호출에 실패한 상태입니다. 이 응답은 데모/미검증 상태입니다.'
      : 'Solar Pro 4 응답을 기반으로 한 결과입니다. (이 호출은 검증 완료되지 않았습니다 — 설정 후 직접 확인이 필요합니다.)';

    const responseBody = {
      mode,
      note,
      candidates: finalCandidates,
      noMatch,
      followUp: followUps
    };

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(responseBody));
  } catch (err) {
    console.error('[DASI-server] 매칭 처리 오류:', err.message);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      error: '매칭 처리 중 오류가 발생했습니다.',
      mode: 'error',
      note: '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
      candidates: [],
      noMatch: true,
      followUp: []
    }));
  }
}

// ===== 서버 =====
const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);

  // CORS 헤더 (브라우저에서 다른 출처로 호출 허용)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // API 경로
  if (parsed.pathname === '/api/match' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => handleMatch(req, res, body));
    return;
  }

  // 데모 상태 확인 (키 설정 여부만 반환, 키 자체는 절대 반환하지 않음)
  if (parsed.pathname === '/api/status' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      solarAvailable: !!SOLAR_API_KEY,
      model: SOLAR_MODEL,
      baseUrl: SOLAR_BASE_URL,
      // 키는 절대 포함하지 않음
      note: !!SOLAR_API_KEY
        ? '서버에 Solar Pro 4 API 키가 설정되어 있습니다. 실제 호출이 가능합니다.'
        : '서버에 Solar Pro 4 API 키가 설정되어 있지 않습니다. 데모 모드만 제공됩니다.'
    }));
    return;
  }

  // 그 외: 정적 파일 서빙
  serveStatic(req, res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[DASI-server] 청취 중: http://0.0.0.0:${PORT}`);
  console.log('[DASI-server] 정적 파일 루트:', STATIC_ROOT);
  console.log('[DASI-server] API 엔드포인트: POST /api/match');
  console.log('[DASI-server] 상태 확인: GET /api/status');
});

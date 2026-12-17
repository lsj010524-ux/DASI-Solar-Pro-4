/* ===== 다시찾음 (DASI) — 메인 앱 로직 ===== */

// ===== 상태 =====

// ===== 유틸리티 =====
/** 배열을 텍스트 문자열 배열로 정규화 (객체 {text} / 문자열 모두 처리) */
function toTexts(arr) {
  if (!arr) return [];
  return arr.map(function(x) {
    if (typeof x === 'string') return x;
    if (x && typeof x.text === 'string') return x.text;
    return String(x);
  });
}

/** HTML 삽입 안전 이스케이프 (innerHTML용 텍스트) */
function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 후보 설명문을 HTML 실행 없이 textContent/안전 문자열로 처리 */
function safeDesc(cand) {
  if (!cand) return '설명 없음';
  // 클라이언트 데모 구조(c.item.description)와 서버 구조(c.description) 둘 다 처리
  const raw = (cand.item && typeof cand.item.description === 'string') ? cand.item.description
              : (typeof cand.description === 'string') ? cand.description : '';
  return esc(raw || '설명 없음');
}

function safePlace(cand) {
  if (!cand) return '';
  const raw = (cand.item && typeof cand.item.place === 'string') ? cand.item.place
              : (typeof cand.place === 'string') ? cand.place : '';
  return esc(raw);
}

function safeColor(cand) {
  if (!cand) return '';
  const raw = (cand.item && typeof cand.item.color === 'string') ? cand.item.color
              : (typeof cand.color === 'string') ? cand.color : '';
  return esc(raw);
}

const state = {
  currentPage: 'report',
  lostItem: null,
  foundItem: null,
  history: [],
  loading: false,
  solarMode: 'demo'  // 'demo' | 'solar'
};

// ===== 초기화 =====
document.addEventListener('DOMContentLoaded', () => {
  loadHistory();
  setupNavigation();
  setupForms();
  setupPhotoUploads();
  setupDemos();
  setupHistoryFilters();
  updateStatusBadge();
});

// ===== 상태 배지 =====
let serverSolarAvailable = false;
let serverStatusChecked = false;

async function checkServerSolarStatus() {
  if (serverStatusChecked) return serverSolarAvailable;
  try {
    const resp = await fetch('/api/status', { method: 'GET', cache: 'no-store' });
    if (resp.ok) {
      const data = await resp.json();
      serverSolarAvailable = data.solarAvailable === true;
    }
  } catch (e) {
    // 서버 연결 실패 시에도 데모 모드 유지
    serverSolarAvailable = false;
  }
  serverStatusChecked = true;
  return serverSolarAvailable;
}

function updateStatusBadge() {
  const dot = document.getElementById('status-dot');
  const text = document.getElementById('status-text');
  // 서버 상태 확인은 비동기로 진행되며, 초기 화면에서는 데모 모드로 표시
  dot.className = 'status-dot';
  text.textContent = '데모 모드 — 실제 Solar Pro 4 호출 없이 기본 매칭으로 동작 중';
}

// ===== 페이지 이동 =====
function setupNavigation() {
  const navBtns = document.querySelectorAll('.nav-btn');
  const pages = {
    report: document.getElementById('page-report'),
    found: document.getElementById('page-found'),
    history: document.getElementById('page-history')
  };

  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const page = btn.dataset.page;
      if (page === state.currentPage) return;

      state.currentPage = page;
      navBtns.forEach(b => b.classList.toggle('active', b === btn));
      Object.values(pages).forEach(p => p.hidden = true);
      pages[page].hidden = false;
      // 내역 페이지로 전환 시 저장 내역 재표시
      if (page === 'history') renderHistory('all');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

// ===== 폼 설정 =====
function setupForms() {
  // 분실 신고 폼
  const lostForm = document.getElementById('report-form');
  lostForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await handleLostReport();
  });

  // 습득물 폼
  const foundForm = document.getElementById('found-form');
  foundForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await handleFoundReport();
  });

  // 폼 초기화 시 시간 기본값 설정
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  document.getElementById('lost-time').value = yesterday.toISOString().slice(0, 16);
}

// ===== 분실 신고 처리 =====
async function handleLostReport() {
  if (state.loading) return;

  const desc = document.getElementById('lost-desc').value.trim();
  if (!desc) {
    alert('잃어버린 물건 설명을 적어주세요.');
    return;
  }

  const lostItem = {
    id: 'lost-' + Date.now(),
    type: 'lost',
    description: desc,
    color: document.getElementById('lost-color').value,
    category: document.getElementById('lost-category').value,
    place: document.getElementById('lost-place').value,
    time: document.getElementById('lost-time').value,
    features: document.getElementById('lost-features').value.trim(),
    photos: getPhotoData('lost-photos'),
    createdAt: new Date().toISOString()
  };

  state.lostItem = lostItem;
  addToHistory(lostItem);

  // 매칭 실행
  showLoading('잃어버린 물건과 비슷한 습득물을 찾는 중…');

  // 서버에서 Solar Pro 4가 설정되어 있으면 실제 AI 매칭 시도 여부 확인
  let result;
  const serverAvailable = await checkServerSolarStatus();
  if (serverAvailable && confirm('서버에 Solar Pro 4가 설정되어 있습니다. 실제 AI 매칭을 시도할까요? (데모로 진행하려면 취소)')) {
    result = await trySolarMatching(lostItem);
    console.log('[DASI] 서버 Solar 호출 시도 완료 (미검증 상태 — 설정 후 직접 확인 필요)');
  }

  // Solar 결과가 없으면 데모 매칭 사용
  if (!result) {
    result = runDemoMatching(lostItem);
  }

  hideLoading();
  displayLostResult(result);
}

// ===== 습득물 등록 처리 =====
async function handleFoundReport() {
  if (state.loading) return;

  const desc = document.getElementById('found-desc').value.trim();
  if (!desc) {
    alert('주운 물건 설명을 적어주세요.');
    return;
  }

  const foundItem = {
    id: 'found-' + Date.now(),
    type: 'found',
    description: desc,
    color: document.getElementById('found-color').value,
    category: document.getElementById('found-category').value,
    place: document.getElementById('found-place').value,
    time: document.getElementById('found-time').value,
    features: document.getElementById('found-features').value.trim(),
    photos: getPhotoData('found-photos'),
    createdAt: new Date().toISOString()
  };

  state.foundItem = foundItem;
  addToHistory(foundItem);

  showLoading('습득물 등록 완료');
  await new Promise(r => setTimeout(r, 300));
  hideLoading();

  displayFoundResult(foundItem);
}

// ===== 데모 매칭 실행 =====
function runDemoMatching(lostItem) {
  const pool = [...DASI_DEMO_DATA.matchPool];

  // 사용자가 이전에 등록한 습득물을 pool에 추가 (중복 제거, ID 기준)
  const userFound = (state.history || []).filter(function(h) {
    return h && h.type === 'found';
  });
  for (var i = 0; i < userFound.length; i++) {
    var uf = userFound[i];
    if (!pool.some(function(p) { return p.id === uf.id; })) {
      pool.push({
        id: uf.id,
        type: 'found',
        description: uf.description || '',
        color: uf.color || '',
        category: uf.category || '',
        place: uf.place || '',
        time: uf.time || '',
        features: uf.features || ''
      });
    }
  }

  // 사용자가 신고한 분실물도 풀에 포함 (중복 신고 방지용)
  const existingLost = pool.find(function(p) {
    return p.type === 'lost' && p.description === lostItem.description;
  });
  if (!existingLost) {
    pool.push({
      description: lostItem.description,
      color: lostItem.color || '',
      category: lostItem.category || '',
      place: lostItem.place || '',
      time: lostItem.time || '',
      features: lostItem.features || '',
      id: lostItem.id,
      status: '신고됨'
    });
  }

  const candidates = findCandidates(lostItem, pool, 3);
  const followUpQuestions = generateFollowUpQuestions(lostItem, candidates);
  const result = formatMatchResult(lostItem, candidates, followUpQuestions);

  return result;
}

// ===== Solar 매칭 시도 (서버 경유) =====
async function trySolarMatching(lostItem) {
  // 서버에서만 Solar Pro 4를 호출하며, 클라이언트에는 키가 전달되지 않음
  const available = await checkServerSolarStatus();
  if (!available) return null;

  // 사용자가 이전에 등록한 습득물을 previousFoundItems로 수집 (서버 매칭에 반영)
  // 개인정보·사진 제외: description/color/category/place/time/features만 전송
  const prevFound = (state.history || []).filter(function(h) {
    return h && h.type === 'found';
  }).map(function(h) {
    return {
      id: h.id,
      type: 'found',        // 서버에서 type === 'found' 필터링하므로 필수
      description: h.description || '',
      color: h.color || '',
      category: h.category || '',
      place: h.place || '',
      time: h.time || '',
      features: h.features || ''
      // photos·개인정보는 전송하지 않음
    };
  });

  // 서버에 매칭 요청 전송 (개인정보·사진 제외)
  try {
    const resp = await fetch('/api/match', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: lostItem.description,
        color: lostItem.color || '',
        category: lostItem.category || '',
        place: lostItem.place || '',
        time: lostItem.time || '',
        features: lostItem.features || '',
        previousFoundItems: prevFound
        // photos는 서버 측에서도 제거됨 (server.js sanitizeForSolar)
      })
    });

    if (!resp.ok) {
      console.error('[DASI] 서버 매칭 오류:', resp.status);
      return null;
    }

    const data = await resp.json();

    // 서버가 Solar 호출을 수행했는지 확인
    if (data.mode === 'solar') {
      // Solar 응답에 후보가 있으면 그대로 사용
      if (data.candidates && Array.isArray(data.candidates) && data.candidates.length > 0) {
        const serverCandidates = data.candidates.map((sc, i) => ({
          rank: i + 1,
          score: sc.score != null ? sc.score : 0,
          scoreLevel: (sc.score || 0) >= 70 ? '높음' : (sc.score || 0) >= 45 ? '중간' : '낮음',
          item: {
            description: sc.description || '',
            color: sc.color || '',
            place: sc.place || '',
            category: sc.category || '',
            time: sc.time || '',
            features: sc.features || ''
          },
          highlights: toTexts(sc.same || []),
          cautions: toTexts(sc.different || []),
          notes: toTexts(sc.note ? [sc.note] : []),
          reason: typeof sc.reason === 'string' ? sc.reason : '',
          id: sc.id
        }));

        return {
          hasCandidates: true,
          isHighMatch: (serverCandidates[0].score || 0) >= 70,
          topScore: serverCandidates.length > 0 ? (serverCandidates[0].score || 0) : 0,
          candidates: serverCandidates,
          followUpQuestions: toTexts(data.followUp || []),
          message: 'Solar Pro 4(서버)가 분석한 결과를 바탕으로 추천해요.',
          solarGenerated: true,
          solarNote: data.note
        };
      }

      // Solar 호출은 수행됐으나 적합 후보가 없음 (noMatch 또는 candidates 빈 배열)
      // 규칙 후보로 바꾸지 않고 그대로 후보 없음으로 반환
      console.log('[DASI] 서버에서 Solar 호출했으나 적합 후보가 없습니다.');
      return {
        hasCandidates: false,
        message: data.note || 'Solar Pro 4(서버)가 분석한 결과, 적합한 습득물 후보가 없어요.',
        suggestion: '설명을 더 자세히 적어주시거나, 장소·시간대 범위를 넓혀 다시 검색해 보세요.',
        solarGenerated: true,
        solarNote: data.note || 'Solar Pro 4 호출 결과: 적합 후보 없음'
      };
    }

    // 서버가 데모 모드이거나 실제 Solar 호출에 실패한 경우 → 클라이언트 데모 매칭으로 폴백
    // (실제 API 키가 없거나 호출 오류인 경우에만 해당)
    if (data.mode === 'demo' || data.mode === 'error') {
      console.log('[DASI] 서버가 데모/오류 모드입니다. 클라이언트 데모 매칭을 사용합니다.');
      return null;
    }

    return null;
  } catch (err) {
    console.error('[DASI] 서버 호출 중 오류:', err);
    return null;
  }
}

// ===== 분실 결과 표시 =====
function displayLostResult(result) {
  const container = document.getElementById('lost-result');
  container.hidden = false;

  if (!result.hasCandidates) {
    // 후보 없음: 규칙 추천으로 바꾸지 않고 그대로 표시. message/suggestion 이스케이프.
    container.innerHTML = `
      <div class="result-card">
        <div class="result-header">
          <h3 style="color: var(--gray-700);">검색 결과</h3>
        </div>
        <div class="result-body">
          <p style="color: var(--gray-600);">${esc(result.message || '등록된 습득물 중 비슷한 물건이 없어요. 더 넓은 범위에서 다시 찾아볼게요.')}</p>
          <div class="match-section">
            <div class="match-section-title">💡 다시 시도해볼 방법</div>
            <p style="font-size: 0.9rem; color: var(--gray-600); margin-top: 6px;">${esc(result.suggestion || '물건을 잃어버린 시간대나 장소 범위를 넓혀서 다시 검색해 보세요.')}</p>
          </div>
          <div class="match-section">
            <div class="match-section-title">ℹ️ 표시 상태</div>
            <p style="font-size: 0.85rem; color: var(--gray-500); margin-top: 6px;">${esc(result.solarNote || '데모 모드 — 실제 Solar Pro 4 호출 없이 기본 매칭으로 동작 중')}</p>
          </div>
        </div>
        <div class="result-footer">
          <button class="btn-sm" id="btn-new-search">새로 검색하기</button>
          <button class="btn-sm secondary" id="btn-close-result">닫기</button>
        </div>
      </div>
    `;
    document.getElementById('btn-new-search').addEventListener('click', () => {
      document.getElementById('report-form').reset();
      document.getElementById('lost-result').hidden = true;
    });
    document.getElementById('btn-close-result').addEventListener('click', () => {
      document.getElementById('lost-result').hidden = true;
    });
    return;
  }

  let html = `<div class="result-card highlight"><div class="result-header">`;
  html += `<h3 style="color: var(--gray-700); margin: 0;">${result.isHighMatch ? '✅ 높은 일치' : '🔍 후보 발견'}</h3>`;
  html += `<span class="result-badge">${result.candidates.length}개 후보</span>`;
  html += `</div><div class="result-body">`;
  html += `<p style="color: var(--gray-600); margin-bottom: 16px;">${result.message}</p>`;

  result.candidates.forEach((c, i) => {
    const score = c.score || 0;
    const scoreClass = score >= 70 ? 'high' : score >= 45 ? 'medium' : 'low';
    const cardClass = score >= 70 ? 'highlight' : score >= 45 ? 'medium' : 'low';
    const scoreLevel = score >= 70 ? '높음' : score >= 45 ? '중간' : '낮음';
    const rank = i + 1;

    // 설명/색상/장소: server 응답(직접 속성)과 클라이언트 응답(item 중첩) 모두 대응, HTML 실행 없이 이스케이프
    const desc = safeDesc(c);
    const color = safeColor(c);
    const place = safePlace(c);

    // 일치/차이/참고: server 응답(same/different/note)과 클라이언트(highlights/cautions/notes) 모두 대응, 객체 {text}도 지원
    const highlights = toTexts(c.same || c.highlights || []);
    const cautions = toTexts(c.different || c.cautions || []);
    const notes = toTexts(c.note ? [c.note] : (c.notes || []));
    const reason = typeof c.reason === 'string' ? c.reason
      : (c.reason && typeof c.reason.text === 'string' ? c.reason.text
        : (c.item && c.item.reason && typeof c.item.reason.text === 'string' ? c.item.reason.text
          : (c.item && typeof c.item.reason === 'string' ? c.item.reason : '')));

    html += `
      <div class="result-card ${cardClass}" style="margin-top: 12px;" data-candidate-index="${i}">
        <div class="result-header">
          <div>
            <span class="result-score ${scoreClass}">${score}점</span>
            <span style="font-size: 0.85rem; color: var(--gray-500); margin-left: 8px;">후보 ${rank}</span>
          </div>
          <span class="result-badge">${scoreLevel}</span>
        </div>
        <div class="result-body">
          <div class="result-item">
            <div class="result-item-label">물건 설명</div>
            <div class="result-item-value">${desc}</div>
          </div>
          ${color ? `
            <div class="result-item">
              <div class="result-item-label">색상</div>
              <div class="result-item-value">${color}</div>
            </div>
          ` : ''}
          ${place ? `
            <div class="result-item">
              <div class="result-item-label">장소</div>
              <div class="result-item-value">${place}</div>
            </div>
          ` : ''}
          <div class="match-section">
            <div class="match-section-title">👍 일치하는 점</div>
            <div class="match-list">
              ${highlights.length > 0
                ? highlights.map(h => `<span class="match-chip same">✓ ${h}</span>`).join('')
                : '<span class="match-chip note">뚜렷한 일치점을 찾기 어려워요</span>'
              }
            </div>
          </div>
          ${cautions.length > 0 ? `
            <div class="match-section">
              <div class="match-section-title">⚠️ 다른 점 / 확인할 점</div>
              <div class="match-list">
                ${cautions.map(d => `<span class="match-chip diff">△ ${d}</span>`).join('')}
              </div>
            </div>
          ` : ''}
          ${notes.length > 0 ? `
            <div class="match-section">
              <div class="match-section-title">📌 참고</div>
              <div class="match-list">
                ${notes.map(n => `<span class="match-chip note">ℹ ${n}</span>`).join('')}
              </div>
            </div>
          ` : ''}
          ${reason ? `
            <div class="match-section">
              <div class="match-section-title">AI 분석</div>
              <p style="font-size: 0.9rem; color: var(--gray-700);">${reason}</p>
            </div>
          ` : ''}
        </div>
        <div class="result-footer">
          <button class="btn-sm ask-btn" data-index="${i}">이 후보에 대해 더 물어보기</button>
        </div>
      </div>
    `;
  });

  // 후속 질문 표시
  if (result.followUpQuestions && result.followUpQuestions.length > 0) {
    html += `
      <div class="result-card" style="margin-top: 12px;">
        <div class="result-body">
          <div class="match-section">
            <div class="match-section-title">💬 확인해보면 좋을 질문</div>
            <div class="match-list">
              ${result.followUpQuestions.map(q => `<span class="match-chip note">${q}</span>`).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  html += `</div><div class="result-footer">
    <button class="btn-sm" id="btn-new-report">새 신고하기</button>
    <button class="btn-sm secondary" id="btn-close-result2">닫기</button>
  </div></div>`;

  container.innerHTML = html;

  // 이벤트 리스너 부착 (인라인 onclick 대신)
  container.querySelectorAll('.ask-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const index = parseInt(btn.dataset.index, 10);
      showConfirmQuestion(index);
    });
  });

  document.getElementById('btn-new-report').addEventListener('click', () => {
    document.getElementById('report-form').reset();
    document.getElementById('lost-result').hidden = true;
  });
  document.getElementById('btn-close-result2').addEventListener('click', () => {
    document.getElementById('lost-result').hidden = true;
  });
}

// ===== 습득물 결과 표시 =====
function displayFoundResult(foundItem) {
  const container = document.getElementById('found-result');
  container.hidden = false;

  // 등록된 습득물이 다른 분실물과 얼마나 매칭되는지 미리 확인
  const pool = [...DASI_DEMO_DATA.matchPool];
  pool.push(foundItem);

  // 기존 분실물과의 매칭
  const lostItems = pool.filter(p => p.type === 'lost' && p.id !== foundItem.id);
  const matches = lostItems.map(lost => {
    const result = calculateMatchScore(lost, foundItem);
    return {
      lostItem: lost,
      score: result.score,
      detail: result.detail
    };
  }).filter(m => m.score > 10);

  let html = `<div class="result-card"><div class="result-header">
    <h3 style="color: var(--gray-700); margin: 0;">✅ 습득물 등록 완료</h3>
  </div><div class="result-body">`;

  html += `<p>주운 물건이 등록됐어요. 잃어버린 사람이 찾을 수 있도록 여기에는 계속 남아있어요.</p>`;

  if (matches.length > 0) {
    html += `<div class="match-section" style="margin-top: 16px;">
      <div class="match-section-title">이 습득물과 연결될 수 있는 분실 신고</div>`;
    matches.forEach(m => {
      html += `
        <div class="match-list" style="margin-top: 6px;">
          <span class="match-chip" style="background: var(--blue-100); color: var(--blue-700);">
            ${m.score}점 — "${m.lostItem.description}"
          </span>
        </div>
      `;
    });
    html += `</div>`;
  }

  html += `</div><div class="result-footer">
    <button class="btn-sm" id="btn-found-ok">확인</button>
  </div></div>`;

  container.innerHTML = html;

  document.getElementById('btn-found-ok').addEventListener('click', () => {
    document.getElementById('found-result').hidden = true;
  });
}

// ===== 확인 질문 모달 =====
let currentConfirmIndex = 0;

window.showConfirmQuestion = function(candidateIndex) {
  const container = document.getElementById('lost-result');
  const candidate = container.querySelectorAll('.result-card')[candidateIndex + 1]; // 첫 번째는 결과 헤더 카드
  if (!candidate) return;

  const itemEl = candidate.querySelector('.result-item-value');
  const item = itemEl ? itemEl.textContent : '';

  const modal = document.getElementById('modal');
  const backdrop = document.getElementById('modal-backdrop');
  const title = document.getElementById('modal-title');
  const body = document.getElementById('modal-body');
  const footer = document.getElementById('modal-footer');

  title.textContent = '후보 확인 질문';
  body.innerHTML = `
    <div class="question">
      <div class="question-label">🎯 후보 물건</div>
      <p>${esc(item)}</p>
    </div>
    <p style="color: var(--gray-500);">이 후보가 당신이 찾는 물건인지 더 확인해볼게요. (실제 연락·전달 기능은 제공되지 않으며, 이 매칭 결과만으로 확인이 이루어집니다.)</p>
  `;

  footer.innerHTML = `
    <button class="btn-sm ghost" id="modal-close-btn">닫기</button>
    <button class="btn-sm primary" id="modal-confirm-btn">이게 맞을 것 같아요</button>
  `;

  currentConfirmIndex = candidateIndex;
  backdrop.hidden = false;
  modal.focus();

  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.getElementById('modal-confirm-btn').addEventListener('click', confirmCandidate);
};

window.closeModal = function() {
  document.getElementById('modal-backdrop').hidden = true;
};

window.confirmCandidate = function() {
  closeModal();
  alert('👍 확인해 주셔서 감사해요!\n\n이 매칭 결과는 참고용으로만 제공되며, 실제 연락이나 전달 기능은 이 시연판에 포함되어 있지 않아요.\n(현재 서버는 키를 설정하지 않은 데모 모드이며, 실제 Solar Pro 4 호출은 키 설정 후 별도 확인이 필요합니다.)');
};

// 모달 외부 클릭으로 닫기
document.getElementById('modal-backdrop').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeModal();
});

// ===== 로딩 =====
function showLoading(text) {
  state.loading = true;
  const overlay = document.getElementById('loading-overlay');
  const loadingText = document.getElementById('loading-text');
  loadingText.textContent = text || '처리 중…';
  overlay.hidden = false;
  const btn = document.querySelector('.btn-primary');
  if (btn) btn.disabled = true;
}

function hideLoading() {
  state.loading = false;
  document.getElementById('loading-overlay').hidden = true;
  const btn = document.querySelector('.btn-primary');
  if (btn) btn.disabled = false;
}

// ===== 데모 버튼 =====
function setupDemos() {
  document.querySelectorAll('[data-demo]').forEach(btn => {
    btn.addEventListener('click', () => {
      const demo = btn.dataset.demo;
      const lostPrefix = 'demo-lost-';
      const foundPrefix = 'demo-found-';

      const demoData = DASI_DEMO_DATA.lostExamples.find(d => d.id === demo) ||
                      DASI_DEMO_DATA.foundExamples.find(d => d.id === demo);

      if (!demoData) return;

      // 분실용 데모면 분실 폼만, 습득용 데모면 습득 폼만 채움
      const fillLost = demo.startsWith(lostPrefix);
      const fillFound = demo.startsWith(foundPrefix);

      if (fillLost) {
        document.getElementById('lost-desc').value = demoData.description;
        document.getElementById('lost-color').value = demoData.color || '';
        document.getElementById('lost-category').value = demoData.category || '';
        document.getElementById('lost-place').value = demoData.place || '';
        if (demoData.time) document.getElementById('lost-time').value = demoData.time;
        document.getElementById('lost-features').value = demoData.features || '';
      }

      if (fillFound) {
        document.getElementById('found-desc').value = demoData.description;
        document.getElementById('found-color').value = demoData.color || '';
        document.getElementById('found-category').value = demoData.category || '';
        document.getElementById('found-place').value = demoData.place || '';
        if (demoData.time) document.getElementById('found-time').value = demoData.time;
        document.getElementById('found-features').value = demoData.features || '';
      }
    });
  });
}

// ===== 사진 업로드 =====
function setupPhotoUploads() {
  // 분실 사진
  const lostInput = document.getElementById('lost-photo');
  const lostZone = document.getElementById('photo-zone');
  const lostPreviews = document.getElementById('lost-previews');

  lostZone.addEventListener('click', () => lostInput.click());
  lostInput.addEventListener('change', (e) => handlePhotoUpload(e, lostPreviews, 'lost'));

  // 습득 사진
  const foundInput = document.getElementById('found-photo');
  const foundZone = document.getElementById('photo-zone-found');
  const foundPreviews = document.getElementById('found-previews');

  foundZone.addEventListener('click', () => foundInput.click());
  foundInput.addEventListener('change', (e) => handlePhotoUpload(e, foundPreviews, 'found'));
}

function handlePhotoUpload(event, previewsContainer, type) {
  const files = event.target.files;
  if (!files.length) return;

  if (!window._lostPhotos) window._lostPhotos = [];
  if (!window._foundPhotos) window._foundPhotos = [];

  Array.from(files).forEach(file => {
    if (!file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;

      // 미리보기 이미지 생성
      const preview = document.createElement('img');
      preview.src = dataUrl;
      preview.className = 'photo-preview';
      preview.dataset.type = type;

      // 제거 버튼
      const removeBtn = document.createElement('button');
      removeBtn.className = 'photo-preview-remove';
      removeBtn.textContent = '✕';
      removeBtn.setAttribute('type', 'button');
      removeBtn.addEventListener('click', () => preview.remove());

      const wrapper = document.createElement('div');
      wrapper.style.position = 'relative';
      wrapper.appendChild(preview);
      wrapper.appendChild(removeBtn);
      previewsContainer.appendChild(wrapper);

      // 데이터 저장
      if (type === 'lost') window._lostPhotos.push(dataUrl);
      else window._foundPhotos.push(dataUrl);
    };
    reader.readAsDataURL(file);
  });

  event.target.value = '';
}

function getPhotoData(key) {
  // key 매핑: 'lost-photos' → window._lostPhotos
  const map = { 'lost-photos': '_lostPhotos', 'found-photos': '_foundPhotos' };
  const prop = map[key] || key;
  return window[prop] || [];
}

// ===== 히스토리 =====
function setupHistoryFilters() {
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderHistory(btn.dataset.filter);
    });
  });

  const clearBtn = document.getElementById('clear-history');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (confirm('모든 신고 내역을 삭제하시겠어요?')) {
        localStorage.removeItem('DASI_history');
        state.history = [];
        renderHistory('all');
      }
    });
  }
}

function loadHistory() {
  try {
    const stored = localStorage.getItem('DASI_history');
    state.history = stored ? JSON.parse(stored) : [];
  } catch (e) {
    state.history = [];
  }
}

function addToHistory(item) {
  state.history.unshift(item);
  try {
    localStorage.setItem('DASI_history', JSON.stringify(state.history));
  } catch (e) {
    console.warn('[DASI] 히스토리 저장 실패:', e);
  }
  renderHistory('all');
}

function renderHistory(filter = 'all') {
  const list = document.getElementById('history-list');
  const empty = document.getElementById('history-empty');

  let items = state.history;
  if (filter === 'lost') items = items.filter(i => i.type === 'lost');
  else if (filter === 'found') items = items.filter(i => i.type === 'found');

  if (!list) return;
  if (items.length === 0) {
    list.innerHTML = '';
    if (empty) empty.hidden = false;
    return;
  }

  if (empty) empty.hidden = true;

  list.innerHTML = items.map(item => {
    const time = new Date(item.createdAt).toLocaleString('ko-KR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    return `
      <div class="history-item">
        <span class="history-item-type ${item.type}">${item.type === 'lost' ? '분실 신고' : '습득물 등록'}</span>
        <span class="history-item-desc" title="${item.description.replace(/"/g, '&quot;')}">${item.description}</span>
        <span class="history-item-time">${time}</span>
        <button class="history-item-delete" title="삭제" data-id="${item.id}">🗑</button>
      </div>
    `;
  }).join('');

  // 삭제 버튼 이벤트 부착
  list.querySelectorAll('.history-item-delete').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      state.history = state.history.filter(i => i.id !== id);
      try {
        localStorage.setItem('DASI_history', JSON.stringify(state.history));
      } catch (e) {}
      renderHistory(document.querySelector('.filter-btn.active')?.dataset.filter || 'all');
    });
  });
}

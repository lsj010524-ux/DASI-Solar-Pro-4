/* ===== 다시찾음 (DASI) — 매칭 엔진 ===== */
/* === 특징 추출 === */
// 자연어 설명에서 주요 특징을 추출

function extractFeaturesFromText(text) {
  const features = {
    color: null,
    category: null,
    placeKeywords: [],
    timeReference: null,
    itemKeywords: []
  };

  if (!text || text.trim() === '') return features;

  const lower = text.toLowerCase();

  // 색상 추출
  const colorMap = {
    '흰색': '흰색',
    '하얀': '흰색',
    '블랙': '검은색',
    '검정': '검은색',
    '까만': '검은색',
    '아이보리': '아이보리색/베이지',
    '베이지': '아이보리색/베이지',
    '회색': '회색',
    '그레이': '회색',
    '은색': '은색/메탈',
    '실버': '은색/메탈',
    '네이비': '남색',
    '남색': '남색',
    '빨강': '빨간색',
    '레드': '빨간색',
    '노랑': '노란색',
    '옐로': '노란색',
    '초록': '초록색',
    '그린': '초록색',
    '핑크': '분홍색',
    '분홍': '분홍색'
  };

  for (const [keyword, color] of Object.entries(colorMap)) {
    if (lower.includes(keyword)) {
      features.color = color;
      break;
    }
  }

  // 물건 종류 추출
  const categoryMap = {
    '에어팟': '이어폰/헤드폰',
    '이어폰': '이어폰/헤드폰',
    '무선 이어폰': '이어폰/헤드폰',
    '헤드폰': '이어폰/헤드폰',
    '헤드셋': '이어폰/헤드폰',
    '갤럭시 버즈': '이어폰/헤드폰',
    '지갑': '지갑/카드지갑',
    '카드지갑': '지갑/카드지갑',
    '가방': '가방/ backpack',
    '백팩': '가방/ backpack',
    '배낭': '가방/ backpack',
    '토트백': '가방/ backpack',
    '우산': '우산',
    '노트북': '노트북/태블릿',
    '맥북': '노트북/태블릿',
    '태블릿': '노트북/태블릿',
    '아이패드': '노트북/태블릿',
    '휴대폰': '휴대폰',
    '핸드폰': '휴대폰',
    '스마트폰': '휴대폰',
    '책': '책/노트',
    '노트': '책/노트',
    '화장품': '화장품/파우치',
    '파우치': '화장품/파우치',
    '열쇠': '열쇠',
    '시계': '시계',
    '옷': '옷/의류',
    '점퍼': '옷/의류',
    '자켓': '옷/의류',
    '티셔츠': '옷/의류'
  };

  for (const [keyword, category] of Object.entries(categoryMap)) {
    if (lower.includes(keyword)) {
      features.category = category;
      break;
    }
  }

  // 장소 키워드 추출
  const placeKeywords = [];
  const placeTerms = [
    '아산도서관', '학생회관', '중앙식당', '공과대학', '기숙사',
    '운동장', '편의점', '도서관', '로비', '앞', '광장', '식당'
  ];

  for (const term of placeTerms) {
    if (lower.includes(term)) {
      placeKeywords.push(term);
    }
  }

  features.placeKeywords = placeKeywords;

  // 시간 참조 추출 ("어제", "오늘", "방금" 등)
  if (lower.includes('어제')) {
    features.timeReference = '어제';
  } else if (lower.includes('오늘')) {
    features.timeReference = '오늘';
  } else if (lower.includes('방금') || lower.includes('아까')) {
    features.timeReference = '최근';
  } else if (lower.includes('지난주') || lower.includes('저번 주')) {
    features.timeReference = '지난주';
  }

  // 아이템 키워드
  const itemTerms = ['에어팟', '케이스', '충전', '무선', '이어폰', '커널형', '정품', '애플', '갤럭시'];
  for (const term of itemTerms) {
    if (lower.includes(term)) {
      features.itemKeywords.push(term);
    }
  }

  return features;
}

/* === 유사도 점수 계산 === */
// 두 물건 설명 간의 매칭 점수를 계산

function calculateMatchScore(lostItem, foundItem) {
  let score = 0;
  const maxScore = 100;
  const breakdown = {
    category: 0,
    color: 0,
    place: 0,
    time: 0,
    description: 0,
    features: 0
  };

  // 1. 카테고리 일치 (30점 만점)
  if (lostItem.category && foundItem.category) {
    if (lostItem.category === foundItem.category) {
      score += 30;
      breakdown.category = 30;
    } else if (areCategoriesRelated(lostItem.category, foundItem.category)) {
      score += 15;
      breakdown.category = 15;
    }
  }

  // 2. 색상 일치 (20점 만점)
  if (lostItem.color && foundItem.color) {
    if (lostItem.color === foundItem.color) {
      score += 20;
      breakdown.color = 20;
    } else if (areColorsSimilar(lostItem.color, foundItem.color)) {
      score += 12;
      breakdown.color = 12;
    }
  }

  // 3. 장소 근접성 (20점 만점)
  if (lostItem.place && foundItem.place) {
    if (lostItem.place === foundItem.place) {
      score += 20;
      breakdown.place = 20;
    } else if (arePlacesRelated(lostItem.place, foundItem.place)) {
      score += 12;
      breakdown.place = 12;
    }
  }

  // 4. 시간 근접성 (15점 만점)
  if (lostItem.time && foundItem.time) {
    const lostDate = new Date(lostItem.time);
    const foundDate = new Date(foundItem.time);
    const diffHours = Math.abs((foundDate - lostDate) / (1000 * 60 * 60));

    if (diffHours <= 1) {
      score += 15;
      breakdown.time = 15;
    } else if (diffHours <= 6) {
      score += 12;
      breakdown.time = 12;
    } else if (diffHours <= 24) {
      score += 8;
      breakdown.time = 8;
    } else if (diffHours <= 72) {
      score += 4;
      breakdown.time = 4;
    }
  }

  // 5. 설명 유사도 (10점 만점) - 키워드 기반
  const lostWords = extractKeywords(lostItem.description);
  const foundWords = extractKeywords(foundItem.description);
  const commonWords = lostWords.filter(w => foundWords.includes(w));
  const descScore = Math.min(10, commonWords.length * 3);
  score += descScore;
  breakdown.description = descScore;

  // 6. 특징 일치 (5점 만점)
  if (lostItem.features && foundItem.features) {
    const lostFeat = extractKeywords(lostItem.features);
    const foundFeat = extractKeywords(foundItem.features);
    const commonFeat = lostFeat.filter(f => foundFeat.includes(f));
    if (commonFeat.length > 0) {
      score += Math.min(5, commonFeat.length * 2);
      breakdown.features = Math.min(5, commonFeat.length * 2);
    }
  }

  // 점수 상한
  score = Math.min(score, maxScore);

  return {
    score,
    breakdown,
    commonKeywords: commonWords,
    detail: generateMatchDetail(lostItem, foundItem, breakdown)
  };
}

/* === 보조 함수 === */

function areCategoriesRelated(cat1, cat2) {
  // 관련 카테고리 쌍
  const related = [
    ['이어폰/헤드폰', '이어폰/헤드폰'],
    ['지갑/카드지갑', '지갑/카드지갑'],
    ['가방/ backpack', '가방/ backpack'],
    ['노트북/태블릿', '휴대폰'],
    ['휴대폰', '노트북/태블릿']
  ];

  // 같은 카테고리나 관련 카테고리 쌍에 속하면 true
  for (const [a, b] of related) {
    if ((cat1 === a && cat2 === b) || (cat1 === b && cat2 === a)) {
      return true;
    }
  }
  return false;
}

function areColorsSimilar(color1, color2) {
  // 같은 색이거나 유사 색상 맵에 속하면 true
  if (color1 === color2) return true;

  const simMap = {
    '흰색': ['아이보리색/베이지', '은색/메탈'],
    '아이보리색/베이지': ['흰색', '은색/메탈', '회색'],
    '검은색': ['회색'],
    '회색': ['검은색', '은색/메탈'],
    '은색/메탈': ['회색', '흰색']
  };

  if (simMap[color1] && simMap[color1].includes(color2)) return true;
  if (simMap[color2] && simMap[color2].includes(color1)) return true;

  return false;
}

function arePlacesRelated(place1, place2) {
  // 같은 그룹 내 장소거나 한 장소가 다른 장소를 포함하면 true
  if (place1 === place2) return true;

  // 장소 그룹 확인
  for (const [groupName, places] of Object.entries(PLACE_GROUPS)) {
    if (places.includes(place1) && places.includes(place2)) {
      return true;
    }
  }

  // 키워드 포함 관계
  const p1kw = extractKeywords(place1);
  const p2kw = extractKeywords(place2);
  for (const kw of p1kw) {
    if (p2kw.includes(kw) && kw.length > 1) return true;
  }
  for (const kw of p2kw) {
    if (p1kw.includes(kw) && kw.length > 1) return true;
  }

  return false;
}

function extractKeywords(text) {
  if (!text) return [];
  // 한글/영문 단어 추출 (2글자 이상)
  const words = text.match(/[가-힣a-zA-Z]{2,}/g);
  if (!words) return [];
  // 흔한 조사/접속사/불용어 제거
  const stopwords = ['어요', '했어요', '입니다', '에요', '예요', '이에요', '입니다', '에서', '으로', '에', '는', '가', '을', '를', '의', '가', '과', '와', '하고', '다', '어요', '했어요'];
  return words.filter(w => !stopwords.includes(w) && w.length >= 2);
}

function generateMatchDetail(lostItem, foundItem, breakdown) {
  const details = [];

  // 카테고리
  if (lostItem.category && foundItem.category) {
    if (lostItem.category === foundItem.category) {
      details.push({ type: 'same', text: `둘 다 "${lostItem.category}" 종류예요.` });
    } else {
      details.push({ type: 'diff', text: `분실물은 "${lostItem.category}", 습득물은 "${foundItem.category}"이에요. 관련이 있을 수도 있어요.` });
    }
  }

  // 색상
  if (lostItem.color && foundItem.color) {
    if (lostItem.color === foundItem.color) {
      details.push({ type: 'same', text: `둘 다 "${lostItem.color}" 색상이에요.` });
    } else if (areColorsSimilar(lostItem.color, foundItem.color)) {
      details.push({ type: 'note', text: `분실물은 "${lostItem.color}", 습득물은 "${foundItem.color}"이에요. 비슷한 색상 계열이에요.` });
    } else {
      details.push({ type: 'diff', text: `색상이 달라요: 분실물은 "${lostItem.color}", 습득물은 "${foundItem.color}"이에요.` });
    }
  }

  // 장소
  if (lostItem.place && foundItem.place) {
    if (lostItem.place === foundItem.place) {
      details.push({ type: 'same', text: `둘 다 "${lostItem.place}"에서 발견/잃어버렸어요.` });
    } else if (arePlacesRelated(lostItem.place, foundItem.place)) {
      details.push({ type: 'note', text: `분실물은 "${lostItem.place}", 습득물은 "${foundItem.place}"이에요. 가까운 장소예요.` });
    } else {
      details.push({ type: 'diff', text: `장소가 달라요: 분실물은 "${lostItem.place}", 습득물은 "${foundItem.place}"이에요.` });
    }
  }

  // 시간
  if (lostItem.time && foundItem.time) {
    const lostDate = new Date(lostItem.time);
    const foundDate = new Date(foundItem.time);
    const diffDays = Math.floor(Math.abs((foundDate - lostDate) / (1000 * 60 * 60 * 24)));

    if (diffDays === 0) {
      details.push({ type: 'same', text: '둘 다 같은 날이에요.' });
    } else if (diffDays === 1) {
      details.push({ type: 'note', text: '하루 차이로, 시간대가 비슷해요.' });
    } else {
      details.push({ type: 'diff', text: `${diffDays}일 차이가 나요.` });
    }
  }

  // 특징
  if (lostItem.features && foundItem.features) {
    const lostFeat = extractKeywords(lostItem.features);
    const foundFeat = extractKeywords(foundItem.features);
    const commonFeat = lostFeat.filter(f => foundFeat.includes(f));

    if (commonFeat.length > 0) {
      details.push({ type: 'same', text: `공통 특징: "${commonFeat.join('", "')}" 항목이 일치해요.` });
    }
  }

  return details;
}

/* === 후보 목록 생성 === */
// 분실 신고에 대해 가장 유사한 습득물 후보를 찾아 반환

function findCandidates(lostItem, pool, maxCandidates = 3) {
  const scored = pool
    .filter(item => item.type === 'found')  // 습득물만 후보
    .map(item => {
      const result = calculateMatchScore(lostItem, item);
      return {
        ...item,
        matchScore: result.score,
        breakdown: result.breakdown,
        detail: result.detail,
        commonKeywords: result.commonKeywords
      };
    })
    .filter(item => item.matchScore > 5)  // 최소 기준 이상만
    .sort((a, b) => b.matchScore - a.matchScore);

  return scored.slice(0, maxCandidates);
}

/* === 추가 확인 질문 생성 === */
// 매칭이 애매할 때 사용자에게 추가 정보를 묻는 질문 생성

function generateFollowUpQuestions(lostItem, candidates) {
  const questions = [];

  // 최고 점수 후보가 애매한 경우 (60점 미만)
  if (candidates.length > 0 && candidates[0].matchScore < 60) {
    const top = candidates[0];

    // 색상 차이 질문
    if (lostItem.color && top.color && lostItem.color !== top.color) {
      questions.push({
        id: 'q-color',
        question: `"${lostItem.description}"의 색상이 "${lostItem.color}"인가요, 아니면 다른 색상일 수도 있나요?`,
        options: ['맞아요, 설명대로예요', '더 밝은/어두운 계열일 수 있어요', '정확히 기억나지 않아요'],
        context: `습득물 후보 중 "${top.description}"이(가) "${top.color}" 색상이에요.`
      });
    }

    // 장소 차이 질문
    if (lostItem.place && top.place && lostItem.place !== top.place) {
      questions.push({
        id: 'q-place',
        question: `잃어버린 장소가 "${lostItem.place}"이 맞나요? 혹시 근처의 다른 장소일 수도 있나요?`,
        options: ['맞아요, 정확히 그 장소예요', '근처 다른 곳일 수도 있어요', '기억이 정확하지 않아요'],
        context: `습득물 후보 "${top.description}"이(가) "${top.place}"에서 발견됐어요.`
      });
    }

    // 물건 종류 질문
    if (lostItem.category && top.category && lostItem.category !== top.category) {
      questions.push({
        id: 'q-category',
        question: `잃어버린 물건이 "${lostItem.category}" 종류가 맞나요?`,
        options: ['맞아요', '아니요, 다른 종류예요', '비슷한데 정확히는 모르겠어요'],
        context: `습득물 후보 "${top.description}"은(는) "${top.category}"으로 등록돼 있어요.`
      });
    }
  }

  // 후보가 여러 개이고 구분이 필요한 경우
  if (candidates.length >= 2) {
    const first = candidates[0];
    const second = candidates[1];

    // 어떤 후보가 더 가까운지 구별 질문
    if (first.matchScore - second.matchScore < 15) {
      questions.push({
        id: 'q-distinguish',
        question: `두 후보 중 어떤 게 더 비슷해 보이나요?`,
        options: [
          `"${first.description}"이 더 비슷해요`,
          `"${second.description}"이 더 비슷해요`,
          '둘 다 비슷해 보여요'
        ],
        context: `첫 번째 후보: ${first.description} (${first.matchScore}점)\n두 번째 후보: ${second.description} (${second.matchScore}점)`
      });
    }
  }

  return questions;
}

/* === 매칭 결과 포맷팅 === */
// 사용자에게 보여줄 결과 형태로 변환

function formatMatchResult(lostItem, candidates, followUpQuestions = []) {
  if (!candidates || candidates.length === 0) {
    return {
      hasCandidates: false,
      message: '등록된 습득물 중 비슷한 물건이 없어요. 더 넓은 범위에서 다시 찾아볼게요.',
      suggestion: '물건을 잃어버린 시간대나 장소 범위를 넓혀서 다시 검색해 보세요.',
      lostItem
    };
  }

  const topCandidate = candidates[0];
  const isHighMatch = topCandidate.matchScore >= 70;

  return {
    hasCandidates: true,
    isHighMatch,
    topScore: topCandidate.matchScore,
    candidates: candidates.map((c, i) => ({
      rank: i + 1,
      score: c.matchScore,
      scoreLevel: c.matchScore >= 70 ? '높음' : c.matchScore >= 45 ? '중간' : '낮음',
      item: c,
      highlights: c.detail.filter(d => d.type === 'same'),
      cautions: c.detail.filter(d => d.type === 'diff'),
      notes: c.detail.filter(d => d.type === 'note')
    })),
    followUpQuestions,
    message: isHighMatch
      ? '찾으신 물건과 꽤 비슷한 습득물이 있어요. 아래 후보를 확인해 보세요.'
      : '비슷한 물건이 몇 개 있어요. 조금 더 확인이 필요할 수 있어요.'
  };
}

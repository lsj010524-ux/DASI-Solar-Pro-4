/* ===== 다시찾음 (DASI) — 가상 시연 데이터 ===== */
/* 실제 등록되거나 검증된 자료가 아닌, 시연용으로 만든 예시 데이터입니다. */

const DASI_DEMO_DATA = {
  // === 분실 신고 예시 (잃어버린 물건) ===
  lostExamples: [
    {
      id: "demo-lost-1",
      description: "어제 아산도서관에서 아이보리색 에어팟을 잃어버렸어요.",
      color: "아이보리색/베이지",
      category: "이어폰/헤드폰",
      place: "아산도서관 2층",
      time: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 16), // 어제
      features: "애플 정품, 커널형, 케이스에 넣어 다님, 작은 크기",
      type: "lost",
      createdAt: new Date().toISOString()
    },
    {
      id: "demo-lost-2",
      description: "흰색 무선이어폰 충전 케이스를 분실했어요. 학생회관 앞 벤치에서 마지막으로 봤어요.",
      color: "흰색",
      category: "이어폰/헤드폰",
      place: "학생회관 앞",
      time: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 16), // 3시간 전
      features: "애플 에어팟 2세대 케이스, 무선 이어폰은 없음, 뚜껑이 약간 유실됨",
      type: "lost",
      createdAt: new Date().toISOString()
    },
    {
      id: "demo-lost-3",
      description: " 공과대학 로비에서 검은색 노트북 가방을 잃어버렸어요. 안에 노트북은 없고 책만 있어요.",
      color: "검은색",
      category: "가방/ backpack",
      place: "공과대학 로비",
      time: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString().slice(0, 16),
      features: "Canvas 사, 검정색 토트백 스타일, 지퍼 있음",
      type: "lost",
      createdAt: new Date().toISOString()
    }
  ],

  // === 습득물 등록 예시 (주운 물건) ===
  foundExamples: [
    {
      id: "demo-found-1",
      description: "아산도서관 2층 열람실에서 아이보리색 에어팟을 주웠어요. 케이스에 들어있었어요.",
      color: "아이보리색/베이지",
      category: "이어폰/헤드폰",
      place: "아산도서관 2층",
      time: new Date().toISOString().slice(0, 16),
      features: "애플 정품 에어팟, 커널형, 충전 케이스 포함, 상태 양호",
      type: "found",
      createdAt: new Date().toISOString()
    },
    {
      id: "demo-found-2",
      description: "학생회관 앞에서 흰색 무선이어폰 충전 케이스를 주웠어요. 옆에 흰색 이어폰 한 쪽도 있었어요.",
      color: "흰색",
      category: "이어폰/헤드폰",
      place: "학생회관 앞",
      time: new Date().toISOString().slice(0, 16),
      features: "흰색 에어팟 케이스, 이어폰 1개 포함, 애플 제품",
      type: "found",
      createdAt: new Date().toISOString()
    },
    {
      id: "demo-found-3",
      description: "중앙식당 앞에서 검은색 우산을 주웠어요. 자동 우산이고 손잡이에 이름이 적혀있어요.",
      color: "검은색",
      category: "우산",
      place: "중앙식당 앞",
      time: new Date().toISOString().slice(0, 16),
      features: "자동 우산, 검정색, 손잡이 부분에 이름 펜으로 적혀있음",
      type: "found",
      createdAt: new Date().toISOString()
    }
  ],

  // === 추가 가상 데이터 (매칭 테스트용) ===
  // 분실/습득 매칭을 풍부하게 보여주기 위한 더미 데이터
  matchPool: [
    // 분실 신고된 물건들 (사용자 신고 데이터)
    {
      id: "match-lost-1",
      type: "lost",
      description: "어제 아산도서관에서 아이보리색 에어팟을 잃어버렸어요.",
      color: "아이보리색/베이지",
      category: "이어폰/헤드폰",
      place: "아산도서관 2층",
      time: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
      features: "애플 정품, 커널형, 케이스에 넣어 다님",
      status: "신고됨",
      createdAt: new Date().toISOString()
    },
    // 습득된 물건들 (주인을 기다리는 물건)
    {
      id: "match-found-1",
      type: "found",
      description: "아산도서관 2층 열람실에서 아이보리색 에어팟을 주웠어요. 케이스에 들어있었어요.",
      color: "아이보리색/베이지",
      category: "이어폰/헤드폰",
      place: "아산도서관 2층",
      time: new Date().toISOString().slice(0, 16),
      features: "애플 정품 에어팟, 커널형, 충전 케이스 포함",
      status: "습득됨",
      createdAt: new Date().toISOString()
    },
    {
      id: "match-found-2",
      type: "found",
      description: "학생회관 앞에서 흰색 무선이어폰 충전 케이스를 주웠어요.",
      color: "흰색",
      category: "이어폰/헤드폰",
      place: "학생회관 앞",
      time: new Date().toISOString().slice(0, 16),
      features: "흰색 에어팟 케이스, 애플 제품, 이어폰은 없음",
      status: "습득됨",
      createdAt: new Date().toISOString()
    },
    {
      id: "match-found-3",
      type: "found",
      description: "도서관 로비에서 베이지색 무선 이어폰을 주웠어요.",
      color: "아이보리색/베이지",
      category: "이어폰/헤드폰",
      place: "아산도서관 1층",
      time: new Date().toISOString().slice(0, 16),
      features: "무선 이어폰, 베이지색, 케이스 없음",
      status: "습득됨",
      createdAt: new Date().toISOString()
    },
    {
      id: "match-found-4",
      type: "found",
      description: "공과대학 로비에서 검은색 노트북 가방을 주웠어요.",
      color: "검은색",
      category: "가방/ backpack",
      place: "공과대학 로비",
      time: new Date().toISOString().slice(0, 16),
      features: "Canvas 사 토트백, 지퍼 있음, 노트북 수납 가능",
      status: "습득됨",
      createdAt: new Date().toISOString()
    },
    {
      id: "match-found-5",
      type: "found",
      description: "기숙사 로비에서 검은색 우산을 주웠어요.",
      color: "검은색",
      category: "우산",
      place: "기숙사 로비",
      time: new Date().toISOString().slice(0, 16),
      features: "수동 우산, 검은색, 손잡이 파손 약간",
      status: "습득됨",
      createdAt: new Date().toISOString()
    }
  ]
};

/* ===== 색상 유사도 매핑 ===== */
// 실제 색상 이름 간의 유사도를 고려한 매핑
const COLOR_SIMILARITY = {
  "흰색": ["흰색", "아이보리색/베이지", "은색/메탈"],
  "아이보리색/베이지": ["아이보리색/베이지", "흰색", "은색/메탈", "회색"],
  "검은색": ["검은색", "회색"],
  "회색": ["회색", "검은색", "은색/메탈"],
  "은색/메탈": ["은색/메탈", "회색", "흰색"],
  "남색": ["남색"],
  "빨간색": ["빨간색"],
  "노란색": ["노란색"],
  "초록색": ["초록색"],
  "분홍색": ["분홍색"]
};

/* ===== 장소 그룹핑 (근접 장소) ===== */
// 실제 공간적 근접성을 고려한 그룹
const PLACE_GROUPS = {
  "아산도서관": ["아산도서관 1층", "아산도서관 2층", "아산도서관 열람실", "도서관 앞 광장"],
  "학생회관": ["학생회관", "학생회관 앞", "중앙식당", "중앙식당 앞"],
  "공과대학": ["공과대학 로비", "공과대학"],
  "기숙사": ["기숙사", "기숙사 로비"],
  "운동장": ["운동장"],
  "편의점": ["편의점"]
};

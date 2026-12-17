/* ============================================================
 * 다시찾음 (DASI) — Solar Pro 4 호출 모듈 (서버 전용)
 * ============================================================
 * 이 모듈은 server.js 에서 require() 로 사용합니다.
 * 클라이언트에는 절대 로드되지 않으며, API 키도 포함되지 않습니다.
 *
 * 보안 원칙
 * - API 키는 서버 환경변수(SOLAR_API_KEY)에서만 읽습니다.
 *   클라이언트 코드·저장소·로그·응답·localStorage에 키가 노출되지 않습니다.
 * - 개인정보(이름, 연락처, 사진 등)는 서버에서 정제 후 Solar 호출 시 전송하지 않습니다.
 *   (server.js sanitizeForSolar 참조)
 * - 다른 모델·임베딩·보조 에이전트·타 LLM으로의 자동 전환은 사용하지 않습니다.
 *   Solar Pro 4만 사용합니다.
 *
 * 호출 미검증 안내
 * - 이 코드는 제공 시점 기준으로 실제 Solar Pro 4 호출을 통한 응답 검증이
 *   완료되지 않았습니다. API 키와 엔드포인트가 올바르게 설정되면 동작할 것으로
 *   예상되나, 사용 전 실제 호출 테스트가 필요합니다.
 * ============================================================ */

const SOLAR_BASE_URL = process.env.SOLAR_BASE_URL || 'https://api.upstage.ai/v1';
const SOLAR_MODEL = 'solar-pro-4';  // Solar Pro 4 단일 고정 (환경변수 재정의 제거)
const CALL_TIMEOUT_MS = Number(process.env.CALL_TIMEOUT_MS || 30000);

/**
 * Solar Pro 4 채팅 Completion 호출
 * @param {Array} msgs - 메시지 배열 ({role, content})
 * @param {Object} options - temperature, maxTokens 등
 * @returns {Promise<{demo:boolean, result:object}>}
 *           demo: true 이면 실제 호출이 수행되지 않음 (키 미설정 등)
 */
async function callSolarPro4(msgs, options = {}) {
  const { temperature = 0.7, maxTokens = 1024 } = options;
  const apiKey = process.env.SOLAR_API_KEY || '';

  if (!apiKey) {
    return { demo: true, reason: '환경변수 SOLAR_API_KEY가 설정되지 않아 실제 호출을 수행하지 않았습니다.' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CALL_TIMEOUT_MS);

  try {
    const response = await fetch(`${SOLAR_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // 키는 Authorization 헤더로만 전달. URL·쿼리·로깅·응답에 포함 금지.
        'Authorization': `Bearer ${apiKey}`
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
      const bodyText = await response.text().catch(() => '');
      // 응답 본문은 개인정보·키 포함 가능 → 상세 로깅 금지, 요약만 남김
      const summary = bodyText.slice(0, 200).replace(/[\\"]/g, '');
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
    if (err.name === 'AbortError' || err.name === 'TimeoutError') {
      throw new Error('Solar 호출 타임아웃');
    }
    throw err;
  }
}

/**
 * 서버 측 개인정보 필터링 (예시)
 * 실제 서비스에서는 사진·개인정보 처리 방침을 별도로 수립하세요.
 */
function sanitizeForSolar(payload) {
  const { photos, ...rest } = payload;
  let description = rest.description || '';
  let features = rest.features || '';

  // 간단한 마스킹 예시 (실제 서비스용 정규식은 별도 수립 필요)
  const phoneRe = /\b\d{2,3}-\d{3,4}-\d{4}\b/g;
  description = description.replace(phoneRe, '[연락처 제거]');
  features = features.replace(phoneRe, '[연락처 제거]');

  return { ...rest, description, features, photos: undefined };
}

/**
 * Solar 호출용 메시지 구성
 */
function buildSolarMessages(lostItem, candidates) {
  // candidates 구조: 서버 응답 기준 { id, description, color, place, ... } (item 중첩 없음)
  // 클라이언트 데모 formatMatchResult가 만든 { item: c, ... } 구조와 호환되게 처리
  const candidateDesc = candidates.map(c => {
    const desc = (c.item && typeof c.item.description === 'string') ? c.item.description
                 : (typeof c.description === 'string') ? c.description : '';
    const color = (c.item && typeof c.item.color === 'string') ? c.item.color
                  : (typeof c.color === 'string') ? c.color : '';
    const place = (c.item && typeof c.item.place === 'string') ? c.item.place
                  : (typeof c.place === 'string') ? c.place : '';
    const features = (c.item && typeof c.item.features === 'string') ? c.item.features
                    : (typeof c.features === 'string') ? c.features : '';
    const time = (c.item && c.item.time) ? c.item.time : c.time;
    return `- [${c.score}점] ${desc}
  색상: ${color || '미지정'}, 종류: ${c.category || '미지정'}
  장소: ${place || '미지정'}, 시기: ${time ? new Date(time).toLocaleString('ko-KR') : '미지정'}
  특징: ${features || '없음'}`;
  }).join('\n');

  return [
    {
      role: 'system',
      content: `당신은 울산대학교 분실물 매칭 보조 AI "다시찾음(DASI)"이에요.
사용자가 잃어버린 물건 설명과 등록된 습득물 정보를 보고,
가장 비슷한 후보를 찾아주고 왜 비슷한지/어디가 다른지 친절하게 설명해줘요.
최대 3개까지만 추천하고, 각 후보마다 일치점과 차이점을 구체적으로 알려주세요.
추가로 확인해보면 좋을 질문을 1~2개 제안해줘요.
형식은 아래 JSON으로 응답해주세요 (다른 말 없이 JSON만):
{
  "candidates": [
    {
      "id": "후보ID",
      "score": 85,
      "reason": "비슷한 이유 (한두 문장)",
      "same": ["일치하는 점 1", "일치하는 점 2"],
      "different": ["다른 점 1"],
      "note": "추가로 알아두면 좋을 점 (선택)",
      "suggestedQuestion": "추가로 물어볼 질문 (선택)"
    }
  ],
  "noMatch": false,
  "followUp": ["추가 확인 질문 1", "추가 확인 질문 2"]
}`
    },
    {
      role: 'user',
      content: `【분실 신고 내용】
설명: ${lostItem.description}
색상: ${lostItem.color || '미지정'}
종류: ${lostItem.category || '미지정'}
잃은 장소: ${lostItem.place || '미지정'}
잃은 시기: ${lostItem.time ? new Date(lostItem.time).toLocaleString('ko-KR') : '미지정'}
특징: ${lostItem.features || '없음'}

【등록된 습득물 후보 (상위 ${candidates.length}개)】
${candidateDesc}

위 내용을 바탕으로 가장 비슷한 습득물 후보를 최대 3개까지 골라 이유와 일치·차이점을 설명해줘.
실제로 주인을 찾을 때 도움이 될 추가 질문도 1~2개 제안해줘.`
    }
  ];
}

module.exports = { callSolarPro4, sanitizeForSolar, buildSolarMessages, SOLAR_BASE_URL, SOLAR_MODEL };

// 회수콕 MCP 서버 (비 마이 에이전트 공모전용, 2026-12-05 새로 만듦)
//
// 하는 일: 식품안전나라에 공개된 회수·판매중지 목록에서 바코드·제품 이름으로 맞는 제품을 찾아 준다.
// 개인정보 보호: 사용자의 질문(검색어)은 이 서버 안에서만 쓰고, 밖으로 보내거나 저장하지 않는다.
//   - 회수 목록은 시작할 때 함께 들어 있는 파일(data/recalls.json)을 읽는다.
//   - 새 회수 정보를 반영하려고 몇 시간마다 공개 목록 파일을 "받아 오기"만 한다(검색어를 보내지 않음).
// 외부 라이브러리 없이 Node.js 기본 기능만 쓴다.
//
// 연결 방식: MCP Streamable HTTP (POST /mcp, JSON-RPC 2.0, 상태 저장 없음)

import http from "node:http";
import { readFileSync } from "node:fs";

const PORT = Number(process.env.PORT || 3000);
// 회수 목록 공개 파일(기존 회수조회 웹앱이 매일 새벽 식품안전나라에서 모아 두는 파일). 0이면 새로 받지 않음.
const DATA_URL = process.env.DATA_URL ?? "https://gungeumhaju-recall.pages.dev/data/recalls.json";
const REFRESH_HOURS = Number(process.env.REFRESH_HOURS || 6);
const SOURCE = "https://www.foodsafetykorea.go.kr/portal/fooddanger/suspension.do?menu_no=2713&menu_grp=MENU_NEW02";
const MAX_ITEMS = 10;
const SERVER_INFO = { name: "hoesukok-mcp", version: "1.1.0" };
const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];

// ---------- 회수 목록 ----------
let data = JSON.parse(readFileSync(new URL("./data/recalls.json", import.meta.url), "utf8"));
console.log(`[회수콕] 함께 들어 있는 목록 ${data.count}건 (갱신 ${data.updated})`);

async function refresh() {
  if (!DATA_URL || DATA_URL === "0") return;
  try {
    const res = await fetch(DATA_URL, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const d = await res.json();
    if (Array.isArray(d.recalls) && d.recalls.length) {
      data = d;
      console.log(`[회수콕] 공개 목록 새로 받음 ${d.count}건 (갱신 ${d.updated})`);
    }
  } catch (e) {
    console.log("[회수콕] 공개 목록 새로 받기 실패, 가지고 있는 목록 계속 사용:", String(e.message || e));
  }
}
refresh();
setInterval(refresh, REFRESH_HOURS * 3600 * 1000).unref();

// ---------- 쉬운 설명 (근거: 식약처 「위해식품등 회수지침」, 형 검토 2026-12-05) ----------
const GRADE_TEXT = {
  "1등급": "먹으면 건강에 매우 큰 피해를 줄 수 있어요. 바로 먹지 말고, 팔지도 쓰지도 마세요.",
  "2등급": "건강에 피해를 줄 수 있어요. 먹지 말고 반품하세요.",
  "3등급": "건강 피해는 비교적 적지만 기준을 어겼어요. 먹지 말고 반품하세요.",
};
// 위에서부터 먼저 맞는 것 하나만 쓴다(순서 중요: 쇳가루 → 금속성, 장출혈성 → 대장균)
const REASON_TEXT = [
  [["실데나필", "타다라필", "발기부전", "피록시캄", "의약품 성분"], "식품에 들어가면 안 되는 의약품 성분이 나왔어요. 먹으면 부작용이 생길 수 있어요."],
  [["장출혈성", "리스테리아", "보툴리눔", "크로노박터"], "적은 양으로도 심한 식중독을 일으킬 수 있는 균이 나왔어요."],
  [["살모넬라", "황색포도상구균", "장염비브리오", "세레우스", "퍼프린젠스", "비브리오"], "식중독을 일으킬 수 있는 균이 기준보다 많이 나왔어요."],
  [["대장균"], "만들거나 보관하는 과정의 위생 관리가 부족했다는 신호예요."],
  [["세균수", "세균발육"], "세균이 기준보다 많아요. 제조·보관 위생이 부족했다는 뜻이에요."],
  [["쇳가루"], "아주 작은 쇳가루가 기준보다 많이 들어갔어요."],
  [["금속성", "금속 이물"], "만드는 과정에서 쇳조각 같은 금속이 들어갔어요. 입안이나 소화기관을 다칠 수 있어요."],
  [["이물"], "먹으면 안 되는 물질이 들어갔어요."],
  [["잔류농약", "농약", "클로르피리포스", "카벤다짐"], "농산물에 농약이 허용량보다 많이 남아 있어요."],
  [["동물용의약품", "항생제"], "가축·양식 수산물에 쓴 약이 허용량보다 많이 남아 있어요."],
  [["중금속", "카드뮴", "수은", "비소", "납 기준", "(납)", "납("], "몸에 쌓이면 해로운 중금속이 기준보다 많아요."],
  [["벤조피렌"], "기름을 높은 온도로 볶거나 짤 때 생길 수 있는 발암물질이 기준보다 많아요."],
  [["아플라톡신", "제랄레논", "오크라톡신", "파튤린", "데옥시니발레놀", "푸모니신"], "곰팡이가 만드는 독소가 기준보다 많아요."],
  [["3-MCPD"], "간장·기름 등을 만들 때 생길 수 있는 해로운 물질이 기준보다 많아요."],
  [["메탄올"], "술 등에서 메탄올이 기준보다 많아요. 많이 마시면 해로워요."],
  [["알레르기"], "알레르기를 일으키는 원료가 들었는데 표시가 없어요. 해당 알레르기가 있는 분은 특히 위험해요."],
  [["소비기한 경과", "유통기한 경과"], "소비기한이 지난 제품이에요."],
  [["제조일자 미표시", "소비기한 미표시", "유통기한 미표시", "무표시", "유통기한 무표시"], "제조일이나 소비기한이 적혀 있지 않아 언제까지 먹어도 되는지 알 수 없어요."],
  [["사실과 다르게", "연장 표시", "이중표시"], "제조일이나 소비기한을 실제와 다르게 적었어요."],
  [["식품첨가물", "보존료", "첨가물", "스테비", "타르색소", "이산화황"], "쓸 수 없는 첨가물을 넣었거나, 넣어도 되는 양보다 많이 넣었어요."],
  [["허용되지 않는", "사용 불가", "사용불가", "사용할 수 없는", "사용할수 없는", "원료의 목록", "구비요건"], "식품에 쓰면 안 되는 원료나 부위를 썼어요."],
  [["총용출량", "프탈레이트", "DEHP", "DBP", "니켈", "형광증백제", "포름알데히드", "디에틸렌글리콜", "이소시아네이트"], "그릇·포장재 등에서 나오면 안 되는 해로운 물질이 기준보다 많이 나왔어요."],
  [["함량", "프로바이오틱스", "붕해"], "건강기능식품의 기능 성분이 표시보다 적거나, 몸에서 잘 녹지 않는 등 품질 기준에 맞지 않아요."],
  [["무신고", "무등록", "영업등록", "소분"], "영업 신고나 등록 없이 만들거나 나눠 판 제품이에요. 위생 관리를 확인할 수 없어요."],
  [["수입신고"], "수입할 때 식약처 검사를 받지 않고 들여와 판 제품이에요. 안전을 확인할 수 없어요."],
  [["대두", "우유", "땅콩", "달걀", "난류", "메밀", "고등어", "새우", "복숭아", "토마토", "호두", "잣", "닭고기", "쇠고기", "돼지고기", "조개"], "알레르기를 일으키는 원료와 관련된 표시 문제예요. 해당 알레르기가 있는 분은 특히 주의하세요."],
];
const reasonText = (why) => (why ? REASON_TEXT.find(([keys]) => keys.some((k) => why.includes(k)))?.[1] : undefined);

const norm = (s) => String(s || "").toLowerCase().replace(/[\s·.,()\[\]_\-]/g, "");
const STOP = ["회수", "회수됐어", "회수됐나요", "회수대상", "판매중지", "판매", "중지", "제품", "식품", "대상", "있어", "있나요", "알려줘", "찾아줘", "검색", "확인"];

function clean(r) {
  const v = (x) => (x && x !== "-" && !/^0+$/.test(x) ? x : undefined);
  return {
    제품명: r.name,
    회사: v(r.company),
    회수사유: v(r.reason),
    회수사유_쉬운설명: reasonText(r.reason),
    등급: v(r.grade) || "등급 표시 없음",
    등급_쉬운설명: GRADE_TEXT[r.grade] || "등급이 공개 정보에 적혀 있지 않아요. 원문을 확인해 주세요.",
    회수등록일: r.date,
    제조일: v(r.mfd),
    소비기한: v(r.expiry),
    포장단위: v(r.unit),
    바코드: r.barcodes && r.barcodes.length ? r.barcodes : undefined,
    식품유형: v(r.type),
    관할기관: v(r.agency),
    사진: r.photo && r.photo[0] ? "https://coop.foodsafetykorea.go.kr/adminfacillity/commonmngt/selectImageViewer.do?fSeq=" + r.photo[0] : undefined,
  };
}
const base = () => ({ 데이터갱신: data.updated, 전체건수: data.count, 출처: "식품의약품안전처 식품안전나라 회수·판매중지 정보", 원문: SOURCE });

function search(q) {
  q = String(q || "").trim().slice(0, 100);
  if (!q) return { ...base(), 안내: "찾을 바코드나 제품 이름을 알려 주세요." };
  const all = data.recalls;
  const digits = q.replace(/[^0-9]/g, "");
  const isBarcode = digits.length >= 8 && digits.length >= q.replace(/\s/g, "").length - 2;
  let hits, 방식;
  if (isBarcode) {
    방식 = "바코드";
    hits = all.filter((r) => (r.barcodes || []).some((b) => b === digits));
  } else {
    방식 = "이름·회사";
    let words = q.split(/\s+/).map((w) => w.replace(/[?!.,]/g, "")).filter((w) => w && !STOP.includes(w));
    words = words.map((w) => w.replace(/(이|가|은|는|을|를|도|의)$/, "")).filter((w) => w.length >= 1);
    if (!words.length) return { ...base(), 방식, 검색어: q, 결과수: 0, 결과: [], 안내: "찾을 제품 이름이나 회사 이름을 알려 주세요." };
    hits = all.filter((r) => {
      const hay = norm(r.name + " " + r.company + " " + r.type);
      return words.every((w) => hay.includes(norm(w)));
    });
  }
  hits.sort((a, b) => (a.date < b.date ? 1 : -1));
  const out = { ...base(), 방식, 검색어: q, 결과수: hits.length, 결과: hits.slice(0, MAX_ITEMS).map(clean) };
  if (hits.length > MAX_ITEMS) out.안내 = `결과가 ${hits.length}건이라 최근 ${MAX_ITEMS}건만 보여 줍니다. 더 자세한 이름으로 찾아 주세요.`;
  if (!hits.length)
    out.안내 = isBarcode
      ? "현재 회수·판매중지 목록에 이 바코드가 없습니다. 바코드가 없는 회수 제품도 있으니 제품 이름으로도 확인해 주세요."
      : "현재 회수·판매중지 목록에서 찾지 못했습니다. 다른 이름이나 회사 이름으로도 확인해 주세요.";
  return out;
}

function recent(days) {
  days = Math.min(7, Math.max(1, parseInt(days, 10) || 1));
  const dates = [...new Set(data.recalls.map((r) => r.date))].sort().reverse().slice(0, days);
  const hits = data.recalls.filter((r) => dates.includes(r.date));
  return { ...base(), 방식: "최근 등록", 등록일: dates, 결과수: hits.length, 결과: hits.slice(0, 30).map(clean) };
}

// 조건으로 목록 찾기: 등급·품목·회수 사유 낱말·기간(최근 며칠)
function listRecalls(a = {}) {
  const days = Math.min(3650, Math.max(1, parseInt(a.days, 10) || 365));
  const d = new Date(Date.now() + 9 * 3600 * 1000 - days * 86400 * 1000); // 한국 시간 기준
  const from = d.toISOString().slice(0, 10).replace(/-/g, ".");
  const grade = a.grade ? String(a.grade).replace(/\s/g, "") : "";
  const type = a.food_type ? String(a.food_type).trim() : "";
  const kw = a.reason_keyword ? String(a.reason_keyword).trim() : "";
  const hits = data.recalls
    .filter((r) => r.date >= from && (!grade || r.grade === grade) && (!type || (r.type || "").includes(type)) && (!kw || (r.reason || "").includes(kw)))
    .sort((x, y) => (x.date < y.date ? 1 : -1));
  const 등급별 = {}, 품목별 = {};
  hits.forEach((r) => { 등급별[r.grade || "등급 표시 없음"] = (등급별[r.grade || "등급 표시 없음"] || 0) + 1; 품목별[r.type || "품목 표시 없음"] = (품목별[r.type || "품목 표시 없음"] || 0) + 1; });
  const limit = Math.min(20, Math.max(1, parseInt(a.limit, 10) || 10));
  return { ...base(), 방식: "조건 목록", 조건: { 등급: grade || "전체", 품목: type || "전체", 회수사유_낱말: kw || "없음", 기간: from + " 이후 등록" },
    결과수: hits.length, 등급별, 품목별, 결과: hits.slice(0, limit).map(clean),
    안내: hits.length > limit ? `전체 ${hits.length}건 중 최근 ${limit}건만 보여 줍니다.` : undefined };
}

// ---------- MCP 도구 ----------
const TOOLS = [
  {
    name: "search_recall",
    description:
      "식품안전나라에 공개된 회수·판매중지 식품 목록에서 바코드(숫자 8~14자리) 또는 제품 이름·회사 이름으로 찾는다. " +
      "바코드는 정확히 같은 것만, 이름은 낱말이 모두 들어간 것을 최신 등록순 최대 10건 돌려준다. " +
      "결과에는 등급·회수 사유와 쉬운 설명, 제조일, 소비기한, 포장단위, 회수 등록일이 들어 있다.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "바코드 숫자 또는 제품 이름·회사 이름 (예: 8809802601802, 들기름, 성림방앗간 들기름)" } },
      required: ["query"],
    },
  },
  {
    name: "recent_recalls",
    description: "가장 최근 등록일부터 며칠 치(1~7, 기본 1)의 회수·판매중지 식품 목록을 돌려준다. '어제·최근 회수된 식품'을 물을 때 쓴다.",
    inputSchema: {
      type: "object",
      properties: { days: { type: "integer", minimum: 1, maximum: 7, description: "최근 등록일 며칠 치 (기본 1)" } },
    },
  },
  {
    name: "list_recalls",
    description:
      "조건으로 회수·판매중지 식품 목록과 건수를 찾는다. '1등급 회수 제품이 뭐야?', '건강기능식품 회수 몇 건이야?', '식중독균 때문에 회수된 제품', '올해 축산물 회수'처럼 " +
      "특정 제품이 아니라 등급·품목·회수 사유·기간으로 물을 때 쓴다. 결과에 전체 건수, 등급별·품목별 건수, 최신순 제품 목록(기본 10건)이 들어 있다.",
    inputSchema: {
      type: "object",
      properties: {
        grade: { type: "string", enum: ["1등급", "2등급", "3등급"], description: "회수 등급 (1등급이 가장 위험)" },
        food_type: { type: "string", description: "품목: 가공식품, 축산물, 수산물, 농산물, 건강기능식품, 주류, 기구용기포장, 즉석판매제조가공업 제조식품, 기타" },
        reason_keyword: { type: "string", description: "회수 사유에 들어간 낱말 (예: 살모넬라, 대장균, 이물, 금속, 벤조피렌, 알레르기, 농약, 보존료, 무신고)" },
        days: { type: "integer", minimum: 1, maximum: 3650, description: "최근 며칠 동안 등록된 것 (기본 365, 전체는 3650)" },
        limit: { type: "integer", minimum: 1, maximum: 20, description: "보여 줄 제품 수 (기본 10)" },
      },
    },
  },
];

function callTool(name, args = {}) {
  if (name === "list_recalls") return listRecalls(args);
  if (name === "search_recall") return search(args.query);
  if (name === "recent_recalls") return recent(args.days);
  return null;
}

// ---------- JSON-RPC 처리 ----------
const ok = (id, result) => ({ jsonrpc: "2.0", id, result });
const err = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

function handle(msg) {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return err(msg?.id, -32600, "Invalid Request");
  const isNote = msg.id === undefined || msg.id === null;
  const { id, method, params = {} } = msg;
  switch (method) {
    case "initialize": {
      const v = PROTOCOLS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOLS[0];
      return ok(id, {
        protocolVersion: v,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: "회수·판매중지 식품 확인 도구입니다. 바코드나 제품 이름은 search_recall, 최근 회수 소식은 recent_recalls, 등급·품목·사유·기간 조건 목록은 list_recalls를 쓰세요.",
      });
    }
    case "ping":
      return isNote ? null : ok(id, {});
    case "tools/list":
      return ok(id, { tools: TOOLS });
    case "tools/call": {
      const result = callTool(params.name, params.arguments || {});
      if (!result) return err(id, -32602, "알 수 없는 도구: " + params.name);
      return ok(id, { content: [{ type: "text", text: JSON.stringify(result) }], isError: false });
    }
    default:
      if (isNote) return null; // notifications/initialized 등은 답하지 않음
      return err(id, -32601, "Method not found: " + method);
  }
}

// ---------- HTTP ----------
function send(res, status, body, extra = {}) {
  const text = body === undefined ? "" : JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra });
  res.end(text);
}

const server = http.createServer((req, res) => {
  const path = (req.url || "/").split("?")[0];
  if (req.method === "GET" && (path === "/" || path === "/health" || path === "/healthz")) {
    return send(res, 200, { ok: true, 서버: SERVER_INFO.name, 목록건수: data.count, 데이터갱신: data.updated });
  }
  if (path !== "/mcp" && path !== "/mcp/") return send(res, 404, { error: "not found" });
  if (req.method === "GET") return send(res, 405, err(null, -32000, "이 서버는 POST만 받습니다 (상태 저장 없음)"), { allow: "POST" });
  if (req.method === "DELETE") return send(res, 405, undefined, { allow: "POST" });
  if (req.method !== "POST") return send(res, 405, undefined, { allow: "POST" });

  let raw = "";
  req.setEncoding("utf8");
  req.on("data", (c) => {
    raw += c;
    if (raw.length > 100_000) req.destroy();
  });
  req.on("end", () => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return send(res, 400, err(null, -32700, "Parse error"));
    }
    // 검색어는 기록(로그)에 남기지 않는다. 어떤 일을 했는지만 남긴다.
    const list = Array.isArray(msg) ? msg : [msg];
    console.log("[회수콕] 요청:", list.map((m) => m?.method + (m?.params?.name ? "(" + m.params.name + ")" : "")).join(", "));
    const replies = list.map(handle).filter(Boolean);
    if (!replies.length) return send(res, 202, undefined);
    send(res, 200, Array.isArray(msg) ? replies : replies[0]);
  });
});

server.listen(PORT, "0.0.0.0", () => console.log(`[회수콕] MCP 서버 시작: 포트 ${PORT}, 주소 /mcp`));
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => server.close(() => process.exit(0)));

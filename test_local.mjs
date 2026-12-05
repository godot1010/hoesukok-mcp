// 시험용: node test_local.mjs [MCP 주소]  (기본: 내 PC http://127.0.0.1:3999/mcp)
const P = process.argv[2] || "http://127.0.0.1:3999/mcp";
const rpc = async (method, params, id = 1) => {
  const r = await fetch(P, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  return r.json();
};
const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
console.log("initialize →", init.result.serverInfo, init.result.protocolVersion);
const tools = await rpc("tools/list", {});
console.log("도구 →", tools.result.tools.map((t) => t.name));
const call = async (name, args) => JSON.parse((await rpc("tools/call", { name, arguments: args })).result.content[0].text);
for (const q of ["8809802601802", "들기름 회수됐어?", "쿵쾅초코우유", "8800000000000"]) {
  const d = await call("search_recall", { query: q });
  console.log(q, "→", d.방식, d.결과수, d.결과.slice(0, 3).map((x) => x.제품명 + "/" + x.회사), d.안내 || "");
}
const d = await call("recent_recalls", { days: 2 });
console.log("최근 →", d.등록일, d.결과수);
for (const a of [{ grade: "1등급" }, { food_type: "건강기능식품" }, { reason_keyword: "살모넬라", days: 3650 }, { grade: "2등급", food_type: "축산물", days: 3650 }]) {
  const d = await call("list_recalls", a);
  console.log(JSON.stringify(a), "→", d.결과수, JSON.stringify(d.등급별), d.결과.slice(0, 2).map((x) => x.제품명));
}

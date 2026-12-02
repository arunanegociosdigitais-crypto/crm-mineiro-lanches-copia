const compare = (a,b) => a.revision - b.revision || a.index - b.index;
export function stampMineiroInbox(state, count, revision) {
  if (!Number.isSafeInteger(revision) || revision < 1 || !Number.isInteger(count) || count < 1)
    throw new Error("Invalid inbox entry revision");
  const records = state.manualCaptures;
  return { ...state, manualCaptures: records.map((record, i) =>
    i < count ? { ...record, n8nRevision: revision, n8nIndex: count - i } : record
  ) };
}
export function mineiroInboxPage(state, cursor, limit = 100) {
  const [revision,index] = cursor.split(".").map(Number);
  if (!Array.isArray(state?.manualCaptures)) throw new Error("Inbox unavailable");
  const eligible = [];
  for (const r of state.manualCaptures) {
    if (r?.whatsappSource !== "lovable" || r.kind !== "conversation" ||
        typeof r.whatsappMessageId !== "string" || !r.whatsappMessageId ||
        !Number.isSafeInteger(r.n8nRevision) || r.n8nRevision < 1 ||
        !Number.isInteger(r.n8nIndex) || r.n8nIndex < 1) continue;
    const point = { revision: r.n8nRevision, index: r.n8nIndex };
    if (compare(point,{revision,index}) <= 0) continue;
    eligible.push({ ...point, row: r });
  }
  eligible.sort(compare);
  const page = eligible.slice(0,limit);
  const last = page.at(-1);
  return {
    next_cursor: last ? last.revision + "." + last.index : cursor,
    has_more: eligible.length > page.length,
    messages: page.map(({row})=>({
      message_id: row.whatsappMessageId,
      received_at: typeof row.createdAt === "string" ? row.createdAt : null,
      type: typeof row.whatsappMessageType === "string" ? row.whatsappMessageType : "unknown",
      text: typeof row.notes === "string" ? row.notes.slice(0,4000) : "",
    })),
  };
}

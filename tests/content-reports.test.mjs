import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { reportInput, reportTable, addReport, listReports } from "../lib/content-reports.ts";

const example = {kind:"review",target:crypto.randomUUID(),reason:"Child safety"};
test("public moderation accepts only defined targets and categories", () => {
  assert.deepEqual(reportInput.parse(example), example);
  for (const change of [{target:"unknown"},{reason:"arbitrary"},{kind:"private"},{email:"extra"}])
    assert.equal(reportInput.safeParse({...example,...change}).success,false);
});
test("isolated report queue deduplicates without retaining reporter identity", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(reportTable);
  for(const kind of ["review","review","member"]) db.prepare(addReport).run(kind,example.target,example.reason);
  const rows = db.prepare(listReports).all();
  assert.equal(rows.length,2);
  assert.deepEqual(Object.keys(rows[0]),["kind","target","reason","created_at"]);
  db.close();
});

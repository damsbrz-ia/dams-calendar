import {test} from "node:test";
import assert from "node:assert/strict";
import {localInput,localDate,toInstant,addDays,startWeek,daysFor,dayBounds,overlaps} from "../public/dates.js";
test("Paris day, crossing midnight, summer/winter",()=>{
 assert.equal(toInstant("2026-12-24T09:00"),"2026-12-24T08:00:00.000Z");assert.equal(toInstant("2026-07-14T09:00"),"2026-07-14T07:00:00.000Z");
 assert.equal(localDate("2026-12-24T23:30:00Z"),"2026-12-25");
 assert.equal(localInput("2026-12-24T23:30:00Z"),"2026-12-25T00:30");
});
test("DST gaps and repeated hours require explicit choice",()=>{
 assert.throws(()=>toInstant("2026-03-29T02:30"),/n’existe pas/);
 assert.throws(()=>toInstant("2026-10-25T02:30"),/répétée/);
 assert.equal(toInstant("2026-10-25T02:30","early"),"2026-10-25T00:30:00.000Z");
 assert.equal(toInstant("2026-10-25T02:30","late"),"2026-10-25T01:30:00.000Z");
 assert.throws(()=>toInstant("2026-02-31T10:00"));
 const [a,b]=dayBounds("2026-03-29");assert.equal((Date.parse(b)-Date.parse(a))/3600000,23);
});
test("week Monday alignment and monthly spillover",()=>{
 assert.equal(startWeek("2026-12-27"),"2026-12-21");assert.equal(daysFor("2026-12-23","week").length,7);
 const m=daysFor("2026-12-23","month");assert.equal(m[0],"2026-11-30");assert.equal(m.at(-1),"2027-01-03");
 assert.equal(m.length%7,0);assert.equal(addDays("2026-12-31",1),"2027-01-01");
});
test("event shown on each intersecting local date, exclusive end",()=>{
 const e={start_at:"2026-12-24T22:00:00.000Z",end_at:"2026-12-25T02:00:00.000Z"};assert.equal(overlaps(e,"2026-12-24"),true);assert.equal(overlaps(e,"2026-12-25"),true);assert.equal(overlaps(e,"2026-12-26"),false);
 assert.equal(overlaps({start_at:"2026-12-24T22:00:00.000Z",end_at:"2026-12-24T23:00:00.000Z"},"2026-12-25"),false);
});

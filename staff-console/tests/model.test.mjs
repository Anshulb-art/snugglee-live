import test from "node:test";
import assert from "node:assert/strict";
import { asSnapshot, parameters, publicConfig, sections } from "../src/model.ts";

test("No secret key, plain HTTP or spoofed host in browser config", () => {
  const url = "https://example.supabase.co", key = "sb_publishable_test";
  assert.ok(publicConfig(url,key));
  assert.equal(publicConfig(url,"sb_secret_test"),null);
  assert.equal(publicConfig(url + ".example.org",key),null);
  assert.equal(publicConfig("http://example.supabase.co",key),null);
  assert.equal(publicConfig(),null);
});
test("Unknown roles and missing fields fail closed", () => {
  const overview = {role:"store",checkedAt:"now",events:[],gifts:[],banners:[]};
  assert.equal(asSnapshot(overview),overview);
  for (const role of ["moderator","__proto__","super_admin","safety"]) {
    assert.equal(asSnapshot({...overview,role}),null);
  }
  assert.deepEqual(sections.safety,["Reports"]);
  assert.deepEqual(sections.store,["Gifts","Campaigns"]);
});
test("Only action parameters and a reason are sent", () => {
  const change = {label:"Pause ribbon",action:"gift",id:"a",active:false};
  assert.throws(()=>parameters(change,"     "));
  assert.throws(()=>parameters(change,"x".repeat(251)));
  assert.deepEqual(parameters(change,"  Seasonal rotation  "), {
    p_action:"gift",p_payload:{id:"a",active:false,reason:"Seasonal rotation"},
  });
});

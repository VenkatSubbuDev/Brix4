import assert from "node:assert/strict";
import { test } from "node:test";
import { agentSiteUrl, appUrl, isAgentHost, isPortalHost, portalUrl, slugFromHost, toSlug } from "./site";

test("slugFromHost picks the agent from the subdomain", () => {
  assert.equal(slugFromHost("ravi.brix4.com", "brix4.com"), "ravi");
  assert.equal(slugFromHost("Ravi.Brix4.com", "brix4.com"), "ravi");
  assert.equal(slugFromHost("sai-homes.brix4.com", "brix4.com"), "sai-homes");
  assert.equal(slugFromHost("ravi.localhost:3000", "localhost:3000"), "ravi");
});

test("slugFromHost ignores the main site, reserved names and other hosts", () => {
  assert.equal(slugFromHost("brix4.com", "brix4.com"), null);
  assert.equal(slugFromHost("www.brix4.com", "brix4.com"), null);
  assert.equal(slugFromHost("app.brix4.com", "brix4.com"), null);
  assert.equal(slugFromHost("a.b.brix4.com", "brix4.com"), null);
  assert.equal(slugFromHost("brix4-git-main.vercel.app", "brix4.com"), null);
  assert.equal(slugFromHost("localhost:3000", "localhost:3000"), null);
  assert.equal(slugFromHost(null, "brix4.com"), null);
});

test("agentSiteUrl and toSlug", () => {
  assert.equal(agentSiteUrl("ravi", "brix4.com"), "https://ravi.brix4.com");
  assert.equal(agentSiteUrl("ravi", "localhost:3000"), "http://ravi.localhost:3000");
  assert.equal(toSlug("Ravi Kumar Realty"), "ravi-kumar-realty");
  assert.equal(toSlug("  Sai Properties & Co. "), "sai-properties-co");
});

test("portal and agent hosts", () => {
  assert.equal(isPortalHost("brix4.com", "brix4.com"), true);
  assert.equal(isPortalHost("www.brix4.com", "brix4.com"), true);
  assert.equal(isPortalHost("agent.brix4.com", "brix4.com"), false);
  assert.equal(isAgentHost("agent.brix4.com", "brix4.com"), true);
  assert.equal(isAgentHost("ravi.brix4.com", "brix4.com"), false);
  assert.equal(slugFromHost("agent.brix4.com", "brix4.com"), null);
  assert.equal(appUrl("/register", "brix4.com"), "https://agent.brix4.com/register");
  assert.equal(appUrl("/login", "localhost:3000"), "http://agent.localhost:3000/login");
  assert.equal(portalUrl("/explore", "brix4.com"), "https://brix4.com/explore");
});

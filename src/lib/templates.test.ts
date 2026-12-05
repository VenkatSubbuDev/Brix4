import assert from "node:assert/strict";
import { test } from "node:test";
import { fillTemplate } from "./templates";

test("fillTemplate fills placeholders and tidies gaps", () => {
  assert.equal(
    fillTemplate("Hi {name}, this is {agent} from {agency}.", { name: "Meena", agent: "Ravi", agency: "Sai Homes" }),
    "Hi Meena, this is Ravi from Sai Homes."
  );
  assert.equal(fillTemplate("Hi {name}, see {site} .", { name: "Meena" }), "Hi Meena, see.");
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  actionMetric,
  calculateProfitability,
  emptyCost,
  marketingApiUrl,
  metaMarketingGraphVersion,
  readAllGraphPages,
} from "../lib/ads-intelligence.ts";

const casaMavela = {
  ...emptyCost(),
  purchaseCost: 28,
  packagingCost: 2,
  shippingCost: 13,
};
function result(sales: number, spend: number, hasDailyClose = true) {
  return calculateProfitability({
    collectedRevenue: sales * 63,
    refunds: 0,
    paidUnits: sales,
    adSpend: spend,
    extraCosts: 0,
    cost: casaMavela,
    hasDailyClose,
    targetCpa: 10,
  });
}

test("calcula los escenarios financieros de Casa Mavela sin duplicar anuncios", () => {
  const noAds = result(1, 0);
  assert.equal(noAds.contributionAfterAds, 20);
  const ten = result(1, 10);
  assert.equal(ten.contributionAfterAds, 10);
  assert.equal(ten.cpaPaidSale, 10);
  assert.equal(ten.roasCollected, 6.3);
  const twenty = result(1, 20);
  assert.equal(twenty.contributionAfterAds, 0);
  assert.equal(twenty.roasCollected, 3.15);
  const loss = result(1, 25);
  assert.equal(loss.contributionAfterAds, -5);
  assert.equal(loss.alert, "CONFIRMED_LOSS");
  const twoSales = result(2, 12);
  assert.equal(twoSales.contributionAfterAds, 28);
  assert.equal(twoSales.cpaPaidSale, 6);
  assert.equal(twoSales.roasCollected, 10.5);
});

test("no interpreta gasto sin cierre como cero ventas confirmadas ni divide por cero", () => {
  const pending = result(0, 4, false);
  assert.equal(pending.alert, "INSUFFICIENT_DATA");
  assert.equal(pending.cpaPaidSale, null);
  assert.equal(pending.roasCollected, 0);
  const noSpend = result(1, 0);
  assert.equal(noSpend.roasCollected, null);
});

test("lee acciones de Meta por tipo, no por posición, y pagina resultados", async () => {
  assert.equal(
    actionMetric(
      [
        { action_type: "other", value: "8" },
        { action_type: "messaging_conversation_started_7d", value: "3" },
      ],
      ["messaging_conversation_started_7d"],
    ),
    3,
  );
  const calls: string[] = [];
  const values = await readAllGraphPages<{ id: string }>(
    "https://meta.test/first",
    "secret",
    async (url) => {
      calls.push(String(url));
      return Response.json(
        String(url).endsWith("first")
          ? {
              data: [{ id: "1" }],
              paging: { next: "https://meta.test/second" },
            }
          : { data: [{ id: "2" }] },
      );
    },
  );
  assert.deepEqual(
    values.map((item) => item.id),
    ["1", "2"],
  );
  assert.equal(calls.length, 2);
});

test("usa una versión configurada y segura de Marketing API sin incluir el token en la URL", () => {
  assert.equal(
    metaMarketingGraphVersion({ META_MARKETING_GRAPH_VERSION: "v24.0" }),
    "v24.0",
  );
  assert.equal(
    metaMarketingGraphVersion({ META_MARKETING_GRAPH_VERSION: "v3.0" }),
    "v24.0",
  );
  const url = marketingApiUrl(
    { META_MARKETING_GRAPH_VERSION: "v24.0" },
    "me/adaccounts",
    { fields: "id,name" },
  );
  assert.equal(
    url,
    "https://graph.facebook.com/v24.0/me/adaccounts?fields=id%2Cname",
  );
});

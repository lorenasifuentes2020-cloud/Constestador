export type CostSnapshot = {
  purchaseCost: number;
  packagingCost: number;
  shippingCost: number;
  paymentFee: number;
  extraVariableCost: number;
  returnCost: number;
  currency: string;
};

export type ProfitabilityInput = {
  collectedRevenue: number;
  refunds: number;
  paidUnits: number;
  adSpend: number;
  extraCosts: number;
  cost: CostSnapshot;
  hasDailyClose: boolean;
  targetCpa?: number | null;
};

export type Profitability = {
  revenueCollected: number;
  netRevenue: number;
  variableCosts: number;
  contributionPreAds: number;
  contributionAfterAds: number;
  paidSales: number;
  cpaPaidSale: number | null;
  roasCollected: number | null;
  cpaBreakeven: number | null;
  roasBreakeven: number | null;
  alert:
    | "INSUFFICIENT_DATA"
    | "HEALTHY"
    | "WATCH"
    | "LOSS_RISK"
    | "CONFIRMED_LOSS";
};

const round = (value: number) =>
  Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
const nonNegative = (value: number) =>
  Math.max(0, Number.isFinite(value) ? value : 0);

export function emptyCost(currency = "PEN"): CostSnapshot {
  return {
    purchaseCost: 0,
    packagingCost: 0,
    shippingCost: 0,
    paymentFee: 0,
    extraVariableCost: 0,
    returnCost: 0,
    currency,
  };
}

export function calculateProfitability(
  input: ProfitabilityInput,
): Profitability {
  const revenueCollected = nonNegative(input.collectedRevenue);
  const refunds = nonNegative(input.refunds);
  const paidSales = nonNegative(input.paidUnits);
  const adSpend = nonNegative(input.adSpend);
  const netRevenue = round(Math.max(0, revenueCollected - refunds));
  const perUnitCost =
    nonNegative(input.cost.purchaseCost) +
    nonNegative(input.cost.packagingCost) +
    nonNegative(input.cost.shippingCost) +
    nonNegative(input.cost.paymentFee) +
    nonNegative(input.cost.extraVariableCost) +
    nonNegative(input.cost.returnCost);
  const variableCosts = round(
    paidSales * perUnitCost + nonNegative(input.extraCosts),
  );
  const contributionPreAds = round(netRevenue - variableCosts);
  const contributionAfterAds = round(contributionPreAds - adSpend);
  const cpaPaidSale = paidSales > 0 ? round(adSpend / paidSales) : null;
  const roasCollected = adSpend > 0 ? round(netRevenue / adSpend) : null;
  const revenuePerPaidUnit = paidSales > 0 ? netRevenue / paidSales : 0;
  const cpaBreakeven =
    paidSales > 0 ? round(revenuePerPaidUnit - perUnitCost) : null;
  const roasBreakeven =
    cpaBreakeven && cpaBreakeven > 0
      ? round(revenuePerPaidUnit / cpaBreakeven)
      : null;
  let alert: Profitability["alert"] = "INSUFFICIENT_DATA";
  if (input.hasDailyClose && paidSales > 0) {
    if (contributionAfterAds < 0 && adSpend > 0) alert = "CONFIRMED_LOSS";
    else if (
      cpaBreakeven !== null &&
      cpaPaidSale !== null &&
      cpaPaidSale > cpaBreakeven
    )
      alert = "LOSS_RISK";
    else if (
      input.targetCpa &&
      cpaPaidSale !== null &&
      cpaPaidSale > input.targetCpa
    )
      alert = "WATCH";
    else alert = "HEALTHY";
  }
  return {
    revenueCollected: round(revenueCollected),
    netRevenue,
    variableCosts,
    contributionPreAds,
    contributionAfterAds,
    paidSales,
    cpaPaidSale,
    roasCollected,
    cpaBreakeven,
    roasBreakeven,
    alert,
  };
}

export type MetaMarketingEnvironment = {
  META_MARKETING_ACCESS_TOKEN?: string;
  META_MARKETING_GRAPH_VERSION?: string;
};

export class MetaMarketingError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export const metaMarketingGraphVersion = (env: MetaMarketingEnvironment) =>
  /^v2[4-9]\.0$/.test(env.META_MARKETING_GRAPH_VERSION || "")
    ? env.META_MARKETING_GRAPH_VERSION!
    : "v24.0";

type GraphPage<T> = { data?: T[]; paging?: { next?: string } };

async function graphPage<T>(
  url: string,
  token: string,
  fetcher: typeof fetch,
): Promise<GraphPage<T>> {
  let response: Response;
  try {
    response = await fetcher(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new MetaMarketingError(
      "Meta no respondió a tiempo. Inténtalo nuevamente.",
    );
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403)
      throw new MetaMarketingError(
        "El acceso de Meta venció o no tiene permiso ads_read.",
        503,
      );
    if (response.status === 429)
      throw new MetaMarketingError(
        "Meta limitó temporalmente la sincronización. Inténtalo más tarde.",
        429,
      );
    throw new MetaMarketingError(
      "Meta no pudo entregar las métricas solicitadas.",
    );
  }
  return response.json() as Promise<GraphPage<T>>;
}

export async function readAllGraphPages<T>(
  firstUrl: string,
  token: string,
  fetcher: typeof fetch = fetch,
  limit = 100,
): Promise<T[]> {
  const all: T[] = [];
  let next: string | undefined = firstUrl;
  while (next && all.length < limit) {
    const page = await graphPage<T>(next, token, fetcher);
    all.push(...(page.data || []).slice(0, limit - all.length));
    next = page.paging?.next;
  }
  return all;
}

export type MetaAction = { action_type?: string; value?: string | number };
export function actionMetric(
  actions: MetaAction[] | undefined,
  types: string[],
): number | null {
  const item = (actions || []).find(
    (action) => action.action_type && types.includes(action.action_type),
  );
  if (!item || item.value === undefined || item.value === null) return null;
  const value = Number(item.value);
  return Number.isFinite(value) ? value : null;
}

export function marketingApiUrl(
  env: MetaMarketingEnvironment,
  path: string,
  params: Record<string, string>,
) {
  const url = new URL(
    `https://graph.facebook.com/${metaMarketingGraphVersion(env)}/${path.replace(/^\//, "")}`,
  );
  Object.entries(params).forEach(([key, value]) =>
    url.searchParams.set(key, value),
  );
  return url.toString();
}

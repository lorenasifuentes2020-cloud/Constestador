import { env } from "cloudflare:workers";
import { z } from "zod";
import {
  normalizeWorkspace,
  type Store,
  type Workspace,
} from "../../../lib/domain";
import { recordWorkspaceActivity } from "../../../lib/workspace-audit";
import {
  resolveWorkspaceAccess,
  selectedWorkspaceOwner,
} from "../../../lib/workspace-access";
import {
  actionMetric,
  calculateProfitability,
  emptyCost,
  marketingApiUrl,
  MetaMarketingError,
  readAllGraphPages,
  type CostSnapshot,
} from "../../../lib/ads-intelligence";
import { getChatGPTUser } from "../../chatgpt-auth";

export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers });
const day = /^\d{4}-\d{2}-\d{2}$/;
const money = (value: unknown) =>
  Math.round(Math.max(0, Number(value) || 0) * 100) / 100;
const todayLima = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const daysAgo = (days: number) => {
  const date = new Date(`${todayLima()}T12:00:00-05:00`);
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
};

type Ctx = Awaited<ReturnType<typeof context>>;
type CostRow = Record<string, unknown>;
type SaleRow = Record<string, unknown>;

async function context(request: Request) {
  const user = await getChatGPTUser();
  if (!user)
    throw Object.assign(new Error("Inicia sesión para ver Publicidad."), {
      status: 401,
    });
  if (!env.DB)
    throw Object.assign(new Error("El almacenamiento no está disponible."), {
      status: 503,
    });
  const access = await resolveWorkspaceAccess(
    env.DB,
    user,
    selectedWorkspaceOwner(request),
  );
  const row = await env.DB.prepare(
    "SELECT payload FROM workspaces WHERE owner_id = ?",
  )
    .bind(access.ownerId)
    .first<{ payload: string }>();
  return {
    db: env.DB,
    user,
    access,
    workspace: normalizeWorkspace(
      row ? (JSON.parse(row.payload) as Workspace) : { stores: [] },
    ),
  };
}

function ensureOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    throw Object.assign(new Error("Origen no permitido."), { status: 403 });
}

function storeFor(ctx: Ctx, storeId: string): Store {
  const store = ctx.workspace.stores.find((item) => item.id === storeId);
  if (!store)
    throw Object.assign(new Error("La tienda no pertenece a este espacio."), {
      status: 404,
    });
  return store;
}

function failure(error: unknown) {
  if (error instanceof z.ZodError)
    return json(
      { error: error.issues[0]?.message || "Revisa los datos." },
      400,
    );
  if (error instanceof MetaMarketingError)
    return json({ error: error.message }, error.status);
  const known = error as { message?: string; status?: number };
  const message = String(known?.message || "");
  if (message.includes("no such table"))
    return json(
      {
        error:
          "Falta aplicar la migración de Ads Intelligence a la base de datos.",
      },
      503,
    );
  console.error(
    "Ads Intelligence operation failed",
    (error as { name?: string })?.name,
  );
  return json(
    {
      error: known.status
        ? known.message
        : "No se pudo actualizar Ads Intelligence.",
    },
    known.status || 500,
  );
}

function parseCost(
  row?: CostRow | null,
): CostSnapshot & { targetCpa: number | null } {
  return {
    purchaseCost: money(row?.purchase_cost),
    packagingCost: money(row?.packaging_cost),
    shippingCost: money(row?.shipping_cost),
    paymentFee: money(row?.payment_fee),
    extraVariableCost: money(row?.extra_variable_cost),
    returnCost: money(row?.return_cost),
    currency: String(row?.currency || "PEN"),
    targetCpa:
      row?.target_cpa === null || row?.target_cpa === undefined
        ? null
        : money(row.target_cpa),
  };
}

async function currentCost(
  ctx: Ctx,
  storeId: string,
  productId: string,
  effectiveDate: string,
) {
  const row = await ctx.db
    .prepare(
      `SELECT * FROM ads_product_cost_versions
      WHERE workspace_owner_id = ? AND store_id = ? AND product_id = ? AND effective_from <= ?
        AND (effective_to IS NULL OR effective_to >= ?)
      ORDER BY effective_from DESC, created_at DESC LIMIT 1`,
    )
    .bind(ctx.access.ownerId, storeId, productId, effectiveDate, effectiveDate)
    .first<CostRow>();
  return parseCost(row);
}

function profitabilityFromRows(rows: SaleRow[], adSpend: number) {
  let collectedRevenue = 0;
  let refunds = 0;
  let paidUnits = 0;
  let variableCosts = 0;
  let extraCosts = 0;
  let targetCpa: number | null = null;
  for (const row of rows) {
    const snapshot = parseCost(
      JSON.parse(String(row.cost_snapshot_json || "{}")) as CostRow,
    );
    const units = money(row.paid_units);
    paidUnits += units;
    collectedRevenue += money(row.collected_revenue);
    refunds += money(row.refund_amount);
    extraCosts += money(row.extra_cost);
    variableCosts +=
      units *
      (snapshot.purchaseCost +
        snapshot.packagingCost +
        snapshot.shippingCost +
        snapshot.paymentFee +
        snapshot.extraVariableCost +
        snapshot.returnCost);
    targetCpa ??= snapshot.targetCpa;
  }
  const average = paidUnits ? variableCosts / paidUnits : 0;
  return calculateProfitability({
    collectedRevenue,
    refunds,
    paidUnits,
    adSpend,
    extraCosts,
    cost: { ...emptyCost(), purchaseCost: average },
    hasDailyClose: rows.length > 0,
    targetCpa,
  });
}

async function overview(
  ctx: Ctx,
  input: { storeId?: string; from: string; to: string },
) {
  const allowed = input.storeId
    ? [storeFor(ctx, input.storeId)]
    : ctx.workspace.stores;
  if (!allowed.length)
    return {
      stores: [],
      campaigns: [],
      summary: emptySummary(),
      meta: {
        configured: Boolean(env.META_MARKETING_ACCESS_TOKEN),
        status: "disconnected",
        lastSyncAt: null,
      },
      alerts: [],
    };
  const ids = allowed.map((store) => store.id);
  const placeholders = ids.map(() => "?").join(",");
  const campaigns = await ctx.db
    .prepare(
      `SELECT * FROM ads_campaigns WHERE workspace_owner_id = ? AND store_id IN (${placeholders}) ORDER BY updated_at DESC`,
    )
    .bind(ctx.access.ownerId, ...ids)
    .all<Record<string, unknown>>();
  const sales = await ctx.db
    .prepare(
      `SELECT * FROM ads_daily_sales_entries WHERE workspace_owner_id = ? AND store_id IN (${placeholders})
       AND entry_date >= ? AND entry_date <= ? ORDER BY entry_date DESC`,
    )
    .bind(ctx.access.ownerId, ...ids, input.from, input.to)
    .all<SaleRow>();
  const insightRows = await ctx.db
    .prepare(
      `SELECT entity_id, SUM(spend) AS spend, MAX(synced_at) AS synced_at
       FROM ads_meta_insights_daily WHERE workspace_owner_id = ? AND store_id IN (${placeholders})
       AND entity_level = 'campaign' AND metric_date >= ? AND metric_date <= ? GROUP BY entity_id`,
    )
    .bind(ctx.access.ownerId, ...ids, input.from, input.to)
    .all<{ entity_id: string; spend: number; synced_at: string | null }>();
  const spendByMetaId = new Map(
    insightRows.results.map((row) => [row.entity_id, money(row.spend)]),
  );
  const campaignItems = campaigns.results.map((campaign) => {
    const campaignSales = sales.results.filter(
      (sale) => sale.campaign_id === campaign.id,
    );
    const profit = profitabilityFromRows(
      campaignSales,
      campaign.meta_campaign_id
        ? spendByMetaId.get(String(campaign.meta_campaign_id)) || 0
        : 0,
    );
    return {
      id: String(campaign.id),
      storeId: String(campaign.store_id),
      name: String(campaign.name),
      status: String(campaign.effective_status),
      source: String(campaign.source),
      metaCampaignId: campaign.meta_campaign_id
        ? String(campaign.meta_campaign_id)
        : null,
      currency: String(campaign.currency || "PEN"),
      budget:
        campaign.daily_budget === null ? null : money(campaign.daily_budget),
      profit,
    };
  });
  const manualCampaignless = sales.results.filter((sale) => !sale.campaign_id);
  const totalSpend = campaignItems.reduce(
    (sum, item) =>
      sum + (item.profit.contributionPreAds - item.profit.contributionAfterAds),
    0,
  );
  const totalRows = [...sales.results];
  const total = profitabilityFromRows(totalRows, totalSpend);
  const connections = await ctx.db
    .prepare(
      `SELECT status, last_sync_at, last_error FROM ads_meta_connections WHERE workspace_owner_id = ? ${input.storeId ? "AND store_id = ?" : ""} ORDER BY last_sync_at DESC`,
    )
    .bind(ctx.access.ownerId, ...(input.storeId ? [input.storeId] : []))
    .all<Record<string, unknown>>();
  const alerts = await ctx.db
    .prepare(
      `SELECT id, campaign_id, type, severity, recommended_action, status, updated_at FROM ads_alerts WHERE workspace_owner_id = ? ${input.storeId ? "AND store_id = ?" : ""} AND status = 'open' ORDER BY updated_at DESC LIMIT 20`,
    )
    .bind(ctx.access.ownerId, ...(input.storeId ? [input.storeId] : []))
    .all<Record<string, unknown>>();
  return {
    stores: allowed.map(({ id, name }) => ({ id, name })),
    campaigns: campaignItems,
    summary: {
      ...total,
      campaignsWithAlerts: campaignItems.filter((item) =>
        ["WATCH", "LOSS_RISK", "CONFIRMED_LOSS"].includes(item.profit.alert),
      ).length,
      unassignedSalesEntries: manualCampaignless.length,
    },
    meta: {
      configured: Boolean(env.META_MARKETING_ACCESS_TOKEN),
      status: connections.results[0]?.status || "disconnected",
      lastSyncAt: connections.results[0]?.last_sync_at || null,
      lastError: connections.results[0]?.last_error || null,
    },
    alerts: alerts.results,
  };
}

function emptySummary() {
  return calculateProfitability({
    collectedRevenue: 0,
    refunds: 0,
    paidUnits: 0,
    adSpend: 0,
    extraCosts: 0,
    cost: emptyCost(),
    hasDailyClose: false,
  });
}

const costInput = z.object({
  storeId: z.string().min(1).max(100),
  productId: z.string().min(1).max(100),
  effectiveFrom: z.string().regex(day),
  purchaseCost: z.number().finite().min(0).max(1e7),
  packagingCost: z.number().finite().min(0).max(1e7),
  shippingCost: z.number().finite().min(0).max(1e7),
  paymentFee: z.number().finite().min(0).max(1e7),
  extraVariableCost: z.number().finite().min(0).max(1e7),
  returnCost: z.number().finite().min(0).max(1e7),
  targetCpa: z.number().finite().min(0).max(1e7).nullable().optional(),
  notes: z.string().trim().max(1000).default(""),
});
const campaignInput = z.object({
  storeId: z.string().min(1).max(100),
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(200),
  dailyBudget: z.number().finite().min(0).max(1e9).nullable().optional(),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/)
    .default("PEN"),
});
const closeInput = z
  .object({
    storeId: z.string().min(1).max(100),
    campaignId: z.string().uuid().nullable().optional(),
    productId: z.string().min(1).max(100),
    entryDate: z.string().regex(day),
    units: z.number().int().min(0).max(100000),
    paidUnits: z.number().int().min(0).max(100000),
    canceledUnits: z.number().int().min(0).max(100000),
    unitPrice: z.number().finite().min(0).max(1e7),
    collectedRevenue: z.number().finite().min(0).max(1e9),
    refundAmount: z.number().finite().min(0).max(1e9).default(0),
    extraCost: z.number().finite().min(0).max(1e9).default(0),
    attributionSource: z
      .enum(["campaign", "other", "unknown"])
      .default("unknown"),
    attributionConfidence: z
      .enum(["utm", "code", "customer", "manual"])
      .default("manual"),
    notes: z.string().trim().max(2000).default(""),
  })
  .refine((value) => value.paidUnits <= value.units, {
    message:
      "Las unidades cobradas no pueden superar las unidades registradas.",
  })
  .refine((value) => value.canceledUnits <= value.units, {
    message:
      "Las unidades canceladas no pueden superar las unidades registradas.",
  });

async function saveCost(ctx: Ctx, raw: unknown) {
  const input = costInput.parse(raw);
  const store = storeFor(ctx, input.storeId);
  if (!store.products.some((product) => product.id === input.productId))
    throw Object.assign(new Error("El producto no pertenece a esta tienda."), {
      status: 404,
    });
  const now = new Date().toISOString();
  await ctx.db
    .prepare(
      `INSERT INTO ads_product_cost_versions (id, workspace_owner_id, store_id, product_id, effective_from, purchase_cost, packaging_cost, shipping_cost, payment_fee, extra_variable_cost, return_cost, target_cpa, currency, notes, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PEN', ?, ?, ?, ?)`,
    )
    .bind(
      crypto.randomUUID(),
      ctx.access.ownerId,
      input.storeId,
      input.productId,
      input.effectiveFrom,
      input.purchaseCost,
      input.packagingCost,
      input.shippingCost,
      input.paymentFee,
      input.extraVariableCost,
      input.returnCost,
      input.targetCpa ?? null,
      input.notes,
      ctx.user.userId,
      now,
      now,
    )
    .run();
  await recordWorkspaceActivity(ctx.db, {
    access: ctx.access,
    user: ctx.user,
    action: "ads.cost.save",
    summary: `Actualizó costos de ${store.products.find((p) => p.id === input.productId)?.name || "un producto"}`,
  });
}

async function saveCampaign(ctx: Ctx, raw: unknown) {
  const input = campaignInput.parse(raw);
  storeFor(ctx, input.storeId);
  const now = new Date().toISOString();
  const id = input.id || crypto.randomUUID();
  if (input.id) {
    const exists = await ctx.db
      .prepare(
        "SELECT id FROM ads_campaigns WHERE id = ? AND workspace_owner_id = ? AND store_id = ?",
      )
      .bind(id, ctx.access.ownerId, input.storeId)
      .first();
    if (!exists)
      throw Object.assign(new Error("Campaña no encontrada."), { status: 404 });
    await ctx.db
      .prepare(
        "UPDATE ads_campaigns SET name = ?, daily_budget = ?, currency = ?, updated_at = ? WHERE id = ? AND workspace_owner_id = ?",
      )
      .bind(
        input.name,
        input.dailyBudget ?? null,
        input.currency,
        now,
        id,
        ctx.access.ownerId,
      )
      .run();
  } else
    await ctx.db
      .prepare(
        `INSERT INTO ads_campaigns (id, workspace_owner_id, store_id, name, status, effective_status, daily_budget, currency, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'MANUAL', 'MANUAL', ?, ?, 'manual', ?, ?)`,
      )
      .bind(
        id,
        ctx.access.ownerId,
        input.storeId,
        input.name,
        input.dailyBudget ?? null,
        input.currency,
        now,
        now,
      )
      .run();
  await recordWorkspaceActivity(ctx.db, {
    access: ctx.access,
    user: ctx.user,
    action: "ads.campaign.save",
    summary: `Guardó campaña manual: ${input.name}`,
  });
  return id;
}

async function linkCampaignProduct(ctx: Ctx, raw: unknown) {
  const input = z
    .object({
      campaignId: z.string().uuid(),
      productId: z.string().min(1).max(100),
      allocationWeight: z.number().finite().min(0).max(1).nullable().optional(),
      attributionRule: z
        .enum(["manual", "utm", "code", "customer"])
        .default("manual"),
    })
    .parse(raw);
  const campaign = await ctx.db
    .prepare(
      "SELECT store_id FROM ads_campaigns WHERE id = ? AND workspace_owner_id = ?",
    )
    .bind(input.campaignId, ctx.access.ownerId)
    .first<{ store_id: string }>();
  if (
    !campaign ||
    !storeFor(ctx, campaign.store_id).products.some(
      (product) => product.id === input.productId,
    )
  )
    throw Object.assign(
      new Error("La campaña o el producto no pertenecen a esta tienda."),
      { status: 404 },
    );
  const now = new Date().toISOString();
  await ctx.db
    .prepare(
      `INSERT INTO ads_campaign_product_links (id, workspace_owner_id, campaign_id, product_id, allocation_weight, attribution_rule, active_from, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(campaign_id, product_id, active_from) DO UPDATE SET allocation_weight = excluded.allocation_weight, attribution_rule = excluded.attribution_rule, updated_at = excluded.updated_at`,
    )
    .bind(
      crypto.randomUUID(),
      ctx.access.ownerId,
      input.campaignId,
      input.productId,
      input.allocationWeight ?? null,
      input.attributionRule,
      todayLima(),
      now,
      now,
    )
    .run();
}

async function saveClose(ctx: Ctx, raw: unknown) {
  const input = closeInput.parse(raw);
  const store = storeFor(ctx, input.storeId);
  if (!store.products.some((product) => product.id === input.productId))
    throw Object.assign(new Error("El producto no pertenece a esta tienda."), {
      status: 404,
    });
  if (input.campaignId) {
    const campaign = await ctx.db
      .prepare(
        "SELECT id FROM ads_campaigns WHERE id = ? AND workspace_owner_id = ? AND store_id = ?",
      )
      .bind(input.campaignId, ctx.access.ownerId, input.storeId)
      .first();
    if (!campaign)
      throw Object.assign(new Error("La campaña no pertenece a esta tienda."), {
        status: 404,
      });
  }
  const cost = await currentCost(
    ctx,
    input.storeId,
    input.productId,
    input.entryDate,
  );
  const now = new Date().toISOString();
  const dedupe = `manual:${input.storeId}:${input.productId}:${input.campaignId || "none"}:${input.entryDate}:${input.units}:${input.paidUnits}:${input.collectedRevenue}:${input.notes}`;
  await ctx.db
    .prepare(
      `INSERT INTO ads_daily_sales_entries (id, workspace_owner_id, store_id, campaign_id, product_id, entry_date, units, paid_units, canceled_units, unit_price, collected_revenue, refund_amount, extra_cost, cost_snapshot_json, attribution_source, attribution_confidence, notes, dedupe_key, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      crypto.randomUUID(),
      ctx.access.ownerId,
      input.storeId,
      input.campaignId || null,
      input.productId,
      input.entryDate,
      input.units,
      input.paidUnits,
      input.canceledUnits,
      input.unitPrice,
      input.collectedRevenue,
      input.refundAmount,
      input.extraCost,
      JSON.stringify(cost),
      input.attributionSource,
      input.attributionConfidence,
      input.notes,
      dedupe,
      ctx.user.userId,
      now,
      now,
    )
    .run();
  await recordWorkspaceActivity(ctx.db, {
    access: ctx.access,
    user: ctx.user,
    action: "ads.daily_close.save",
    summary: `Registró cierre diario de ${store.name}`,
  });
}

type MetaAccount = {
  id?: string;
  name?: string;
  account_status?: string;
  currency?: string;
  timezone_name?: string;
};
type MetaCampaign = {
  id?: string;
  name?: string;
  objective?: string;
  status?: string;
  effective_status?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  updated_time?: string;
};
type MetaInsight = {
  campaign_id?: string;
  date_start?: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  ctr?: string;
  cpc?: string;
  cpm?: string;
  actions?: Array<{ action_type?: string; value?: string }>;
  cost_per_action_type?: Array<{ action_type?: string; value?: string }>;
};

async function syncMeta(ctx: Ctx, raw: unknown) {
  const input = z
    .object({
      storeId: z.string().min(1).max(100),
      from: z.string().regex(day).optional(),
      to: z.string().regex(day).optional(),
    })
    .parse(raw);
  storeFor(ctx, input.storeId);
  const token = env.META_MARKETING_ACCESS_TOKEN;
  if (!token)
    throw new MetaMarketingError(
      "Meta aún no está conectado. Configura el secreto del servidor antes de sincronizar.",
      503,
    );
  const recent = await ctx.db
    .prepare(
      `SELECT started_at FROM ads_sync_jobs WHERE workspace_owner_id = ? AND store_id = ? AND source = 'meta' ORDER BY started_at DESC LIMIT 1`,
    )
    .bind(ctx.access.ownerId, input.storeId)
    .first<{ started_at: string }>();
  if (recent && Date.now() - new Date(recent.started_at).getTime() < 60_000)
    throw new MetaMarketingError(
      "Espera un minuto antes de volver a sincronizar.",
      429,
    );
  const now = new Date().toISOString();
  const jobId = crypto.randomUUID();
  await ctx.db
    .prepare(
      "INSERT INTO ads_sync_jobs (id, workspace_owner_id, store_id, source, status, started_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(jobId, ctx.access.ownerId, input.storeId, "meta", "running", now)
    .run();
  try {
    const accounts = await readAllGraphPages<MetaAccount>(
      marketingApiUrl(env, "me/adaccounts", {
        fields: "id,name,account_status,currency,timezone_name",
        limit: "100",
      }),
      token,
    );
    const requested = (env.META_MARKETING_AD_ACCOUNT_IDS || "")
      .split(",")
      .map((item) => item.trim().replace(/^act_/, ""))
      .filter(Boolean);
    const allowed = requested.length
      ? accounts.filter((account) =>
          requested.includes(String(account.id || "").replace(/^act_/, "")),
        )
      : accounts;
    const connectionId = crypto.randomUUID();
    await ctx.db
      .prepare(
        `INSERT INTO ads_meta_connections (id, workspace_owner_id, store_id, credential_secret_ref, status, scopes, last_sync_at, last_error, created_at, updated_at)
       VALUES (?, ?, ?, 'META_MARKETING_ACCESS_TOKEN', 'connected', 'ads_read', ?, NULL, ?, ?)
       ON CONFLICT(workspace_owner_id, store_id) DO UPDATE SET status = 'connected', last_sync_at = excluded.last_sync_at, last_error = NULL, updated_at = excluded.updated_at`,
      )
      .bind(connectionId, ctx.access.ownerId, input.storeId, now, now, now)
      .run();
    let importedCampaigns = 0;
    let importedInsights = 0;
    for (const account of allowed) {
      const accountId = String(account.id || "").replace(/^act_/, "");
      if (!/^\d+$/.test(accountId)) continue;
      await ctx.db
        .prepare(
          `INSERT INTO ads_meta_ad_accounts (id, connection_id, workspace_owner_id, store_id, meta_account_id, name, currency, timezone_name, account_status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(workspace_owner_id, store_id, meta_account_id) DO UPDATE SET name = excluded.name, currency = excluded.currency, timezone_name = excluded.timezone_name, account_status = excluded.account_status, updated_at = excluded.updated_at`,
        )
        .bind(
          crypto.randomUUID(),
          connectionId,
          ctx.access.ownerId,
          input.storeId,
          accountId,
          String(account.name || `Cuenta ${accountId}`),
          String(account.currency || "PEN"),
          String(account.timezone_name || ""),
          String(account.account_status || ""),
          now,
        )
        .run();
      const campaigns = await readAllGraphPages<MetaCampaign>(
        marketingApiUrl(env, `act_${accountId}/campaigns`, {
          fields:
            "id,name,objective,status,effective_status,daily_budget,lifetime_budget,updated_time",
          limit: "100",
        }),
        token,
      );
      for (const campaign of campaigns) {
        if (!campaign.id) continue;
        importedCampaigns += 1;
        await ctx.db
          .prepare(
            `INSERT INTO ads_campaigns (id, workspace_owner_id, store_id, meta_account_id, meta_campaign_id, name, objective, status, effective_status, daily_budget, lifetime_budget, currency, source, last_meta_update_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'meta', ?, ?, ?)
           ON CONFLICT(workspace_owner_id, store_id, meta_account_id, meta_campaign_id) DO UPDATE SET name = excluded.name, objective = excluded.objective, status = excluded.status, effective_status = excluded.effective_status, daily_budget = excluded.daily_budget, lifetime_budget = excluded.lifetime_budget, last_meta_update_at = excluded.last_meta_update_at, updated_at = excluded.updated_at`,
          )
          .bind(
            crypto.randomUUID(),
            ctx.access.ownerId,
            input.storeId,
            accountId,
            campaign.id,
            String(campaign.name || "Sin nombre"),
            String(campaign.objective || ""),
            String(campaign.status || ""),
            String(campaign.effective_status || ""),
            campaign.daily_budget ? Number(campaign.daily_budget) / 100 : null,
            campaign.lifetime_budget
              ? Number(campaign.lifetime_budget) / 100
              : null,
            String(account.currency || "PEN"),
            campaign.updated_time || null,
            now,
            now,
          )
          .run();
      }
      const from = input.from || daysAgo(7);
      const to = input.to || todayLima();
      const insights = await readAllGraphPages<MetaInsight>(
        marketingApiUrl(env, `act_${accountId}/insights`, {
          level: "campaign",
          fields:
            "campaign_id,campaign_name,spend,impressions,reach,clicks,ctr,cpc,cpm,actions,cost_per_action_type,date_start,date_stop",
          time_range: JSON.stringify({ since: from, until: to }),
          time_increment: "1",
          limit: "100",
        }),
        token,
        fetch,
        2500,
      );
      for (const insight of insights) {
        if (!insight.campaign_id || !insight.date_start) continue;
        importedInsights += 1;
        const messages = actionMetric(insight.actions, [
          "onsite_conversion.messaging_conversation_started_7d",
          "messaging_conversation_started_7d",
          "onsite_conversion.total_messaging_connection",
        ]);
        await ctx.db
          .prepare(
            `INSERT INTO ads_meta_insights_daily (id, workspace_owner_id, store_id, meta_account_id, entity_level, entity_id, metric_date, attribution_signature, spend, impressions, reach, clicks, ctr, cpc, cpm, message_actions, raw_normalized_json, synced_at)
           VALUES (?, ?, ?, ?, 'campaign', ?, ?, 'default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(workspace_owner_id, meta_account_id, entity_level, entity_id, metric_date, attribution_signature) DO UPDATE SET spend = excluded.spend, impressions = excluded.impressions, reach = excluded.reach, clicks = excluded.clicks, ctr = excluded.ctr, cpc = excluded.cpc, cpm = excluded.cpm, message_actions = excluded.message_actions, raw_normalized_json = excluded.raw_normalized_json, synced_at = excluded.synced_at`,
          )
          .bind(
            crypto.randomUUID(),
            ctx.access.ownerId,
            input.storeId,
            accountId,
            insight.campaign_id,
            insight.date_start,
            Number(insight.spend || 0),
            Number(insight.impressions || 0),
            Number(insight.reach || 0),
            Number(insight.clicks || 0),
            insight.ctr === undefined ? null : Number(insight.ctr),
            insight.cpc === undefined ? null : Number(insight.cpc),
            insight.cpm === undefined ? null : Number(insight.cpm),
            messages,
            JSON.stringify({
              actions: insight.actions || [],
              costPerActionType: insight.cost_per_action_type || [],
            }),
            now,
          )
          .run();
      }
    }
    await ctx.db
      .prepare(
        "UPDATE ads_sync_jobs SET status = ?, finished_at = ?, details_json = ? WHERE id = ?",
      )
      .bind(
        "completed",
        new Date().toISOString(),
        JSON.stringify({
          accounts: allowed.length,
          campaigns: importedCampaigns,
          insights: importedInsights,
        }),
        jobId,
      )
      .run();
    await recordWorkspaceActivity(ctx.db, {
      access: ctx.access,
      user: ctx.user,
      action: "ads.meta.sync",
      summary: `Sincronizó ${importedCampaigns} campañas y ${importedInsights} métricas de Meta`,
    });
    return {
      accounts: allowed.length,
      campaigns: importedCampaigns,
      insights: importedInsights,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error no identificado";
    await ctx.db
      .prepare(
        "UPDATE ads_sync_jobs SET status = ?, finished_at = ?, error = ? WHERE id = ?",
      )
      .bind("failed", new Date().toISOString(), message.slice(0, 500), jobId)
      .run();
    await ctx.db
      .prepare(
        `UPDATE ads_meta_connections SET status = 'error', last_error = ?, updated_at = ? WHERE workspace_owner_id = ? AND store_id = ?`,
      )
      .bind(
        message.slice(0, 500),
        new Date().toISOString(),
        ctx.access.ownerId,
        input.storeId,
      )
      .run();
    throw error;
  }
}

async function previewGoogleSheet(raw: unknown) {
  const input = z
    .object({
      url: z.string().url().max(1000),
      gid: z.string().regex(/^\d+$/).optional(),
    })
    .parse(raw);
  const match = input.url.match(
    /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/,
  );
  if (!match)
    throw Object.assign(new Error("Usa una URL válida de Google Sheets."), {
      status: 400,
    });
  let response: Response;
  try {
    response = await fetch(
      `https://docs.google.com/spreadsheets/d/${match[1]}/gviz/tq?tqx=out:json&gid=${input.gid || "0"}`,
      { signal: AbortSignal.timeout(15_000) },
    );
  } catch {
    throw Object.assign(new Error("Google Sheets no respondió a tiempo."), {
      status: 502,
    });
  }
  if (!response.ok)
    throw Object.assign(
      new Error(
        "No se pudo leer la hoja. Comprueba que sea accesible para lectura.",
      ),
      { status: 502 },
    );
  const text = await response.text();
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first < 0 || last <= first)
    throw Object.assign(
      new Error("Google no devolvió una vista previa válida."),
      { status: 502 },
    );
  const responseData = JSON.parse(text.slice(first, last + 1)) as {
    table?: {
      cols?: Array<{ label?: string }>;
      rows?: Array<{ c?: Array<{ v?: unknown } | null> }>;
    };
  };
  return {
    readOnly: true,
    spreadsheetId: match[1],
    headers: (responseData.table?.cols || []).map((column) =>
      String(column.label || ""),
    ),
    rows: (responseData.table?.rows || [])
      .slice(0, 100)
      .map((row) => (row.c || []).map((cell) => cell?.v ?? null)),
    message:
      "Vista previa de solo lectura. Nexo no escribe en Google Sheets; la importación requiere confirmación explícita.",
  };
}

async function commitGoogleSheetImport(ctx: Ctx, raw: unknown) {
  const input = z
    .object({
      storeId: z.string().min(1).max(100),
      confirm: z.literal(true),
      rows: z
        .array(
          z.object({
            productId: z.string().min(1).max(100),
            effectiveFrom: z.string().regex(day),
            purchaseCost: z.number().finite().min(0),
            packagingCost: z.number().finite().min(0).default(0),
            shippingCost: z.number().finite().min(0).default(0),
            sourceKey: z.string().trim().min(1).max(200),
          }),
        )
        .min(1)
        .max(100),
    })
    .parse(raw);
  const store = storeFor(ctx, input.storeId);
  const now = new Date().toISOString();
  let imported = 0;
  let skipped = 0;
  for (const row of input.rows) {
    if (!store.products.some((product) => product.id === row.productId))
      throw Object.assign(
        new Error("La vista previa contiene un producto de otra tienda."),
        { status: 403 },
      );
    const note = `Google Sheets: ${row.sourceKey}`;
    const existing = await ctx.db
      .prepare(
        "SELECT id FROM ads_product_cost_versions WHERE workspace_owner_id = ? AND store_id = ? AND product_id = ? AND effective_from = ? AND notes = ? LIMIT 1",
      )
      .bind(
        ctx.access.ownerId,
        input.storeId,
        row.productId,
        row.effectiveFrom,
        note,
      )
      .first();
    if (existing) {
      skipped += 1;
      continue;
    }
    await ctx.db
      .prepare(
        `INSERT INTO ads_product_cost_versions (id, workspace_owner_id, store_id, product_id, effective_from, purchase_cost, packaging_cost, shipping_cost, payment_fee, extra_variable_cost, return_cost, currency, notes, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 'PEN', ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        ctx.access.ownerId,
        input.storeId,
        row.productId,
        row.effectiveFrom,
        row.purchaseCost,
        row.packagingCost,
        row.shippingCost,
        note,
        ctx.user.userId,
        now,
        now,
      )
      .run();
    imported += 1;
  }
  await recordWorkspaceActivity(ctx.db, {
    access: ctx.access,
    user: ctx.user,
    action: "ads.sheets.import",
    summary: `Importó ${imported} costos desde Google Sheets`,
  });
  return { imported, skipped };
}

export async function GET(request: Request) {
  try {
    const ctx = await context(request);
    const url = new URL(request.url);
    const storeId = z
      .string()
      .max(100)
      .optional()
      .parse(url.searchParams.get("storeId") || undefined);
    if (storeId) storeFor(ctx, storeId);
    const from = z
      .string()
      .regex(day)
      .catch(daysAgo(29))
      .parse(url.searchParams.get("from") || daysAgo(29));
    const to = z
      .string()
      .regex(day)
      .catch(todayLima())
      .parse(url.searchParams.get("to") || todayLima());
    if (from > to)
      return json(
        { error: "La fecha inicial debe ser anterior a la final." },
        400,
      );
    return json(await overview(ctx, { storeId, from, to }));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    ensureOrigin(request);
    const ctx = await context(request);
    const raw = await request.text();
    if (raw.length > 50_000)
      return json({ error: "Solicitud demasiado grande." }, 413);
    const body = z
      .object({ action: z.string().max(60), payload: z.unknown() })
      .parse(JSON.parse(raw));
    if (body.action === "cost.save") await saveCost(ctx, body.payload);
    else if (body.action === "campaign.save")
      return json({ id: await saveCampaign(ctx, body.payload) });
    else if (body.action === "campaign.product.link")
      await linkCampaignProduct(ctx, body.payload);
    else if (body.action === "daily-close.save")
      await saveClose(ctx, body.payload);
    else if (body.action === "meta.sync")
      return json({ result: await syncMeta(ctx, body.payload) });
    else if (body.action === "sheets.preview")
      return json(await previewGoogleSheet(body.payload));
    else if (body.action === "sheets.commit")
      return json(await commitGoogleSheetImport(ctx, body.payload));
    else if (body.action === "alert.acknowledge") {
      const input = z.object({ id: z.string().uuid() }).parse(body.payload);
      await ctx.db
        .prepare(
          `UPDATE ads_alerts SET status = 'acknowledged', acknowledged_at = ?, updated_at = ? WHERE id = ? AND workspace_owner_id = ?`,
        )
        .bind(
          new Date().toISOString(),
          new Date().toISOString(),
          input.id,
          ctx.access.ownerId,
        )
        .run();
    } else
      return json({ error: "Acción de Ads Intelligence no disponible." }, 400);
    return json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}

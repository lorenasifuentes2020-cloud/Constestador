-- Ads Intelligence is intentionally isolated from the workspace JSON. Existing stores,
-- products and orders keep their current identifiers and are validated by the application.
CREATE TABLE `ads_product_cost_versions` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_owner_id` text NOT NULL,
  `store_id` text NOT NULL,
  `product_id` text NOT NULL,
  `effective_from` text NOT NULL,
  `effective_to` text,
  `purchase_cost` real DEFAULT 0 NOT NULL,
  `packaging_cost` real DEFAULT 0 NOT NULL,
  `shipping_cost` real DEFAULT 0 NOT NULL,
  `payment_fee` real DEFAULT 0 NOT NULL,
  `extra_variable_cost` real DEFAULT 0 NOT NULL,
  `return_cost` real DEFAULT 0 NOT NULL,
  `target_cpa` real,
  `currency` text DEFAULT 'PEN' NOT NULL,
  `notes` text DEFAULT '' NOT NULL,
  `created_by` text NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`workspace_owner_id`) REFERENCES `workspaces`(`owner_id`) ON UPDATE no action ON DELETE cascade
);
CREATE INDEX `ads_cost_owner_product_effective_idx` ON `ads_product_cost_versions` (`workspace_owner_id`,`store_id`,`product_id`,`effective_from`);
CREATE TABLE `ads_campaigns` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_owner_id` text NOT NULL,
  `store_id` text NOT NULL,
  `meta_account_id` text,
  `meta_campaign_id` text,
  `name` text NOT NULL,
  `objective` text DEFAULT '' NOT NULL,
  `status` text DEFAULT 'MANUAL' NOT NULL,
  `effective_status` text DEFAULT 'MANUAL' NOT NULL,
  `daily_budget` real,
  `lifetime_budget` real,
  `currency` text DEFAULT 'PEN' NOT NULL,
  `source` text DEFAULT 'manual' NOT NULL,
  `last_meta_update_at` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`workspace_owner_id`) REFERENCES `workspaces`(`owner_id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `ads_campaigns_meta_unique` ON `ads_campaigns` (`workspace_owner_id`,`store_id`,`meta_account_id`,`meta_campaign_id`);
CREATE INDEX `ads_campaigns_owner_store_idx` ON `ads_campaigns` (`workspace_owner_id`,`store_id`,`updated_at`);
CREATE TABLE `ads_campaign_product_links` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_owner_id` text NOT NULL,
  `campaign_id` text NOT NULL,
  `product_id` text NOT NULL,
  `allocation_weight` real,
  `attribution_rule` text DEFAULT 'manual' NOT NULL,
  `active_from` text NOT NULL,
  `active_to` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`campaign_id`) REFERENCES `ads_campaigns`(`id`) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (`workspace_owner_id`) REFERENCES `workspaces`(`owner_id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `ads_campaign_product_active_unique` ON `ads_campaign_product_links` (`campaign_id`,`product_id`,`active_from`);
CREATE TABLE `ads_daily_sales_entries` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_owner_id` text NOT NULL,
  `store_id` text NOT NULL,
  `campaign_id` text,
  `product_id` text NOT NULL,
  `order_id` text,
  `entry_date` text NOT NULL,
  `units` integer DEFAULT 0 NOT NULL,
  `paid_units` integer DEFAULT 0 NOT NULL,
  `canceled_units` integer DEFAULT 0 NOT NULL,
  `unit_price` real DEFAULT 0 NOT NULL,
  `collected_revenue` real DEFAULT 0 NOT NULL,
  `refund_amount` real DEFAULT 0 NOT NULL,
  `extra_cost` real DEFAULT 0 NOT NULL,
  `cost_snapshot_json` text NOT NULL,
  `attribution_source` text DEFAULT 'unknown' NOT NULL,
  `attribution_confidence` text DEFAULT 'manual' NOT NULL,
  `notes` text DEFAULT '' NOT NULL,
  `dedupe_key` text NOT NULL,
  `created_by` text NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`campaign_id`) REFERENCES `ads_campaigns`(`id`) ON UPDATE no action ON DELETE set null,
  FOREIGN KEY (`workspace_owner_id`) REFERENCES `workspaces`(`owner_id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `ads_daily_sales_order_unique` ON `ads_daily_sales_entries` (`workspace_owner_id`,`order_id`);
CREATE UNIQUE INDEX `ads_daily_sales_dedupe_unique` ON `ads_daily_sales_entries` (`workspace_owner_id`,`dedupe_key`);
CREATE INDEX `ads_daily_sales_owner_store_date_idx` ON `ads_daily_sales_entries` (`workspace_owner_id`,`store_id`,`entry_date`);
CREATE TABLE `ads_meta_connections` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_owner_id` text NOT NULL,
  `store_id` text NOT NULL,
  `credential_secret_ref` text NOT NULL,
  `status` text DEFAULT 'disconnected' NOT NULL,
  `scopes` text DEFAULT 'ads_read' NOT NULL,
  `last_sync_at` text,
  `last_error` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`workspace_owner_id`) REFERENCES `workspaces`(`owner_id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `ads_meta_connections_owner_store_unique` ON `ads_meta_connections` (`workspace_owner_id`,`store_id`);
CREATE TABLE `ads_meta_ad_accounts` (
  `id` text PRIMARY KEY NOT NULL,
  `connection_id` text NOT NULL,
  `workspace_owner_id` text NOT NULL,
  `store_id` text NOT NULL,
  `meta_account_id` text NOT NULL,
  `name` text NOT NULL,
  `currency` text NOT NULL,
  `timezone_name` text DEFAULT '' NOT NULL,
  `account_status` text DEFAULT '' NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`connection_id`) REFERENCES `ads_meta_connections`(`id`) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (`workspace_owner_id`) REFERENCES `workspaces`(`owner_id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `ads_meta_account_unique` ON `ads_meta_ad_accounts` (`workspace_owner_id`,`store_id`,`meta_account_id`);
CREATE TABLE `ads_meta_insights_daily` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_owner_id` text NOT NULL,
  `store_id` text NOT NULL,
  `meta_account_id` text NOT NULL,
  `entity_level` text NOT NULL,
  `entity_id` text NOT NULL,
  `metric_date` text NOT NULL,
  `attribution_signature` text DEFAULT 'default' NOT NULL,
  `spend` real DEFAULT 0 NOT NULL,
  `impressions` integer DEFAULT 0 NOT NULL,
  `reach` integer DEFAULT 0 NOT NULL,
  `clicks` integer DEFAULT 0 NOT NULL,
  `ctr` real,
  `cpc` real,
  `cpm` real,
  `message_actions` real,
  `raw_normalized_json` text NOT NULL,
  `synced_at` text NOT NULL,
  FOREIGN KEY (`workspace_owner_id`) REFERENCES `workspaces`(`owner_id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX `ads_insights_daily_unique` ON `ads_meta_insights_daily` (`workspace_owner_id`,`meta_account_id`,`entity_level`,`entity_id`,`metric_date`,`attribution_signature`);
CREATE INDEX `ads_insights_store_date_idx` ON `ads_meta_insights_daily` (`workspace_owner_id`,`store_id`,`metric_date`);
CREATE TABLE `ads_alerts` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_owner_id` text NOT NULL,
  `store_id` text NOT NULL,
  `campaign_id` text,
  `type` text NOT NULL,
  `severity` text NOT NULL,
  `evaluation_window` text NOT NULL,
  `evidence_json` text NOT NULL,
  `recommended_action` text NOT NULL,
  `status` text DEFAULT 'open' NOT NULL,
  `acknowledged_at` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`campaign_id`) REFERENCES `ads_campaigns`(`id`) ON UPDATE no action ON DELETE set null,
  FOREIGN KEY (`workspace_owner_id`) REFERENCES `workspaces`(`owner_id`) ON UPDATE no action ON DELETE cascade
);
CREATE INDEX `ads_alerts_owner_store_status_idx` ON `ads_alerts` (`workspace_owner_id`,`store_id`,`status`,`updated_at`);
CREATE TABLE `ads_sync_jobs` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_owner_id` text NOT NULL,
  `store_id` text NOT NULL,
  `source` text NOT NULL,
  `status` text NOT NULL,
  `started_at` text NOT NULL,
  `finished_at` text,
  `error` text,
  `details_json` text DEFAULT '{}' NOT NULL,
  FOREIGN KEY (`workspace_owner_id`) REFERENCES `workspaces`(`owner_id`) ON UPDATE no action ON DELETE cascade
);
CREATE INDEX `ads_sync_jobs_owner_store_started_idx` ON `ads_sync_jobs` (`workspace_owner_id`,`store_id`,`started_at`);

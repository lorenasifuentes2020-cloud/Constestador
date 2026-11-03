declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    GEMINI_API_KEY?: string;
    GEMINI_MODEL?: string;
    ANTHROPIC_API_KEY?: string;
    ANTHROPIC_MODEL?: string;
    NEXO_OPENAI_API_KEY?: string;
    NEXO_OPENAI_MODEL?: string;
    WHATSAPP_ACCESS_TOKEN?: string;
    WHATSAPP_APP_SECRET?: string;
    WHATSAPP_VERIFY_TOKEN?: string;
    WHATSAPP_GRAPH_VERSION?: string;
    /** Server-only token with Meta Marketing API ads_read permission. Never expose in the UI. */
    META_MARKETING_ACCESS_TOKEN?: string;
    META_MARKETING_GRAPH_VERSION?: string;
    /** Optional comma-separated allow-list of ad account IDs, without the act_ prefix. */
    META_MARKETING_AD_ACCOUNT_IDS?: string;
    NEXO_ADMIN_PASSWORD?: string;
    NEXO_ADMIN_EMAIL?: string;
    NEXO_OWNER_ID?: string;
  }
}

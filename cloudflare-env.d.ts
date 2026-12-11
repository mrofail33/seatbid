declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    SEATBID_REPORT_TOKEN?: string;
    BUCKET?: R2Bucket;
  }
}

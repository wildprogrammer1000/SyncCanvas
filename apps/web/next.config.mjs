export default {
  // Public ownership tokens must also be available to dynamically rendered pages.
  env: {
    GOOGLE_SITE_VERIFICATION: process.env.GOOGLE_SITE_VERIFICATION || "",
    NAVER_SITE_VERIFICATION: process.env.NAVER_SITE_VERIFICATION || "",
  },
  output: process.env.STANDALONE === "1" ? "standalone" : undefined,
};

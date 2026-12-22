/** Who can join, and how. Environment variables with the names shown on the right win over these. */
export const santaConfig = {
  /** People can join with an email on any of these domains. */
  allowedDomains: ['momentum91.com', 'devx.work'], // ALLOWED_EMAIL_DOMAIN
  /** The admin signs in with this ID and the password in ADMIN_PASSWORD. Never write the password here. */
  adminId: 'admin', // ADMIN_ID
  /** Shown on the form for adding a gift. It is a guideline: the app doesn't ask for prices. */
  budget: '₹500 to ₹1,000',
};

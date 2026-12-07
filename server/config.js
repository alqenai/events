// All runtime settings. Secrets come from environment variables (Hostinger), never from the repo.
module.exports = {
  port: Number(process.env.PORT) || 3000,
  dashboardApiUrl: (process.env.DASHBOARD_API_URL || '').replace(/\/$/, ''),
  dashboardApiKey: process.env.DASHBOARD_API_KEY || '',

  // Placeholder packages by guest count. Prices/staff are TBD until Ali shares details;
  // eventually these should come from the dashboard API.
  packages: [
    { guests: 100, staff: 1, price: null },
    { guests: 200, staff: 2, price: null },
    { guests: 300, staff: 2, price: null },
    { guests: 400, staff: 3, price: null },
    { guests: 500, staff: 3, price: null },
  ],
};

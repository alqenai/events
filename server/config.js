// All runtime settings. Secrets and prices come from environment variables (Hostinger), never from the repo:
// this repository is public.
const os = require('os');
const path = require('path');

const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

module.exports = {
  port: Number(process.env.PORT) || 3000,

  // dash.cavaraty.com owns bookings: /bookings, /availability, /quote under this URL.
  dashboardApiUrl: (process.env.DASHBOARD_API_URL || '').replace(/\/$/, ''),
  dashboardApiKey: process.env.EVENTS_API_KEY || '',

  // Used only when the dashboard cannot be reached. Internal: the site only ever shows totals.
  coverPrice: num(process.env.EVENTS_COVER_PRICE, null),

  deposit: num(process.env.EVENTS_DEPOSIT, 100),
  coversPerDay: num(process.env.EVENTS_COVERS, 500),
  minGuests: num(process.env.EVENTS_MIN_GUESTS, 50),
  maxGuests: num(process.env.EVENTS_MAX_GUESTS, 500),
  extraStaffPrice: num(process.env.EVENTS_EXTRA_STAFF_PRICE, 30),
  // e-invitations package: guests up to -> total KD (Ali, 7 Dec 2026); the dashboard's prices win when it answers
  invitePrices: { 100: 45, 200: 70, 300: 95, 400: 120, 500: 145 },
  /* optional extras on the invitations (Ali, 7 Dec 2026): our team scans the guests' QR at the door (invitations
     alone; with the covering it is free) and we enter the guests' numbers and follow up for the host */
  doorScanPrice: num(process.env.EVENTS_DOOR_SCAN_PRICE, 30),
  guestCarePrice: num(process.env.EVENTS_GUEST_CARE_PRICE, 15),
  maxExtraStaff: num(process.env.EVENTS_MAX_EXTRA_STAFF, 4),

  // Bookings that could not reach the dashboard wait here and are sent again later.
  dataDir: process.env.DATA_DIR || path.join(os.homedir(), 'cavaraty-events-data'),

  // Public contact details, shown on the site only when set.
  contact: {
    whatsapp: (process.env.CONTACT_WHATSAPP || '').replace(/[^\d]/g, ''),
    phone: process.env.CONTACT_PHONE || '',
    email: process.env.CONTACT_EMAIL || '',
    instagram: (process.env.CONTACT_INSTAGRAM || '').replace(/^@/, ''),
  },
};

# 🇮🇳 CitizenConnect

> **Crowdsourced Civic Issue Reporting, Intelligent Authority Routing & Resolution System for India**

CitizenConnect is an open civic technology web platform built for Indian cities and rural municipalities. It allows citizens to report public problems (potholes, garbage, water leaks, dark streetlights), automatically resolves the responsible municipal corporation or public utility based on their Indian PIN code, dispatches structured complaints to verified authorities, and tracks real-time resolution timelines.

---

## 📌 Key Capabilities

- **Intelligent Authority Routing**: Correlates the citizen's 6-digit Indian PIN code, city, and problem category to automatically identify the responsible civic body (e.g., MCD, BBMP, BMC, PWD, Jal Board, or DISCOM).
- **Location Detection & Leaflet Maps**: Uses device GPS and OpenStreetMap reverse geocoding to auto-extract the PIN code, landmark, and coordinates with an interactive draggable pin.
- **Structured Complaint Emails**: Prepares structured, legally framed grievance notices with reference IDs, coordinates, and photo links dispatched via secure Supabase Edge Functions.
- **Centralized Citizen Dashboard**: Live personal dashboard displaying status changes (Submitted &rarr; Acknowledged &rarr; In Progress &rarr; Resolved), email dispatch logs, and resolution notes.
- **Public Issues Explorer & Community Support**: A public map and list allowing neighbors to explore local complaints and upvote ("Support") existing issues to elevate priority instead of submitting duplicates.
- **Administrative Redressal Console**: Role-restricted console for grievance officers to inspect incoming complaints, log department work orders, and manage authority directory records.
- **Privacy by Design**: Automatically redacts citizen contact numbers, personal emails, and exact home addresses on public feeds.

---

## 🛠️ Technology Stack (100% Free Tier & Zero Framework Dependencies)

The application is built in strict adherence to pure web standards without bloated frameworks:

| Layer | Technology | Cost / Tier |
| :--- | :--- | :--- |
| **Frontend** | Vanilla HTML5, Responsive CSS3 (Flexbox/Grid), JavaScript (ES6+) | 100% Free |
| **Icons & Fonts** | FontAwesome 6.4.0 & Google Fonts (Plus Jakarta Sans / Inter) | Free |
| **Mapping** | [Leaflet.js](https://leafletjs.com/) with OpenStreetMap tiles | Free / Open Source |
| **Geocoding** | OpenStreetMap [Nominatim API](https://nominatim.org/) | Free (under standard usage limits) |
| **Database & Auth** | [Supabase](https://supabase.com/) PostgreSQL with Row Level Security (RLS) | Free Tier (500MB DB, 50,000 MAU) |
| **File Storage** | Supabase Storage (`issue-evidence` bucket) | Free Tier (1GB storage) |
| **Email Delivery** | Supabase Edge Functions with [Resend](https://resend.com/) or client mailto fallback | Free Tier (3,000 emails/mo on Resend) |
| **Hosting** | GitHub Pages or Cloudflare Pages | Free |

---

## 📂 Project Structure

```text
CitizenConnect/
├── css/
│   └── style.css                   # Global civic design system & responsive styling tokens
├── js/
│   ├── config.js                   # Central Supabase & API configuration
│   ├── utils.js                    # Sanitization, PIN validation, formatting & PII redaction
│   ├── auth.js                     # Unified authentication, session guard & role management
│   ├── routing.js                  # Indian municipal authority directory & routing engine
│   └── api.js                      # Supabase database operations, upvoting & email dispatch
├── supabase/
│   ├── schema.sql                  # PostgreSQL tables, triggers, indexes & RLS security policies
│   ├── seed.sql                    # Seed data for verified Indian municipal corporations & boards
│   └── functions/
│       └── send-complaint-email/
│           └── index.ts            # Secure Edge Function for structured email dispatch
├── index.html                      # Modern landing page with metrics, categories & search
├── login.html                      # Citizen sign-in, registration, and password reset
├── signup.html                     # Forwarder to unified registration interface
├── dashboard.html                  # Centralized citizen complaint tracker & metrics
├── report-issue.html               # 6-step complaint wizard with GPS, Leaflet map & evidence
├── public-explorer.html            # Public map explorer with locality search & community upvotes
├── view-issues.html                # Forwarder to public-explorer.html
├── issue-details.html              # Individual complaint tracking page & audit timeline
├── admin-login.html                # Municipal authority officer sign-in portal
├── admin-signup.html               # Admin onboarding guidance (no client passkeys)
├── admin-dashboard.html            # Authority console: status updater, notes, directory editor
├── profile.html                    # Citizen profile details & contact management
├── settings.html                   # Account security, password updates, and notifications
├── help.html                       # Civic emergency helplines, FAQ & data privacy rights
├── logout.html                     # Safe session termination without redirect loops
├── .env.example                    # Environment configuration template (placeholders only)
├── .gitignore                      # Excludes secrets, local environment files & logs
└── README.md                       # Comprehensive project documentation
```

---

## 🚀 Setup & Installation Guide

### Step 1: Clone the Repository
```bash
git clone https://github.com/ankitrajqqq-rgb/CitizenConnect.git
cd CitizenConnect
```

### Step 2: Configure Supabase Database
1. Create a free project at [supabase.com](https://supabase.com/).
2. In the **SQL Editor** of your Supabase dashboard:
   - Run the contents of [`supabase/schema.sql`](file:///c:/Users/ankit/Documents/CitizenConnect/supabase/schema.sql) to create the `profiles`, `authorities`, `reports`, `report_status_history`, `report_support`, and `email_delivery_logs` tables with complete **Row Level Security (RLS)**.
   - Run the contents of [`supabase/seed.sql`](file:///c:/Users/ankit/Documents/CitizenConnect/supabase/seed.sql) to populate initial verified Indian civic bodies (Delhi MCD/DJB/PWD, Bengaluru BBMP/BWSSB/BESCOM, Mumbai BMC, Hyderabad GHMC, Chennai GCC, Kolkata KMC, Patna PMC, Pune PMC, etc.).
3. Under **Authentication > URL Configuration**:
   - Set **Site URL** to your hosting URL or `http://localhost:5500` (for local development).

### Step 3: Update Client Configuration
Open [`js/config.js`](file:///c:/Users/ankit/Documents/CitizenConnect/js/config.js) and verify your public Supabase URL and Anonymous Public Key:
```javascript
const CONFIG = {
  SUPABASE_URL: "https://your-project.supabase.co",
  SUPABASE_ANON_KEY: "your-anon-key",
  ...
};
```
*(Note: Never expose the `service_role` secret key in `config.js` or any frontend file!)*

### Step 4: Run Locally
Because CitizenConnect is built using pure HTML, CSS, and Vanilla JavaScript, you do not need Node.js or `npm install`. You can run it with any standard HTTP server:

```bash
# Option A: Python 3 built-in server
python -m http.server 5500

# Option B: VS Code Live Server extension
# Right click on index.html -> "Open with Live Server"

# Option C: npx serve
npx -y serve .
```
Visit `http://localhost:5500` in your web browser.

---

## 🏛️ How Authority Routing Works

When a citizen reports an issue in [report-issue.html](file:///c:/Users/ankit/Documents/CitizenConnect/report-issue.html):
1. **PIN Code Matching**: The routing engine inspects the first 3 digits of the Indian PIN code (e.g., `110xxx` for Delhi, `560xxx` for Bengaluru, `400xxx` for Mumbai).
2. **Category Specialization**:
   - **Water Supply & Leakage**: Routed to local water boards (e.g., Delhi Jal Board, Bangalore BWSSB).
   - **Roads & Potholes**: Routed to municipal corporations for colony roads or state PWD for arterial highways.
   - **Garbage & Sanitation**: Routed to Municipal Solid Waste Management divisions.
   - **Electricity**: Routed to State Electricity Distribution Companies (DISCOMs like BESCOM).
3. **Fallback Matching**: If an exact municipal record does not exist for a rural or unindexed PIN code, it automatically routes to the **CPGRAMS Central Grievance Cell** or **Swachh Bharat Urban** portal.
4. **Citizen Review**: The citizen is shown exactly why the authority was selected, their official portal, and can choose an alternative department before submitting.

---

## 📧 Email Delivery Options

1. **Automated Server Dispatch via Supabase Edge Function**:
   - Deploy [`supabase/functions/send-complaint-email`](file:///c:/Users/ankit/Documents/CitizenConnect/supabase/functions/send-complaint-email/index.ts).
   - Set the free-tier Resend secret:
     ```bash
     supabase secrets set RESEND_API_KEY=re_your_api_key
     supabase functions deploy send-complaint-email
     ```
2. **Graceful Client Fallback**:
   - If the Edge Function is unconfigured, CitizenConnect automatically creates a pre-formatted **mailto draft** containing the structured reference code, coordinates, and complaint text, ensuring zero disruption.

---

## 🔐 Security & Access Control

- **Server-Enforced Roles**: Administrator privileges are verified in Supabase PostgreSQL via the `profiles` table. Modifying `localStorage` in browser dev tools will **not** grant administrative access.
- **Row Level Security (RLS)**: Enforces that citizens can only read their own non-public records and cannot manipulate complaint statuses.
- **XSS Prevention**: User inputs rendered on dynamic feeds are sanitized via [`Utils.escapeHtml()`](file:///c:/Users/ankit/Documents/CitizenConnect/js/utils.js).
- **Public Redaction**: Names and exact coordinates are generalized on public explorers to prevent doxxing.

---

## 🌐 Deploying to GitHub Pages / Cloudflare Pages

1. Push your repository to GitHub.
2. In GitHub repository settings:
   - Navigate to **Pages** &rarr; **Source**: Select `Deploy from a branch` &rarr; Branch: `main` / `root`.
   - Click **Save**.
3. Your platform will be live globally at `https://<username>.github.io/<repo>/`!

---

**Developed for Smart India Hackathon (SIH)** | Open Civic Technology Platform for India

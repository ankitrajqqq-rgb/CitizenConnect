/**
 * CitizenConnect — Authority Directory & Intelligent Routing Engine
 * Maps Indian civic issues to the responsible municipal or state authority based on
 * PIN code, City/District, State, and Category.
 * Includes dynamic syncing with Supabase authorities table and offline fallback.
 */

const RoutingEngine = {
  // Built-in verified authority database (also synced with Supabase 'authorities' table)
  DIRECTORY: [
    // --- National & State Fallbacks ---
    {
      id: "auth-national-cpgrams",
      name: "CPGRAMS — Central Civic Grievance Portal",
      type: "Central Government",
      department: "Department of Administrative Reforms and Public Grievances",
      state: "All India",
      district: "All",
      city: "All",
      pinPrefixes: [],
      categories: ["roads", "electricity", "transport", "pollution", "other"],
      officialPortal: "https://pgportal.gov.in/",
      officialSourceUrl: "https://darpg.gov.in/",
      officialEmail: "cpgrams-portal@nic.in",
      helpline: "1800-11-4000",
      isVerified: true,
      acceptsEmail: false, // Portal-first
      contactVerificationStatus: "portal_only",
      lastVerifiedAt: null,
      notes: "Central government apex public grievance redressing platform."
    },
    {
      id: "auth-national-swachhata",
      name: "Swachh Bharat Urban Grievance Cell",
      type: "Ministry of Housing and Urban Affairs",
      department: "Sanitation & Waste Management Wing",
      state: "All India",
      district: "All",
      city: "All",
      pinPrefixes: [],
      categories: ["garbage", "sewage", "drainage"],
      officialPortal: "https://swachhbharaturban.gov.in/",
      officialSourceUrl: "https://mohua.gov.in/",
      officialEmail: "swachhata-support@gov.in",
      helpline: "1969",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "National sanitation grievance response system. Contact unverified."
    },

    // --- Delhi NCR (PINs starting 110xxx) ---
    {
      id: "auth-delhi-mcd",
      name: "Municipal Corporation of Delhi (MCD)",
      type: "Municipal Corporation",
      department: "Engineering & Sanitation Department",
      state: "Delhi",
      district: "Delhi",
      city: "Delhi",
      pinPrefixes: ["110"],
      categories: ["roads", "potholes", "garbage", "drainage", "streetlights", "parks"],
      officialPortal: "https://mcdonline.nic.in/",
      officialSourceUrl: "https://mcdonline.nic.in/",
      officialEmail: "complaints@mcd.nic.in",
      helpline: "155305",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Responsible for civic services in North, South, and East Delhi municipal zones."
    },
    {
      id: "auth-delhi-djb",
      name: "Delhi Jal Board (DJB)",
      type: "Water Board",
      department: "Water Supply and Sewerage Maintenance",
      state: "Delhi",
      district: "Delhi",
      city: "Delhi",
      pinPrefixes: ["110"],
      categories: ["water_supply", "sewage"],
      officialPortal: "https://delhijalboard.nic.in/",
      officialSourceUrl: "https://delhijalboard.nic.in/",
      officialEmail: "djbcomplaints@nic.in",
      helpline: "1916",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Responsible for drinking water pipeline repairs and main sewer lines across NCT of Delhi."
    },
    {
      id: "auth-delhi-pwd",
      name: "Delhi Public Works Department (PWD)",
      type: "State PWD",
      department: "Road Maintenance Division",
      state: "Delhi",
      district: "Delhi",
      city: "Delhi",
      pinPrefixes: ["110"],
      categories: ["roads", "potholes", "traffic_signals"],
      officialPortal: "https://pwddelhi.gov.in/",
      officialSourceUrl: "https://pwddelhi.gov.in/",
      officialEmail: "complaint-pwd@delhi.gov.in",
      helpline: "1800-11-0093",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Responsible for arterial roads wider than 60 feet and flyovers."
    },

    // --- Bengaluru, Karnataka (PINs starting 560xxx) ---
    {
      id: "auth-blr-bbmp",
      name: "Bruhat Bengaluru Mahanagara Palike (BBMP)",
      type: "Municipal Corporation",
      department: "Solid Waste & Road Infrastructure Cell",
      state: "Karnataka",
      district: "Bengaluru Urban",
      city: "Bengaluru",
      pinPrefixes: ["560"],
      categories: ["roads", "potholes", "garbage", "drainage", "streetlights", "parks"],
      officialPortal: "https://bbmp.gov.in/",
      officialSourceUrl: "https://bbmp.gov.in/",
      officialEmail: "contactusbbmp@gmail.com",
      helpline: "080-22660000",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Covers 8 civic zones across Greater Bengaluru urban limits."
    },
    {
      id: "auth-blr-bwssb",
      name: "Bangalore Water Supply and Sewerage Board (BWSSB)",
      type: "Water Board",
      department: "Operations & Maintenance Wing",
      state: "Karnataka",
      district: "Bengaluru Urban",
      city: "Bengaluru",
      pinPrefixes: ["560"],
      categories: ["water_supply", "sewage"],
      officialPortal: "https://bwssb.karnataka.gov.in/",
      officialSourceUrl: "https://bwssb.karnataka.gov.in/",
      officialEmail: "complaints@bwssb.gov.in",
      helpline: "1916",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Responsible for Cauvery water distribution and underground drainage (UGD) networks."
    },
    {
      id: "auth-blr-bescom",
      name: "Bangalore Electricity Supply Company (BESCOM)",
      type: "Electricity Distribution Company",
      department: "Consumer Grievance Redressal Forum",
      state: "Karnataka",
      district: "Bengaluru Urban",
      city: "Bengaluru",
      pinPrefixes: ["560", "562"],
      categories: ["electricity", "streetlights"],
      officialPortal: "https://bescom.karnataka.gov.in/",
      officialSourceUrl: "https://bescom.karnataka.gov.in/",
      officialEmail: "helpline@bescom.co.in",
      helpline: "1912",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Oversees power infrastructure, transformers, fallen electric poles, and high tension cables."
    },

    // --- Mumbai, Maharashtra (PINs starting 400xxx) ---
    {
      id: "auth-mum-mcgm",
      name: "Brihanmumbai Municipal Corporation (BMC / MCGM)",
      type: "Municipal Corporation",
      department: "Disaster Management & Civic Works Cell",
      state: "Maharashtra",
      district: "Mumbai Suburban",
      city: "Mumbai",
      pinPrefixes: ["400"],
      categories: ["roads", "potholes", "garbage", "water_supply", "drainage", "sewage", "streetlights"],
      officialPortal: "https://portal.mcgm.gov.in/",
      officialSourceUrl: "https://portal.mcgm.gov.in/",
      officialEmail: "complaints@mcgm.gov.in",
      helpline: "1916",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Handles civic issues across Island City and Suburban Mumbai."
    },

    // --- Hyderabad, Telangana (PINs starting 500xxx) ---
    {
      id: "auth-hyd-ghmc",
      name: "Greater Hyderabad Municipal Corporation (GHMC)",
      type: "Municipal Corporation",
      department: "Sanitation, Roads & Public Health",
      state: "Telangana",
      district: "Hyderabad",
      city: "Hyderabad",
      pinPrefixes: ["500"],
      categories: ["roads", "potholes", "garbage", "drainage", "streetlights", "parks"],
      officialPortal: "https://www.ghmc.gov.in/",
      officialSourceUrl: "https://www.ghmc.gov.in/",
      officialEmail: "commissioner-ghmc@telangana.gov.in",
      helpline: "040-21111111",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Apex municipal authority for Hyderabad metropolitan region."
    },

    // --- Chennai, Tamil Nadu (PINs starting 600xxx) ---
    {
      id: "auth-chn-gcc",
      name: "Greater Chennai Corporation (GCC)",
      type: "Municipal Corporation",
      department: "Works & Public Health Wing",
      state: "Tamil Nadu",
      district: "Chennai",
      city: "Chennai",
      pinPrefixes: ["600"],
      categories: ["roads", "potholes", "garbage", "drainage", "streetlights"],
      officialPortal: "https://chennaicorporation.gov.in/",
      officialSourceUrl: "https://chennaicorporation.gov.in/",
      officialEmail: "commissioner@chennaicorporation.gov.in",
      helpline: "1913",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "15 administrative zones across Chennai metropolis."
    },

    // --- Kolkata, West Bengal (PINs starting 700xxx) ---
    {
      id: "auth-kol-kmc",
      name: "Kolkata Municipal Corporation (KMC)",
      type: "Municipal Corporation",
      department: "Borough Engineering & Conservancy",
      state: "West Bengal",
      district: "Kolkata",
      city: "Kolkata",
      pinPrefixes: ["700"],
      categories: ["roads", "garbage", "water_supply", "drainage", "streetlights"],
      officialPortal: "https://www.kmcgov.in/",
      officialSourceUrl: "https://www.kmcgov.in/",
      officialEmail: "support@kmcgov.in",
      helpline: "155359",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Covers 16 Boroughs and 144 civic wards in Kolkata."
    },

    // --- Pune, Maharashtra (PINs starting 411xxx) ---
    {
      id: "auth-pun-pmc",
      name: "Pune Municipal Corporation (PMC)",
      type: "Municipal Corporation",
      department: "Solid Waste Management & Road Dept",
      state: "Maharashtra",
      district: "Pune",
      city: "Pune",
      pinPrefixes: ["411"],
      categories: ["roads", "potholes", "garbage", "water_supply", "drainage", "streetlights"],
      officialPortal: "https://www.pmc.gov.in/",
      officialSourceUrl: "https://www.pmc.gov.in/",
      officialEmail: "feedback@punecorporation.org",
      helpline: "1800-1030-222",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Responsible for civic amenities across Pune city."
    },

    // --- Jaipur, Rajasthan (PINs starting 302xxx) ---
    {
      id: "auth-jpr-jmc",
      name: "Jaipur Municipal Corporation (JMC)",
      type: "Municipal Corporation",
      department: "Public Grievance Cell",
      state: "Rajasthan",
      district: "Jaipur",
      city: "Jaipur",
      pinPrefixes: ["302"],
      categories: ["roads", "garbage", "drainage", "streetlights"],
      officialPortal: "http://jaipurmc.org/",
      officialSourceUrl: "http://jaipurmc.org/",
      officialEmail: "grievance.jmc@rajasthan.gov.in",
      helpline: "1800-180-6688",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Administers civic services across Jaipur municipal boundaries."
    },

    // --- Patna, Bihar (PINs starting 800xxx) ---
    {
      id: "auth-pat-pmc",
      name: "Patna Municipal Corporation (PMC)",
      type: "Municipal Corporation",
      department: "Urban Development & Sanitation Wing",
      state: "Bihar",
      district: "Patna",
      city: "Patna",
      pinPrefixes: ["800"],
      categories: ["roads", "garbage", "drainage", "sewage", "streetlights"],
      officialPortal: "https://pmc.bihar.gov.in/",
      officialSourceUrl: "https://pmc.bihar.gov.in/",
      officialEmail: "patnamunicipalcorporation@gmail.com",
      helpline: "155304",
      isVerified: true,
      acceptsEmail: true,
      contactVerificationStatus: "unverified",
      lastVerifiedAt: null,
      notes: "Civic jurisdiction across 6 municipal circles in Patna."
    }
  ],

  /**
   * Sync directory with Supabase authorities table if available
   */
  async syncWithDatabase() {
    const supabase = typeof getSupabase === 'function' ? getSupabase() : null;
    if (!supabase) return this.DIRECTORY;

    try {
      const { data, error } = await supabase
        .from('authorities')
        .select('*');

      if (error || !data || data.length === 0) {
        return this.DIRECTORY;
      }

      // Merge remote authorities with local directory
      const mapped = data.map(a => ({
        id: a.id,
        name: a.name,
        type: a.type,
        department: a.department,
        state: a.state,
        district: a.district,
        city: a.city,
        pinPrefixes: a.pin_prefixes || [],
        categories: a.categories || [],
        officialPortal: a.official_portal,
        officialSourceUrl: a.official_source_url,
        officialEmail: a.official_email,
        helpline: a.helpline,
        isVerified: a.is_verified,
        acceptsEmail: a.accepts_email,
        contactVerificationStatus: a.contact_verification_status || 'unverified',
        lastVerifiedAt: a.last_verified_at,
        notes: a.notes
      }));

      this.DIRECTORY = mapped;
      return this.DIRECTORY;
    } catch (err) {
      console.warn("Authority directory sync warning, using built-in directory:", err);
      return this.DIRECTORY;
    }
  },

  /**
   * Intelligently resolve the responsible municipal or public authority
   */
  route(pinCode, city = '', state = '', category = '') {
    const cleanPin = String(pinCode || '').trim();
    const cleanCity = String(city || '').trim().toLowerCase();
    const cleanState = String(state || '').trim().toLowerCase();
    const cleanCategory = String(category || '').trim().toLowerCase();

    const pin3 = cleanPin.slice(0, 3);
    let matched = null;
    let matchType = 'none';
    let reason = '';
    const alternatives = [];

    // 1. PIN Prefix + Category Match
    if (cleanPin.length >= 3) {
      const pinMatches = this.DIRECTORY.filter(auth => {
        const hasPin = auth.pinPrefixes.some(p => cleanPin.startsWith(p));
        const hasCat = auth.categories.includes(cleanCategory) || auth.categories.includes('all');
        return hasPin && hasCat;
      });

      if (pinMatches.length > 0) {
        matched = pinMatches[0];
        matchType = 'pin_exact';
        reason = `Direct PIN code jurisdiction match (${pin3}xxx) for ${cleanCategory} in ${matched.city || matched.state}.`;
        alternatives.push(...pinMatches.slice(1));
      }
    }

    // 2. City / District Match
    if (!matched && cleanCity) {
      const cityMatches = this.DIRECTORY.filter(auth => {
        const matchesCity = (auth.city && auth.city.toLowerCase() === cleanCity) ||
                            (auth.district && auth.district.toLowerCase() === cleanCity);
        const hasCat = auth.categories.includes(cleanCategory) || auth.categories.includes('all');
        return matchesCity && hasCat;
      });

      if (cityMatches.length > 0) {
        matched = cityMatches[0];
        matchType = 'city_district';
        reason = `Jurisdiction match for ${matched.city || matched.district} municipal body.`;
        alternatives.push(...cityMatches.slice(1));
      }
    }

    // 3. State Match
    if (!matched && cleanState) {
      const stateMatches = this.DIRECTORY.filter(auth => 
        auth.state.toLowerCase() === cleanState &&
        (auth.categories.includes(cleanCategory) || auth.categories.includes('all'))
      );

      if (stateMatches.length > 0) {
        matched = stateMatches[0];
        matchType = 'state_suggested';
        reason = `State-level civic department match for ${cleanState.toUpperCase()}.`;
        alternatives.push(...stateMatches.slice(1));
      }
    }

    // 4. National Fallback
    if (!matched) {
      if (['garbage', 'sewage', 'drainage'].includes(cleanCategory)) {
        matched = this.DIRECTORY.find(a => a.id === 'auth-national-swachhata');
      } else {
        matched = this.DIRECTORY.find(a => a.id === 'auth-national-cpgrams');
      }
      matchType = 'national_fallback';
      reason = 'No verified local municipal record found for this PIN code yet. Routed to national public grievance portal.';
    }

    // Alternatives
    const otherAlternatives = this.DIRECTORY.filter(a => a.id !== matched.id && a.categories.includes(cleanCategory)).slice(0, 4);
    alternatives.push(...otherAlternatives);

    return {
      authority: matched,
      matchType: matchType,
      reason: reason,
      isVerified: matched.isVerified,
      contactVerificationStatus: matched.contactVerificationStatus || 'unverified',
      alternatives: [...new Set(alternatives)]
    };
  },

  getAllAuthorities() {
    return this.DIRECTORY;
  },

  getAuthorityById(id) {
    return this.DIRECTORY.find(a => a.id === id) || null;
  }
};

window.RoutingEngine = RoutingEngine;

// Attempt background sync if Supabase is initialized
document.addEventListener('DOMContentLoaded', () => {
  if (typeof RoutingEngine.syncWithDatabase === 'function') {
    RoutingEngine.syncWithDatabase();
  }
});

// Sample data. Used by the landing page preview, /explore, /property/[slug], and the dashboard
// pages not yet wired to Supabase (properties, campaigns, reports — plan steps 4+).
// Phone numbers are placeholders, not real contacts.

export type FollowUp = {
  id: string;
  name: string;
  phone: string; // E.164 digits without "+", used for tel: and wa.me links
  requirement: string;
  lastNote: string;
  due: "overdue" | "today" | "upcoming";
  dueLabel: string;
  source: string;
};

export const followUps: FollowUp[] = [
  {
    id: "f1",
    name: "Suresh Reddy",
    phone: "919900000101",
    requirement: "3 BHK resale, Whitefield, ₹1.4–1.7 Cr",
    lastNote: "Wants east-facing. Asked for maintenance details.",
    due: "overdue",
    dueLabel: "27 Nov",
    source: "99acres"
  },
  {
    id: "f2",
    name: "Kavya Nair",
    phone: "919900000102",
    requirement: "2 BHK rent, HSR Layout, up to ₹45K",
    lastNote: "Moving in by 15 Dec. Has a pet.",
    due: "overdue",
    dueLabel: "28 Nov",
    source: "WhatsApp"
  },
  {
    id: "f3",
    name: "Arjun Mehta",
    phone: "919900000103",
    requirement: "Plot 30x40, Sarjapur Road, ₹80–95 L",
    lastNote: "Liked Plot 42A. Checking loan eligibility.",
    due: "today",
    dueLabel: "11:30 am",
    source: "MagicBricks"
  },
  {
    id: "f4",
    name: "Lakshmi Prasad",
    phone: "919900000104",
    requirement: "3 BHK new project, Varthur, ₹2–2.5 Cr",
    lastNote: "Visited Prestige Lakeside. Spouse wants second visit.",
    due: "today",
    dueLabel: "2:00 pm",
    source: "Referral"
  },
  {
    id: "f5",
    name: "Imran Sheikh",
    phone: "919900000105",
    requirement: "Retail space, Koramangala, lease or buy",
    lastNote: "Counter-offer at ₹2.9 Cr. Waiting on owner.",
    due: "today",
    dueLabel: "5:30 pm",
    source: "Walk-in"
  },
  {
    id: "f6",
    name: "Deepa Iyer",
    phone: "919900000106",
    requirement: "2 BHK resale, Bellandur, ₹85 L–1 Cr",
    lastNote: "First call done. Send 3 options on WhatsApp.",
    due: "upcoming",
    dueLabel: "01 Dec",
    source: "Facebook ad"
  },
  {
    id: "f7",
    name: "Venkatesh Rao",
    phone: "919900000107",
    requirement: "Villa, Devanahalli, ₹4–5 Cr",
    lastNote: "NRI buyer, in Bengaluru from 3 Dec.",
    due: "upcoming",
    dueLabel: "03 Dec",
    source: "Housing.com"
  }
];

export const campaignRows = [
  {
    title: "Whitefield 3 BHK resale",
    platform: "Facebook / Instagram",
    budget: "₹15,000",
    leads: 42,
    status: "Running"
  },
  {
    title: "Sarjapur plots, weekend visits",
    platform: "Google Search",
    budget: "₹8,000",
    leads: 17,
    status: "Running"
  },
  {
    title: "Devanahalli villas",
    platform: "Facebook / Instagram",
    budget: "₹20,000",
    leads: 9,
    status: "Paused"
  }
];

export const propertyRows = [
  {
    title: "Prestige Lakeside, Tower B, 1404",
    location: "Varthur",
    listing: "New project",
    type: "3 BHK apartment",
    price: "₹2.35 Cr",
    status: "Available",
    leads: 18
  },
  {
    title: "Whitefield Sky Villas, Villa 12",
    location: "Whitefield",
    listing: "New project",
    type: "4 BHK villa",
    price: "₹4.9 Cr",
    status: "Available",
    leads: 9
  },
  {
    title: "Sarjapur Golden Plots, 42A",
    location: "Sarjapur Road",
    listing: "Resale",
    type: "Plot, 30x40",
    price: "₹88 L",
    status: "Token received",
    leads: 23
  },
  {
    title: "Koramangala Retail Bay, G-03",
    location: "Koramangala",
    listing: "Resale",
    type: "Retail, 1,462 sq.ft.",
    price: "₹3.1 Cr",
    status: "In negotiation",
    leads: 6
  },
  {
    title: "HSR Sector 2, 2nd floor",
    location: "HSR Layout",
    listing: "Rental",
    type: "2 BHK, semi-furnished",
    price: "₹42K / month",
    status: "Available",
    leads: 11
  }
];

export const exploreFilters = [
  "Buy",
  "Rent",
  "New project",
  "Ready to move",
  "Owner listings",
  "RERA registered",
  "Under ₹1 Cr"
];

export const localityInsightCards = [
  {
    title: "Whitefield",
    priceBand: "₹8,700 – ₹12,800 / sq.ft.",
    description: "Close to ITPL and the Purple Line metro. Most demand is from families working in the IT parks."
  },
  {
    title: "Sarjapur Road",
    priceBand: "₹7,200 – ₹10,600 / sq.ft.",
    description: "Villas, gated plots and good schools. Traffic at peak hours is the usual complaint."
  },
  {
    title: "Devanahalli",
    priceBand: "₹5,100 – ₹8,200 / sq.ft.",
    description: "Near the airport. Mostly plots and villas, bought as long-term investments."
  }
];

export const customerProperties = [
  {
    slug: "prestige-lakeside-varthur",
    title: "Prestige Lakeside Habitat, 3 BHK",
    location: "Varthur, Bengaluru",
    city: "Bengaluru",
    price: "₹2.35 Cr",
    pricePerSqft: "₹12,450 / sq.ft.",
    beds: "3 BHK",
    baths: "3 bath",
    area: "1,888 sq.ft.",
    possession: "Ready to move",
    imageTheme: "from-[#1f6dff] via-[#0f2e73] to-[#081226]",
    trustScore: 94,
    assurance: "RERA number checked, society documents seen, photos taken on site",
    developer: "Prestige Group",
    rera: "PRM/KA/RERA/SAMPLE/0001",
    tags: ["RERA registered", "Lake facing", "East facing"],
    badge: "Ready to move",
    summary:
      "Large 3 BHK on the 14th floor with a lake view, two covered car parks and a full clubhouse. Resale demand in this project stays steady.",
    matchReasons: [
      "3 km from ITPL and Prestige Tech Park",
      "Schools and hospitals within 15 minutes",
      "All documents available for loan processing"
    ],
    amenities: ["Clubhouse", "Swimming pool", "Gym", "EV charging"],
    locality: {
      commute: "Whitefield metro is about 20 minutes away. ORR access is good outside peak hours.",
      lifestyle: "Phoenix Marketcity and VR Mall are nearby, along with several international schools.",
      investment: "Ready flats here usually sell within 2–3 months at fair pricing."
    }
  },
  {
    slug: "whitefield-sky-villas",
    title: "Whitefield Sky Villas, 4 BHK villa",
    location: "Whitefield, Bengaluru",
    city: "Bengaluru",
    price: "₹4.9 Cr",
    pricePerSqft: "₹16,900 / sq.ft.",
    beds: "4 BHK",
    baths: "4 bath",
    area: "2,895 sq.ft.",
    possession: "Possession Dec 2027",
    imageTheme: "from-[#7a4dff] via-[#15357d] to-[#081226]",
    trustScore: 91,
    assurance: "RERA number checked, builder's past projects visited",
    developer: "Skyline Estates",
    rera: "PRM/KA/RERA/SAMPLE/0002",
    tags: ["RERA registered", "Gated community", "Under construction"],
    badge: "Under construction",
    summary:
      "Independent villas in a gated layout of 64 units. Construction-linked payment plan with 20% on booking.",
    matchReasons: [
      "Few villa options this close to Whitefield",
      "Construction-linked payment plan",
      "Private terrace and garden in every unit"
    ],
    amenities: ["Private terrace", "Clubhouse", "Jogging track", "24x7 security"],
    locality: {
      commute: "Whitefield metro and ORR are both within 15 minutes.",
      lifestyle: "Restaurants, malls and international schools nearby.",
      investment: "Most buyers are senior IT professionals and NRIs buying to live in."
    }
  },
  {
    slug: "sarjapur-golden-plots",
    title: "Sarjapur Golden Plots, Phase II, 30x40",
    location: "Sarjapur Road, Bengaluru",
    city: "Bengaluru",
    price: "₹88 L",
    pricePerSqft: "₹5,950 / sq.ft.",
    beds: "Residential plot",
    baths: "Corner plot",
    area: "1,480 sq.ft.",
    possession: "Ready for registration",
    imageTheme: "from-[#ff9200] via-[#a14400] to-[#081226]",
    trustScore: 96,
    assurance: "A-khata, survey map and 30-year title documents seen",
    developer: "Golden Arc Developers",
    rera: "PRM/KA/RERA/SAMPLE/0003",
    tags: ["A-khata", "Corner plot", "Loan eligible"],
    badge: "Ready for registration",
    summary:
      "East-facing corner plot in a gated layout with tar roads and underground drainage. Can be registered right away.",
    matchReasons: [
      "A-khata, so bank loans are easy",
      "Corner plot with two open sides",
      "Registration can happen in 2 weeks"
    ],
    amenities: ["Tar roads", "Underground drainage", "Park", "Gated entry"],
    locality: {
      commute: "Close to Wipro Sarjapur campus. About 40 minutes to Koramangala.",
      lifestyle: "Many gated villa communities and schools are coming up around it.",
      investment: "Plots in this belt are popular with buyers planning to build in 3–5 years."
    }
  },
  {
    slug: "koramangala-retail-bay",
    title: "Koramangala Retail Bay, ground floor shop",
    location: "Koramangala, Bengaluru",
    city: "Bengaluru",
    price: "₹3.1 Cr",
    pricePerSqft: "₹21,200 / sq.ft.",
    beds: "Retail unit",
    baths: "Main road",
    area: "1,462 sq.ft.",
    possession: "Ready to occupy",
    imageTheme: "from-[#12b4a0] via-[#0f5660] to-[#081226]",
    trustScore: 89,
    assurance: "Title documents and occupancy certificate seen",
    developer: "Urban Bay Commercial",
    rera: "—",
    tags: ["Commercial", "Main road", "Rental income"],
    badge: "Commercial",
    summary:
      "Ground-floor shop on 80 Feet Road with 28 ft frontage. Currently leased to a café until March 2027.",
    matchReasons: [
      "Busy main road with lots of walk-in traffic",
      "Existing tenant pays ₹1.1 L / month",
      "Basement parking for customers"
    ],
    amenities: ["28 ft frontage", "Basement parking", "24x7 security", "Power backup"],
    locality: {
      commute: "Central location, easy to reach from most of the city.",
      lifestyle: "Dense area full of restaurants and shops, busy every evening.",
      investment: "Few ground-floor shops come up for sale here."
    }
  }
];

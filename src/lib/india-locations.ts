// States, union territories and their main cities, for the location pickers on web and Android.
// Shared with mobile/: keep this file free of imports.
// Brokers can still type a town that isn't listed; the list only suggests and spells consistently.

export type IndiaState = { code: string; name: string; cities: string[] };

/** `code` is the ISO 3166-2:IN subdivision code, which is also what Vercel sends as the visitor's region. */
export const INDIA_STATES: IndiaState[] = [
  { code: "AN", name: "Andaman and Nicobar Islands", cities: ["Port Blair"] },
  {
    code: "AP",
    name: "Andhra Pradesh",
    cities: ["Visakhapatnam", "Vijayawada", "Guntur", "Nellore", "Tirupati", "Kurnool", "Kakinada", "Rajahmundry", "Kadapa", "Anantapur", "Amaravati", "Eluru", "Ongole"]
  },
  { code: "AR", name: "Arunachal Pradesh", cities: ["Itanagar", "Naharlagun", "Pasighat"] },
  { code: "AS", name: "Assam", cities: ["Guwahati", "Dibrugarh", "Silchar", "Jorhat", "Nagaon", "Tezpur", "Tinsukia"] },
  { code: "BR", name: "Bihar", cities: ["Patna", "Gaya", "Bhagalpur", "Muzaffarpur", "Darbhanga", "Purnia", "Arrah", "Begusarai"] },
  { code: "CH", name: "Chandigarh", cities: ["Chandigarh"] },
  { code: "CT", name: "Chhattisgarh", cities: ["Raipur", "Bhilai", "Bilaspur", "Durg", "Korba", "Naya Raipur"] },
  { code: "DH", name: "Dadra and Nagar Haveli and Daman and Diu", cities: ["Silvassa", "Daman", "Diu"] },
  { code: "DL", name: "Delhi", cities: ["New Delhi", "Delhi", "Dwarka", "Rohini", "Saket", "Vasant Kunj", "Janakpuri", "Laxmi Nagar"] },
  { code: "GA", name: "Goa", cities: ["Panaji", "Margao", "Vasco da Gama", "Mapusa", "Ponda"] },
  {
    code: "GJ",
    name: "Gujarat",
    cities: ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Gandhinagar", "Bhavnagar", "Jamnagar", "Junagadh", "Anand", "Vapi", "Navsari", "Bharuch", "Mehsana"]
  },
  { code: "HR", name: "Haryana", cities: ["Gurugram", "Faridabad", "Panchkula", "Sonipat", "Panipat", "Ambala", "Karnal", "Hisar", "Rohtak", "Bahadurgarh", "Rewari"] },
  { code: "HP", name: "Himachal Pradesh", cities: ["Shimla", "Dharamshala", "Solan", "Manali", "Mandi", "Kullu", "Baddi"] },
  { code: "JK", name: "Jammu and Kashmir", cities: ["Srinagar", "Jammu", "Anantnag", "Baramulla", "Katra"] },
  { code: "JH", name: "Jharkhand", cities: ["Ranchi", "Jamshedpur", "Dhanbad", "Bokaro", "Hazaribagh", "Deoghar"] },
  {
    code: "KA",
    name: "Karnataka",
    cities: ["Bengaluru", "Mysuru", "Mangaluru", "Hubballi", "Dharwad", "Belagavi", "Kalaburagi", "Davanagere", "Ballari", "Shivamogga", "Tumakuru", "Udupi", "Hassan"]
  },
  {
    code: "KL",
    name: "Kerala",
    cities: ["Kochi", "Thiruvananthapuram", "Kozhikode", "Thrissur", "Kollam", "Kannur", "Alappuzha", "Palakkad", "Kottayam", "Malappuram"]
  },
  { code: "LA", name: "Ladakh", cities: ["Leh", "Kargil"] },
  { code: "LD", name: "Lakshadweep", cities: ["Kavaratti"] },
  {
    code: "MP",
    name: "Madhya Pradesh",
    cities: ["Indore", "Bhopal", "Jabalpur", "Gwalior", "Ujjain", "Sagar", "Rewa", "Satna", "Dewas", "Ratlam"]
  },
  {
    code: "MH",
    name: "Maharashtra",
    cities: [
      "Mumbai",
      "Navi Mumbai",
      "Thane",
      "Pune",
      "Pimpri-Chinchwad",
      "Nagpur",
      "Nashik",
      "Aurangabad",
      "Solapur",
      "Kolhapur",
      "Kalyan-Dombivli",
      "Vasai-Virar",
      "Panvel",
      "Mira-Bhayandar",
      "Amravati",
      "Sangli",
      "Lonavala"
    ]
  },
  { code: "MN", name: "Manipur", cities: ["Imphal"] },
  { code: "ML", name: "Meghalaya", cities: ["Shillong", "Tura"] },
  { code: "MZ", name: "Mizoram", cities: ["Aizawl", "Lunglei"] },
  { code: "NL", name: "Nagaland", cities: ["Kohima", "Dimapur"] },
  { code: "OR", name: "Odisha", cities: ["Bhubaneswar", "Cuttack", "Rourkela", "Puri", "Sambalpur", "Berhampur", "Balasore"] },
  { code: "PY", name: "Puducherry", cities: ["Puducherry", "Karaikal"] },
  { code: "PB", name: "Punjab", cities: ["Ludhiana", "Amritsar", "Jalandhar", "Mohali", "Patiala", "Bathinda", "Zirakpur", "Kharar", "Pathankot"] },
  {
    code: "RJ",
    name: "Rajasthan",
    cities: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer", "Bikaner", "Bhiwadi", "Alwar", "Sikar", "Bhilwara", "Mount Abu"]
  },
  { code: "SK", name: "Sikkim", cities: ["Gangtok", "Namchi"] },
  {
    code: "TN",
    name: "Tamil Nadu",
    cities: ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem", "Tiruppur", "Erode", "Vellore", "Tirunelveli", "Thoothukudi", "Hosur", "Kanchipuram", "Ooty", "Chengalpattu"]
  },
  {
    code: "TG",
    name: "Telangana",
    cities: ["Hyderabad", "Secunderabad", "Warangal", "Karimnagar", "Nizamabad", "Khammam", "Mahbubnagar", "Sangareddy", "Medchal", "Shamshabad"]
  },
  { code: "TR", name: "Tripura", cities: ["Agartala"] },
  {
    code: "UP",
    name: "Uttar Pradesh",
    cities: [
      "Noida",
      "Greater Noida",
      "Ghaziabad",
      "Lucknow",
      "Kanpur",
      "Agra",
      "Varanasi",
      "Prayagraj",
      "Meerut",
      "Mathura",
      "Vrindavan",
      "Bareilly",
      "Aligarh",
      "Gorakhpur",
      "Ayodhya",
      "Moradabad"
    ]
  },
  { code: "UT", name: "Uttarakhand", cities: ["Dehradun", "Haridwar", "Rishikesh", "Haldwani", "Roorkee", "Nainital", "Mussoorie"] },
  { code: "WB", name: "West Bengal", cities: ["Kolkata", "Howrah", "New Town", "Salt Lake", "Durgapur", "Asansol", "Siliguri", "Kharagpur", "Darjeeling"] }
];

/** Old or common spellings brokers type, mapped to the name we store. */
const ALIASES: Record<string, string> = {
  bangalore: "Bengaluru",
  blr: "Bengaluru",
  bombay: "Mumbai",
  gurgaon: "Gurugram",
  calcutta: "Kolkata",
  madras: "Chennai",
  poona: "Pune",
  trivandrum: "Thiruvananthapuram",
  vizag: "Visakhapatnam",
  mysore: "Mysuru",
  mangalore: "Mangaluru",
  baroda: "Vadodara",
  pondicherry: "Puducherry",
  cochin: "Kochi",
  ernakulam: "Kochi",
  hubli: "Hubballi",
  belgaum: "Belagavi",
  gulbarga: "Kalaburagi",
  allahabad: "Prayagraj",
  trichy: "Tiruchirappalli",
  calicut: "Kozhikode",
  "navi mumbai": "Navi Mumbai",
  hyd: "Hyderabad",
  ncr: "Delhi",
  "greater noida west": "Greater Noida"
};

const byCity = new Map<string, { city: string; state: IndiaState }>();
for (const state of INDIA_STATES) {
  for (const city of state.cities) byCity.set(city.toLowerCase(), { city, state });
}

/** "bangalore " → "Bengaluru"; an unknown town is returned trimmed with its first letters capitalised. */
export function canonicalCity(raw: string): string {
  const key = raw.trim().replace(/\s+/g, " ").toLowerCase();
  if (!key) return "";
  const alias = ALIASES[key];
  if (alias) return alias;
  const known = byCity.get(key);
  if (known) return known.city;
  return key.replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase());
}

/** The state a known city is in, or null. */
export function stateForCity(city: string): IndiaState | null {
  return byCity.get(canonicalCity(city).toLowerCase())?.state ?? null;
}

export function stateByCode(code: string | null | undefined): IndiaState | null {
  if (!code) return null;
  const c = code.toUpperCase();
  // Telangana and Chhattisgarh have older codes too.
  const alias: Record<string, string> = { TS: "TG", CG: "CT", OD: "OR", UK: "UT", DD: "DH", DN: "DH" };
  return INDIA_STATES.find((s) => s.code === (alias[c] ?? c)) ?? null;
}

export function stateByName(name: string | null | undefined): IndiaState | null {
  if (!name) return null;
  const n = name.trim().toLowerCase();
  return INDIA_STATES.find((s) => s.name.toLowerCase() === n) ?? null;
}

/** Cities to suggest: one state's, or every city when no state is chosen. */
export function citySuggestions(stateName?: string | null): string[] {
  const state = stateByName(stateName);
  if (state) return state.cities;
  return INDIA_STATES.flatMap((s) => s.cities).sort((a, b) => a.localeCompare(b));
}

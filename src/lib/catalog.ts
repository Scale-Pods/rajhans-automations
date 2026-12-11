// Product master data.

export const ALLOYS: [code: string, name: string, family: string, rate: number][] = [
  ["CuZn37", "Cold-working brass", "Brass", 612],
  ["CuZn40", "Forging brass", "Brass", 596],
  ["CuZn30", "Cartridge brass", "Brass", 648],
  ["CuSn6", "Phosphor bronze", "Bronze", 912],
  ["CuNi10Fe", "Cupro-nickel 90/10", "Copper-nickel", 968],
  ["CuZn39Pb3", "Free-machining brass", "Leaded brass", 571],
  ["CuZn39Pb2", "Leaded brass", "Leaded brass", 578],
  ["CuZn38Sn1", "Naval brass", "Brass", 634],
  ["CuZn21Si3P", "Lead-free silicon brass", "Lead-free brass", 742],
  ["CuSn8", "Phosphor bronze", "Bronze", 946],
  ["CuZn36Pb2As", "Dezincification-resistant brass", "Brass", 619],
  ["CuZn40Mn2", "Manganese bronze", "Bronze", 668],
];

export const ALLOY_CODES = ALLOYS.map((a) => a[0]);

export const PRODUCTS = [
  "Round Rod",
  "Hex Rod",
  "Square Bar",
  "Flat Bar",
  "Hollow Rod",
  "Profile",
  "Wire",
  "Billet",
] as const;

export const SIZE_LIMITS = { min: 1.5, max: 125 };

export const CASTING_LINES = ["CC-1", "CC-2", "CC-3", "CC-4", "CC-5"];
export const EXTRUSION_LINES = ["EX-1", "EX-2", "EX-3"];
export const LINES = [...CASTING_LINES, ...EXTRUSION_LINES];

// Daily capacity in kg. Casting + extrusion are sized to roughly 23,000 MT a year.
export const LINE_CAPACITY: Record<string, number> = {
  "CC-1": 14000,
  "CC-2": 14000,
  "CC-3": 12000,
  "CC-4": 12000,
  "CC-5": 11000,
  "EX-1": 24000,
  "EX-2": 22000,
  "EX-3": 18000,
};

export const DEPARTMENTS: [name: string, headcount: number, roles: string[]][] = [
  ["Casting", 78, ["Furnace Operator", "Casting Technician", "Shift Supervisor", "Helper"]],
  ["Extrusion", 96, ["Press Operator", "Die Technician", "Shift Supervisor", "Helper"]],
  ["Drawing & Finishing", 72, ["Draw Bench Operator", "Straightening Operator", "Line Supervisor", "Helper"]],
  ["Quality", 34, ["Quality Inspector", "Lab Chemist", "QA Engineer"]],
  ["Maintenance", 38, ["Electrical Technician", "Mechanical Fitter", "Maintenance Engineer"]],
  ["Stores", 18, ["Store Keeper", "Weighbridge Operator", "Stores Officer"]],
  ["Dispatch", 30, ["Packing Associate", "Loading Supervisor", "Logistics Executive"]],
  ["Sales", 16, ["Sales Executive", "Export Executive", "Sales Manager"]],
  ["Procurement", 8, ["Purchase Executive", "Purchase Manager"]],
  ["Finance", 12, ["Accounts Executive", "Accounts Manager"]],
  ["HR & Admin", 12, ["HR Executive", "Admin Officer", "HR Manager"]],
  ["IT", 4, ["Systems Administrator", "ERP Coordinator"]],
  ["Management", 6, ["General Manager", "Plant Head", "Director"]],
];

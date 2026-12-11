// Deterministic sample data. Every date is an offset from `today`, and the headline
// figures (open orders, dispatch buckets, receivables...) match the proposal because
// the records are built to add up to them. Nothing on screen is hard-coded.
import { ALLOYS, ALLOY_CODES, DEPARTMENTS, EXTRUSION_LINES, LINES, LINE_CAPACITY, PRODUCTS } from "../catalog";
import { addDays, toUTC } from "../dates";
import type {
  Customer, Database, Employee, Inquiry, Invoice, Lead, LeaveRequest, Material,
  Order, ProductionJob, ProductionLog, PurchaseOrder, Supplier, Tranche,
} from "../types";

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Distinct company names for generated leads (11 x 6 combinations before any repeat).
const NAME_FIRST = ["Apex", "Crest", "Indus", "Zenith", "Orbit", "Summit", "Narmada", "Sterling", "Keystone", "Aravali", "Bluewater"];
const NAME_LAST = ["Engineering", "Fittings", "Electricals", "Metals", "Controls", "Industries"];
const generatedName = (k: number) => `${NAME_FIRST[k % NAME_FIRST.length]} ${NAME_LAST[((k % NAME_FIRST.length) + Math.floor(k / NAME_FIRST.length)) % NAME_LAST.length]}`;

export function buildSeed(today: string): Database {
  const rand = rng(1987);
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];
  const day = (offset: number) => addDays(today, offset);
  const pad = (n: number, w = 4) => String(n).padStart(w, "0");
  const year = today.slice(0, 4);

  const SALES = ["Priya Raval", "Hiren Vora", "Neha Bhatt", "Kunal Dave"];

  // ---------------------------------------------------------------- customers
  const customerSpec: [string, string, string, string, string][] = [
    ["Mehta Industries", "Rajkot", "India", "Valves & fittings", "Ashok Mehta"],
    ["Kapoor Electricals", "Delhi", "India", "Electrical", "Rohit Kapoor"],
    ["Shah Fittings", "Jamnagar", "India", "Sanitary fittings", "Jignesh Shah"],
    ["Global Brass Co.", "Mumbai", "India", "Trading", "Farhan Qureshi"],
    ["Patel Components", "Ahmedabad", "India", "Automotive", "Bhavesh Patel"],
    ["Joshi Fittings", "Pune", "India", "Sanitary fittings", "Amit Joshi"],
    ["Verma Electro", "Noida", "India", "Electrical", "Sanjay Verma"],
    ["Desai Exports", "Surat", "India", "Trading", "Maulik Desai"],
    ["Nair Industries", "Kochi", "India", "Marine", "Suresh Nair"],
    ["Iyer Precision Parts", "Chennai", "India", "Automotive", "Lakshmi Iyer"],
    ["Sharma Switchgear", "Faridabad", "India", "Electrical", "Deepak Sharma"],
    ["Gokul Pneumatics", "Coimbatore", "India", "Pneumatics", "R. Gokul"],
    ["Aarav Auto Ancillaries", "Gurugram", "India", "Automotive", "Nitin Arora"],
    ["Saurashtra Valves", "Rajkot", "India", "Valves & fittings", "Kiran Jadeja"],
    ["Bharat Hydraulics", "Bengaluru", "India", "Hydraulics", "Manoj Rao"],
    ["Narmada Pumps", "Vadodara", "India", "Pumps", "Hetal Amin"],
    ["Deccan Terminals", "Hyderabad", "India", "Electrical", "Venkat Reddy"],
    ["Kalyani Instruments", "Nashik", "India", "Instrumentation", "Smita Kulkarni"],
    ["Orient Hardware", "Aligarh", "India", "Architectural hardware", "Imran Ali"],
    ["Ganga Heat Exchangers", "Kanpur", "India", "Heat transfer", "Pankaj Tiwari"],
    ["Midwest Valve Supply", "Cleveland", "USA", "Valves & fittings", "Dana Whitfield"],
    ["Maple Flow Systems", "Toronto", "Canada", "Plumbing", "Erin Caldwell"],
    ["Brenner Armaturen", "Stuttgart", "Germany", "Valves & fittings", "J. Brenner"],
    ["Siam Precision Co.", "Bangkok", "Thailand", "Electronics", "Niran Chaiya"],
    ["Selangor Metalworks", "Shah Alam", "Malaysia", "Engineering", "Azlan Rahim"],
    ["Southern Cross Brass", "Melbourne", "Australia", "Architectural hardware", "M. Fraser"],
    ["Lanka Electro Parts", "Colombo", "Sri Lanka", "Electrical", "Ruwan Perera"],
    ["Gulf Marine Fabricators", "Sharjah", "UAE", "Marine", "Yousef Haddad"],
    ["Adriatic Rubinetterie", "Brescia", "Italy", "Sanitary fittings", "L. Conti"],
    ["Vinayak Engineering", "Indore", "India", "Engineering", "Gaurav Jain"],
  ];
  const customers: Customer[] = customerSpec.map(([name, city, country, industry, contact], i) => ({
    id: `C${pad(i + 1, 3)}`,
    name,
    city,
    country,
    industry,
    contact,
    email: `${contact.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "")}@${name.toLowerCase().replace(/[^a-z]+/g, "")}.example`,
    phone: `+91 9${int(1000, 9999)} ${int(10000, 99999)}`,
    gstin: country === "India" ? `24AAB${pick(["C", "F", "P"])}${int(1000, 9999)}${pick(["K", "M", "R"])}1Z${int(1, 9)}` : "Export (no GSTIN)",
    since: day(-int(400, 4200)),
    termsDays: i % 2 === 0 ? 14 : 13,
    owner: SALES[i % SALES.length],
  }));
  const cust = (name: string) => customers.find((c) => c.name === name)!.id;

  // ---------------------------------------------------------------- orders
  const rateOf = (alloy: string) => ALLOYS.find((a) => a[0] === alloy)![3];
  const PROPOSAL = ["CuZn37", "CuZn40", "CuSn6", "CuZn30", "CuNi10Fe"];
  const OTHER = ALLOY_CODES.filter((a) => !PROPOSAL.includes(a));
  const sizeFor = (product: string) =>
    product === "Flat Bar" ? `${int(20, 80)} x ${int(4, 16)} mm`
    : product === "Profile" ? `Drawing PR-${int(1000, 3400)}`
    : product === "Wire" ? `${(int(3, 14) * 0.5).toFixed(1)} mm`
    : `${int(8, 90)} mm`;
  const kgStep = (a: number, b: number) => int(a / 100, b / 100) * 100;

  const tranche = (
    orderId: string, n: number, qty: number, offset: number,
    state: "dispatched" | "ready" | "progress" | "planned" | "hold",
    extra: Partial<Tranche> = {},
  ): Tranche => ({
    id: `${orderId}-T${n}`,
    qty,
    date: day(offset),
    production: state === "planned" ? "Planned" : state === "progress" ? "In Progress" : "Complete",
    dispatch: state === "dispatched" ? "Dispatched" : state === "ready" ? "Ready" : "Pending",
    readyQty: state === "dispatched" || state === "ready" ? qty : 0,
    qc: state === "dispatched" || state === "ready" ? "Passed" : state === "hold" ? "Hold" : "Pending",
    ...(state === "dispatched"
      ? { dispatchedOn: day(offset), vehicle: `GJ-10-${pick(["TX", "TY", "AT"])}-${int(1000, 9999)}`, lrNo: `LR-${int(40000, 89999)}` }
      : {}),
    ...extra,
  });

  const makeOrder = (
    id: string, customerId: string, alloy: string, product: string, orderOffset: number,
    tranches: Tranche[], extra: Partial<Order> = {},
  ): Order => ({
    id,
    customerId,
    poRef: `PO/${customerId}/${int(200, 999)}`,
    orderDate: day(orderOffset),
    alloy,
    product,
    size: sizeFor(product),
    ratePerKg: rateOf(alloy) + int(-8, 22),
    qty: tranches.reduce((s, t) => s + t.qty, 0),
    priority: "Normal",
    notes: "",
    tranches,
    ...extra,
  });

  const open: Order[] = [
    makeOrder("RM-1024", cust("Mehta Industries"), "CuZn37", "Hex Rod", -24, [
      tranche("RM-1024", 1, 200, -2, "dispatched"),
      tranche("RM-1024", 2, 1000, 1, "ready"),
      tranche("RM-1024", 3, 1500, 5, "progress"),
      tranche("RM-1024", 4, 2300, 10, "planned"),
    ], { priority: "High", size: "22 mm A/F", notes: "Four-part monthly schedule. Mill test certificate with every lot." }),
    makeOrder("RM-1031", cust("Kapoor Electricals"), "CuZn40", "Flat Bar", -19, [
      tranche("RM-1031", 1, 200, -5, "dispatched"),
      tranche("RM-1031", 2, 1000, 0, "ready"),
      tranche("RM-1031", 3, 1000, 2, "planned"),
    ], { size: "40 x 6 mm" }),
    makeOrder("RM-1038", cust("Shah Fittings"), "CuSn6", "Round Rod", -14, [
      tranche("RM-1038", 1, 800, 1, "progress", { readyQty: 200, riskNote: "Material gap: 600 kg CuSn6 short" }),
    ], { priority: "High", size: "32 mm" }),
    makeOrder("RM-1042", cust("Global Brass Co."), "CuZn30", "Profile", -11, [
      tranche("RM-1042", 1, 1200, 2, "progress", { readyQty: 600, qc: "Passed" }),
      tranche("RM-1042", 2, 2300, 7, "planned"),
    ]),
    makeOrder("RM-1047", cust("Patel Components"), "CuZn37", "Square Bar", -9, [
      tranche("RM-1047", 1, 500, 3, "ready"),
    ], { size: "18 mm" }),
    makeOrder("RM-1051", cust("Desai Exports"), "CuNi10Fe", "Round Rod", -8, [
      tranche("RM-1051", 1, 600, 4, "planned"),
    ], { size: "25 mm" }),
  ];

  let nextNo = 1052;
  const nextId = () => `RM-${nextNo++}`;
  const addOpen = (tranches: (id: string) => Tranche[], alloy: string, orderOffset = -int(6, 32)) => {
    const id = nextId();
    const o = makeOrder(id, pick(customers).id, alloy, pick(PRODUCTS.slice(0, 7)), orderOffset, tranches(id));
    if (rand() < 0.12) o.priority = "High";
    open.push(o);
  };

  // Five overdue orders: three held at QC, two still on the floor.
  [-1, -2, -2, -3, -5].forEach((offset, i) => {
    addOpen(
      (id) => [tranche(id, 1, kgStep(300, 1800), offset, i < 3 ? "hold" : "progress", {
        riskNote: i < 3 ? "QC hold: re-test of composition" : "Press downtime on EX-2",
      })],
      pick(OTHER),
      -int(25, 45),
    );
  });

  // Delivery window (today .. +3 days): 26 ready, 14 pending, 5 at risk, including the orders above.
  type Slot = { offset: number; kind: "ready" | "pending" | "risk" };
  const slots = (offsets: number[], kind: Slot["kind"], count: number): Slot[] =>
    Array.from({ length: count }, (_, i) => ({ offset: offsets[i % offsets.length], kind }));
  const todaySlots = [...slots([0], "ready", 8), ...slots([0], "pending", 2), ...slots([0], "risk", 1)];
  const tomorrow = [...slots([1], "ready", 5), ...slots([1], "pending", 4), ...slots([1], "risk", 1)];
  const later = [...slots([2, 3], "ready", 10), ...slots([2, 3], "pending", 6), ...slots([2, 3], "risk", 2)];

  const riskNotes = ["Press changeover delayed", "Die correction in progress", "Draw bench capacity", "Awaiting billet from casting"];
  const build = (id: string, n: number, s: Slot): Tranche => {
    const qty = kgStep(300, 2200);
    if (s.kind === "ready") return tranche(id, n, qty, s.offset, "ready");
    return tranche(id, n, qty, s.offset, "progress", s.kind === "risk" ? { riskNote: pick(riskNotes) } : {});
  };
  // Seven orders carry two deliveries inside the window.
  const paired = todaySlots.splice(0, 7).map((s) => [s, later.pop()!] as const);
  for (const [a, b] of paired) addOpen((id) => [build(id, 1, a), build(id, 2, b)], pick(OTHER));
  for (const s of [...todaySlots, ...tomorrow, ...later]) addOpen((id) => [build(id, 1, s)], pick(OTHER));

  // Everything else falls due next week or later.
  const inProduction = () => open.filter((o) => o.tranches.some((t) => t.production === "In Progress")).length;
  while (open.length < 147) {
    const first = int(7, 40);
    const count = rand() < 0.3 ? int(2, 4) : 1;
    const running = inProduction() < 24;
    addOpen(
      (id) => Array.from({ length: count }, (_, i) =>
        tranche(id, i + 1, kgStep(300, 2600), first + i * int(4, 8), i === 0 && running ? "progress" : "planned")),
      pick(ALLOY_CODES),
      -int(1, 28),
    );
  }

  // Twelve months of closed orders feed analytics and customer history.
  const closed: Order[] = [];
  for (let i = 0; i < 640; i++) {
    const id = `RM-${pad(200 + i)}`;
    const due = -365 + Math.floor((i / 640) * 361) + int(0, 2);
    const late = rand() < 0.08 ? int(1, 4) : 0;
    const alloy = pick(ALLOY_CODES);
    const t = tranche(id, 1, kgStep(500, 6000), due, "dispatched");
    t.dispatchedOn = day(Math.min(due + late, -1));
    closed.push(makeOrder(id, pick(customers).id, alloy, pick(PRODUCTS), due - int(10, 30), [t]));
  }

  const orders = [...closed, ...open];

  // ---------------------------------------------------------------- materials & procurement
  const horizonDemand = (alloy: string) =>
    open.filter((o) => o.alloy === alloy).flatMap((o) => o.tranches)
      .filter((t) => t.dispatch === "Pending" && t.production !== "Complete" && t.date <= day(6))
      .reduce((s, t) => s + t.qty, 0);

  const fixedStock: Record<string, [number, number]> = {
    CuZn37: [900, 900], CuZn40: [1200, 1000], CuSn6: [200, 200], CuZn30: [2100, 1500], CuNi10Fe: [400, 400],
  };
  const materials: Material[] = ALLOYS.map(([code, name, family, rate], i) => {
    const demand = horizonDemand(code);
    const stock = fixedStock[code]?.[0] ?? Math.ceil((demand + int(2500, 9000)) / 100) * 100;
    const allocated = fixedStock[code]?.[1] ?? Math.min(stock, demand);
    return {
      id: code, name, family, stockKg: stock, allocatedKg: allocated,
      reorderKg: fixedStock[code] ? 1000 : 2000,
      ratePerKg: rate - int(40, 70),
      location: `RM Yard ${pick(["A", "B", "C"])}-${pad(i + 1, 2)}`,
    };
  });

  const supplierSpec: [string, string, string, number, number][] = [
    ["Copper Traders Ltd.", "Mumbai", "Copper cathode, brass scrap", 14, 4],
    ["Hindustan Zinc Distributors", "Ahmedabad", "Zinc ingot", 14, 3],
    ["Western Alloys & Scrap", "Jamnagar", "Brass honey scrap", 13, 2],
    ["Kutch Nonferrous", "Gandhidham", "Imported scrap", 14, 9],
    ["Sterling Tin Corporation", "Mumbai", "Tin, phosphor copper", 13, 6],
    ["Nikko Metals Trading", "Chennai", "Nickel, cupro-nickel returns", 14, 7],
    ["Aravalli Chemicals", "Udaipur", "Fluxes and additives", 13, 5],
    ["Jamnagar Die Steels", "Jamnagar", "Extrusion dies, tooling", 14, 11],
  ];
  const suppliers: Supplier[] = supplierSpec.map(([name, city, supplies, termsDays, leadDays], i) => ({
    id: `S${pad(i + 1, 3)}`,
    name, city, supplies, termsDays, leadDays,
    contact: pick(["Rajesh Kothari", "Mitesh Gandhi", "Salim Memon", "Anil Soni", "Vipul Mody", "Karan Malhotra"]),
    email: `accounts@${name.toLowerCase().replace(/[^a-z]+/g, "")}.example`,
    phone: `+91 9${int(1000, 9999)} ${int(10000, 99999)}`,
    onTimePct: int(82, 98),
  }));

  const po = (
    n: number, supplierId: string, alloy: string, qty: number, raised: number, eta: number,
    status: PurchaseOrder["status"], extra: Partial<PurchaseOrder> = {},
  ): PurchaseOrder => ({
    id: `PUR-${year}-${pad(n)}`, supplierId, alloy, qty,
    rate: materials.find((m) => m.id === alloy)!.ratePerKg,
    raisedOn: day(raised), eta: day(eta), status, raisedBy: "Mitul Pandya",
    ...(status === "Pending Approval" ? {} : { approvedBy: "Rakesh Shah" }),
    ...(status === "Received" ? { receivedOn: day(eta) } : {}),
    ...extra,
  });
  const purchaseOrders: PurchaseOrder[] = [
    po(418, "S006", "CuNi10Fe", 300, -6, 0, "In Transit"),
    po(421, "S002", "CuZn39Pb3", 5000, -3, 3, "Approved"),
    po(423, "S004", "CuZn39Pb2", 3500, -1, 8, "Pending Approval"),
  ];
  for (let i = 0; i < 38; i++) {
    const raised = -int(8, 180);
    purchaseOrders.push(po(380 - i, pick(suppliers.slice(0, 6)).id, pick(ALLOY_CODES), kgStep(1000, 9000), raised, raised + int(3, 7), "Received"));
  }

  // ---------------------------------------------------------------- production
  const jobs: ProductionJob[] = [];
  let jobNo = 5201;
  for (const o of open) {
    for (const t of o.tranches) {
      if (t.dispatch === "Dispatched" || t.date > day(9)) continue;
      const status: ProductionJob["status"] =
        t.production === "Complete" ? (t.qc === "Hold" ? "On Hold" : "Completed")
        : t.production === "In Progress" ? "Running"
        : jobNo % 3 === 0 ? "Approved" : "Proposed";
      const due = Math.round((toUTC(t.date).getTime() - toUTC(today).getTime()) / 86_400_000);
      const start = status === "Completed" || status === "On Hold" ? due - 3 : status === "Running" ? -1 : Math.max(0, due - 3);
      jobs.push({
        id: `JC-${jobNo++}`, orderId: o.id, trancheId: t.id, line: pick(EXTRUSION_LINES),
        alloy: o.alloy, qty: t.qty, start: day(start), end: day(Math.max(start + 1, status === "Running" ? due : start + 1)),
        status, ...(status !== "Proposed" ? { approvedBy: "Rakesh Shah" } : {}),
      });
    }
  }

  const productionLogs: ProductionLog[] = [];
  for (let d = -364; d <= -1; d++) {
    const date = day(d);
    for (const line of LINES) {
      const cap = LINE_CAPACITY[line];
      const down = rand() < 0.07 ? int(2, 7) : rand() < 0.3 ? 1 : 0;
      // Extrusion output is what leaves the plant; casting feeds it.
      const util = line.startsWith("EX") ? 0.93 : 0.9;
      const outputKg = Math.round((cap * util * (1 - down / 24) * (0.9 + rand() * 0.16)) / 10) * 10;
      productionLogs.push({
        id: `${date}-${line}`, date, line, outputKg,
        scrapKg: Math.round(outputKg * (0.018 + rand() * 0.02)), downtimeHrs: down,
      });
    }
  }

  // ---------------------------------------------------------------- finance
  const split = (total: number, parts: number): number[] => {
    if (parts <= 1) return [total];
    const weights = Array.from({ length: parts }, () => 0.6 + rand());
    const sum = weights.reduce((a, b) => a + b, 0);
    const out = weights.slice(0, -1).map((w) => Math.round((total * w) / sum / 10000) * 10000);
    out.push(total - out.reduce((a, b) => a + b, 0));
    return out;
  };

  const invoices: Invoice[] = [];
  const invoice = (
    id: string, kind: Invoice["kind"], partyId: string, dueOffset: number, termsDays: number,
    amount: number, extra: Partial<Invoice> = {},
  ) => invoices.push({
    id, kind, partyId, invoiceDate: day(dueOffset - termsDays), termsDays, dueDate: day(dueOffset),
    amount, erp: "Matched", payments: [], followUps: [], ...extra,
  });

  invoice(`INV-${year}-0881`, "receivable", cust("Mehta Industries"), 0, 14, 850000, {
    orderId: "RM-1024",
    followUps: [{ on: day(-2), by: "Bharat Trivedi", channel: "Email", note: "Courtesy reminder ahead of due date." }],
  });
  invoice(`INV-${year}-0874`, "receivable", cust("Kapoor Electricals"), -4, 13, 420000, {
    orderId: "RM-1031",
    followUps: [{ on: day(-1), by: "Bharat Trivedi", channel: "Phone", note: "Accounts team promised transfer this week." }],
  });
  let invNo = 882;
  const others = customers.slice(2).map((c) => c.id);
  const bill = (partyId: string, due: number, amount: number, extra: Partial<Invoice> = {}) =>
    invoice(`INV-${year}-${pad(invNo++)}`, "receivable", partyId, due, due % 2 ? 13 : 14, amount, extra);

  // Overdue 38 L across four customers (Kapoor plus three).
  const lateParties = [cust("Sharma Switchgear"), cust("Orient Hardware"), cust("Ganga Heat Exchangers")];
  split(3800000 - 420000, 6).forEach((a, i) => bill(lateParties[i % 3], -int(1, 18), a));
  split(1850000 - 850000, 3).forEach((a, i) => bill(others[5 + i], 0, a));
  split(4420000 - 1850000, 8).forEach((a, i) => bill(others[(8 + i) % others.length], int(1, 6), a));
  split(14200000 - 3800000 - 4420000, 18).forEach((a, i) =>
    bill(others[(i * 3) % others.length], int(7, 13), a, i % 7 === 3 ? { erp: "Pending" } : {}));

  const sup = suppliers.map((s) => s.id);
  let billNo = 313;
  const owe = (partyId: string, due: number, amount: number, extra: Partial<Invoice> = {}) =>
    invoice(`PO-${year}-${pad(billNo++)}`, "payable", partyId, due, 14, amount, extra);
  invoice(`PO-${year}-0312`, "payable", "S001", 3, 14, 1200000);
  split(620000, 2).forEach((a, i) => owe(sup[2 + i], -int(1, 6), a));
  split(800000, 2).forEach((a, i) => owe(sup[1 + i * 3], 0, a));
  split(2150000 - 800000 - 1200000, 1).forEach((a) => owe(sup[6], 5, a));
  split(6240000 - 620000 - 2150000, 7).forEach((a, i) => owe(sup[i % sup.length], int(7, 13), a, i === 4 ? { erp: "Pending" } : {}));

  // Settled history.
  const settle = (kind: Invoice["kind"], count: number, idFor: (i: number) => string, parties: string[], lo: number, hi: number) => {
    for (let i = 0; i < count; i++) {
      const due = -358 + Math.floor((i / count) * 355);
      const amount = int(lo, hi) * 10000;
      const paidOn = day(Math.min(due + (rand() < 0.2 ? int(1, 12) : -int(0, 2)), -1));
      invoice(idFor(i), kind, pick(parties), due, i % 2 ? 13 : 14, amount, {
        payments: [{ on: paidOn, amount, mode: pick(["RTGS", "NEFT", "Cheque", "LC"]), ref: `UTR${int(100000, 999999)}`, by: "Bharat Trivedi" }],
      });
    }
  };
  settle("receivable", 420, (i) => `INV-${year}-${pad(100 + i)}`, customers.map((c) => c.id), 18, 140);
  settle("payable", 180, (i) => `PO-${year}-${pad(100 + i)}`, sup, 15, 110);

  // ---------------------------------------------------------------- inquiries & leads
  const draftFor = (contact: string, alloy: string, product: string) =>
    `Dear ${contact.split(" ")[0]},\n\nThank you for your inquiry. We manufacture ${alloy} ${product}s across a wide range of sizes. Please share your required dimensions and delivery location so we can prepare a detailed response.\n\nRegards,\nSales Team, Rajhans Metals`;

  const inquiries: Inquiry[] = [];
  let inqNo = 2301;
  const inquiry = (
    name: string, subject: string, received: number, category: Inquiry["category"], status: Inquiry["status"],
    alloy: string, product: string, qtyKg: number, urgency: Inquiry["urgency"], extra: Partial<Inquiry> = {},
  ) => {
    const c = customers.find((x) => x.name === name);
    const contact = c?.contact ?? "Purchase Team";
    const body = `Hello,\n\nWe require ${alloy} ${product.toLowerCase()}, approximately ${qtyKg.toLocaleString("en-IN")} kg. ${urgency === "High" ? "This is urgent for our production line." : "Please advise availability and lead time."}\n\nThanks,\n${contact}\n${name}`;
    inquiries.push({
      id: `INQ-${inqNo++}`, customerName: name, customerId: c?.id,
      email: c?.email ?? `purchase@${name.toLowerCase().replace(/[^a-z]+/g, "")}.example`,
      subject, receivedOn: day(received), category, status, alloy, product, qtyKg, urgency,
      owner: c?.owner ?? pick(SALES), draft: "",
      thread: [{ at: day(received), direction: "in", by: contact, text: body }],
      ...extra,
    });
  };
  const steps = (sent: [number, number?][]) => sent.map(([d, on]) => ({ day: d, ...(on === undefined ? {} : { sentOn: day(on) }) }));

  inquiry("Joshi Fittings", "CuZn37 Hex Rod, 2 T", -2, "New Inquiry", "Draft Ready", "CuZn37", "Hex Rod", 2000, "Medium", {
    draft: draftFor("Amit Joshi", "CuZn37", "Hex Rod"),
  });
  inquiry("Verma Electro", "CuSn8 Round, 500 kg", -3, "Follow-Up", "Awaiting Reply", "CuSn8", "Round Rod", 500, "High", {
    lastResponseOn: day(-5), followUp: { active: true, startedOn: day(-5), steps: steps([[3, -2], [7], [14], [21]]) },
  });
  inquiry("Desai Exports", "Custom profile quotation", -4, "Quotation", "Pending Approval", "CuZn39Pb3", "Profile", 3000, "High", {
    lastResponseOn: day(-4), quoteRate: 648,
    draft: `Dear Maulik,\n\nThank you for sharing the profile drawing. Our quotation for CuZn39Pb3 profile, 3,000 kg, is ₹648 per kg plus GST, subject to die approval.\n\nRegards,\nSales Team, Rajhans Metals`,
  });
  inquiry("Nair Industries", "Repeat order, CuZn40", -5, "Existing Customer", "Responded", "CuZn40", "Flat Bar", 1500, "Low", {
    lastResponseOn: day(-3),
  });

  const prospects = ["Rudra Metal Works", "Hallmark Castings", "Veloce Fluid Controls", "Triveni Connectors", "Nova Marine Supply", "Anchor Switchgears"];
  const names = [...prospects, ...customers.slice(9).map((c) => c.name)];
  for (let i = 0; i < 44; i++) {
    const name = names[i % names.length];
    const alloy = pick(ALLOY_CODES);
    const product = pick(PRODUCTS.slice(0, 7));
    const qty = kgStep(300, 5000);
    const received = i < 8 ? -int(0, 6) : -int(7, 150);
    const status: Inquiry["status"] = i < 3 ? "New" : i < 8 ? pick(["Awaiting Reply", "Responded", "Draft Ready"] as const) : i < 12 ? "Awaiting Reply" : pick(["Responded", "Closed", "Closed"] as const);
    inquiry(name, `${alloy} ${product}, ${qty.toLocaleString("en-IN")} kg`, received,
      pick(["New Inquiry", "Follow-Up", "Quotation", "Existing Customer"] as const), status, alloy, product, qty,
      pick(["High", "Medium", "Medium", "Low"] as const),
      status === "Awaiting Reply"
        ? { lastResponseOn: day(Math.min(received + 1, 0)), followUp: { active: true, startedOn: day(Math.min(received + 1, 0)), steps: steps([[3], [7], [14], [21]]) } }
        : status === "Draft Ready" ? { draft: draftFor("Purchase Team", alloy, product) }
        : status === "New" ? {} : { lastResponseOn: day(Math.min(received + 2, 0)) });
  }

  const leadCompanies = [
    ...prospects, "Pioneer Pneumatics", "Helios Solar Hardware", "Coastal Pipe Fittings", "Meridian Valves", "Shakti Pumps & Motors", "Falcon Defence Components",
  ];
  const leads: Lead[] = Array.from({ length: 46 }, (_, i) => {
    const stage = (["New", "New", "Qualified", "Qualified", "Quoted", "Quoted", "Negotiation", "Won", "Lost"] as const)[i % 9];
    const alloy = pick(ALLOY_CODES);
    const monthly = kgStep(500, 12000);
    const created = -int(1, 170);
    const company = i < leadCompanies.length ? leadCompanies[i] : generatedName(i - leadCompanies.length);
    const contact = pick(["R. Menon", "S. Kulkarni", "A. Khan", "P. D'Souza", "V. Agarwal", "H. Parmar", "T. Bose"]);
    return {
      id: `LD-${pad(601 + i)}`, company, contact,
      email: `${contact.toLowerCase().replace(/[^a-z]+/g, "")}@lead${i}.example`,
      country: pick(["India", "India", "India", "USA", "Germany", "UAE", "Australia"]),
      source: pick(["Email", "Website", "Referral", "Trade Show", "Repeat Business"] as const),
      stage, alloy, product: pick(PRODUCTS.slice(0, 7)), monthlyKg: monthly,
      value: Math.round((monthly * rateOf(alloy)) / 10000) * 10000,
      owner: SALES[i % SALES.length],
      createdOn: day(created),
      nextActionOn: day(stage === "Won" || stage === "Lost" ? -int(1, 20) : int(-2, 12)),
      nextAction: pick(["Send sample certificate", "Follow up on quotation", "Schedule plant visit", "Confirm drawing", "Call purchase head"]),
      notes: [{ at: day(created), by: SALES[i % SALES.length], text: "Lead logged from first contact." }],
    };
  });

  // ---------------------------------------------------------------- people
  const first = ["Amit", "Bhavna", "Chirag", "Dipak", "Ekta", "Farida", "Gopal", "Hetal", "Imran", "Jayesh", "Kajal", "Lalit", "Manisha", "Nilesh", "Pooja", "Rakesh", "Sonal", "Tushar", "Urvi", "Vijay", "Yash", "Rekha", "Paresh", "Meera", "Sagar", "Kiran", "Dhaval", "Asha", "Naresh", "Ritu"];
  const last = ["Patel", "Shah", "Jadeja", "Parmar", "Solanki", "Trivedi", "Vora", "Mehta", "Chauhan", "Rathod", "Bhatt", "Joshi", "Makwana", "Gohil", "Pandya", "Raval", "Sheikh", "Nair", "Yadav", "Kanani"];
  const employees: Employee[] = [];
  let empNo = 1;
  for (const [dept, count, roles] of DEPARTMENTS) {
    for (let i = 0; i < count; i++) {
      const name = `${pick(first)} ${pick(last)}`;
      const office = ["Sales", "Finance", "HR & Admin", "IT", "Management", "Procurement"].includes(dept);
      const attendance: Employee["attendance"] = {};
      for (let d = -29; d <= 0; d++) {
        const date = day(d);
        const sunday = toUTC(date).getUTCDay() === 0;
        const r = rand();
        attendance[date] = sunday && office ? "W" : r < 0.035 ? "A" : r < 0.075 ? "L" : "P";
      }
      const designation = i === 0 ? roles[roles.length - 1] : pick(roles);
      employees.push({
        id: `RJ-${pad(empNo++)}`, name, department: dept, designation,
        shift: office ? "General" : pick(["A", "B", "C"] as const),
        joinedOn: day(-int(40, 6000)),
        phone: `+91 9${int(1000, 9999)} ${int(10000, 99999)}`,
        email: `${name.toLowerCase().replace(" ", ".")}${empNo}@rajhans.example`,
        status: rand() < 0.05 ? "Probation" : rand() < 0.02 ? "On Notice" : "Active",
        monthlyCtc: (/Manager|Head|Director|Engineer/.test(designation) ? int(55, 180) : int(18, 48)) * 1000,
        attendance,
      });
    }
  }

  const leaves: LeaveRequest[] = Array.from({ length: 36 }, (_, i) => {
    const emp = employees[int(0, employees.length - 1)];
    const from = i < 9 ? int(1, 20) : -int(1, 80);
    const days = int(1, 4);
    return {
      id: `LV-${pad(901 + i)}`, employeeId: emp.id, type: pick(["Casual", "Sick", "Earned"] as const),
      from: day(from), to: day(from + days - 1), days,
      reason: pick(["Family function", "Medical appointment", "Travel to native place", "Fever", "Personal work"]),
      status: i < 7 ? "Pending" : rand() < 0.9 ? "Approved" : "Rejected",
      appliedOn: day(Math.min(from - int(2, 10), 0)),
      ...(i < 7 ? {} : { decidedBy: "Komal Desai" }),
    };
  });

  return {
    customers, orders, materials, suppliers, purchaseOrders, jobs, productionLogs, inquiries, leads, invoices,
    employees, leaves,
    audit: [
      { id: "AUD-1", at: `${day(-1)}T11:42:00+05:30`, user: "Rakesh Shah", role: "Management", action: "Approved purchase order", entity: "Purchase order", entityId: `PUR-${year}-0421`, detail: "CuZn39Pb3, 5,000 kg" },
      { id: "AUD-2", at: `${day(-1)}T16:05:00+05:30`, user: "Bharat Trivedi", role: "Finance", action: "Logged follow-up", entity: "Invoice", entityId: `INV-${year}-0874`, detail: "Phone" },
    ],
    settings: [{ id: "settings", followUpDays: [3, 7, 14, 21], escalateHighUrgency: true, materialHorizonDays: 7 }],
  };
}

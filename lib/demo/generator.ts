/**
 * Reproducible, fictional demo dataset for "Aditi Rao", a Business Analyst in
 * Bengaluru with a take-home salary of ₹68,500.
 *
 * Everything here is invented. Merchant names are used only as realistic
 * transaction descriptions; the employer and bank are fictional.
 *
 * The generator is a pure function of (seed, anchor date): the same inputs
 * always produce the same accounts, transactions and transfers. It simulates
 * account balances day by day and inserts ATM withdrawals or top-ups from
 * savings whenever an account would otherwise go negative, so every balance
 * reconciles and never dips below zero.
 */
import type { AccountType, PaymentMethod } from "@prisma/client";
import { addMonths, daysInMonth, fromISODate, startOfMonth, type ISODate } from "@/lib/dates";
import { Random } from "./random";

export const DEMO_SEED = 68_500;
export const DEMO_EMAIL = "aditi.demo@finpilot.local";
export const DEMO_PASSWORD = "FinPilot-demo-2026";

export const DEMO_PROFILE = {
  name: "Aditi Rao",
  occupation: "Business Analyst",
  city: "Bengaluru",
  currency: "INR",
} as const;

export type AccountKey = "salary" | "savings" | "cash";

export interface DemoAccount {
  key: AccountKey;
  name: string;
  type: AccountType;
  institution: string;
  openingBalancePaise: number;
  color: string;
}

export interface DemoTransaction {
  date: ISODate;
  type: "INCOME" | "EXPENSE" | "REFUND";
  amountPaise: number;
  description: string;
  category: string;
  account: AccountKey;
  paymentMethod: PaymentMethod;
  notes?: string;
}

export interface DemoTransfer {
  date: ISODate;
  from: AccountKey;
  to: AccountKey;
  amountPaise: number;
  description: string;
}

export interface DemoData {
  range: { from: ISODate; to: ISODate };
  accounts: DemoAccount[];
  transactions: DemoTransaction[];
  transfers: DemoTransfer[];
  closingBalancesPaise: Record<AccountKey, number>;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    key: "salary",
    name: "Salary Account",
    type: "SALARY",
    institution: "Kaveri Bank (fictional)",
    openingBalancePaise: 38_450_00,
    color: "#2F5FB8",
  },
  {
    key: "savings",
    name: "Savings Account",
    type: "SAVINGS",
    institution: "Deccan Co-operative Bank (fictional)",
    openingBalancePaise: 2_15_000_00,
    color: "#059669",
  },
  {
    key: "cash",
    name: "Cash Wallet",
    type: "CASH",
    institution: "Cash in hand",
    openingBalancePaise: 2_400_00,
    color: "#E0A100",
  },
];

/** Monthly budget ranges (rupees) from the project brief. */
export const MONTHLY_RANGES: Record<string, [number, number]> = {
  Rent: [14_000, 16_000],
  Groceries: [3_500, 6_500],
  Dining: [2_000, 5_000],
  Transport: [1_500, 3_500],
  Utilities: [1_200, 2_500],
  Shopping: [1_500, 6_000],
  Subscriptions: [500, 1_200],
  Entertainment: [800, 3_000],
};

type Merchant = { description: string; method: PaymentMethod; account: AccountKey; weight?: number };

const GROCERY: Merchant[] = [
  { description: "BigBasket order", method: "UPI", account: "salary", weight: 4 },
  { description: "Zepto grocery delivery", method: "UPI", account: "salary", weight: 3 },
  { description: "Blinkit order", method: "UPI", account: "salary", weight: 3 },
  { description: "DMart, Koramangala", method: "DEBIT_CARD", account: "salary", weight: 2 },
  { description: "Nandini milk booth", method: "CASH", account: "cash", weight: 2 },
  { description: "Neighbourhood kirana store", method: "CASH", account: "cash", weight: 2 },
];

const DINING: Merchant[] = [
  { description: "Swiggy order", method: "UPI", account: "salary", weight: 5 },
  { description: "Zomato order", method: "UPI", account: "salary", weight: 4 },
  { description: "Third Wave Coffee", method: "UPI", account: "salary", weight: 2 },
  { description: "Vidyarthi Bhavan breakfast", method: "CASH", account: "cash", weight: 1 },
  { description: "Office canteen lunch", method: "UPI", account: "salary", weight: 2 },
  { description: "Dinner with friends, Indiranagar", method: "DEBIT_CARD", account: "salary", weight: 1 },
];

const TRANSPORT: Merchant[] = [
  { description: "Uber ride", method: "UPI", account: "salary", weight: 3 },
  { description: "Ola auto", method: "UPI", account: "salary", weight: 2 },
  { description: "Rapido bike taxi", method: "UPI", account: "salary", weight: 2 },
  { description: "Auto-rickshaw fare", method: "CASH", account: "cash", weight: 2 },
];

const SHOPPING: Merchant[] = [
  { description: "Amazon order", method: "DEBIT_CARD", account: "salary", weight: 4 },
  { description: "Myntra order", method: "UPI", account: "salary", weight: 2 },
  { description: "Flipkart order", method: "UPI", account: "salary", weight: 2 },
  { description: "Decathlon, Sarjapur Road", method: "DEBIT_CARD", account: "salary", weight: 1 },
  { description: "Nykaa order", method: "UPI", account: "salary", weight: 1 },
];

const ENTERTAINMENT: Merchant[] = [
  { description: "BookMyShow movie tickets", method: "UPI", account: "salary", weight: 4 },
  { description: "Bowling at a mall arcade", method: "DEBIT_CARD", account: "salary", weight: 1 },
  { description: "Stand-up comedy show tickets", method: "UPI", account: "salary", weight: 1 },
  { description: "Board game café", method: "UPI", account: "salary", weight: 1 },
];

const PERSONAL_CARE: Merchant[] = [
  { description: "Salon visit", method: "UPI", account: "salary", weight: 2 },
  { description: "Pharmacy toiletries", method: "UPI", account: "salary", weight: 1 },
];

const FREELANCE_GIGS = [
  "Freelance: Power BI dashboard for a retail client",
  "Freelance: Excel automation project",
  "Freelance: SQL reporting for a startup",
  "Freelance: market research summary",
];

/** Festival spending keyed by calendar month (1-12). */
const FESTIVALS: Record<number, { name: string; items: [string, number, number][] }> = {
  1: { name: "Sankranti", items: [["Sankranti sweets and ellu bella", 600, 1_200]] },
  3: { name: "Holi", items: [["Holi colours and snacks", 500, 900]] },
  4: { name: "Ugadi", items: [["Ugadi festival groceries and gifts", 1_200, 2_200]] },
  8: { name: "Raksha Bandhan", items: [["Raksha Bandhan gift for brother", 1_200, 2_500]] },
  9: { name: "Ganesh Chaturthi", items: [["Ganesh Chaturthi pooja items", 700, 1_400]] },
  10: {
    name: "Navratri and Dussehra",
    items: [
      ["Dussehra gifts for family", 2_000, 3_500],
      ["Navratri outfit", 2_200, 3_800],
    ],
  },
  11: {
    name: "Diwali",
    items: [
      ["Diwali gifts for family", 3_500, 6_000],
      ["Diwali sweets from Anand Sweets", 1_200, 2_000],
      ["Diwali diyas and decorations", 600, 1_200],
    ],
  },
};

interface Event {
  date: ISODate;
  order: number;
  txn?: DemoTransaction;
  transfer?: DemoTransfer;
}

export function generateDemoData(options: { anchor: ISODate; seed?: number }): DemoData {
  const rng = new Random(options.seed ?? DEMO_SEED);
  const to = options.anchor;
  const from = startOfMonth(addMonths(to, -11));

  const balances: Record<AccountKey, number> = { salary: 0, savings: 0, cash: 0 };
  for (const a of DEMO_ACCOUNTS) balances[a.key] = a.openingBalancePaise;

  const transactions: DemoTransaction[] = [];
  const transfers: DemoTransfer[] = [];

  const pickMerchant = (list: Merchant[]) => rng.weighted(list.map((m) => [m, m.weight ?? 1] as const));

  let month = from;
  let monthIndex = 0;
  while (month <= to) {
    const year = fromISODate(month).getUTCFullYear();
    const m0 = fromISODate(month).getUTCMonth();
    const calMonth = m0 + 1;
    const dim = daysInMonth(year, m0);
    const lastDay = month.slice(0, 7) === to.slice(0, 7) ? Number(to.slice(8, 10)) : dim;
    const share = lastDay / dim; // fraction of the month that has happened
    const day = (d: number): ISODate => `${month.slice(0, 7)}-${String(Math.min(d, dim)).padStart(2, "0")}`;
    const inMonth = (d: number) => d >= 1 && d <= lastDay;

    const events: Event[] = [];
    const txn = (d: number, t: Omit<DemoTransaction, "date">, order = 5) => {
      if (inMonth(d)) events.push({ date: day(d), order, txn: { ...t, date: day(d) } });
    };
    const transfer = (d: number, t: Omit<DemoTransfer, "date">, order = 2) => {
      if (inMonth(d)) events.push({ date: day(d), order, transfer: { ...t, date: day(d) } });
    };
    /** Random day in the month, optionally biased towards Fri-Sun. */
    const randomDay = (weekendBias = 0): number => {
      for (let i = 0; i < 6; i++) {
        const d = rng.int(1, lastDay);
        const dow = fromISODate(day(d)).getUTCDay();
        const weekendish = dow === 0 || dow === 5 || dow === 6;
        if (!weekendBias || weekendish || !rng.chance(weekendBias)) return d;
      }
      return rng.int(1, lastDay);
    };
    /** Splits a monthly total across `count` transactions with random weights. */
    const spread = (category: string, merchants: Merchant[], count: number, weekendBias = 0, floor = 40, reserved = 0) => {
      const [lo, hi] = MONTHLY_RANGES[category];
      const target = Math.max(floor * 100, Math.round(rng.int(lo, hi) * share) * 100 - reserved);
      const n = Math.max(1, Math.round(count * share));
      const weights = Array.from({ length: n }, () => 0.4 + rng.float());
      const total = weights.reduce((s, w) => s + w, 0);
      let remaining = target;
      weights.forEach((w, i) => {
        const merchant = pickMerchant(merchants);
        let amount = i === n - 1 ? remaining : Math.max(floor * 100, Math.round((target * w) / total / 100) * 100);
        // Cash purchases stay small; anything larger is paid digitally.
        const cashy = merchant.account === "cash" && amount <= 900_00;
        if (i === n - 1) amount = Math.max(floor * 100, amount);
        remaining -= amount;
        const t: Omit<DemoTransaction, "date"> = {
          type: "EXPENSE",
          amountPaise: amount,
          description: merchant.description,
          category,
          account: cashy ? "cash" : "salary",
          paymentMethod: cashy ? merchant.method : merchant.method === "CASH" ? "UPI" : merchant.method,
        };
        const d = randomDay(weekendBias);
        txn(d, t);
      });
    };

    // --- Income -----------------------------------------------------------
    txn(1, {
      type: "INCOME",
      amountPaise: 68_500_00,
      description: "Salary credit: Northwind Analytics (fictional)",
      category: "Salary",
      account: "salary",
      paymentMethod: "BANK_TRANSFER",
    }, 0);
    if (rng.chance(0.4)) {
      txn(rng.int(16, 27), {
        type: "INCOME",
        amountPaise: rng.rupees(6_000, 18_000, 500),
        description: rng.pick(FREELANCE_GIGS),
        category: "Freelance",
        account: "salary",
        paymentMethod: "BANK_TRANSFER",
      }, 1);
    }
    if (calMonth === 4 && rng.chance(0.9)) {
      txn(rng.int(5, 12), {
        type: "INCOME",
        amountPaise: 41_000_00,
        description: "Annual performance bonus: Northwind Analytics (fictional)",
        category: "Salary",
        account: "salary",
        paymentMethod: "BANK_TRANSFER",
      }, 1);
    }

    // --- Fixed monthly outflows ---------------------------------------------
    const rent = monthIndex < 6 ? 15_000_00 : 15_750_00; // lease renewed mid-year
    txn(rng.int(3, 5), {
      type: "EXPENSE",
      amountPaise: rent,
      description: "Rent: 1BHK, Koramangala 5th Block",
      category: "Rent",
      account: "salary",
      paymentMethod: "NET_BANKING",
      notes: monthIndex === 6 ? "Rent revised after lease renewal" : undefined,
    });
    transfer(2, {
      from: "salary",
      to: "savings",
      amountPaise: (monthIndex < 6 ? 18_000 : 20_000) * 100,
      description: "Monthly savings transfer",
    });
    transfer(rng.int(2, 6), { from: "salary", to: "cash", amountPaise: 3_000_00, description: "ATM withdrawal" }, 3);

    // Utilities: Airtel broadband and postpaid, BESCOM electricity, cooking gas.
    txn(rng.int(6, 9), {
      type: "EXPENSE",
      amountPaise: 589_00,
      description: "Airtel Xstream Fiber broadband",
      category: "Utilities",
      account: "salary",
      paymentMethod: "AUTO_DEBIT",
    });
    txn(rng.int(10, 13), {
      type: "EXPENSE",
      amountPaise: rng.chance(0.5) ? 399_00 : 449_00,
      description: "Airtel postpaid mobile bill",
      category: "Utilities",
      account: "salary",
      paymentMethod: "AUTO_DEBIT",
    });
    const summer = calMonth >= 3 && calMonth <= 5;
    txn(rng.int(14, 18), {
      type: "EXPENSE",
      amountPaise: (summer ? rng.int(520, 760) : rng.int(280, 480)) * 100,
      description: "BESCOM electricity bill",
      category: "Utilities",
      account: "salary",
      paymentMethod: "UPI",
    });
    if (!summer && rng.chance(0.3)) {
      txn(rng.int(18, 26), {
        type: "EXPENSE",
        amountPaise: 905_00,
        description: "Indane LPG cylinder refill",
        category: "Utilities",
        account: "salary",
        paymentMethod: "UPI",
      });
    }

    // Subscriptions.
    txn(5, { type: "EXPENSE", amountPaise: 199_00, description: "Netflix subscription", category: "Subscriptions", account: "salary", paymentMethod: "AUTO_DEBIT" });
    txn(9, { type: "EXPENSE", amountPaise: 119_00, description: "Spotify Premium", category: "Subscriptions", account: "salary", paymentMethod: "AUTO_DEBIT" });
    txn(12, { type: "EXPENSE", amountPaise: 299_00, description: "Amazon Prime membership", category: "Subscriptions", account: "salary", paymentMethod: "AUTO_DEBIT" });
    txn(20, { type: "EXPENSE", amountPaise: 75_00, description: "iCloud storage", category: "Subscriptions", account: "salary", paymentMethod: "AUTO_DEBIT" });
    if (monthIndex >= 4) {
      txn(16, { type: "EXPENSE", amountPaise: 149_00, description: "YouTube Premium", category: "Subscriptions", account: "salary", paymentMethod: "AUTO_DEBIT" });
    }

    // Bengaluru Metro card top-ups.
    const metroTopups = Math.max(1, Math.round(2 * share));
    for (let i = 0; i < metroTopups; i++) {
      txn(i === 0 ? rng.int(1, Math.min(10, lastDay)) : rng.int(14, 22), {
        type: "EXPENSE",
        amountPaise: 500_00,
        description: "Bengaluru Metro card recharge",
        category: "Transport",
        account: "salary",
        paymentMethod: "UPI",
      });
    }

    // --- Variable spending, spread across the month -----------------------
    // Small cash spends (chai, snacks) count towards the Dining budget.
    let smallCash = 0;
    for (let i = 0, n = Math.round(rng.int(2, 4) * share); i < n; i++) {
      const amount = rng.rupees(30, 120, 5);
      smallCash += amount;
      txn(randomDay(0.3), {
        type: "EXPENSE",
        amountPaise: amount,
        description: rng.pick(["Chai and snacks", "Tender coconut", "Darshini breakfast"]),
        category: "Dining",
        account: "cash",
        paymentMethod: "CASH",
      });
    }
    spread("Groceries", GROCERY, rng.int(8, 11), 0.3, 80);
    spread("Dining", DINING, rng.int(9, 13), 0.65, 60, smallCash);
    // Transport budget minus the metro top-ups already added.
    {
      const [lo, hi] = MONTHLY_RANGES.Transport;
      const variable = Math.max(400, Math.round(rng.int(lo, hi) * share) - metroTopups * 500);
      const n = Math.max(1, Math.round(rng.int(7, 11) * share));
      let left = variable * 100;
      for (let i = 0; i < n; i++) {
        const merchant = pickMerchant(TRANSPORT);
        const amount = i === n - 1 ? Math.max(4_000, left) : Math.max(4_000, Math.round((left / (n - i)) * (0.6 + rng.float() * 0.8) / 100) * 100);
        left -= amount;
        const cash = merchant.account === "cash";
        txn(randomDay(0.2), {
          type: "EXPENSE",
          amountPaise: amount,
          description: merchant.description,
          category: "Transport",
          account: cash ? "cash" : "salary",
          paymentMethod: merchant.method,
        });
      }
    }
    spread("Shopping", SHOPPING, rng.int(2, 4), 0.4, 300);
    spread("Entertainment", ENTERTAINMENT, rng.int(1, 3), 0.7, 250);
    for (let i = 0, n = rng.int(1, 2); i < n; i++) {
      const merchant = pickMerchant(PERSONAL_CARE);
      txn(randomDay(0.4), {
        type: "EXPENSE",
        amountPaise: rng.rupees(250, 900, 10),
        description: merchant.description,
        category: "Personal care",
        account: "salary",
        paymentMethod: merchant.method,
      });
    }

    // --- Occasional and seasonal events -----------------------------------
    if (rng.chance(0.45)) {
      txn(randomDay(), {
        type: "EXPENSE",
        amountPaise: rng.rupees(180, 950, 5),
        description: rng.pick(["Apollo Pharmacy", "MedPlus pharmacy", "General physician consultation"]),
        category: "Health",
        account: "salary",
        paymentMethod: "UPI",
      });
    }
    if (calMonth === 6) {
      txn(rng.int(8, 20), {
        type: "EXPENSE",
        amountPaise: 7_850_00,
        description: "Dental treatment: root canal (Sabka Dentist)",
        category: "Health",
        account: "salary",
        paymentMethod: "DEBIT_CARD",
        notes: "One-off medical expense",
      });
    }
    if (calMonth === 2) {
      // Weekend trip to Mysuru and Coorg.
      const d = rng.int(7, 14);
      txn(d, { type: "EXPENSE", amountPaise: rng.rupees(1_800, 2_400, 10), description: "KSRTC Airavat bus tickets to Mysuru", category: "Travel", account: "salary", paymentMethod: "UPI" });
      txn(d + 1, { type: "EXPENSE", amountPaise: rng.rupees(5_200, 6_800, 50), description: "Homestay in Coorg (2 nights)", category: "Travel", account: "salary", paymentMethod: "UPI" });
      txn(d + 2, { type: "EXPENSE", amountPaise: rng.rupees(900, 1_600, 10), description: "Local sightseeing and meals, Coorg", category: "Travel", account: "cash", paymentMethod: "CASH" });
    }
    if (calMonth === 5) {
      // Goa holiday with friends, partly funded from savings.
      transfer(18, { from: "savings", to: "salary", amountPaise: 15_000_00, description: "Moved from savings for Goa trip" }, 1);
      txn(19, { type: "EXPENSE", amountPaise: rng.rupees(8_200, 9_600, 10), description: "IndiGo flights BLR to GOI (return)", category: "Travel", account: "salary", paymentMethod: "DEBIT_CARD" });
      txn(20, { type: "EXPENSE", amountPaise: rng.rupees(9_000, 11_500, 50), description: "Hotel in Anjuna (3 nights, shared)", category: "Travel", account: "salary", paymentMethod: "DEBIT_CARD" });
      txn(22, { type: "EXPENSE", amountPaise: rng.rupees(2_400, 3_400, 10), description: "Scooter rental and fuel, Goa", category: "Travel", account: "salary", paymentMethod: "UPI" });
    }
    if (calMonth === 12) {
      txn(rng.int(10, 14), { type: "EXPENSE", amountPaise: rng.rupees(5_400, 6_900, 10), description: "Flights to Visakhapatnam for year-end family visit", category: "Travel", account: "salary", paymentMethod: "DEBIT_CARD" });
    }
    if (calMonth === 9) {
      // The occasional big-ticket purchase.
      txn(rng.int(20, 26), {
        type: "EXPENSE",
        amountPaise: 24_999_00,
        description: "Flipkart Big Billion Days: new smartphone",
        category: "Shopping",
        account: "salary",
        paymentMethod: "DEBIT_CARD",
        notes: "Replaced a four-year-old phone",
      });
    }
    const festival = FESTIVALS[calMonth];
    if (festival) {
      for (const [description, lo, hi] of festival.items) {
        txn(randomDay(), {
          type: "EXPENSE",
          amountPaise: rng.rupees(lo, hi, 10),
          description,
          category: "Gifts & festivals",
          account: "salary",
          paymentMethod: "UPI",
          notes: `${festival.name} spending`,
        });
      }
    }
    if (calMonth === 11) {
      spread("Shopping", SHOPPING, 2, 0.5, 900); // Diwali sale shopping on top of the usual
    }
    if (rng.chance(0.25)) {
      txn(randomDay(), {
        type: "EXPENSE",
        amountPaise: rng.rupees(300, 1_500, 10),
        description: rng.pick(["Birthday gift for a colleague", "Wedding gift contribution", "Charity donation (GiveIndia)"]),
        category: "Gifts & festivals",
        account: "salary",
        paymentMethod: "UPI",
      });
    }

    // Returns: some online orders are refunded a few days later.
    const returnable = events.filter(
      (e) =>
        e.txn?.category === "Shopping" &&
        e.txn.type === "EXPENSE" &&
        e.txn.amountPaise >= 900_00 &&
        e.txn.amountPaise < 20_000_00 &&
        /Amazon|Myntra|Flipkart|Nykaa/.test(e.txn.description) &&
        Number(e.date.slice(8, 10)) <= lastDay - 3,
    );
    if (returnable.length && rng.chance(0.6)) {
      const original = rng.pick(returnable).txn!;
      const refundDay = Math.min(lastDay, Number(original.date.slice(8, 10)) + rng.int(3, 9));
      const partial = rng.chance(0.35);
      txn(refundDay, {
        type: "REFUND",
        amountPaise: partial ? Math.round(original.amountPaise / 200) * 100 : original.amountPaise,
        description: `Refund: ${original.description.replace(/ order$/, "")} return`,
        category: "Shopping",
        account: original.account,
        paymentMethod: original.paymentMethod,
        notes: partial ? "Partial refund for one returned item" : "Item returned",
      }, 4);
    }

    // --- Simulate balances in date order ----------------------------------
    events.sort((a, b) => (a.date === b.date ? a.order - b.order : a.date < b.date ? -1 : 1));
    for (const ev of events) {
      if (ev.transfer) {
        const t = ev.transfer;
        ensureBalance(t.from, t.amountPaise, t.date);
        balances[t.from] -= t.amountPaise;
        balances[t.to] += t.amountPaise;
        transfers.push(t);
      } else if (ev.txn) {
        const t = ev.txn;
        if (t.type === "EXPENSE") {
          ensureBalance(t.account, t.amountPaise, t.date);
          balances[t.account] -= t.amountPaise;
        } else {
          balances[t.account] += t.amountPaise;
        }
        transactions.push(t);
      }
    }

    // Month-end sweep: surplus above ₹45,000 in the salary account moves to savings.
    if (dim === lastDay && balances.salary > 75_000_00) {
      const amount = Math.floor((balances.salary - 45_000_00) / 5_000_00) * 5_000_00;
      balances.salary -= amount;
      balances.savings += amount;
      transfers.push({ date: day(dim), from: "salary", to: "savings", amountPaise: amount, description: "Month-end sweep to savings" });
    }

    // Quarterly savings interest at 3% p.a. on the closing balance.
    if (calMonth % 3 === 0 && dim === lastDay) {
      const amount = Math.round((balances.savings * 0.03) / 4 / 100) * 100;
      const t: DemoTransaction = {
        date: day(dim),
        type: "INCOME",
        amountPaise: amount,
        description: "Savings account interest (quarterly)",
        category: "Interest",
        account: "savings",
        paymentMethod: "BANK_TRANSFER",
      };
      balances.savings += amount;
      transactions.push(t);
    }

    month = addMonths(month, 1);
    monthIndex += 1;
  }

  /** Keeps accounts non-negative the way a real person would. */
  function ensureBalance(account: AccountKey, needed: number, date: ISODate) {
    if (account === "cash" && balances.cash < needed + 50_00) {
      const amount = Math.max(2_000_00, Math.ceil((needed - balances.cash + 500_00) / 1_000_00) * 1_000_00);
      ensureBalance("salary", amount, date);
      balances.salary -= amount;
      balances.cash += amount;
      transfers.push({ date, from: "salary", to: "cash", amountPaise: amount, description: "ATM withdrawal" });
    }
    if (account === "salary" && balances.salary < needed + 2_000_00) {
      const amount = Math.ceil((needed - balances.salary + 10_000_00) / 5_000_00) * 5_000_00;
      balances.savings -= amount;
      balances.salary += amount;
      transfers.push({ date, from: "savings", to: "salary", amountPaise: amount, description: "Top-up from savings" });
    }
  }

  return { range: { from, to }, accounts: DEMO_ACCOUNTS, transactions, transfers, closingBalancesPaise: { ...balances } };
}

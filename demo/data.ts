// Deterministic sample data for the demos (same rows on every load).

export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  'Ahmed', 'Fatima', 'Ali', 'Ayesha', 'Hassan', 'Zainab', 'Bilal', 'Maryam', 'Usman', 'Sana',
  'Omar', 'Hira', 'Emma', 'Liam', 'Sofia', 'Noah', 'Mia', 'Lucas', 'Aiko', 'Kenji',
  'Chen', 'Mei', 'Priya', 'Arjun', 'Lena', 'Jonas', 'Ines', 'Mateo', 'Amara', 'Kofi',
  'Elif', 'Emre', 'Nora', 'Oskar', 'Clara', 'Hugo', 'Yara', 'Tariq', 'Leila', 'Samir',
];

const LAST = [
  'Khan', 'Malik', 'Sheikh', 'Qureshi', 'Butt', 'Raza', 'Hussain', 'Iqbal', 'Siddiqui', 'Farooq',
  'Smith', 'Müller', 'Rossi', 'García', 'Dubois', 'Tanaka', 'Sato', 'Wang', 'Li', 'Patel',
  'Sharma', 'Nowak', 'Jensen', 'Larsen', 'Costa', 'Silva', 'Mensah', 'Okafor', 'Yilmaz', 'Demir',
  'Berg', 'Lund', 'Weber', 'Fischer', 'Moreau', 'Haddad', 'Nasser', 'Rahman', 'Aziz', 'Anwar',
];

export const COUNTRIES = [
  'Pakistan', 'Germany', 'United Kingdom', 'United States', 'France', 'Spain', 'Italy',
  'Japan', 'India', 'Türkiye', 'Sweden', 'Brazil', 'Nigeria', 'United Arab Emirates',
];

export const DEPARTMENTS = ['Engineering', 'Sales', 'Finance', 'Operations', 'Marketing', 'Support', 'Design', 'People'];

const ROLES = ['Analyst', 'Specialist', 'Senior Specialist', 'Team Lead', 'Manager', 'Director'];

export interface Employee {
  id: number;
  name: string;
  email: string;
  country: string;
  department: string;
  role: string;
  salary: number;
  bonus: number;
  age: number;
  startDate: string;
  active: boolean;
  rating: number;
  notes: string;
}

const pick = <T,>(r: () => number, list: T[]): T => list[Math.floor(r() * list.length)];
const pad = (n: number): string => (n < 10 ? '0' + n : String(n));

export function makeEmployees(count: number, seed = 7): Employee[] {
  const r = rng(seed);
  const rows: Employee[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const first = pick(r, FIRST);
    const last = pick(r, LAST);
    const role = pick(r, ROLES);
    const level = ROLES.indexOf(role);
    const salary = Math.round((32000 + level * 14000 + r() * 22000) / 100) * 100;
    const year = 2008 + Math.floor(r() * 18);
    rows[i] = {
      id: i + 1,
      name: `${first} ${last}`,
      email: `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, '') + `${i + 1}@example.com`,
      country: pick(r, COUNTRIES),
      department: pick(r, DEPARTMENTS),
      role,
      salary,
      bonus: Math.round(salary * r() * 0.15),
      age: 22 + Math.floor(r() * 40),
      startDate: `${year}-${pad(1 + Math.floor(r() * 12))}-${pad(1 + Math.floor(r() * 28))}`,
      active: r() > 0.18,
      rating: 1 + Math.floor(r() * 5),
      notes: '',
    };
  }
  return rows;
}

export interface OrderItem {
  sku: string;
  product: string;
  qty: number;
  price: number;
}

export interface Order {
  orderId: string;
  customer: string;
  country: string;
  date: string;
  status: 'Open' | 'Shipped' | 'Delivered' | 'Cancelled';
  total: number;
  items: OrderItem[];
}

const PRODUCTS = [
  'Cotton yarn 30s', 'Polyester yarn 150D', 'Denim fabric 12oz', 'Twill fabric', 'Zipper 20cm',
  'Brass button 18L', 'Sewing thread 5000m', 'Woven label', 'Carton box 60x40', 'Poly bag 30x40',
  'Hang tag', 'Elastic band 25mm', 'Interlining', 'Rivet set',
];

const CUSTOMERS = [
  'Northwind Apparel', 'Alpine Outfitters', 'Harbor Trading', 'Sunrise Textiles', 'Blue Thread Co.',
  'Meridian Wear', 'Cedar & Loom', 'Atlas Garments', 'Orchid Fashion', 'Summit Supply',
];

export function makeOrders(count: number, seed = 11): Order[] {
  const r = rng(seed);
  const statuses: Order['status'][] = ['Open', 'Shipped', 'Delivered', 'Cancelled'];
  return Array.from({ length: count }, (_, i) => {
    const n = 2 + Math.floor(r() * 6);
    const items: OrderItem[] = Array.from({ length: n }, (_, j) => ({
      sku: `SKU-${1000 + Math.floor(r() * 9000)}`,
      product: PRODUCTS[(i * 3 + j * 5 + Math.floor(r() * 3)) % PRODUCTS.length],
      qty: 10 + Math.floor(r() * 490),
      price: Math.round((0.4 + r() * 24) * 100) / 100,
    }));
    return {
      orderId: `PO-${24000 + i}`,
      customer: pick(r, CUSTOMERS),
      country: pick(r, COUNTRIES),
      date: `2026-${pad(1 + Math.floor(r() * 12))}-${pad(1 + Math.floor(r() * 28))}`,
      status: pick(r, statuses),
      total: Math.round(items.reduce((s, it) => s + it.qty * it.price, 0) * 100) / 100,
      items,
    };
  });
}

export interface OrgNode {
  path: string[];
  title: string;
  headcount: number;
  budget: number;
}

export function makeOrg(): OrgNode[] {
  const r = rng(23);
  const out: OrgNode[] = [];
  const teams: Record<string, string[]> = {
    Engineering: ['Platform', 'Web', 'Mobile', 'Data'],
    Sales: ['Europe', 'Asia', 'Americas'],
    Operations: ['Logistics', 'Procurement', 'Quality'],
    Finance: ['Accounting', 'Planning'],
  };
  out.push({ path: ['Huzkar Textiles'], title: 'Company', headcount: 1, budget: 250000 });
  for (const dept of Object.keys(teams)) {
    out.push({ path: ['Huzkar Textiles', dept], title: 'Department', headcount: 1, budget: 120000 });
    for (const team of teams[dept]) {
      out.push({ path: ['Huzkar Textiles', dept, team], title: 'Team', headcount: 1, budget: 60000 });
      const people = 3 + Math.floor(r() * 4);
      for (let i = 0; i < people; i++) {
        const name = `${pick(r, FIRST)} ${pick(r, LAST)}`;
        out.push({
          path: ['Huzkar Textiles', dept, team, name],
          title: pick(r, ROLES),
          headcount: 1,
          budget: 20000 + Math.floor(r() * 60) * 1000,
        });
      }
    }
  }
  return out;
}

export const money = (v: any): string =>
  v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export const money2 = (v: any): string =>
  v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export const shortDate = (v: any): string => {
  if (!v) return '';
  const [y, m, d] = String(v).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

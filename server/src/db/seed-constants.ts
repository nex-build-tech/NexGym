export type UserRole =
  | "super_admin"
  | "owner"
  | "manager"
  | "front_desk"
  | "trainer";

export const DEMO_ORG_ID = "11111111-1111-4111-8111-111111111111";
export const DEMO_BRANCH_KURLA_ID = "22222222-2222-4222-8222-222222222201";
export const DEMO_BRANCH_CHEMBUR_ID = "22222222-2222-4222-8222-222222222202";

export const DEMO_SAAS_PLANS = [
  {
    id: "saas-starter",
    slug: "starter",
    name: "Starter",
    price_inr: 1499,
    billing_cycle: "monthly",
    member_limit: 150,
    branch_limit: 1,
    features: {
      whatsapp_automation: false,
      bulk_import: true,
      pt_commissions: false,
      multi_branch: false,
      razorpay_links: false,
    },
    is_active: true,
  },
  {
    id: "saas-pro",
    slug: "pro",
    name: "Pro",
    price_inr: 2999,
    billing_cycle: "monthly",
    member_limit: 500,
    branch_limit: 3,
    features: {
      whatsapp_automation: true,
      bulk_import: true,
      pt_commissions: true,
      multi_branch: true,
      razorpay_links: true,
    },
    is_active: true,
  },
  {
    id: "saas-elite",
    slug: "elite",
    name: "Elite",
    price_inr: 5999,
    billing_cycle: "monthly",
    member_limit: 2500,
    branch_limit: 10,
    features: {
      whatsapp_automation: true,
      bulk_import: true,
      pt_commissions: true,
      multi_branch: true,
      razorpay_links: true,
    },
    is_active: true,
  },
];

export const DEMO_ORGANIZATION = {
  id: DEMO_ORG_ID,
  name: "PowerHouse Fitness",
  slug: "powerhouse-fitness",
  gstin: "27AABCP4821M1Z5",
  phone: "+91 98204 11223",
  email: "owner@powerhousefitness.in",
  address: "2nd Floor, Phoenix Arcade, LBS Marg, Kurla West",
  city: "Mumbai",
  state: "Maharashtra",
  brand_color: "#C6F432",
  receipt_prefix: "PHF",
  status: "active",
};

export const DEMO_BRANCHES = [
  {
    id: DEMO_BRANCH_KURLA_ID,
    org_id: DEMO_ORG_ID,
    name: "Kurla West (Flagship)",
    code: "KRL",
    address: "2nd Floor, Phoenix Arcade, LBS Marg, Kurla West, Mumbai 400070",
    city: "Mumbai",
    phone: "+91 98204 11223",
    receipt_prefix: "PHF",
    next_receipt_seq: 124,
    is_active: true,
  },
  {
    id: DEMO_BRANCH_CHEMBUR_ID,
    org_id: DEMO_ORG_ID,
    name: "Chembur East",
    code: "CHM",
    address: "3rd Floor, Diamond Plaza, Central Ave, Chembur, Mumbai 400071",
    city: "Mumbai",
    phone: "+91 98204 11224",
    receipt_prefix: "PHC",
    next_receipt_seq: 48,
    is_active: true,
  },
];

export const DEMO_USERS_BY_ROLE: Record<
  UserRole,
  { userId: string; fullName: string; email: string; phone: string }
> = {
  owner: {
    userId: "user-owner-1",
    fullName: "Rajesh Sawant",
    email: "rajesh@powerhousefitness.in",
    phone: "+91 98204 11223",
  },
  manager: {
    userId: "user-manager-1",
    fullName: "Sneha Kulkarni",
    email: "sneha@powerhousefitness.in",
    phone: "+91 98204 22334",
  },
  front_desk: {
    userId: "user-desk-1",
    fullName: "Pooja Nair",
    email: "desk@powerhousefitness.in",
    phone: "+91 98204 33445",
  },
  trainer: {
    userId: "user-trainer-1",
    fullName: "Vikram Rathod",
    email: "vikram@powerhousefitness.in",
    phone: "+91 98204 44556",
  },
  super_admin: {
    userId: "user-super-1",
    fullName: "Aarav Mehta (NexBuild)",
    email: "admin@nexbuild.in",
    phone: "+91 98190 00001",
  },
};

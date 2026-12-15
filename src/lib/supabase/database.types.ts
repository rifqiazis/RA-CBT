export type SchoolStatus = 'pending' | 'trial' | 'active' | 'suspended' | 'cancelled';
export type EducationLevel = 'SMP' | 'SMA' | 'SMK';
export type SchoolMembershipRole = 'school_admin' | 'teacher' | 'proctor';
export type SchoolMembershipStatus = 'invited' | 'active' | 'suspended';
export type SubscriptionStatus =
  | 'trial'
  | 'active'
  | 'past_due'
  | 'suspended'
  | 'cancelled'
  | 'expired';
export type BillingPeriod = 'monthly' | 'yearly';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'refunded';

export interface ProfileRow {
  id: string;
  full_name: string;
  phone: string | null;
  avatar_path: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlatformAdminRow {
  user_id: string;
  created_at: string;
}

export interface SchoolRow {
  id: string;
  name: string;
  npsn: string | null;
  school_code: string;
  education_levels: EducationLevel[];
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  timezone: string;
  status: SchoolStatus;
  created_at: string;
  updated_at: string;
}

export interface SchoolMembershipRow {
  id: string;
  school_id: string;
  user_id: string;
  role: SchoolMembershipRole;
  status: SchoolMembershipStatus;
  created_at: string;
}

export interface AcademicYearRow {
  id: string;
  school_id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  is_active: boolean;
  created_at: string;
}

export interface PlanRow {
  id: string;
  code: string;
  name: string;
  price_idr: number;
  billing_period: BillingPeriod;
  max_students: number;
  max_teachers: number;
  features: Record<string, unknown>;
  is_active: boolean;
  created_at: string;
}

export interface SchoolSubscriptionRow {
  id: string;
  school_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  starts_at: string;
  ends_at: string | null;
  trial_ends_at: string | null;
  external_customer_id: string | null;
  external_subscription_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentRow {
  id: string;
  school_id: string;
  subscription_id: string | null;
  provider: string;
  provider_reference: string | null;
  amount_idr: number;
  currency: string;
  status: PaymentStatus;
  paid_at: string | null;
  created_at: string;
}

export interface AuditLogRow {
  id: number;
  school_id: string | null;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

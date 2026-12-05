import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileCheck2,
  KeyRound,
  Landmark,
  Lock,
  MessageSquareWarning,
  Plus,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  GOVERNMENT_LEVEL_LABELS,
  GRIEVANCE_CATEGORY_LABELS,
  GRIEVANCE_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  VERIFICATION_STATUS_LABELS,
  t,
} from '../shared/i18n';
import { formatNpr } from '../shared/rulesEngine';
import type {
  ApplicationRecord,
  AuditLogRecord,
  AuthUser,
  CitizenProfile,
  GovernmentLevel,
  GrievanceRecord,
  GrievanceStatus,
  PaymentRecord,
  PaymentStatus,
  UserRole,
  VerificationStatus,
  WelfareScheme,
} from '../shared/types';

type AdminTab = 'queue' | 'grievances' | 'schemes' | 'payments' | 'users';

interface EnrichedAdminApp extends ApplicationRecord {
  profile: CitizenProfile | null;
}

export function AdminDashboardPage() {
  const {
    lang,
    user,
    authLoading,
    adminClaimed,
    adminPasscodeRequired,
    setSession,
    refreshConfig,
    apiFetch,
    setSchemes: setGlobalSchemes,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdminTab>('queue');
  const [stats, setStats] = useState<Record<string, number>>({});
  const [apps, setApps] = useState<EnrichedAdminApp[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedApp, setSelectedApp] = useState<EnrichedAdminApp | null>(null);
  const [adminSchemes, setAdminSchemes] = useState<WelfareScheme[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [grievances, setGrievances] = useState<GrievanceRecord[]>([]);
  const [grievanceDrafts, setGrievanceDrafts] = useState<
    Record<string, { status: GrievanceStatus; officerResponse: string }>
  >({});
  const [savingGrievanceId, setSavingGrievanceId] = useState<string | null>(null);
  const [issuedResetCodes, setIssuedResetCodes] = useState<
    Record<string, { code: string; expiresAt: string }>
  >({});
  const [usersList, setUsersList] = useState<AuthUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  // Bootstrap Admin Claim state
  const [bootName, setBootName] = useState('');
  const [bootId, setBootId] = useState('');
  const [bootPass, setBootPass] = useState('');
  const [bootPasscode, setBootPasscode] = useState('');
  const [bootLoading, setBootLoading] = useState(false);

  // Officer review form state
  const [reviewDecision, setReviewDecision] = useState<VerificationStatus>('verified');
  const [reviewNotes, setReviewNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [resolveFlags, setResolveFlags] = useState(true);
  const [submittingReview, setSubmittingReview] = useState(false);

  // Document preview modal
  const [previewDoc, setPreviewDoc] = useState<{
    url: string;
    mimeType: string;
    filename: string;
  } | null>(null);

  // Create Staff / User modal state
  const [newUserFullName, setNewUserFullName] = useState('');
  const [newUserIdentifier, setNewUserIdentifier] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('verification_officer');

  // Scheme edit state
  const [editingScheme, setEditingScheme] = useState<WelfareScheme | null>(null);

  const isStaff = user?.role === 'admin' || user?.role === 'verification_officer';
  const isAdmin = user?.role === 'admin';

  const loadAdminData = useCallback(async () => {
    if (!isStaff) return;
    setLoading(true);
    setBannerError('');
    try {
      const qParam = statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const requests: Promise<Response>[] = [
        apiFetch('/api/admin/stats'),
        apiFetch(`/api/admin/applications${qParam}`),
        apiFetch('/api/admin/schemes'),
        apiFetch('/api/admin/payments'),
        apiFetch('/api/admin/grievances'),
      ];
      if (isAdmin) {
        requests.push(apiFetch('/api/admin/users'));
        requests.push(apiFetch('/api/admin/audit-logs'));
      }

      const responses = await Promise.all(requests);
      const [statsRes, appsRes, schRes, payRes, grvRes, usersRes, logsRes] = responses;

      if (statsRes.ok) setStats((await statsRes.json()).stats || {});
      if (appsRes.ok) {
        const nextApps: EnrichedAdminApp[] = (await appsRes.json()).applications || [];
        setApps(nextApps);
        setSelectedApp((prev) => {
          if (prev) {
            const refreshed = nextApps.find((a) => a.id === prev.id);
            if (refreshed) return refreshed;
          }
          return nextApps[0] || null;
        });
      }
      if (schRes.ok) {
        const sList: WelfareScheme[] = (await schRes.json()).schemes || [];
        setAdminSchemes(sList);
      }
      if (payRes.ok) {
        setPayments((await payRes.json()).payments || []);
      }
      if (grvRes.ok) {
        const grvList: GrievanceRecord[] = (await grvRes.json()).grievances || [];
        setGrievances(grvList);
        const drafts: Record<string, { status: GrievanceStatus; officerResponse: string }> = {};
        for (const g of grvList) {
          drafts[g.id] = {
            status: g.status,
            officerResponse: g.officerResponse || '',
          };
        }
        setGrievanceDrafts(drafts);
      }
      if (usersRes?.ok) {
        setUsersList((await usersRes.json()).users || []);
      }
      if (logsRes?.ok) {
        setAuditLogs((await logsRes.json()).logs || []);
      }
    } catch {
      setBannerError('Could not load admin portal data.');
    } finally {
      setLoading(false);
    }
  }, [isStaff, isAdmin, statusFilter, apiFetch]);

  useEffect(() => {
    if (!authLoading && isStaff) {
      loadAdminData();
    }
  }, [authLoading, isStaff, statusFilter, loadAdminData]);

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError('');
    setBootLoading(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HaqApp' },
        credentials: 'include',
        body: JSON.stringify({
          fullName: bootName,
          identifier: bootId,
          password: bootPass,
          passcode: bootPasscode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error || 'Could not create initial admin account.');
        return;
      }
      setSession(data.user, data.token);
      await refreshConfig();
      setBannerSuccess('Initial Admin account created. Welcome to the HAQ Verification Portal.');
    } catch {
      setBannerError('Network error setting up admin account.');
    } finally {
      setBootLoading(false);
    }
  };

  const handleOpenPreview = async (docId: string, filename: string, mimeType: string) => {
    setBannerError('');
    try {
      const res = await apiFetch(`/api/documents/${encodeURIComponent(docId)}`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setBannerError(d.error || 'Unable to decrypt and view document.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setPreviewDoc({ url, mimeType: blob.type || mimeType, filename });
    } catch {
      setBannerError('Network error opening document.');
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    setSubmittingReview(true);
    setBannerError('');
    setBannerSuccess('');
    try {
      const res = await apiFetch(
        `/api/admin/applications/${encodeURIComponent(selectedApp.id)}/review`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision: reviewDecision,
            notes: reviewNotes,
            rejectionReason: reviewDecision === 'rejected_with_reason' ? rejectionReason : undefined,
            resolvedFlags: resolveFlags,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error || 'Review failed.');
        return;
      }
      setBannerSuccess(`Application updated to ${reviewDecision}.`);
      setReviewNotes('');
      setRejectionReason('');
      await loadAdminData();
      setSelectedApp((prev) => (prev ? { ...prev, ...data.application } : null));
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSaveScheme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingScheme) return;
    setBannerError('');
    setBannerSuccess('');
    const isExisting = adminSchemes.some((s) => s.id === editingScheme.id);
    const url = isExisting
      ? `/api/admin/schemes/${encodeURIComponent(editingScheme.id)}`
      : '/api/admin/schemes';
    const res = await apiFetch(url, {
      method: isExisting ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scheme: editingScheme }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerError(data.error || 'Could not save scheme.');
      return;
    }
    setAdminSchemes(data.schemes);
    setGlobalSchemes((data.schemes as WelfareScheme[]).filter((s) => s.active));
    setEditingScheme(null);
    setBannerSuccess('Government scheme configuration updated.');
  };

  const handleUpdatePayment = async (p: PaymentRecord) => {
    setBannerError('');
    setBannerSuccess('');
    const res = await apiFetch(`/api/admin/payments/${encodeURIComponent(p.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        approvedAmount: p.approvedAmount,
        lastPaymentDate: p.lastPaymentDate,
        nextExpectedPaymentDate: p.nextExpectedPaymentDate,
        authorityConfirmed: p.authorityConfirmed,
        paymentStatus: p.paymentStatus,
        notes: p.notes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerError(data.error || 'Failed to update payment record.');
      return;
    }
    setPayments((prev) => prev.map((item) => (item.id === p.id ? data.payment : item)));
    setBannerSuccess(`Updated payment schedule for ${p.allowanceName}.`);
  };

  const handleCreateStaffUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError('');
    setBannerSuccess('');
    const res = await apiFetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: newUserFullName,
        identifier: newUserIdentifier,
        password: newUserPassword,
        role: newUserRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerError(data.error || 'Could not create staff user.');
      return;
    }
    setUsersList((prev) => [data.user, ...prev]);
    setNewUserFullName('');
    setNewUserIdentifier('');
    setNewUserPassword('');
    setBannerSuccess(`Created ${data.user.role} account for ${data.user.fullName}.`);
  };

  const handleChangeUserRole = async (userId: string, role: UserRole) => {
    setBannerError('');
    const res = await apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerError(data.error || 'Role update failed.');
      return;
    }
    setUsersList((prev) => prev.map((u) => (u.id === userId ? data.user : u)));
    setBannerSuccess('User role updated.');
  };

  const handleGenerateResetCode = async (userId: string) => {
    setBannerError('');
    setBannerSuccess('');
    const res = await apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/reset-code`, {
      method: 'POST',
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerError(data.error || 'Could not generate password reset code.');
      return;
    }
    setIssuedResetCodes((prev) => ({
      ...prev,
      [userId]: { code: data.code, expiresAt: data.expiresAt },
    }));
    setBannerSuccess(`Generated 15-minute password reset code: ${data.code}`);
  };

  const handleSaveGrievance = async (grievanceId: string) => {
    const draft = grievanceDrafts[grievanceId];
    if (!draft) return;
    setSavingGrievanceId(grievanceId);
    setBannerError('');
    setBannerSuccess('');
    try {
      const res = await apiFetch(`/api/admin/grievances/${encodeURIComponent(grievanceId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: draft.status,
          officerResponse: draft.officerResponse,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error || 'Failed to save grievance response.');
        return;
      }
      setGrievances((prev) => prev.map((g) => (g.id === grievanceId ? data.grievance : g)));
      setBannerSuccess(`Updated grievance ${data.grievance.referenceNumber}.`);
      const statsRes = await apiFetch('/api/admin/stats');
      if (statsRes.ok) setStats((await statsRes.json()).stats || {});
    } finally {
      setSavingGrievanceId(null);
    }
  };

  if (authLoading) {
    return (
      <main className="max-w-5xl mx-auto px-4 py-12">
        <div className="haq-card rounded-2xl p-8 animate-pulse h-48" />
      </main>
    );
  }

  // Case A: First-run Admin Setup (no admin exists in DB yet)
  if (!user && !adminClaimed) {
    return (
      <main className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <section className="haq-card rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#DCEBE3] flex items-center justify-center">
              <Shield className="w-6 h-6 text-[#21866A]" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#123B32]">
                {t(lang, 'Initial Admin Setup', 'प्रारम्भिक एडमिन खाता सेटअप')}
              </h1>
              <p className="text-xs text-[#68766F]">
                {t(
                  lang,
                  'No admin account is registered yet. Claim the initial administrator role to manage verification & schemes.',
                  'अहिलेसम्म कुनै एडमिन खाता छैन। प्रमाणीकरण र योजना व्यवस्थापन गर्न पहिलो एडमिन खाता बनाउनुहोस्।'
                )}
              </p>
            </div>
          </div>

          {bannerError && (
            <div role="alert" className="p-3 rounded-xl bg-[#FDF2F0] text-sm text-[#9E3C2E] font-medium">
              {bannerError}
            </div>
          )}

          <form onSubmit={handleBootstrapAdmin} className="space-y-4">
            <div>
              <label htmlFor="boot-name" className="block text-sm font-semibold text-[#123B32] mb-1">
                {t(lang, 'Administrator Full Name', 'एडमिनको पूरा नाम')}
              </label>
              <input
                id="boot-name"
                type="text"
                required
                value={bootName}
                onChange={(e) => setBootName(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white"
              />
            </div>
            <div>
              <label htmlFor="boot-id" className="block text-sm font-semibold text-[#123B32] mb-1">
                {t(lang, 'Admin Email or Mobile', 'इमेल वा मोबाइल नम्बर')}
              </label>
              <input
                id="boot-id"
                type="text"
                required
                value={bootId}
                onChange={(e) => setBootId(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white"
              />
            </div>
            <div>
              <label htmlFor="boot-pass" className="block text-sm font-semibold text-[#123B32] mb-1">
                {t(lang, 'Password (8+ characters)', 'पासवर्ड (कम्तीमा ८ अक्षर)')}
              </label>
              <input
                id="boot-pass"
                type="password"
                required
                minLength={8}
                value={bootPass}
                onChange={(e) => setBootPass(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white"
              />
            </div>
            {adminPasscodeRequired && (
              <div>
                <label htmlFor="boot-code" className="block text-sm font-semibold text-[#123B32] mb-1">
                  {t(lang, 'Bootstrap Passcode (ADMIN_BOOTSTRAP_PASSCODE)', 'सेटअप पासकोड')}
                </label>
                <input
                  id="boot-code"
                  type="password"
                  required
                  value={bootPasscode}
                  onChange={(e) => setBootPasscode(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={bootLoading}
              className="w-full min-h-[48px] haq-gradient-primary text-white font-bold rounded-xl"
            >
              {bootLoading
                ? t(lang, 'Configuring...', 'सेटअप हुँदैछ...')
                : t(lang, 'Create Initial Admin Account', 'प्रारम्भिक एडमिन खाता खोल्नुहोस्')}
            </button>
          </form>
        </section>
      </main>
    );
  }

  // Case B: Not signed in & admin already claimed
  if (!user) {
    return (
      <main className="max-w-lg mx-auto px-4 sm:px-6 py-16">
        <div className="haq-card rounded-2xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-[#21866A] mx-auto" />
          <h1 className="text-2xl font-bold text-[#123B32]">
            {t(lang, 'Staff Sign-In Required', 'अधिकारी / एडमिन लगइन आवश्यक')}
          </h1>
          <p className="text-sm text-[#68766F]">
            {t(
              lang,
              'Please log in with an authorized Verification Officer or Administrator account to access this portal.',
              'यो पोर्टलमा प्रवेश गर्न आधिकारिक प्रमाणीकरण अधिकारी वा एडमिन खाताबाट लगइन गर्नुहोस्।'
            )}
          </p>
          <Link
            to="/login?redirect=%2Fadmin"
            className="min-h-[48px] px-6 py-3 haq-gradient-primary text-white font-semibold rounded-xl inline-flex items-center"
          >
            {t(lang, 'Log In as Staff / Admin', 'लगइन गर्नुहोस्')}
          </Link>
        </div>
      </main>
    );
  }

  // Case C: Citizen trying to view /admin
  if (!isStaff) {
    return (
      <main className="max-w-lg mx-auto px-4 sm:px-6 py-16">
        <div className="haq-card rounded-2xl p-8 text-center space-y-4 border-2 border-[#C75B4B]/60">
          <h1 className="text-2xl font-bold text-[#9E3C2E]">
            {t(lang, '403 — Access Restricted', '४०३ — पहुँच निषेधित')}
          </h1>
          <p className="text-sm text-[#68766F]">
            {t(
              lang,
              'This portal is restricted to Verification Officers and System Administrators. Citizen accounts cannot access officer review queues.',
              'यो क्षेत्र प्रमाणीकरण अधिकारी र एडमिनका लागि मात्र सुरक्षित छ।'
            )}
          </p>
          <Link
            to="/dashboard"
            className="min-h-[48px] px-6 py-3 haq-gradient-primary text-white font-semibold rounded-xl inline-flex items-center"
          >
            {t(lang, 'Return to My Dashboard', 'मेरो ड्यासबोर्डमा फर्कनुहोस्')}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#21866A]">
            {isAdmin ? 'Administrator Portal' : 'Verification Officer Portal'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#123B32]">
            {t(lang, 'HAQ Verification & Allowance Management', 'हक प्रमाणीकरण र भत्ता व्यवस्थापन')}
          </h1>
        </div>
        <button
          type="button"
          onClick={loadAdminData}
          className="min-h-[42px] px-4 py-2 border border-[#D9E2DC] bg-white rounded-xl text-sm font-semibold text-[#123B32] hover:bg-[#F6F7F2]"
        >
          {t(lang, 'Refresh Data', 'विवरण ताजा पार्नुहोस्')}
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { label: 'Users', val: stats.totalUsers ?? 0 },
          { label: 'Profiles', val: stats.totalProfiles ?? 0 },
          { label: 'Applications', val: stats.totalApplications ?? 0 },
          { label: 'Under Review', val: stats.underReviewCount ?? 0 },
          { label: 'Verified', val: stats.verifiedCount ?? 0 },
          { label: 'Flagged', val: stats.flaggedCount ?? 0 },
          { label: 'Open Grievances', val: stats.openGrievancesCount ?? 0 },
          { label: 'Active Schemes', val: stats.activeSchemesCount ?? 0 },
        ].map((st) => (
          <div key={st.label} className="haq-card rounded-2xl p-3.5 text-center">
            <p className="text-xl font-bold text-[#123B32] tabular-nums">{st.val}</p>
            <p className="text-xs text-[#68766F] font-semibold mt-0.5">{st.label}</p>
          </div>
        ))}
      </div>

      {bannerError && (
        <div role="alert" className="p-4 rounded-xl bg-[#FDF2F0] border border-[#C75B4B] text-sm text-[#9E3C2E] font-medium">
          {bannerError}
        </div>
      )}
      {bannerSuccess && (
        <div role="status" className="p-4 rounded-xl bg-[#DCEBE3] border border-[#21866A] text-sm text-[#123B32] font-semibold">
          {bannerSuccess}
        </div>
      )}

      {/* Portal Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#D9E2DC] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 ${
            activeTab === 'queue' ? 'bg-[#123B32] text-white' : 'bg-white border border-[#D9E2DC] text-[#123B32]'
          }`}
        >
          <FileCheck2 className="w-4 h-4" />
          <span>Verification Queue ({apps.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('grievances')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 ${
            activeTab === 'grievances' ? 'bg-[#123B32] text-white' : 'bg-white border border-[#D9E2DC] text-[#123B32]'
          }`}
        >
          <MessageSquareWarning className="w-4 h-4" />
          <span>Grievances ({grievances.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('schemes')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 ${
            activeTab === 'schemes' ? 'bg-[#123B32] text-white' : 'bg-white border border-[#D9E2DC] text-[#123B32]'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>Schemes & Rules ({adminSchemes.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 ${
            activeTab === 'payments' ? 'bg-[#123B32] text-white' : 'bg-white border border-[#D9E2DC] text-[#123B32]'
          }`}
        >
          <Landmark className="w-4 h-4" />
          <span>Payments ({payments.length})</span>
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 ${
              activeTab === 'users' ? 'bg-[#123B32] text-white' : 'bg-white border border-[#D9E2DC] text-[#123B32]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Users, Staff & Audit Logs</span>
          </button>
        )}
      </div>

      {/* TAB 1: VERIFICATION QUEUE */}
      {activeTab === 'queue' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="queue-filter" className="text-xs font-bold uppercase text-[#68766F]">
                Filter Status
              </label>
              <select
                id="queue-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="min-h-[38px] px-3 rounded-xl border border-[#D9E2DC] bg-white text-sm"
              >
                <option value="all">All Applications</option>
                <option value="under_review">Under Review</option>
                <option value="additional_info_required">Additional Info Required</option>
                <option value="documents_pending">Documents Pending</option>
                <option value="verified">Verified</option>
                <option value="rejected_with_reason">Rejected</option>
              </select>
            </div>

            {loading ? (
              <div className="haq-card rounded-2xl p-6 animate-pulse h-40" />
            ) : apps.length === 0 ? (
              <div className="haq-card rounded-2xl p-6 text-sm text-[#68766F]">
                No applications match this filter yet.
              </div>
            ) : (
              <div className="space-y-3">
                {apps.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setSelectedApp(a);
                      setReviewDecision(
                        a.verificationStatus === 'verified' ? 'verified' : 'verified'
                      );
                    }}
                    className={`w-full text-left haq-card rounded-2xl p-4 transition-all border-2 ${
                      selectedApp?.id === a.id
                        ? 'border-[#21866A] bg-[#DCEBE3]/30'
                        : 'border-transparent hover:border-[#D9E2DC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#123B32]">{a.applicantName}</p>
                        <p className="text-xs text-[#68766F]">
                          {a.referenceNumber ? `${a.referenceNumber} · ` : ''}
                          {a.district} · {a.selectedSchemeIds.length} scheme(s) ·{' '}
                          {a.documents?.length || 0} doc(s)
                        </p>
                      </div>
                      <span className="text-[11px] font-bold px-2 py-1 rounded bg-[#DCEBE3] text-[#123B32] shrink-0">
                        {VERIFICATION_STATUS_LABELS[a.verificationStatus][lang]}
                      </span>
                    </div>
                    {a.fraudFlags.length > 0 && (
                      <p className="mt-2 text-xs text-[#B57B1B] font-semibold inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{a.fraudFlags.length} pre-check item(s)</span>
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            {!selectedApp ? (
              <div className="haq-card rounded-2xl p-8 text-center text-sm text-[#68766F]">
                Select an application on the left to inspect citizen profile, encrypted documents, and consistency flags.
              </div>
            ) : (
              <div className="haq-card rounded-2xl p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6ECE7] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-bold text-[#123B32]">{selectedApp.applicantName}</h2>
                      {selectedApp.referenceNumber && (
                        <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-[#F6F7F2] border border-[#D9E2DC] text-[#123B32]">
                          {selectedApp.referenceNumber}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#68766F] mt-1">
                      App ID: {selectedApp.id} · {selectedApp.district}
                      {selectedApp.province ? ` (${selectedApp.province})` : ''}
                    </p>
                  </div>
                  <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#DCEBE3] text-[#123B32]">
                    {VERIFICATION_STATUS_LABELS[selectedApp.verificationStatus][lang]}
                  </span>
                </div>

                {/* Citizen Profile Details */}
                {selectedApp.profile && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-[#F6F7F2] p-4 rounded-xl border border-[#D9E2DC]">
                    <div>
                      <span className="text-[#68766F]">Age / DOB:</span>
                      <p className="font-bold text-[#123B32]">
                        {selectedApp.profile.age} yrs{' '}
                        {selectedApp.profile.date_of_birth
                          ? `(${selectedApp.profile.date_of_birth})`
                          : ''}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#68766F]">Marital / Disability:</span>
                      <p className="font-bold text-[#123B32]">
                        {selectedApp.profile.marital_status} · {selectedApp.profile.disability}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#68766F]">Monthly Income:</span>
                      <p className="font-bold text-[#123B32]">
                        {formatNpr(selectedApp.profile.monthly_income, 'en')}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#68766F]">Municipality / Ward:</span>
                      <p className="font-bold text-[#123B32]">
                        {selectedApp.profile.municipality || '—'} Ward{' '}
                        {selectedApp.profile.ward_number || '—'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#68766F]">Occupation:</span>
                      <p className="font-bold text-[#123B32]">
                        {selectedApp.profile.occupation}
                        {selectedApp.profile.occupation_other
                          ? ` (${selectedApp.profile.occupation_other})`
                          : ''}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#68766F]">Masked ID:</span>
                      <p className="font-bold text-[#123B32]">
                        {selectedApp.profile.citizenship_number_masked || 'Not provided'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Automated Flags */}
                {selectedApp.fraudFlags.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#FEF9EC] border border-[#E8B65C] space-y-2">
                    <p className="text-sm font-bold text-[#123B32] inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-[#B57B1B]" />
                      <span>Automated Consistency Checks (Human Review Required)</span>
                    </p>
                    <ul className="text-xs text-[#26332E] space-y-1">
                      {selectedApp.fraudFlags.map((f, i) => (
                        <li key={i}>
                          <strong>{f.title.en}:</strong> {f.detail.en}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Appeal Note if any */}
                {selectedApp.appealNote && (
                  <div className="p-4 rounded-xl bg-[#DCEBE3]/60 border border-[#21866A] text-sm">
                    <p className="font-bold text-[#123B32]">Citizen Appeal / Correction Note:</p>
                    <p className="text-[#26332E] mt-1">{selectedApp.appealNote}</p>
                  </div>
                )}

                {/* Uploaded Encrypted Documents */}
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-[#123B32]">
                    Uploaded Encrypted Documents ({selectedApp.documents?.length || 0})
                  </h3>
                  {!selectedApp.documents || selectedApp.documents.length === 0 ? (
                    <p className="text-xs text-[#68766F]">No documents uploaded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedApp.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-3 rounded-xl border border-[#D9E2DC] bg-white space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-bold text-[#123B32]">
                                {doc.docType} — {doc.originalFilename}
                              </p>
                              <p className="text-[#68766F]">
                                {Math.round(doc.fileSize / 1024)} KB · SHA256: {doc.fileSha256.slice(0, 12)}...
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenPreview(doc.id, doc.originalFilename, doc.mimeType)
                              }
                              className="px-3 py-1.5 rounded-lg bg-[#DCEBE3] text-[#123B32] font-semibold inline-flex items-center gap-1 hover:bg-[#C6D9CE]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Inspect Decrypted File</span>
                            </button>
                          </div>
                          {doc.ocrSummary && (
                            <div className="p-2 rounded-lg bg-[#F6F7F2] border border-[#E6ECE7] text-[11px] text-[#26332E]">
                              <strong>OCR Pre-check ({doc.ocrSummary.mode}):</strong>{' '}
                              {doc.ocrSummary.note}
                              {doc.ocrSummary.extractedName
                                ? ` · Extracted Name: ${doc.ocrSummary.extractedName}`
                                : ''}
                              {doc.ocrSummary.extractedDob
                                ? ` · Extracted DOB: ${doc.ocrSummary.extractedDob}`
                                : ''}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Status Timeline */}
                {selectedApp.statusHistory && selectedApp.statusHistory.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#E6ECE7]">
                    <h3 className="text-sm font-bold text-[#123B32]">
                      Status History ({selectedApp.statusHistory.length})
                    </h3>
                    <ul className="space-y-1.5 text-xs">
                      {selectedApp.statusHistory.map((h) => (
                        <li
                          key={h.id}
                          className="flex flex-wrap items-center justify-between gap-2 bg-[#F6F7F2] px-3 py-2 rounded-lg"
                        >
                          <span>
                            <strong className="text-[#123B32]">
                              {VERIFICATION_STATUS_LABELS[h.status]?.en || h.status}
                            </strong>
                            {h.note ? ` — ${h.note}` : ''}
                          </span>
                          <span className="text-[#68766F]">
                            {h.createdAt.slice(0, 16).replace('T', ' ')} ({h.changedByRole})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Officer Decision Form */}
                <form onSubmit={handleReviewSubmit} className="space-y-4 pt-4 border-t border-[#E6ECE7]">
                  <h3 className="text-sm font-bold text-[#123B32]">Officer Verification Decision</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="rev-decision" className="block text-xs font-semibold text-[#68766F] mb-1">
                        Decision
                      </label>
                      <select
                        id="rev-decision"
                        value={reviewDecision}
                        onChange={(e) => setReviewDecision(e.target.value as VerificationStatus)}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white text-sm font-semibold"
                      >
                        <option value="verified">Approve & Mark Verified</option>
                        <option value="additional_info_required">Request Additional Documents / Info</option>
                        <option value="under_review">Keep Under Review</option>
                        <option value="rejected_with_reason">Reject with Clear Reason</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#123B32] pt-5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={resolveFlags}
                        onChange={(e) => setResolveFlags(e.target.checked)}
                        className="w-4 h-4 accent-[#21866A]"
                      />
                      <span>Mark automated consistency flags as reviewed & resolved</span>
                    </label>
                  </div>

                  {reviewDecision === 'rejected_with_reason' && (
                    <div>
                      <label htmlFor="rev-reject" className="block text-xs font-semibold text-[#9E3C2E] mb-1">
                        Required Rejection Reason (shown to citizen) *
                      </label>
                      <textarea
                        id="rev-reject"
                        rows={2}
                        required
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="Explain clearly why eligibility or documents could not be verified..."
                        className="w-full p-3 rounded-xl border border-[#C75B4B] bg-white text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="rev-notes" className="block text-xs font-semibold text-[#68766F] mb-1">
                      Reviewer Note (optional)
                    </label>
                    <textarea
                      id="rev-notes"
                      rows={2}
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      placeholder="Add instructions or ward verification notes..."
                      className="w-full p-3 rounded-xl border border-[#D9E2DC] bg-white text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="min-h-[46px] px-6 py-2.5 haq-gradient-primary text-white font-bold rounded-xl disabled:opacity-50 inline-flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{submittingReview ? 'Saving Decision...' : 'Record Verification Decision'}</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1.5: GRIEVANCES */}
      {activeTab === 'grievances' && (
        <div className="space-y-4">
          {grievances.length === 0 ? (
            <div className="haq-card rounded-2xl p-8 text-sm text-[#68766F]">
              No citizen grievances have been submitted yet.
            </div>
          ) : (
            <div className="space-y-4">
              {grievances.map((g) => {
                const draft = grievanceDrafts[g.id] || {
                  status: g.status,
                  officerResponse: g.officerResponse || '',
                };
                return (
                  <div key={g.id} className="haq-card rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded bg-[#F6F7F2] border border-[#D9E2DC] text-[#123B32]">
                            {g.referenceNumber}
                          </span>
                          <h3 className="font-bold text-[#123B32]">{g.subject}</h3>
                        </div>
                        <p className="text-xs text-[#68766F] mt-1">
                          {GRIEVANCE_CATEGORY_LABELS[g.category]?.en || g.category} · Submitted{' '}
                          {g.createdAt.slice(0, 10)}
                          {g.applicationId ? ` · Linked App: ${g.applicationId.slice(0, 8)}` : ''}
                        </p>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#DCEBE3] text-[#123B32]">
                        {GRIEVANCE_STATUS_LABELS[g.status]?.en || g.status}
                      </span>
                    </div>

                    <p className="text-sm text-[#26332E] bg-[#F6F7F2] p-3 rounded-xl border border-[#E6ECE7]">
                      {g.description}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs">
                      <div>
                        <label
                          htmlFor={`grv-status-${g.id}`}
                          className="block font-semibold text-[#68766F] mb-1"
                        >
                          Status
                        </label>
                        <select
                          id={`grv-status-${g.id}`}
                          value={draft.status}
                          onChange={(e) =>
                            setGrievanceDrafts((prev) => ({
                              ...prev,
                              [g.id]: { ...draft, status: e.target.value as GrievanceStatus },
                            }))
                          }
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[#D9E2DC] bg-white"
                        >
                          <option value="submitted">Submitted</option>
                          <option value="in_review">Under Officer Review</option>
                          <option value="resolved">Resolved</option>
                          <option value="closed">Closed</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label
                          htmlFor={`grv-resp-${g.id}`}
                          className="block font-semibold text-[#68766F] mb-1"
                        >
                          Officer Response (visible to citizen)
                        </label>
                        <input
                          id={`grv-resp-${g.id}`}
                          type="text"
                          value={draft.officerResponse}
                          onChange={(e) =>
                            setGrievanceDrafts((prev) => ({
                              ...prev,
                              [g.id]: { ...draft, officerResponse: e.target.value },
                            }))
                          }
                          placeholder="Write clear guidance or resolution update..."
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[#D9E2DC] bg-white"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={savingGrievanceId === g.id}
                        onClick={() => handleSaveGrievance(g.id)}
                        className="min-h-[40px] px-4 py-2 haq-gradient-primary text-white font-semibold rounded-xl disabled:opacity-50"
                      >
                        {savingGrievanceId === g.id ? 'Saving...' : 'Save Response'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SCHEMES & RULES */}
      {activeTab === 'schemes' && (
        <div className="space-y-5">
          {isAdmin && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  setEditingScheme({
                    id: `custom-scheme-${Date.now().toString(36)}`,
                    name: { en: '', ne: '' },
                    simple_name: { en: '', ne: '' },
                    category: 'pension',
                    government_level: 'provincial',
                    province_coverage: 'Bagmati',
                    target_beneficiaries: { en: '', ne: '' },
                    description: { en: '', ne: '' },
                    benefit_amount: 1000,
                    benefit_period: 'monthly',
                    payment_frequency: { en: 'Monthly', ne: 'मासिक' },
                    duration: { en: 'Ongoing while eligible', ne: 'योग्य रहुन्जेल' },
                    criteria: {},
                    required_document_types: ['citizenship_id'],
                    documents: { en: ['Nepali Citizenship Certificate'], ne: ['नेपाली नागरिकता'] },
                    application_steps: { en: ['Visit Ward Office'], ne: ['वडा कार्यालय जानुहोस्'] },
                    grievance_steps: { en: ['Contact Municipality'], ne: ['नगरपालिकामा सम्पर्क गर्नुहोस्'] },
                    form_name: 'Local Form',
                    helpline: '1660-01-55500',
                    official_source: 'Local / Provincial Authority',
                    official_url: 'https://donidcr.gov.np',
                    last_verified_date: new Date().toISOString().slice(0, 10),
                    is_verified: false,
                    active: true,
                  })
                }
                className="min-h-[44px] px-4 py-2 haq-gradient-primary text-white text-sm font-semibold rounded-xl inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Government Scheme</span>
              </button>
            </div>
          )}

          {editingScheme && isAdmin && (
            <form onSubmit={handleSaveScheme} className="haq-card rounded-2xl p-6 space-y-4 border-2 border-[#21866A]">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#123B32]">Edit Scheme: {editingScheme.id}</h2>
                <button type="button" onClick={() => setEditingScheme(null)} className="text-sm text-[#68766F]">
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <label className="block font-semibold text-[#123B32] mb-1">Name (English)</label>
                  <input
                    type="text"
                    required
                    value={editingScheme.name.en}
                    onChange={(e) =>
                      setEditingScheme({
                        ...editingScheme,
                        name: { ...editingScheme.name, en: e.target.value },
                        simple_name: { ...editingScheme.simple_name, en: e.target.value },
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#123B32] mb-1">Name (Nepali)</label>
                  <input
                    type="text"
                    required
                    value={editingScheme.name.ne}
                    onChange={(e) =>
                      setEditingScheme({
                        ...editingScheme,
                        name: { ...editingScheme.name, ne: e.target.value },
                        simple_name: { ...editingScheme.simple_name, ne: e.target.value },
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#123B32] mb-1">Benefit Amount (NPR)</label>
                  <input
                    type="number"
                    required
                    value={editingScheme.benefit_amount}
                    onChange={(e) =>
                      setEditingScheme({ ...editingScheme, benefit_amount: Number(e.target.value) })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#123B32] mb-1">Government Level</label>
                  <select
                    value={editingScheme.government_level}
                    onChange={(e) =>
                      setEditingScheme({
                        ...editingScheme,
                        government_level: e.target.value as GovernmentLevel,
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white"
                  >
                    <option value="federal">Federal</option>
                    <option value="provincial">Provincial</option>
                    <option value="local">Local</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#123B32] mb-1">Official Source</label>
                  <input
                    type="text"
                    value={editingScheme.official_source}
                    onChange={(e) =>
                      setEditingScheme({ ...editingScheme, official_source: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC]"
                  />
                </div>
                <label className="flex items-center gap-2 font-semibold text-[#123B32]">
                  <input
                    type="checkbox"
                    checked={editingScheme.active}
                    onChange={(e) =>
                      setEditingScheme({ ...editingScheme, active: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#21866A]"
                  />
                  <span>Active in Recommendations</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-[#123B32]">
                  <input
                    type="checkbox"
                    checked={editingScheme.is_verified}
                    onChange={(e) =>
                      setEditingScheme({ ...editingScheme, is_verified: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#21866A]"
                  />
                  <span>Verified Scheme Rules</span>
                </label>
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 haq-gradient-primary text-white font-semibold rounded-xl"
              >
                Save Scheme Changes
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {adminSchemes.map((s) => (
              <div key={s.id} className="haq-card rounded-2xl p-5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#DCEBE3] text-[#123B32]">
                      {GOVERNMENT_LEVEL_LABELS[s.government_level][lang]}
                    </span>
                    <h3 className="font-bold text-[#123B32] mt-1">{s.name[lang]}</h3>
                  </div>
                  <div className="flex gap-1.5 text-[11px] font-bold shrink-0">
                    <span className={`px-2 py-0.5 rounded ${s.active ? 'bg-[#DCEBE3] text-[#123B32]' : 'bg-[#FDF2F0] text-[#9E3C2E]'}`}>
                      {s.active ? 'Active' : 'Inactive'}
                    </span>
                    <span className={`px-2 py-0.5 rounded ${s.is_verified ? 'bg-[#DCEBE3] text-[#123B32]' : 'bg-[#FEF9EC] text-[#B57B1B]'}`}>
                      {s.is_verified ? 'Verified' : 'Unverified'}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#68766F]">
                  {formatNpr(s.benefit_amount, 'en')} ({s.benefit_period}) · {s.official_source}
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setEditingScheme(s)}
                    className="text-xs font-semibold text-[#21866A] hover:underline"
                  >
                    Edit Scheme / Toggle Verified
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: PAYMENTS */}
      {activeTab === 'payments' && (
        <div className="space-y-4">
          {payments.length === 0 ? (
            <div className="haq-card rounded-2xl p-8 text-sm text-[#68766F]">
              No payment tracker records exist yet. Records are created when citizens confirm selected schemes.
            </div>
          ) : (
            <div className="space-y-4">
              {payments.map((p) => (
                <div key={p.id} className="haq-card rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-[#123B32]">{p.allowanceName}</h3>
                      <p className="text-xs text-[#68766F]">
                        Profile: {p.profileId} · Status: {PAYMENT_STATUS_LABELS[p.paymentStatus].en}
                      </p>
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs items-end">
                      <div>
                        <label className="block font-semibold text-[#68766F] mb-1">Status</label>
                        <select
                          value={p.paymentStatus}
                          onChange={(e) =>
                            setPayments((prev) =>
                              prev.map((item) =>
                                item.id === p.id
                                  ? { ...item, paymentStatus: e.target.value as PaymentStatus }
                                  : item
                              )
                            )
                          }
                          className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#D9E2DC] bg-white"
                        >
                          {Object.keys(PAYMENT_STATUS_LABELS).map((st) => (
                            <option key={st} value={st}>
                              {PAYMENT_STATUS_LABELS[st as PaymentStatus].en}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#68766F] mb-1">Amount (NPR)</label>
                        <input
                          type="number"
                          value={p.approvedAmount ?? ''}
                          onChange={(e) =>
                            setPayments((prev) =>
                              prev.map((item) =>
                                item.id === p.id
                                  ? {
                                      ...item,
                                      approvedAmount: e.target.value === '' ? null : Number(e.target.value),
                                    }
                                  : item
                              )
                            )
                          }
                          className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#D9E2DC]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#68766F] mb-1">Confirmed Next Date</label>
                        <input
                          type="date"
                          value={p.nextExpectedPaymentDate || ''}
                          onChange={(e) =>
                            setPayments((prev) =>
                              prev.map((item) =>
                                item.id === p.id
                                  ? { ...item, nextExpectedPaymentDate: e.target.value || null }
                                  : item
                              )
                            )
                          }
                          className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#D9E2DC]"
                        />
                      </div>
                      <label className="flex items-center gap-2 font-semibold text-[#123B32] pb-2">
                        <input
                          type="checkbox"
                          checked={p.authorityConfirmed}
                          onChange={(e) =>
                            setPayments((prev) =>
                              prev.map((item) =>
                                item.id === p.id
                                  ? { ...item, authorityConfirmed: e.target.checked }
                                  : item
                              )
                            )
                          }
                          className="w-4 h-4 accent-[#21866A]"
                        />
                        <span>Authority Confirmed</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleUpdatePayment(p)}
                        className="min-h-[38px] px-4 py-2 haq-gradient-primary text-white font-semibold rounded-xl"
                      >
                        Update Payment
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: USERS, STAFF & AUDIT LOGS (Admin Only) */}
      {activeTab === 'users' && isAdmin && (
        <div className="space-y-6">
          <form onSubmit={handleCreateStaffUser} className="haq-card rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#123B32]">Create Verification Officer or Staff Account</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={newUserFullName}
                onChange={(e) => setNewUserFullName(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-[#D9E2DC]"
              />
              <input
                type="text"
                required
                placeholder="Email or Mobile"
                value={newUserIdentifier}
                onChange={(e) => setNewUserIdentifier(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-[#D9E2DC]"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Password (8+ chars)"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-[#D9E2DC]"
              />
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                className="min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white"
              >
                <option value="verification_officer">Verification Officer</option>
                <option value="admin">Admin</option>
                <option value="citizen">Citizen</option>
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[42px] px-5 py-2 haq-gradient-primary text-white font-semibold rounded-xl"
            >
              Create Account
            </button>
          </form>

          <div className="haq-card rounded-2xl p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#123B32]">Accounts & Roles ({usersList.length})</h2>
            <div className="divide-y divide-[#E6ECE7] text-sm">
              {usersList.map((u) => {
                const issued = issuedResetCodes[u.id];
                return (
                  <div key={u.id} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-[#123B32]">{u.fullName}</p>
                        <p className="text-xs text-[#68766F]">{u.identifier}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleGenerateResetCode(u.id)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#21866A] bg-[#F6F7F2] text-[#123B32] text-xs font-semibold hover:bg-[#DCEBE3] inline-flex items-center gap-1.5"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-[#21866A]" />
                          <span>Generate Reset Code</span>
                        </button>
                        <select
                          value={u.role}
                          onChange={(e) => handleChangeUserRole(u.id, e.target.value as UserRole)}
                          aria-label={`Role for ${u.fullName}`}
                          className="min-h-[38px] px-3 rounded-xl border border-[#D9E2DC] bg-white text-xs font-semibold"
                        >
                          <option value="citizen">citizen</option>
                          <option value="verification_officer">verification_officer</option>
                          <option value="admin">admin</option>
                        </select>
                      </div>
                    </div>
                    {issued && (
                      <div className="p-2.5 rounded-xl bg-[#DCEBE3]/60 border border-[#21866A]/50 text-xs text-[#123B32] flex flex-wrap items-center justify-between gap-2">
                        <span>
                          One-time reset code: <strong className="font-mono text-sm">{issued.code}</strong>
                        </span>
                        <span className="text-[#68766F]">
                          Expires: {issued.expiresAt.slice(0, 16).replace('T', ' ')} UTC
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="haq-card rounded-2xl p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#123B32]">
              Recent Sanitized Audit Logs ({auditLogs.length})
            </h2>
            <div className="max-h-72 overflow-auto divide-y divide-[#E6ECE7] text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-2 flex flex-wrap justify-between gap-2">
                  <span>
                    <strong className="text-[#123B32]">{log.action}</strong> ({log.actorRole}) ·{' '}
                    {log.targetType}:{log.targetId.slice(0, 8)}
                  </span>
                  <span className="text-[#68766F]">{log.createdAt}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Decrypted Document Preview Modal */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.filename}
          className="fixed inset-0 z-50 bg-[#123B32]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-[#D9E2DC] flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[#123B32] truncate">{previewDoc.filename}</h2>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewDoc.url);
                  setPreviewDoc(null);
                }}
                aria-label="Close document preview"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[#F6F7F2]"
              >
                <X className="w-5 h-5 text-[#123B32]" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-[#F6F7F2] flex items-center justify-center min-h-[320px]">
              {previewDoc.mimeType.startsWith('image/') ? (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.filename}
                  className="max-w-full max-h-[70vh] object-contain rounded-lg"
                />
              ) : (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.filename}
                  className="w-full h-[70vh] rounded-lg border border-[#D9E2DC] bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

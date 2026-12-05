import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  FileCheck2,
  Landmark,
  MessageSquareWarning,
  PlusCircle,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  GRIEVANCE_CATEGORY_LABELS,
  GRIEVANCE_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  VERIFICATION_STATUS_LABELS,
  getDistrictLabel,
  t,
} from '../shared/i18n';
import { computeDaysUntilRenewal, formatNpr, toNepaliDigits } from '../shared/rulesEngine';
import type {
  ApplicationRecord,
  CitizenProfile,
  EligibilitySummary,
  GrievanceCategory,
  GrievanceRecord,
  NotificationRecord,
  PaymentRecord,
} from '../shared/types';

interface StoredProfileRow {
  profile: CitizenProfile;
  summary: EligibilitySummary;
}

export function AccountPage() {
  const navigate = useNavigate();
  const { lang, user, schemes, authLoading, apiFetch, logout, setUnreadNotifications } = useApp();

  const [rows, setRows] = useState<StoredProfileRow[]>([]);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [grievances, setGrievances] = useState<GrievanceRecord[]>([]);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Grievance submission state
  const [gCategory, setGCategory] = useState<GrievanceCategory>('delayed_application');
  const [gAppId, setGAppId] = useState('');
  const [gSubject, setGSubject] = useState('');
  const [gDescription, setGDescription] = useState('');
  const [gSubmitting, setGSubmitting] = useState(false);
  const [gError, setGError] = useState('');
  const [gSuccess, setGSuccess] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/api/dashboard/summary');
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t(lang, 'Failed to load dashboard.', 'ड्यासबोर्ड लोड गर्न सकिएन।'));
        return;
      }
      setRows(data.profiles || []);
      setApplications(data.applications || []);
      setPayments(data.payments || []);
      setGrievances(data.grievances || []);
      const notifs: NotificationRecord[] = data.notifications || [];
      setNotifications(notifs);
      setUnreadNotifications(Number(data.unreadCount || 0));
    } catch {
      setError(
        t(lang, 'Could not load dashboard summary.', 'तपाईंको ड्यासबोर्ड विवरण लोड गर्न सकिएन।')
      );
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch, lang, setUnreadNotifications]);

  useEffect(() => {
    if (!authLoading) {
      loadDashboard();
    }
  }, [authLoading, loadDashboard]);

  const handleMarkNotificationRead = async (notifId: string) => {
    await apiFetch(`/api/notifications/${encodeURIComponent(notifId)}/read`, { method: 'POST' });
    setNotifications((prev) => {
      const updated = prev.map((n) =>
        n.id === notifId && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n
      );
      setUnreadNotifications(updated.filter((n) => !n.readAt).length);
      return updated;
    });
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || now })));
    setUnreadNotifications(0);
  };

  const handleExportData = async () => {
    setError('');
    setActionMsg('');
    try {
      const res = await apiFetch('/api/account/export');
      if (!res.ok) {
        setError(t(lang, 'Could not export your data.', 'विवरण निर्यात गर्न सकिएन।'));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'haq-my-data-export.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setActionMsg(
        t(
          lang,
          'Your personal data JSON file has been downloaded.',
          'तपाईंको व्यक्तिगत विवरण JSON फाइलमा डाउनलोड भयो।'
        )
      );
    } catch {
      setError(t(lang, 'Failed to download export.', 'फाइल डाउनलोड गर्न सकिएन।'));
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setError('');
    try {
      const res = await apiFetch('/api/account/delete', { method: 'POST' });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || t(lang, 'Could not delete account.', 'खाता मेटाउन सकिएन।'));
        setDeleting(false);
        return;
      }
      await logout();
      navigate('/');
    } catch {
      setError(t(lang, 'Network error deleting account.', 'खाता मेटाउँदा नेटवर्क समस्या भयो।'));
      setDeleting(false);
    }
  };

  const handleSubmitGrievance = async (e: React.FormEvent) => {
    e.preventDefault();
    setGError('');
    setGSuccess('');
    setGSubmitting(true);
    try {
      const res = await apiFetch('/api/grievances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: gCategory,
          applicationId: gAppId || undefined,
          subject: gSubject,
          description: gDescription,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGError(data.error || t(lang, 'Could not submit grievance.', 'गुनासो दर्ता गर्न सकिएन।'));
        return;
      }
      setGrievances((prev) => [data.grievance, ...prev]);
      setGSubject('');
      setGDescription('');
      setGAppId('');
      setGSuccess(
        t(
          lang,
          `Grievance submitted (${data.grievance.referenceNumber}). An officer will review it.`,
          `गुनासो दर्ता भयो (${data.grievance.referenceNumber})। अधिकारीले समीक्षा गर्नुहुनेछ।`
        )
      );
    } catch {
      setGError(t(lang, 'Network error submitting grievance.', 'गुनासो पठाउँदा नेटवर्क समस्या भयो।'));
    } finally {
      setGSubmitting(false);
    }
  };

  if (authLoading || loading) {
    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="haq-card rounded-2xl p-8 animate-pulse space-y-4">
          <div className="h-7 bg-[#DCEBE3] rounded w-1/3" />
          <div className="h-24 bg-[#F6F7F2] rounded" />
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-14">
        <div className="haq-card haq-enter rounded-2xl p-8 text-center space-y-5">
          <h1 className="text-2xl font-bold text-[#123B32]">
            {t(lang, 'Sign In to View Your Dashboard', 'ड्यासबोर्ड हेर्न लगइन गर्नुहोस्')}
          </h1>
          <p className="text-[#68766F] leading-relaxed">
            {t(
              lang,
              'Log in or create a free account to track your profile, uploaded documents, officer verification status, and allowance payments.',
              'आफ्नो विवरण, अपलोड गरिएका कागजात, प्रमाणीकरण स्थिति र भत्ता भुक्तानी ट्र्याक गर्न लगइन वा नयाँ खाता खोल्नुहोस्।'
            )}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link
              to="/login"
              className="min-h-[48px] px-6 py-3 haq-gradient-primary text-white font-semibold rounded-xl hover:opacity-95 transition-opacity inline-flex items-center justify-center"
            >
              {t(lang, 'Log In', 'लगइन गर्नुहोस्')}
            </Link>
            <Link
              to="/signup"
              className="min-h-[48px] px-6 py-3 border border-[#D9E2DC] bg-white text-[#123B32] font-semibold rounded-xl hover:bg-[#F6F7F2] transition-colors inline-flex items-center justify-center"
            >
              {t(lang, 'Sign Up', 'नयाँ खाता खोल्नुहोस्')}
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const primaryProfile = rows[0]?.profile || null;
  const primarySummary = rows[0]?.summary || null;
  const latestApp = applications[0] || null;
  const recommendedCount = primarySummary
    ? primarySummary.qualifiedCount + primarySummary.potentialCount
    : 0;
  const selectedCount = applications.reduce(
    (acc, a) => acc + (a.selectedSchemeIds?.length || 0),
    0
  );
  const approvedCount = applications.filter((a) => a.verificationStatus === 'verified').length;
  const pendingCount = applications.filter(
    (a) =>
      a.verificationStatus === 'under_review' ||
      a.verificationStatus === 'documents_pending' ||
      a.verificationStatus === 'additional_info_required'
  ).length;
  const rejectedCount = applications.filter(
    (a) => a.verificationStatus === 'rejected_with_reason'
  ).length;
  const unreadNotifs = notifications.filter((n) => !n.readAt).length;

  // Compute annual/quarterly renewal reminders from applied schemes & verified applications
  const renewalItemsMap = new Map<
    string,
    { schemeId: string; schemeName: string; referenceDate: string; daysRemaining: number }
  >();
  for (const row of rows) {
    for (const applied of row.profile.appliedSchemes || []) {
      const sch = schemes.find((s) => s.id === applied.schemeId);
      if (!sch || renewalItemsMap.has(sch.id)) continue;
      renewalItemsMap.set(sch.id, {
        schemeId: sch.id,
        schemeName: sch.name[lang],
        referenceDate: applied.appliedDate,
        daysRemaining: computeDaysUntilRenewal(applied.appliedDate, sch.benefit_period),
      });
    }
  }
  for (const app of applications) {
    if (app.verificationStatus !== 'verified') continue;
    const refDate = (app.reviewedAt || app.submittedAt || app.createdAt).slice(0, 10);
    for (const sid of app.selectedSchemeIds) {
      const sch = schemes.find((s) => s.id === sid);
      if (!sch || renewalItemsMap.has(sch.id)) continue;
      renewalItemsMap.set(sch.id, {
        schemeId: sch.id,
        schemeName: sch.name[lang],
        referenceDate: refDate,
        daysRemaining: computeDaysUntilRenewal(refDate, sch.benefit_period),
      });
    }
  }
  const renewalItems = Array.from(renewalItemsMap.values()).sort(
    (a, b) => a.daysRemaining - b.daysRemaining
  );

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* 1. Personal Profile Header */}
      <section className="haq-card haq-enter rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#DCEBE3] text-[#123B32] flex items-center justify-center shrink-0">
              <UserCheck className="w-6 h-6 text-[#21866A]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-[#123B32] truncate">
                  {primaryProfile?.name || user.fullName}
                </h1>
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#DCEBE3] text-[#123B32]">
                  {t(lang, 'Registered', 'दर्ता भएको')}
                </span>
                {latestApp && (
                  <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#FEF9EC] border border-[#E8B65C] text-[#123B32]">
                    {VERIFICATION_STATUS_LABELS[latestApp.verificationStatus][lang]}
                  </span>
                )}
              </div>
              <p className="text-sm text-[#68766F] truncate mt-0.5">{user.identifier}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            {(user.role === 'admin' || user.role === 'verification_officer') && (
              <Link
                to="/admin"
                className="min-h-[46px] px-4 py-2.5 border border-[#123B32] bg-[#F6F7F2] text-[#123B32] text-sm font-semibold rounded-xl hover:bg-[#DCEBE3] inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4 text-[#21866A]" />
                <span>{t(lang, 'Officer / Admin Portal', 'अधिकारी / एडमिन पोर्टल')}</span>
              </Link>
            )}
            <Link
              to="/quiz"
              className="min-h-[46px] px-5 py-2.5 haq-gradient-primary text-white font-semibold rounded-xl hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <PlusCircle className="w-5 h-5 shrink-0" />
              <span>{t(lang, 'New Eligibility Check', 'नयाँ योग्यता जाँच')}</span>
            </Link>
          </div>
        </div>

        {primaryProfile && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[#E6ECE7] text-sm">
            <div className="bg-[#F6F7F2] rounded-xl p-3">
              <p className="text-xs text-[#68766F] font-semibold">
                {t(lang, 'Age & Date of Birth', 'उमेर र जन्म मिति')}
              </p>
              <p className="font-bold text-[#123B32] mt-0.5">
                {lang === 'ne' ? toNepaliDigits(primaryProfile.age) : primaryProfile.age}{' '}
                {t(lang, 'years', 'वर्ष')}
                {primaryProfile.date_of_birth ? ` (${primaryProfile.date_of_birth})` : ''}
              </p>
            </div>
            <div className="bg-[#F6F7F2] rounded-xl p-3">
              <p className="text-xs text-[#68766F] font-semibold">
                {t(lang, 'Location', 'ठेगाना')}
              </p>
              <p className="font-bold text-[#123B32] mt-0.5">
                {[
                  primaryProfile.municipality,
                  primaryProfile.ward_number
                    ? `${t(lang, 'Ward', 'वडा')} ${primaryProfile.ward_number}`
                    : '',
                  getDistrictLabel(primaryProfile.district, lang),
                  primaryProfile.province,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            </div>
            <div className="bg-[#F6F7F2] rounded-xl p-3">
              <p className="text-xs text-[#68766F] font-semibold">
                {t(lang, 'Monthly Income', 'मासिक आम्दानी')}
              </p>
              <p className="font-bold text-[#123B32] mt-0.5">
                {primaryProfile.no_income || primaryProfile.monthly_income === 0
                  ? t(lang, 'No income', 'आम्दानी छैन')
                  : formatNpr(primaryProfile.monthly_income, lang)}
              </p>
            </div>
            <div className="bg-[#F6F7F2] rounded-xl p-3">
              <p className="text-xs text-[#68766F] font-semibold">
                {t(lang, 'Citizenship Reference', 'नागरिकता नं.')}
              </p>
              <p className="font-bold text-[#123B32] mt-0.5">
                {primaryProfile.citizenship_number_masked ||
                  t(lang, 'Not entered yet', 'प्रविष्ट गरिएको छैन')}
              </p>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="p-4 bg-[#FDF2F0] border border-[#C75B4B]/50 rounded-xl text-[#9E3C2E] text-sm font-medium"
        >
          {error}
        </div>
      )}

      {actionMsg && (
        <div
          role="status"
          className="p-4 bg-[#DCEBE3] border border-[#21866A] rounded-xl text-[#123B32] text-sm font-semibold"
        >
          {actionMsg}
        </div>
      )}

      {/* 2. Allowance Profile Summary */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#123B32]">
          {t(lang, 'Allowance Summary & Verification Progress', 'भत्ता सारांश तथा प्रमाणीकरण स्थिति')}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: t(lang, 'Recommended', 'सिफारिस गरिएका'), val: recommendedCount, color: 'text-[#123B32]' },
            { label: t(lang, 'Selected', 'छानिएका'), val: selectedCount, color: 'text-[#21866A]' },
            { label: t(lang, 'Pending / Review', 'समीक्षाधीन'), val: pendingCount, color: 'text-[#B57B1B]' },
            { label: t(lang, 'Approved', 'स्वीकृत'), val: approvedCount, color: 'text-[#21866A]' },
            { label: t(lang, 'Rejected', 'अस्वीकृत'), val: rejectedCount, color: 'text-[#9E3C2E]' },
          ].map((stat, i) => (
            <div key={i} className="haq-card rounded-2xl p-4 text-center">
              <p className={`text-2xl font-bold tabular-nums ${stat.color}`}>
                {lang === 'ne' ? toNepaliDigits(stat.val) : stat.val}
              </p>
              <p className="text-xs font-semibold text-[#68766F] mt-1">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Applications Tracker */}
        {applications.length > 0 && (
          <div className="space-y-3 pt-2">
            {applications.map((app) => {
              const historyOpen = Boolean(expandedHistoryIds[app.id]);
              return (
                <div
                  key={app.id}
                  className="haq-card rounded-2xl p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#123B32]">{app.applicantName}</span>
                        {app.referenceNumber && (
                          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-[#F6F7F2] border border-[#D9E2DC] text-[#123B32]">
                            {t(lang, 'Ref:', 'दर्ता नं.:')} {app.referenceNumber}
                          </span>
                        )}
                        <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#DCEBE3] text-[#123B32]">
                          {VERIFICATION_STATUS_LABELS[app.verificationStatus][lang]}
                        </span>
                      </div>
                      <p className="text-xs text-[#68766F]">
                        {t(lang, 'Selected schemes:', 'छानिएका योजना:')}{' '}
                        {lang === 'ne'
                          ? toNepaliDigits(app.selectedSchemeIds.length)
                          : app.selectedSchemeIds.length}{' '}
                        · {t(lang, 'Uploaded documents:', 'अपलोड कागजात:')}{' '}
                        {lang === 'ne'
                          ? toNepaliDigits(app.documents?.length || 0)
                          : app.documents?.length || 0}
                      </p>
                      {app.rejectionReason && (
                        <p className="text-xs text-[#9E3C2E] bg-[#FDF2F0] px-3 py-1.5 rounded-lg">
                          {t(lang, 'Reason:', 'कारण:')} {app.rejectionReason}
                        </p>
                      )}
                      {app.reviewerNote && !app.rejectionReason && (
                        <p className="text-xs text-[#123B32] bg-[#FEF9EC] px-3 py-1.5 rounded-lg">
                          {t(lang, 'Officer note:', 'अधिकारी टिप्पणी:')} {app.reviewerNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {app.statusHistory && app.statusHistory.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryIds((prev) => ({ ...prev, [app.id]: !prev[app.id] }))
                          }
                          className="min-h-[44px] px-3.5 py-2 border border-[#D9E2DC] bg-white text-[#123B32] text-xs font-semibold rounded-xl hover:bg-[#F6F7F2] inline-flex items-center gap-1"
                        >
                          {historyOpen ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                          <span>{t(lang, 'Status History', 'स्थिति इतिहास')}</span>
                        </button>
                      )}
                      <Link
                        to={`/apply/${encodeURIComponent(app.profileId)}`}
                        className="min-h-[44px] px-4 py-2 haq-gradient-primary text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-1.5"
                      >
                        <FileCheck2 className="w-4 h-4" />
                        <span>
                          {app.verificationStatus === 'rejected_with_reason' ||
                          app.verificationStatus === 'additional_info_required'
                            ? t(lang, 'Upload / Appeal', 'अपलोड / पुनरावेदन')
                            : t(lang, 'Documents & Status', 'कागजात र स्थिति')}
                        </span>
                      </Link>
                    </div>
                  </div>

                  {historyOpen && app.statusHistory && app.statusHistory.length > 0 && (
                    <div className="pt-3 border-t border-[#E6ECE7] space-y-2">
                      <p className="text-xs font-bold text-[#68766F] uppercase">
                        {t(lang, 'Application Status Timeline', 'आवेदन प्रगतिको विवरण')}
                      </p>
                      <ul className="space-y-1.5 text-xs">
                        {app.statusHistory.map((h) => (
                          <li
                            key={h.id}
                            className="flex flex-wrap items-center justify-between gap-2 bg-[#F6F7F2] px-3 py-2 rounded-lg"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-[#123B32]">
                                {VERIFICATION_STATUS_LABELS[h.status]?.[lang] || h.status}
                              </span>
                              {h.note && <span className="text-[#26332E]">— {h.note}</span>}
                            </div>
                            <span className="text-[#68766F]">
                              {h.createdAt.slice(0, 10)} ({h.changedByRole})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Payment Information (Never Fabricated) */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Landmark className="w-5 h-5 text-[#21866A]" />
          <h2 className="text-xl font-bold text-[#123B32]">
            {t(lang, 'Allowance Payment Tracking', 'भत्ता भुक्तानी विवरण')}
          </h2>
        </div>

        {payments.length === 0 ? (
          <div className="haq-card rounded-2xl p-6 text-sm text-[#68766F]">
            {t(
              lang,
              'No allowance applications confirmed yet. Confirm your selected allowances from your eligibility results to track approval and payment schedules here.',
              'अहिलेसम्म कुनै भत्ता आवेदन पुष्टि गरिएको छैन। नतिजा पृष्ठबाट भत्ता छनोट गरेपछि यहाँ भुक्तानी विवरण देखिनेछ।'
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block haq-card rounded-2xl overflow-hidden">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-[#F6F7F2] border-b border-[#D9E2DC] text-xs uppercase text-[#68766F]">
                  <tr>
                    <th className="py-3.5 px-4">{t(lang, 'Allowance', 'भत्ता योजना')}</th>
                    <th className="py-3.5 px-4">{t(lang, 'Approved Amount', 'स्वीकृत रकम')}</th>
                    <th className="py-3.5 px-4">{t(lang, 'Frequency', 'अवधि')}</th>
                    <th className="py-3.5 px-4">{t(lang, 'Last Payment', 'अघिल्लो भुक्तानी')}</th>
                    <th className="py-3.5 px-4">{t(lang, 'Next Expected Date', 'अर्को भुक्तानी मिति')}</th>
                    <th className="py-3.5 px-4">{t(lang, 'Status', 'स्थिति')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECE7]">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3.5 px-4 font-semibold text-[#123B32]">{p.allowanceName}</td>
                      <td className="py-3.5 px-4 tabular-nums">
                        {p.approvedAmount !== null
                          ? formatNpr(p.approvedAmount, lang)
                          : t(lang, 'Pending approval', 'स्वीकृति बाँकी')}
                      </td>
                      <td className="py-3.5 px-4">{p.paymentFrequency}</td>
                      <td className="py-3.5 px-4">
                        {p.lastPaymentDate || t(lang, 'None yet', 'भुक्तानी भएको छैन')}
                      </td>
                      <td className="py-3.5 px-4">
                        {p.authorityConfirmed && p.nextExpectedPaymentDate ? (
                          <span className="font-semibold text-[#21866A]">
                            {p.nextExpectedPaymentDate}
                          </span>
                        ) : (
                          <span className="text-xs text-[#68766F]">
                            {t(
                              lang,
                              'Payment date not yet confirmed by the relevant authority.',
                              'सम्बन्धित निकायबाट भुक्तानी मिति अझै पुष्टि भएको छैन।'
                            )}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#DCEBE3] text-[#123B32]">
                          {PAYMENT_STATUS_LABELS[p.paymentStatus][lang]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {payments.map((p) => (
                <div key={p.id} className="haq-card rounded-2xl p-4 space-y-2 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-[#123B32]">{p.allowanceName}</h3>
                    <span className="text-xs font-bold px-2 py-1 rounded-lg bg-[#DCEBE3] text-[#123B32] shrink-0">
                      {PAYMENT_STATUS_LABELS[p.paymentStatus][lang]}
                    </span>
                  </div>
                  <p className="text-xs text-[#68766F]">
                    {t(lang, 'Amount:', 'रकम:')}{' '}
                    {p.approvedAmount !== null
                      ? formatNpr(p.approvedAmount, lang)
                      : t(lang, 'Pending approval', 'स्वीकृति बाँकी')}{' '}
                    · {p.paymentFrequency}
                  </p>
                  <p className="text-xs text-[#26332E]">
                    {p.authorityConfirmed && p.nextExpectedPaymentDate
                      ? `${t(lang, 'Confirmed next date:', 'अर्को मिति:')} ${p.nextExpectedPaymentDate}`
                      : t(
                          lang,
                          'Payment date not yet confirmed by the relevant authority.',
                          'सम्बन्धित निकायबाट भुक्तानी मिति अझै पुष्टि भएको छैन।'
                        )}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* 4. Saved Eligibility Profiles */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#123B32]">
          {t(lang, 'Saved Eligibility Profiles', 'सुरक्षित गरिएका विवरणहरू')}
        </h2>

        {rows.length === 0 ? (
          <div className="haq-card rounded-2xl p-8 text-center space-y-4">
            <p className="text-[#68766F] max-w-lg mx-auto">
              {t(
                lang,
                'You have not saved any eligibility profiles yet. Answer the questionnaire to see what allowances match your profile.',
                'अहिलेसम्म कुनै विवरण सुरक्षित गरिएको छैन। प्रश्नहरूको उत्तर दिएर योग्यता जाँच सुरु गर्नुहोस्।'
              )}
            </p>
            <Link
              to="/quiz"
              className="min-h-[48px] px-6 py-3 haq-gradient-primary text-white font-semibold rounded-xl hover:opacity-95 transition-opacity inline-flex items-center gap-2"
            >
              <span>{t(lang, 'Start Eligibility Check', 'योग्यता जाँच सुरु गर्नुहोस्')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {rows.map(({ profile, summary }) => (
              <div
                key={profile.id}
                className="haq-card haq-enter rounded-2xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold text-[#123B32]">{profile.name}</h3>
                      <p className="text-sm text-[#68766F]">
                        {lang === 'ne' ? toNepaliDigits(profile.age) : profile.age}{' '}
                        {t(lang, 'yrs', 'वर्ष')} · {getDistrictLabel(profile.district, lang)}
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-lg font-bold text-[#21866A] tabular-nums">
                        {formatNpr(summary.totalAnnualValue, lang)}
                        <span className="text-xs font-medium text-[#68766F]">
                          {t(lang, '/yr', '/वर्ष')}
                        </span>
                      </p>
                      <p className="text-xs text-[#68766F]">
                        {lang === 'ne'
                          ? toNepaliDigits(summary.qualifiedCount)
                          : summary.qualifiedCount}{' '}
                        {t(lang, 'eligible', 'योग्य')} ·{' '}
                        {lang === 'ne'
                          ? toNepaliDigits(summary.potentialCount)
                          : summary.potentialCount}{' '}
                        {t(lang, 'potential', 'सम्भावित')}
                      </p>
                    </div>
                  </div>

                  {profile.appliedSchemes.length > 0 && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#123B32] pt-1">
                      <CheckCircle2 className="w-4 h-4 text-[#21866A] shrink-0" />
                      <span>
                        {lang === 'ne'
                          ? toNepaliDigits(profile.appliedSchemes.length)
                          : profile.appliedSchemes.length}{' '}
                        {t(lang, 'marked as applied', 'आवेदन गरिएको')}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-[#E6ECE7]">
                  <Link
                    to={`/results/${profile.id}`}
                    className="flex-1 min-w-[140px] min-h-[44px] px-4 py-2 haq-gradient-primary text-white text-sm font-semibold rounded-xl hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-1.5"
                  >
                    <span>{t(lang, 'Results', 'नतिजा')}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                  <Link
                    to={`/apply/${profile.id}`}
                    className="min-h-[44px] px-3.5 py-2 border border-[#21866A] bg-[#F6F7F2] text-[#123B32] text-sm font-semibold rounded-xl hover:bg-[#DCEBE3] inline-flex items-center justify-center gap-1.5"
                  >
                    <FileCheck2 className="w-4 h-4 text-[#21866A]" />
                    <span>{t(lang, 'Documents', 'कागजात')}</span>
                  </Link>
                  <Link
                    to={`/quiz?profile_id=${profile.id}`}
                    className="min-h-[44px] px-3.5 py-2 border border-[#D9E2DC] bg-white text-[#123B32] text-sm font-semibold rounded-xl hover:bg-[#F6F7F2] inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>{t(lang, 'Edit', 'सच्याउनुहोस्')}</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Notifications Center */}
      <section className="haq-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#21866A]" />
            <h2 className="text-lg font-bold text-[#123B32]">
              {t(lang, 'Notifications & Alerts', 'सूचना तथा सन्देशहरू')}
            </h2>
            {unreadNotifs > 0 && (
              <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-[#C75B4B] text-white tabular-nums">
                {lang === 'ne' ? toNepaliDigits(unreadNotifs) : unreadNotifs}
              </span>
            )}
          </div>
          {unreadNotifs > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="text-xs font-semibold text-[#21866A] hover:underline inline-flex items-center gap-1"
            >
              <CheckCheck className="w-4 h-4" />
              <span>{t(lang, 'Mark all read', 'सबै पढेको चिन्ह लगाउनुहोस्')}</span>
            </button>
          )}
        </div>

        <p className="text-xs text-[#68766F]">
          {t(
            lang,
            'In-app alerts appear here automatically on registration, document review, and payment updates. External SMS/email delivery requires an external SMS/email gateway integration.',
            'दर्ता, कागजात समीक्षा र भुक्तानी अद्यावधिक हुँदा यहाँ सूचना देखिन्छ। बाह्य SMS वा इमेल सेवाका लागि छुट्टै गेटवे जडान आवश्यक पर्छ।'
          )}
        </p>

        {notifications.length === 0 ? (
          <p className="text-sm text-[#68766F]">
            {t(lang, 'No notifications yet.', 'अहिलेसम्म कुनै सूचना छैन।')}
          </p>
        ) : (
          <ul className="divide-y divide-[#E6ECE7]">
            {notifications.map((n) => (
              <li
                key={n.id}
                className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  n.readAt ? 'opacity-75' : ''
                }`}
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-[#123B32]">
                    {!n.readAt && (
                      <span className="inline-block w-2 h-2 rounded-full bg-[#21866A] mr-2" />
                    )}
                    {n.title}
                  </p>
                  <p className="text-xs text-[#26332E]">{n.message}</p>
                </div>
                {!n.readAt && (
                  <button
                    type="button"
                    onClick={() => handleMarkNotificationRead(n.id)}
                    className="self-start sm:self-center text-xs font-semibold text-[#123B32] px-3 py-1.5 rounded-lg border border-[#D9E2DC] hover:bg-[#F6F7F2] shrink-0"
                  >
                    {t(lang, 'Mark read', 'पढियो')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 5.5 Renewal Reminders & Shrawan Cycle */}
      <section className="haq-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-[#21866A]" />
          <h2 className="text-lg font-bold text-[#123B32]">
            {t(lang, 'Annual Renewal Reminders', 'वार्षिक नवीकरण सम्झना')}
          </h2>
        </div>
        <p className="text-xs text-[#68766F]">
          {t(
            lang,
            'In Nepal, social security allowances are normally renewed annually at the start of the fiscal year (Shrawan–Bhadra) at your local Ward Office. Below is an estimated countdown from your recorded application dates.',
            'नेपालमा सामाजिक सुरक्षा भत्ता सामान्यतया प्रत्येक आर्थिक वर्षको साउन–भदौ महिनामा वडा कार्यालयबाट नवीकरण गर्नुपर्छ। तल तपाईंको आवेदन मितिअनुसार अनुमानित दिन देखाइएको छ।'
          )}
        </p>

        {renewalItems.length === 0 ? (
          <p className="text-sm text-[#68766F]">
            {t(
              lang,
              'Once you mark schemes as applied or receive approval, renewal countdowns will appear here.',
              'तपाईंले योजना आवेदन गर्नुभएपछि वा स्वीकृत भएपछि नवीकरण सम्झना यहाँ देखिनेछ।'
            )}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {renewalItems.map((item) => (
              <div
                key={item.schemeId}
                className="p-4 rounded-xl bg-[#F6F7F2] border border-[#D9E2DC] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm text-[#123B32] truncate">{item.schemeName}</p>
                  <p className="text-xs text-[#68766F]">
                    {t(lang, 'Recorded date:', 'दर्ता मिति:')} {item.referenceDate}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-lg bg-[#DCEBE3] text-[#123B32] text-xs font-bold shrink-0 tabular-nums">
                  {lang === 'ne' ? toNepaliDigits(item.daysRemaining) : item.daysRemaining}{' '}
                  {t(lang, 'days left', 'दिन बाँकी')}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5.8 Grievances & Citizen Support */}
      <section id="grievances" className="haq-card rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <MessageSquareWarning className="w-5 h-5 text-[#21866A]" />
          <h2 className="text-lg font-bold text-[#123B32]">
            {t(lang, 'Grievances & Citizen Help Desk', 'गुनासो तथा सहायता कक्ष')}
          </h2>
        </div>
        <p className="text-xs text-[#68766F]">
          {t(
            lang,
            'Report delayed reviews, incorrect records, rejection disputes, or payment issues. Each submission receives a tracking reference number.',
            'समीक्षा ढिलाइ, विवरण त्रुटि, अस्वीकृति उपर गुनासो वा भुक्तानी समस्या भए यहाँ दर्ता गर्नुहोस्।'
          )}
        </p>

        {gError && (
          <div role="alert" className="p-3 rounded-xl bg-[#FDF2F0] border border-[#C75B4B] text-xs text-[#9E3C2E] font-medium">
            {gError}
          </div>
        )}
        {gSuccess && (
          <div role="status" className="p-3 rounded-xl bg-[#DCEBE3] border border-[#21866A] text-xs text-[#123B32] font-semibold">
            {gSuccess}
          </div>
        )}

        <form onSubmit={handleSubmitGrievance} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-[#F6F7F2] p-4 rounded-xl border border-[#D9E2DC]">
          <div>
            <label htmlFor="grievance-category" className="block text-xs font-semibold text-[#123B32] mb-1">
              {t(lang, 'Category', 'गुनासोको प्रकार')}
            </label>
            <select
              id="grievance-category"
              value={gCategory}
              onChange={(e) => setGCategory(e.target.value as GrievanceCategory)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white"
            >
              {(Object.keys(GRIEVANCE_CATEGORY_LABELS) as GrievanceCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {GRIEVANCE_CATEGORY_LABELS[cat][lang]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="grievance-app" className="block text-xs font-semibold text-[#123B32] mb-1">
              {t(lang, 'Related Application (optional)', 'सम्बन्धित आवेदन (ऐच्छिक)')}
            </label>
            <select
              id="grievance-app"
              value={gAppId}
              onChange={(e) => setGAppId(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white"
            >
              <option value="">{t(lang, 'General inquiry / None', 'सामान्य / कुनै पनि होइन')}</option>
              {applications.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.referenceNumber || a.id.slice(0, 8)} — {a.applicantName}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="grievance-subject" className="block text-xs font-semibold text-[#123B32] mb-1">
              {t(lang, 'Subject *', 'विषय *')}
            </label>
            <input
              id="grievance-subject"
              type="text"
              required
              minLength={3}
              value={gSubject}
              onChange={(e) => setGSubject(e.target.value)}
              placeholder={t(lang, 'Short title of your issue', 'समस्याको छोटो शीर्षक')}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="grievance-desc" className="block text-xs font-semibold text-[#123B32] mb-1">
              {t(lang, 'Details (at least 10 characters) *', 'विस्तृत विवरण (कम्तीमा १० अक्षर) *')}
            </label>
            <textarea
              id="grievance-desc"
              rows={3}
              required
              minLength={10}
              value={gDescription}
              onChange={(e) => setGDescription(e.target.value)}
              placeholder={t(
                lang,
                'Explain what happened and how our ward/verification team can help...',
                'के समस्या भयो र कसरी सहयोग गर्न सकिन्छ लेख्नुहोस्...'
              )}
              className="w-full p-3 rounded-xl border border-[#D9E2DC] bg-white"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={gSubmitting}
              className="min-h-[44px] px-5 py-2 haq-gradient-primary text-white font-semibold rounded-xl disabled:opacity-50"
            >
              {gSubmitting
                ? t(lang, 'Submitting...', 'पठाउँदैछ...')
                : t(lang, 'Submit Grievance', 'गुनासो दर्ता गर्नुहोस्')}
            </button>
          </div>
        </form>

        {grievances.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-[#123B32]">
              {t(lang, 'Your Submitted Grievances', 'तपाईंका दर्ता गुनासोहरू')} ({grievances.length})
            </h3>
            <div className="space-y-2.5">
              {grievances.map((g) => (
                <div
                  key={g.id}
                  className="p-4 rounded-xl border border-[#D9E2DC] bg-white space-y-1.5 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#F6F7F2] border border-[#D9E2DC] text-[#123B32]">
                        {g.referenceNumber}
                      </span>
                      <span className="font-bold text-[#123B32]">{g.subject}</span>
                    </div>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-[#DCEBE3] text-[#123B32]">
                      {GRIEVANCE_STATUS_LABELS[g.status][lang]}
                    </span>
                  </div>
                  <p className="text-xs text-[#68766F]">
                    {GRIEVANCE_CATEGORY_LABELS[g.category][lang]} · {g.createdAt.slice(0, 10)}
                  </p>
                  <p className="text-xs text-[#26332E]">{g.description}</p>
                  {g.officerResponse && (
                    <div className="mt-2 p-2.5 rounded-lg bg-[#DCEBE3]/50 border border-[#21866A]/40 text-xs text-[#123B32]">
                      <strong>{t(lang, 'Officer Response:', 'अधिकारीको जवाफ:')}</strong>{' '}
                      {g.officerResponse}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 6. Data Rights & Privacy Controls (DSAR) */}
      <section className="haq-card rounded-2xl p-6 space-y-4 border border-[#D9E2DC]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#21866A]" />
          <h2 className="text-lg font-bold text-[#123B32]">
            {t(lang, 'Your Privacy & Data Rights', 'तपाईंको गोपनीयता र डेटा अधिकार')}
          </h2>
        </div>
        <p className="text-sm text-[#68766F]">
          {t(
            lang,
            'You can download a complete copy of your stored personal details, eligibility records, and application status, or permanently delete and anonymize your account.',
            'तपाईंले आफ्नो सुरक्षित विवरण डाउनलोड गर्न वा खाता स्थायी रूपमा मेटाउन र अज्ञात बनाउन सक्नुहुन्छ।'
          )}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportData}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#21866A] bg-[#DCEBE3]/60 text-[#123B32] text-sm font-semibold hover:bg-[#DCEBE3] inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4 text-[#21866A]" />
            <span>{t(lang, 'Export My Data (JSON)', 'मेरो विवरण डाउनलोड (JSON)')}</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen((v) => !v)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#C75B4B]/60 bg-[#FDF2F0] text-[#9E3C2E] text-sm font-semibold hover:bg-[#FCE6E2] inline-flex items-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t(lang, 'Delete & Anonymize Account', 'खाता मेटाउनुहोस्')}</span>
          </button>
        </div>

        {confirmDeleteOpen && (
          <div className="p-4 rounded-xl bg-[#FDF2F0] border border-[#C75B4B] space-y-3">
            <div className="flex items-start gap-2 text-sm text-[#9E3C2E] font-medium">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <p>
                {t(
                  lang,
                  'This action deletes your encrypted documents, profiles, and account login. Please confirm if you wish to proceed.',
                  'यसले तपाईंका गोप्य कागजात, विवरण र खाता स्थायी रूपमा हटाउनेछ। के तपाईं निश्चित हुनुहुन्छ?'
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteAccount}
                className="min-h-[40px] px-4 py-2 bg-[#C75B4B] text-white text-sm font-bold rounded-xl disabled:opacity-50"
              >
                {deleting
                  ? t(lang, 'Deleting...', 'मेटाउँदैछ...')
                  : t(lang, 'Yes, Permanently Delete My Data', 'हो, स्थायी रूपमा मेटाउनुहोस्')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="min-h-[40px] px-4 py-2 border border-[#D9E2DC] bg-white text-[#123B32] text-sm font-semibold rounded-xl"
              >
                {t(lang, 'Cancel', 'रद्द गर्नुहोस्')}
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

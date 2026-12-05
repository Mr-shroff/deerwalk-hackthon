import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileCheck2,
  FileUp,
  Lock,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { VERIFICATION_STATUS_LABELS, t } from '../shared/i18n';
import { getRequiredDocumentsForSelection } from '../shared/rulesEngine';
import type {
  ApplicationRecord,
  CitizenProfile,
  DocumentType,
  RequiredDocumentSpec,
} from '../shared/types';

export function ApplyPage() {
  const { profileId } = useParams<{ profileId: string }>();
  const navigate = useNavigate();
  const {
    lang,
    user,
    authLoading,
    schemes,
    apiFetch,
    uploadFormDataWithProgress,
    refreshNotificationsCount,
  } = useApp();

  const [profile, setProfile] = useState<CitizenProfile | null>(null);
  const [application, setApplication] = useState<ApplicationRecord | null>(null);
  const [requiredDocs, setRequiredDocs] = useState<RequiredDocumentSpec[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploadingType, setUploadingType] = useState<DocumentType | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadError, setUploadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState('');
  const [appealNote, setAppealNote] = useState('');
  const [appealing, setAppealing] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{
    url: string;
    mimeType: string;
    filename: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!profileId) return;
    setLoading(true);
    setError('');
    try {
      // If signed in and profile was anonymous, bind ownership cleanly first
      if (user && profileId !== 'kamala') {
        await apiFetch(`/api/profiles/${encodeURIComponent(profileId)}/claim`, {
          method: 'POST',
        }).catch(() => null);
      }

      const pRes = await apiFetch(`/api/profiles/${encodeURIComponent(profileId)}`);
      const pData = await pRes.json();
      if (!pRes.ok) {
        setError(pData.error || t(lang, 'Profile not found.', 'विवरण भेटिएन।'));
        return;
      }

      const loadedProfile: CitizenProfile = pData.profile;
      setProfile(loadedProfile);

      const latestApp: ApplicationRecord | null = pData.latestApplication || null;
      setApplication(latestApp);

      const selectedIds =
        latestApp?.selectedSchemeIds?.length
          ? latestApp.selectedSchemeIds
          : loadedProfile.selectedSchemes || [];

      setRequiredDocs(getRequiredDocumentsForSelection(loadedProfile, selectedIds, schemes));
    } catch {
      setError(t(lang, 'Could not load application details.', 'आवेदन विवरण लोड गर्न सकिएन।'));
    } finally {
      setLoading(false);
    }
  }, [profileId, user, apiFetch, schemes, lang]);

  useEffect(() => {
    if (!authLoading) {
      loadData();
    }
  }, [authLoading, loadData]);

  const handleFileUpload = async (docType: DocumentType, file: File | null) => {
    if (!file || !application) return;
    setUploadError('');
    setSubmitMessage('');

    if (file.size > 5 * 1024 * 1024) {
      setUploadError(
        t(lang, 'File must be 5 MB or smaller.', 'फाइलको साइज ५ एमबीभन्दा कम हुनुपर्छ।')
      );
      return;
    }

    const formData = new FormData();
    formData.append('docType', docType);
    formData.append('file', file);

    setUploadingType(docType);
    setUploadProgress(10);

    try {
      const res = await uploadFormDataWithProgress(
        `/api/applications/${encodeURIComponent(application.id)}/documents`,
        formData,
        (pct) => setUploadProgress(pct)
      );
      if (res.ok && res.data.application) {
        setApplication(res.data.application as ApplicationRecord);
      } else {
        setUploadError(
          String(res.data.error || t(lang, 'Upload failed.', 'कागजात अपलोड हुन सकेन।'))
        );
      }
    } catch {
      setUploadError(t(lang, 'Network error during upload.', 'अपलोड गर्दा नेटवर्क समस्या भयो।'));
    } finally {
      setUploadingType(null);
    }
  };

  const handleOpenPreview = async (docId: string, filename: string, mimeType: string) => {
    setUploadError('');
    try {
      const res = await apiFetch(`/api/documents/${encodeURIComponent(docId)}`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setUploadError(d.error || t(lang, 'Could not open preview.', 'फाइल खोल्न सकिएन।'));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setPreviewDoc({ url, mimeType: blob.type || mimeType, filename });
    } catch {
      setUploadError(t(lang, 'Network error opening document.', 'फाइल खोल्दा समस्या भयो।'));
    }
  };

  const closePreview = () => {
    if (previewDoc?.url) {
      URL.revokeObjectURL(previewDoc.url);
    }
    setPreviewDoc(null);
  };

  const handleSubmitApplication = async () => {
    if (!application) return;
    setSubmitting(true);
    setUploadError('');
    try {
      const res = await apiFetch(
        `/api/applications/${encodeURIComponent(application.id)}/submit`,
        { method: 'POST' }
      );
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error || t(lang, 'Submission failed.', 'आवेदन पेस गर्न सकिएन।'));
        return;
      }
      setApplication(data.application);
      setSubmitMessage(
        t(
          lang,
          'Your application and encrypted documents have been submitted for officer verification.',
          'तपाईंको आवेदन र गोप्य कागजातहरू प्रमाणीकरणका लागि सफलतापूर्वक पेस गरिएको छ।'
        )
      );
      refreshNotificationsCount();
    } catch {
      setUploadError(t(lang, 'Network error submitting application.', 'नेटवर्क समस्या भयो।'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!application || appealNote.trim().length < 5) return;
    setAppealing(true);
    setUploadError('');
    try {
      const res = await apiFetch(
        `/api/applications/${encodeURIComponent(application.id)}/appeal`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ appealNote }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error || 'Could not submit appeal.');
        return;
      }
      setApplication(data.application);
      setAppealNote('');
      setSubmitMessage(
        t(
          lang,
          'Your correction / appeal note has been submitted for re-review.',
          'तपाईंको सच्याउने निवेदन पुनः समीक्षाका लागि पठाइएको छ।'
        )
      );
    } finally {
      setAppealing(false);
    }
  };

  if (loading || authLoading) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="haq-card rounded-2xl p-8 animate-pulse space-y-4">
          <div className="h-7 bg-[#DCEBE3] rounded w-1/2" />
          <div className="h-32 bg-[#F6F7F2] rounded" />
        </div>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <div className="haq-card rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-bold text-[#123B32]">
            {t(lang, 'Application Not Ready', 'आवेदन तयार छैन')}
          </h1>
          <p className="text-sm text-[#68766F]">{error}</p>
          <Link
            to="/quiz"
            className="min-h-[48px] px-6 py-3 haq-gradient-primary text-white font-semibold rounded-xl inline-flex items-center"
          >
            {t(lang, 'Start Eligibility Check', 'योग्यता जाँच सुरु गर्नुहोस्')}
          </Link>
        </div>
      </main>
    );
  }

  if (!application || application.selectedSchemeIds.length === 0) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <div className="haq-card rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-bold text-[#123B32]">
            {t(lang, 'Select Allowances First', 'पहिले योजना छान्नुहोस्')}
          </h1>
          <p className="text-sm text-[#68766F]">
            {t(
              lang,
              'Please choose and confirm the allowances you wish to apply for on your results page.',
              'कृपया नतिजा पृष्ठबाट आफूले आवेदन गर्न चाहेको भत्ता छनोट गरी पुष्टि गर्नुहोस्।'
            )}
          </p>
          <Link
            to={`/results/${encodeURIComponent(profile.id)}`}
            className="min-h-[48px] px-6 py-3 haq-gradient-primary text-white font-semibold rounded-xl inline-flex items-center"
          >
            {t(lang, 'Back to Results', 'नतिजामा फर्कनुहोस्')}
          </Link>
        </div>
      </main>
    );
  }

  const uploadedDocs = application.documents || [];
  const uploadedByType = new Map(uploadedDocs.map((d) => [d.docType, d]));

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/results/${encodeURIComponent(profile.id)}`}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#123B32] hover:text-[#21866A]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t(lang, 'Back to Recommendations', 'सिफारिस नतिजामा फर्कनुहोस्')}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {application.referenceNumber && (
            <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#F6F7F2] border border-[#D9E2DC] text-[#123B32] tabular-nums">
              {t(lang, 'Ref:', 'दर्ता नं.:')} {application.referenceNumber}
            </span>
          )}
          <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#DCEBE3] text-[#123B32]">
            {VERIFICATION_STATUS_LABELS[application.verificationStatus][lang]}
          </span>
        </div>
      </div>

      {/* Security & Selected Summary Banner */}
      <section className="haq-card rounded-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#DCEBE3] flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-[#21866A]" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-[#123B32]">
              {t(lang, 'Document Upload & Identity Verification', 'कागजात अपलोड र पहिचान प्रमाणीकरण')}
            </h1>
            <p className="text-sm text-[#68766F] leading-relaxed">
              {t(
                lang,
                'All uploaded documents (.pdf, .jpg, .jpeg, .png, max 5 MB) are encrypted at rest and accessible only to you and authorized verification officers.',
                'अपलोड गरिएका सबै कागजातहरू (.pdf, .jpg, .png, अधिकतम ५ एमबी) सुरक्षित रूपमा इन्क्रिप्ट गरिन्छ र तपाईं र आधिकारिक अधिकारीले मात्र हेर्न सक्नुहुन्छ।'
              )}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F6F7F2] border border-[#D9E2DC] text-sm text-[#26332E]">
          <p className="font-semibold text-[#123B32]">
            {t(lang, 'Selected Schemes:', 'छानिएका योजनाहरू:')}{' '}
            {application.selectedSchemeIds
              .map((sid) => schemes.find((s) => s.id === sid)?.name[lang] || sid)
              .join(' · ')}
          </p>
        </div>
      </section>

      {/* Sign-in gate for secure encrypted document ownership */}
      {!user ? (
        <section className="haq-card rounded-2xl p-6 sm:p-8 border-2 border-[#E8B65C] space-y-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-6 h-6 text-[#21866A] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#123B32]">
                {t(
                  lang,
                  'Sign In or Create a Free Account to Upload Documents',
                  'कागजात सुरक्षित अपलोड गर्न लगइन वा नयाँ खाता खोल्नुहोस्'
                )}
              </h2>
              <p className="text-sm text-[#68766F]">
                {t(
                  lang,
                  'To protect your citizenship and identity documents, uploads are tied strictly to your personal account.',
                  'तपाईंको नागरिकता र परिचय कागजातको सुरक्षाका लागि व्यक्तिगत खातामा लगइन गर्न आवश्यक छ।'
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to={`/login?redirect=${encodeURIComponent(`/apply/${profile.id}`)}`}
              className="min-h-[46px] px-5 py-2.5 haq-gradient-primary text-white font-semibold rounded-xl inline-flex items-center"
            >
              {t(lang, 'Log In', 'लगइन गर्नुहोस्')}
            </Link>
            <Link
              to={`/signup?redirect=${encodeURIComponent(`/apply/${profile.id}`)}`}
              className="min-h-[46px] px-5 py-2.5 border border-[#D9E2DC] bg-white text-[#123B32] font-semibold rounded-xl inline-flex items-center hover:bg-[#F6F7F2]"
            >
              {t(lang, 'Create Account', 'नयाँ खाता खोल्नुहोस्')}
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* Dynamic Required Documents List */}
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-[#123B32]">
              {t(lang, 'Required Documents Checklist', 'आवश्यक कागजातहरूको सूची')}
            </h2>

            {uploadError && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-[#FDF2F0] border border-[#C75B4B]/60 text-sm text-[#9E3C2E] font-medium"
              >
                {uploadError}
              </div>
            )}

            {submitMessage && (
              <div
                role="status"
                className="p-4 rounded-xl bg-[#DCEBE3] border border-[#21866A] text-sm text-[#123B32] font-semibold"
              >
                {submitMessage}
              </div>
            )}

            <div className="space-y-4">
              {requiredDocs.map((reqDoc) => {
                const uploaded = uploadedByType.get(reqDoc.docType);
                const isUploading = uploadingType === reqDoc.docType;
                return (
                  <div
                    key={reqDoc.docType}
                    className="haq-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {uploaded ? (
                          <CheckCircle2 className="w-5 h-5 text-[#21866A] shrink-0" />
                        ) : (
                          <FileCheck2 className="w-5 h-5 text-[#68766F] shrink-0" />
                        )}
                        <h3 className="text-base font-bold text-[#123B32]">
                          {reqDoc.label[lang]}
                        </h3>
                      </div>
                      <p className="text-xs text-[#68766F]">{reqDoc.reason[lang]}</p>

                      {uploaded && (
                        <div className="pt-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#21866A]">
                            <span>
                              {uploaded.originalFilename} ({Math.round(uploaded.fileSize / 1024)} KB)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenPreview(
                                  uploaded.id,
                                  uploaded.originalFilename,
                                  uploaded.mimeType
                                )
                              }
                              className="inline-flex items-center gap-1 text-[#123B32] underline hover:text-[#21866A]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{t(lang, 'Preview', 'हेर्नुहोस्')}</span>
                            </button>
                          </div>
                          {uploaded.ocrSummary && (
                            <p
                              className={`text-[11px] px-2.5 py-1 rounded-lg inline-block ${
                                uploaded.ocrSummary.documentReadable
                                  ? 'bg-[#DCEBE3]/60 text-[#123B32]'
                                  : 'bg-[#FEF9EC] text-[#9E660D]'
                              }`}
                            >
                              {uploaded.ocrSummary.note}
                              {uploaded.ocrSummary.extractedName
                                ? ` (${uploaded.ocrSummary.extractedName})`
                                : ''}
                            </p>
                          )}
                        </div>
                      )}

                      {isUploading && (
                        <div className="w-full max-w-xs h-2 bg-[#DCEBE3] rounded-full overflow-hidden mt-2">
                          <div
                            className="h-full bg-[#21866A] transition-all"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <label className="min-h-[44px] px-4 py-2 rounded-xl border border-[#21866A] bg-[#F6F7F2] hover:bg-[#DCEBE3] text-[#123B32] text-sm font-semibold cursor-pointer inline-flex items-center justify-center gap-2 shrink-0 transition-colors">
                      <FileUp className="w-4 h-4 text-[#21866A]" />
                      <span>
                        {uploaded
                          ? t(lang, 'Replace File', 'अर्को फाइल राख्नुहोस्')
                          : t(lang, 'Upload PDF / Image', 'फाइल अपलोड गर्नुहोस्')}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          handleFileUpload(reqDoc.docType, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Automated Verification / Consistency Check Notice (Calm, non-accusatory) */}
          {application.fraudFlags.length > 0 && (
            <section className="p-5 rounded-2xl bg-[#FEF9EC] border border-[#E8B65C] space-y-2.5">
              <div className="flex items-center gap-2 font-bold text-[#123B32]">
                <AlertTriangle className="w-5 h-5 text-[#B57B1B]" />
                <span>
                  {t(
                    lang,
                    'Automated Pre-Check Items for Officer Review',
                    'अधिकारी समीक्षाका लागि देखाइएका बुँदाहरू'
                  )}
                </span>
              </div>
              <ul className="space-y-1.5 text-sm text-[#26332E]">
                {application.fraudFlags.map((flag, i) => (
                  <li key={i}>
                    <strong>{flag.title[lang]}:</strong> {flag.detail[lang]}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Rejection / Appeal / Correction Section */}
          {(application.verificationStatus === 'rejected_with_reason' ||
            application.verificationStatus === 'additional_info_required') && (
            <section className="haq-card rounded-2xl p-6 border-2 border-[#C75B4B]/60 space-y-4">
              <h2 className="text-lg font-bold text-[#9E3C2E]">
                {t(
                  lang,
                  'Officer Feedback & Appeal / Correction Request',
                  'अधिकारीको प्रतिक्रिया र सच्याउने / पुनरावेदन निवेदन'
                )}
              </h2>
              {application.rejectionReason && (
                <p className="text-sm text-[#26332E] bg-[#FDF2F0] p-3 rounded-xl">
                  {application.rejectionReason}
                </p>
              )}
              {application.reviewerNote && !application.rejectionReason && (
                <p className="text-sm text-[#26332E] bg-[#FEF9EC] p-3 rounded-xl">
                  {application.reviewerNote}
                </p>
              )}
              <form onSubmit={handleSubmitAppeal} className="space-y-3">
                <label htmlFor="appeal-note" className="block text-sm font-semibold text-[#123B32]">
                  {t(
                    lang,
                    'Submit Correction Note or Appeal Explanation',
                    'सच्याइएको विवरण वा पुनरावेदन कारण लेख्नुहोस्'
                  )}
                </label>
                <textarea
                  id="appeal-note"
                  rows={3}
                  value={appealNote}
                  onChange={(e) => setAppealNote(e.target.value)}
                  placeholder={t(
                    lang,
                    'Explain any corrected details or newly uploaded documents...',
                    'नयाँ कागजात वा सच्याइएको विवरण लेख्नुहोस्...'
                  )}
                  className="w-full p-3.5 rounded-xl border border-[#D9E2DC] bg-white text-sm"
                />
                <button
                  type="submit"
                  disabled={appealing || appealNote.trim().length < 5}
                  className="min-h-[46px] px-5 py-2.5 haq-gradient-primary text-white font-semibold rounded-xl disabled:opacity-50"
                >
                  {appealing
                    ? t(lang, 'Sending...', 'पठाइँदैछ...')
                    : t(lang, 'Submit Appeal / Re-Review', 'पुनः समीक्षाका लागि पठाउनुहोस्')}
                </button>
              </form>
            </section>
          )}

          {/* Submit Application Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-2">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="min-h-[48px] px-5 py-2.5 border border-[#D9E2DC] bg-white text-[#123B32] font-semibold rounded-xl hover:bg-[#F6F7F2]"
            >
              {t(lang, 'Go to My Dashboard', 'मेरो ड्यासबोर्डमा जानुहोस्')}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitApplication}
              className="min-h-[54px] px-7 py-3 haq-gradient-primary text-white font-bold rounded-xl hover:opacity-95 disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <Send className="w-5 h-5 shrink-0" />
              <span>
                {submitting
                  ? t(lang, 'Submitting...', 'पेस हुँदैछ...')
                  : t(lang, 'Submit Application for Verification', 'प्रमाणीकरणका लागि आवेदन पेस गर्नुहोस्')}
              </span>
            </button>
          </div>
          {/* Application Status History Timeline */}
          {application.statusHistory && application.statusHistory.length > 0 && (
            <section className="haq-card rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#123B32]">
                {t(lang, 'Application Status Timeline', 'आवेदन प्रगतिको इतिहास')}
              </h2>
              <ol className="space-y-2 text-xs">
                {application.statusHistory.map((h) => (
                  <li
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F6F7F2]"
                  >
                    <div>
                      <span className="font-bold text-[#123B32]">
                        {VERIFICATION_STATUS_LABELS[h.status]?.[lang] || h.status}
                      </span>
                      {h.note && <span className="text-[#26332E]"> — {h.note}</span>}
                    </div>
                    <span className="text-[#68766F] tabular-nums">
                      {h.createdAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}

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
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.url}
                  download={previewDoc.filename}
                  className="px-3 py-1.5 rounded-lg border border-[#D9E2DC] text-xs font-semibold text-[#123B32] hover:bg-[#F6F7F2]"
                >
                  {t(lang, 'Download', 'डाउनलोड')}
                </a>
                <button
                  type="button"
                  onClick={closePreview}
                  aria-label={t(lang, 'Close preview', 'बन्द गर्नुहोस्')}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[#F6F7F2]"
                >
                  <X className="w-5 h-5 text-[#123B32]" />
                </button>
              </div>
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

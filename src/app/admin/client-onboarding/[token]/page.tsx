"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, CircleAlert,
  FileText, LoaderCircle, LockKeyhole, Send, UploadCloud, X,
} from "lucide-react";

type FieldType = "text" | "textarea" | "email" | "phone" | "number" | "select" | "radio" | "checkbox" | "date" | "file" | "url";
type UploadedFile = { bucket: string; path: string; name: string; type: string; size: number };
type Question = { id: string; label: string; type: FieldType; description?: string; placeholder?: string; required?: boolean; options?: string[] };
type Step = { id: number; title: string; description?: string; questions: Question[] };
type FormDetails = { formName?: string; statusLabel?: string; projectLabel?: string; heading?: string; introduction?: string; confirmationMessage?: string };
type OnboardingForm = { id: string; formName: string; details: FormDetails; steps: Step[] };
type Invitation = { email: string; expiresAt?: string | null };
type ApiResponse = { success?: boolean; error?: string; message?: string; invitation?: Invitation; form?: OnboardingForm; file?: UploadedFile };
type AnswerValue = string | string[] | UploadedFile;

const inputClass = "co-public-input w-full rounded-xl border px-3.5 py-3 text-sm outline-none transition sm:text-[15px]";
const REVIEW_STEP_TITLE = "Review All Answers";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_FILES = ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip";

function isAnswerEmpty(value: unknown): boolean {
  if (Array.isArray(value)) return value.length === 0;
  return value === undefined || value === null || (typeof value === "string" && value.trim() === "");
}
function isUploadedFile(value: unknown): value is UploadedFile {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) &&
    typeof (value as UploadedFile).path === "string" &&
    typeof (value as UploadedFile).name === "string");
}
function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
function formatExpiry(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}
function formatFileSize(size: number) {
  return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ClientOnboardingPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const [form, setForm] = useState<OnboardingForm | null>(null);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [clientName, setClientName] = useState("");
  const [activeStep, setActiveStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const steps = useMemo(() => {
    if (!Array.isArray(form?.steps)) return [];
    return form.steps
      .filter((step): step is Step => Boolean(step) && typeof step.id === "number" && typeof step.title === "string" && Array.isArray(step.questions))
      .map((step) => ({
        ...step,
        questions: step.questions.filter((question): question is Question =>
          Boolean(question) && typeof question.id === "string" && typeof question.label === "string" && typeof question.type === "string"),
      }));
  }, [form]);

  const totalSteps = steps.length + 1;
  const isReviewStep = activeStep === steps.length;
  const currentStep = steps[activeStep];
  const progress = totalSteps ? Math.round(((activeStep + 1) / totalSteps) * 100) : 0;

  const loadForm = useCallback(async () => {
    if (!token) { setError("This invitation link is invalid."); setLoading(false); return; }
    try {
      setLoading(true); setError("");
      const response = await fetch(`/api/client-onboarding/${encodeURIComponent(token)}`, { method: "GET", cache: "no-store" });
      const data: ApiResponse = await response.json().catch(() => ({}));
      if (!response.ok || !data.form) throw new Error(data.error || "This onboarding invitation is unavailable.");
      if (!Array.isArray(data.form.steps) || data.form.steps.length === 0) throw new Error("This onboarding form does not contain any steps.");
      setForm(data.form); setInvitation(data.invitation ?? null);
    } catch (loadError) { setError(getErrorMessage(loadError)); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void loadForm(); }, [loadForm]);

  const setAnswer = (questionId: string, value: AnswerValue | "") => {
    setAnswers((previous) => {
      const next = { ...previous };
      if (value === "") delete next[questionId];
      else next[questionId] = value;
      return next;
    });
    setFieldErrors((previous) => {
      if (!previous[questionId]) return previous;
      const next = { ...previous }; delete next[questionId]; return next;
    });
  };

  const uploadFile = async (question: Question, file?: File) => {
    if (!file || !token) return;
    if (file.size <= 0) { setFieldErrors((p) => ({ ...p, [question.id]: "The selected file is empty." })); return; }
    if (file.size > MAX_FILE_SIZE) { setFieldErrors((p) => ({ ...p, [question.id]: "Each file must be 10 MB or smaller." })); return; }
    setUploading((p) => ({ ...p, [question.id]: true }));
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("questionId", question.id);
      const response = await fetch(`/api/client-onboarding/${encodeURIComponent(token)}/upload`, { method: "POST", body });
      const data: ApiResponse = await response.json().catch(() => ({}));
      if (!response.ok || !data.file) throw new Error(data.error || "The file could not be uploaded.");
      setAnswer(question.id, data.file);
    } catch (uploadError) {
      setFieldErrors((p) => ({ ...p, [question.id]: getErrorMessage(uploadError) }));
    } finally {
      setUploading((p) => ({ ...p, [question.id]: false }));
    }
  };

  const getDisplayAnswer = (question: Question): string => {
    const value = answers[question.id];
    if (isAnswerEmpty(value)) return "Not provided";
    if (question.type === "file" && isUploadedFile(value)) return `${value.name} (${formatFileSize(value.size)})`;
    if (Array.isArray(value)) return value.join(", ");
    return String(value);
  };

  const validateStep = (step: Step): boolean => {
    const nextErrors: Record<string, string> = {};
    for (const question of step.questions) {
      if (uploading[question.id]) { nextErrors[question.id] = "Please wait for the file upload to finish."; continue; }
      if (question.required && isAnswerEmpty(answers[question.id])) nextErrors[question.id] = question.type === "file" ? "Please upload a file." : "This question is required.";
    }
    setFieldErrors((previous) => {
      const updated = { ...previous };
      step.questions.forEach((question) => delete updated[question.id]);
      return { ...updated, ...nextErrors };
    });
    return Object.keys(nextErrors).length === 0;
  };

  const goToPreviousStep = () => {
    if (activeStep > 0) { setActiveStep((p) => p - 1); setFieldErrors({}); setError(""); }
  };
  const goToNextStep = () => {
    if (!currentStep || isReviewStep || !validateStep(currentStep)) return;
    setCompletedSteps((previous) => previous.includes(currentStep.id) ? previous : [...previous, currentStep.id]);
    setActiveStep((previous) => previous + 1); setFieldErrors({}); setError("");
  };

  const submitForm = async () => {
    if (!token || !isReviewStep || submitting) return;
    const missing: Record<string, string> = {};
    for (const step of steps) for (const question of step.questions) {
      if (uploading[question.id]) missing[question.id] = "Please wait for the file upload to finish.";
      else if (question.required && isAnswerEmpty(answers[question.id])) missing[question.id] = question.type === "file" ? "Please upload a file." : "This question is required.";
    }
    if (Object.keys(missing).length) {
      setFieldErrors(missing);
      const first = steps.findIndex((step) => step.questions.some((question) => missing[question.id]));
      if (first >= 0) { setActiveStep(first); setError("Please complete the required questions before submitting."); }
      return;
    }
    try {
      setSubmitting(true); setError("");
      const response = await fetch(`/api/client-onboarding/${encodeURIComponent(token)}/submit`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientName: clientName.trim() || undefined, answers }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || data.message || "Your response could not be submitted.");
      setCompletedSteps([...steps.map((step) => step.id), -1]); setSubmitted(true);
    } catch (submitError) { setError(getErrorMessage(submitError)); }
    finally { setSubmitting(false); }
  };

  const renderQuestion = (question: Question) => {
    const value = answers[question.id];
    const options = Array.isArray(question.options) ? question.options : [];
    const errorMessage = fieldErrors[question.id];
    const textValue = Array.isArray(value) ? value.join(", ") : typeof value === "string" ? value : "";
    const sharedLabel = (
      <label htmlFor={`question-${question.id}`} className="block text-[13px] font-semibold leading-snug sm:text-sm">
        {question.label}{question.required && <span className="ml-1 text-rose-400" aria-label="required">*</span>}
      </label>
    );

    return (
      <div key={question.id} className={`co-public-question min-w-0 space-y-2 ${question.type === "textarea" || question.type === "file" ? "sm:col-span-2" : ""}`}>
        {sharedLabel}
        {question.description && <p className="co-public-muted text-xs leading-relaxed">{question.description}</p>}

        {question.type === "textarea" && (
          <textarea id={`question-${question.id}`} className={inputClass} rows={4} placeholder={question.placeholder || "Your answer"} value={String(textValue)} onChange={(event) => setAnswer(question.id, event.target.value)} aria-invalid={Boolean(errorMessage)} />
        )}
        {question.type === "select" && (
          <select id={`question-${question.id}`} className={inputClass} value={String(textValue)} onChange={(event) => setAnswer(question.id, event.target.value)} aria-invalid={Boolean(errorMessage)}>
            <option value="">Select an option</option>
            {options.map((option, index) => <option key={`${question.id}-${index}`} value={option}>{option}</option>)}
          </select>
        )}

        {(question.type === "radio" || question.type === "checkbox") && (
          <div className="flex flex-col gap-2">
            {options.map((option, index) => {
              const selected = Array.isArray(value) ? value : [];
              const checked = question.type === "radio" ? value === option : selected.includes(option);
              return (
                <label key={`${question.id}-${index}`} className="co-public-option flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm">
                  <input type={question.type === "radio" ? "radio" : "checkbox"} name={`question-${question.id}`} value={option} checked={checked}
                    onChange={(event) => {
                      if (question.type === "radio") setAnswer(question.id, option);
                      else setAnswer(question.id, event.target.checked ? [...selected, option] : selected.filter((item) => item !== option));
                    }} />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>
        )}

        {question.type === "file" && (
          <div className="co-public-input rounded-xl border border-dashed p-4 sm:p-5">
            {isUploadedFile(value) ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-400"><FileText size={19} /></span>
                  <div className="min-w-0">
                    <p className="break-all text-sm font-semibold">{value.name}</p>
                    <p className="co-public-muted mt-1 text-xs">{formatFileSize(value.size)} · Uploaded securely</p>
                  </div>
                </div>
                <button type="button" className="co-control inline-flex items-center gap-1.5" disabled={submitting || uploading[question.id]} onClick={() => setAnswer(question.id, "")}>
                  <X size={13} /> Remove
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center text-center">
                <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500/10 text-indigo-400">
                  {uploading[question.id] ? <LoaderCircle size={20} className="animate-spin" /> : <UploadCloud size={20} />}
                </span>
                <span className="text-sm font-semibold">{uploading[question.id] ? "Uploading your file…" : "Choose a file to upload"}</span>
                <span className="co-public-muted mt-1 text-xs">PDF, images, Office documents or ZIP · Maximum 10 MB</span>
                <input id={`question-${question.id}`} type="file" className="sr-only" accept={ACCEPTED_FILES} disabled={submitting || uploading[question.id]}
                  onChange={(event) => { const selected = event.target.files?.[0]; void uploadFile(question, selected); event.currentTarget.value = ""; }} />
              </label>
            )}
          </div>
        )}

        {question.type !== "textarea" && question.type !== "select" && question.type !== "radio" && question.type !== "checkbox" && question.type !== "file" && (
          <input id={`question-${question.id}`} className={inputClass} type={question.type === "phone" ? "tel" : question.type === "url" ? "url" : question.type}
            placeholder={question.placeholder || "Your answer"} value={String(textValue)} onChange={(event) => setAnswer(question.id, event.target.value)} aria-invalid={Boolean(errorMessage)} />
        )}
        {errorMessage && <p className="flex items-center gap-1.5 text-xs text-rose-400"><CircleAlert size={13} />{errorMessage}</p>}
      </div>
    );
  };

  if (loading) return (
    <main className="co-public-page flex min-h-screen items-center justify-center px-4 py-12">
      <div className="co-public-section w-full max-w-md rounded-2xl border p-8 text-center">
        <LoaderCircle size={28} className="mx-auto mb-4 animate-spin text-indigo-400" />
        <h1 className="text-base font-semibold">Preparing your onboarding form</h1>
        <p className="co-public-muted mt-2 text-sm">Please wait while we securely load your invitation.</p>
      </div>
    </main>
  );

  if (error && !form) return (
    <main className="co-public-page flex min-h-screen items-center justify-center px-4 py-12">
      <div className="co-public-section w-full max-w-lg rounded-2xl border p-7 text-center sm:p-9">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/10 text-rose-400"><CircleAlert size={23} /></div>
        <h1 className="text-lg font-semibold">Unable to open this invitation</h1>
        <p className="co-public-muted mt-2 text-sm leading-relaxed">{error}</p>
        <p className="co-public-muted mt-5 text-xs">If you believe this is a mistake, please contact the VAI SPACE team and request a new invitation link.</p>
      </div>
    </main>
  );

  if (!form || steps.length === 0) return null;
  const details = form.details || {};

  return (
    <main className="co-public-page min-h-screen px-3 py-7 sm:px-5 sm:py-10 lg:px-8">
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs font-bold tracking-[0.2em] text-indigo-400">VAI SPACE</p><p className="co-public-muted mt-1 text-[10px]">CLIENT ONBOARDING PORTAL</p></div>
          <div className="co-public-badge inline-flex items-center gap-2"><LockKeyhole size={12} />Secure invitation</div>
        </div>

        <div className="co-public-preview overflow-hidden rounded-2xl border">
          <header className="co-public-hero border-b px-5 py-7 sm:px-8 sm:py-9 lg:px-10">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {details.statusLabel && <span className="co-public-badge">{details.statusLabel}</span>}
              {details.projectLabel && <span className="co-public-badge"><span className="co-public-badge-dot" />{details.projectLabel}</span>}
            </div>
            <h1 className="co-public-heading max-w-4xl text-2xl font-semibold tracking-tight sm:text-3xl lg:text-[38px]">{details.heading || form.formName}</h1>
            <p className="co-public-intro mt-3 max-w-3xl text-sm leading-relaxed sm:text-base">{details.introduction || "Complete the following steps to help our team prepare your project."}</p>
            {invitation?.email && <div className="co-public-muted mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"><span>Invitation sent to</span><span className="font-semibold">{invitation.email}</span></div>}
            {invitation?.expiresAt && <p className="co-public-muted mt-1 text-[11px]">Invitation expires: {formatExpiry(invitation.expiresAt)}</p>}
            <div className="co-public-progress mt-7" aria-label={`Onboarding progress: ${submitted ? 100 : progress}%`}><span style={{ width: `${submitted ? 100 : progress}%` }} /></div>
            <div className="mt-2 flex items-center justify-between"><span className="co-public-step-count text-[11px]">{submitted ? "All steps completed" : `Step ${activeStep + 1} of ${totalSteps}`}</span><span className="co-public-step-count text-[11px]">{submitted ? "100%" : `${progress}%`}</span></div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {steps.map((step, index) => {
                const active = activeStep === index;
                const complete = completedSteps.includes(step.id);
                return (
                  <button type="button" key={step.id} disabled={submitted || (!complete && !active)}
                    onClick={() => { if (complete || active) { setActiveStep(index); setFieldErrors({}); setError(""); } }}
                    className={`co-public-step text-left ${active ? "is-active" : ""} ${complete ? "is-complete" : ""}`} aria-current={active ? "step" : undefined}>
                    <div className="mb-2 flex items-center justify-between gap-2"><span className="co-public-step-number">STEP 0{index + 1}</span>{complete ? <CheckCircle2 size={15} className="shrink-0 text-emerald-400" /> : <span className="co-public-step-count">{index + 1}/0{totalSteps}</span>}</div>
                    <p className="text-xs font-semibold leading-snug sm:text-sm">{step.title}</p><p className="co-public-step-count mt-1.5">{step.questions.length} questions</p>
                  </button>
                );
              })}
              {(() => {
                const active = isReviewStep;
                const allDone = steps.every((step) => completedSteps.includes(step.id));
                return (
                  <button type="button" disabled={submitted || (!allDone && !active)}
                    onClick={() => { if (allDone || active) { setActiveStep(steps.length); setFieldErrors({}); setError(""); } }}
                    className={`co-public-step text-left ${active ? "is-active" : ""} ${submitted ? "is-complete" : ""}`} aria-current={active ? "step" : undefined}>
                    <div className="mb-2 flex items-center justify-between gap-2"><span className="co-public-step-number">STEP 06</span>{submitted ? <CheckCircle2 size={15} className="shrink-0 text-emerald-400" /> : <FileText size={14} className="co-public-muted shrink-0" />}</div>
                    <p className="text-xs font-semibold leading-snug sm:text-sm">{REVIEW_STEP_TITLE}</p><p className="co-public-step-count mt-1.5">Review responses</p>
                  </button>
                );
              })()}
            </div>
          </header>

          <div className="co-public-content px-4 py-6 sm:px-6 sm:py-8 lg:px-8 xl:px-10">
            {submitted ? (
              <section className="co-public-confirm rounded-2xl border px-5 py-12 text-center sm:px-8">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400"><CheckCircle2 size={32} /></div>
                <p className="co-public-step-number">ONBOARDING COMPLETED</p>
                <h2 className="mt-3 text-xl font-semibold sm:text-2xl">{details.confirmationMessage || "Thank you! Your onboarding details have been submitted successfully."}</h2>
                <p className="co-public-muted mx-auto mt-3 max-w-xl text-sm leading-relaxed">Your information has been received by VAI SPACE. Our team will review your responses and contact you regarding the next steps of your project.</p>
                <div className="co-public-badge mx-auto mt-6 inline-flex items-center gap-2"><Check size={13} />Response submitted</div>
              </section>
            ) : isReviewStep ? (
              <section className="co-public-section rounded-2xl border p-4 sm:p-5 lg:p-7">
                <div className="mb-6 flex items-start gap-3.5">
                  <span className="co-public-index flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold">06</span>
                  <div className="min-w-0 pt-0.5"><p className="co-public-step-number">FINAL STEP · REVIEW</p><h2 className="mt-1 text-base font-semibold sm:text-lg">Review All Answers</h2><p className="co-public-muted mt-1 text-xs leading-relaxed sm:text-sm">Please check the information you provided in all five sections. You can edit any section before submitting your onboarding form.</p></div>
                </div>
                <div className="co-public-option mb-5 rounded-xl border p-4"><p className="co-public-step-number">CLIENT NAME</p><p className="mt-2 text-sm font-semibold">{clientName.trim() || "Not provided"}</p></div>
                <div className="space-y-5">
                  {steps.map((step, index) => {
                    const answered = step.questions.filter((question) => !isAnswerEmpty(answers[question.id])).length;
                    return (
                      <section key={step.id} className="co-public-section overflow-hidden rounded-xl border">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                          <div className="min-w-0"><p className="co-public-step-number">STEP 0{index + 1}</p><h3 className="mt-1 text-sm font-semibold sm:text-base">{step.title}</h3><p className="co-public-muted mt-1 text-xs">{answered} of {step.questions.length} questions answered</p></div>
                          <button type="button" className="co-control inline-flex shrink-0 items-center gap-1.5" disabled={submitting} onClick={() => { setActiveStep(index); setFieldErrors({}); setError(""); }}>Edit section<ArrowRight size={13} /></button>
                        </div>
                        {step.description && <p className="co-public-muted border-b px-4 py-3 text-xs leading-relaxed">{step.description}</p>}
                        {step.questions.length === 0 ? <p className="co-public-muted p-4 text-sm">No questions in this section.</p> : (
                          <div className="divide-y divide-white/10">
                            {step.questions.map((question) => {
                              const answer = getDisplayAnswer(question);
                              const empty = isAnswerEmpty(answers[question.id]);
                              return <div key={question.id} className="p-4"><p className="co-public-muted text-xs leading-relaxed">{question.label}{question.required && <span className="ml-1 text-rose-400">*</span>}</p><p className={`mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed ${empty ? "co-public-muted italic" : ""}`}>{answer}</p></div>;
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
                {error && <div className="mt-5 flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[.06] p-3 text-sm text-rose-400"><CircleAlert size={16} className="mt-0.5 shrink-0" /><p>{error}</p></div>}
                <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
                  <button type="button" className="co-control inline-flex items-center gap-1.5" onClick={goToPreviousStep} disabled={submitting}><ArrowLeft size={13} />Previous</button>
                  <button type="button" className="co-primary inline-flex items-center gap-1.5" onClick={submitForm} disabled={submitting || Object.values(uploading).some(Boolean)}>
                    {submitting ? <><LoaderCircle size={13} className="animate-spin" />Submitting…</> : <>Submit onboarding<Send size={13} /></>}
                  </button>
                </div>
              </section>
            ) : (
              <section className="co-public-section rounded-2xl border p-4 sm:p-5 lg:p-7">
                <div className="mb-6 flex items-start gap-3.5">
                  <span className="co-public-index flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold">0{activeStep + 1}</span>
                  <div className="min-w-0 pt-0.5"><p className="co-public-step-number">STEP 0{activeStep + 1} OF 0{totalSteps}</p><h2 className="mt-1 text-base font-semibold sm:text-lg">{currentStep?.title}</h2>{currentStep?.description && <p className="co-public-muted mt-1 text-xs leading-relaxed sm:text-sm">{currentStep.description}</p>}</div>
                </div>
                {activeStep === 0 && <div className="mb-6"><label htmlFor="client-name" className="mb-2 block text-[13px] font-semibold sm:text-sm">Your name<span className="co-public-muted ml-1 font-normal">(optional)</span></label><input id="client-name" className={inputClass} type="text" placeholder="Enter your full name" value={clientName} onChange={(event) => setClientName(event.target.value)} /></div>}
                {currentStep && currentStep.questions.length === 0 ? <p className="co-public-empty rounded-xl border border-dashed px-4 py-8 text-center text-xs">No questions have been added to this step yet. You can continue to the next step.</p> : <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2">{currentStep?.questions.map(renderQuestion)}</div>}
                {error && <div className="mt-5 flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[.06] p-3 text-sm text-rose-400"><CircleAlert size={16} className="mt-0.5 shrink-0" /><p>{error}</p></div>}
                <div className="mt-8 flex items-center justify-between gap-3 border-t border-white/10 pt-5">
                  <button type="button" className="co-control inline-flex items-center gap-1.5" disabled={activeStep === 0 || submitting} onClick={goToPreviousStep}><ArrowLeft size={13} />Previous</button>
                  <div className="flex items-center gap-3"><span className="co-public-step-count hidden text-xs sm:inline">{activeStep + 1} of {totalSteps}</span><button type="button" className="co-primary inline-flex items-center gap-1.5" onClick={goToNextStep} disabled={submitting || Object.values(uploading).some(Boolean)}>{activeStep === steps.length - 1 ? "Review answers" : "Next step"}<ArrowRight size={13} /></button></div>
                </div>
              </section>
            )}
          </div>
        </div>
        <footer className="co-public-muted mt-5 flex flex-wrap items-center justify-between gap-2 px-1 text-[10px]"><span>Powered by VAI SPACE</span><span>Your information is submitted securely.</span></footer>
      </div>
    </main>
  );
}

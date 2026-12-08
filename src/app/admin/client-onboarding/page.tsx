"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Copy,
  Download,
  Eye,
  FileText,
  GripVertical,
  Inbox,
  Link2,
  Mail,
  Plus,
  Save,
  Search,
  Send,
  Settings2,
  Trash2,
  Users,
  X,
} from "lucide-react";

type FieldType =
  | "text"
  | "textarea"
  | "email"
  | "phone"
  | "number"
  | "select"
  | "radio"
  | "checkbox"
  | "date"
  | "file"
  | "url";

type Question = {
  id: string;
  label: string;
  type: FieldType;
  description: string;
  placeholder: string;
  required: boolean;
  options: string[];
};

type Step = {
  id: number;
  title: string;
  description: string;
  questions: Question[];
};

type FormDetails = {
  formName: string;
  statusLabel: string;
  projectLabel: string;
  heading: string;
  introduction: string;
  confirmationMessage: string;
};

type RecipientInput = { id: string; email: string };

type ResponseRecord = {
  id: string;
  formId?: string;
  invitationId?: string;
  clientName?: string;
  email: string;
  submittedAt: string;
  answers: Record<string, unknown>;
  formName?: string;
  formDetails?: FormDetails;
  formSteps?: Step[];
};

type InvitationRecord = {
  id: string;
  formId: string;
  formName: string;
  email: string;
  status: string;
  sentAt?: string | null;
  expiresAt?: string | null;
  submittedAt?: string | null;
  createdAt: string;
};

type MainView = "overview" | "editor" | "emails" | "responses";

const API = {
  workspace: "/api/admin/client-onboarding",
  publish: "/api/admin/client-onboarding/publish",
  delete: "/api/admin/client-onboarding",
  send: "/api/admin/client-onboarding/send",
  invitations: "/api/admin/client-onboarding/invitations",
  responses: "/api/admin/client-onboarding/responses",
};

const initialSteps: Step[] = [
  {
    id: 1,
    title: "Business & Scope",
    description: "Tell us about your business, goals and project requirements.",
    questions: [],
  },
  {
    id: 2,
    title: "Contacts & PR",
    description: "Share your key contacts and communication details.",
    questions: [],
  },
  {
    id: 3,
    title: "Social & Analytics",
    description: "Provide your social media and analytics information.",
    questions: [],
  },
  {
    id: 4,
    title: "Brand & Assets",
    description: "Share your brand guidelines, assets and creative references.",
    questions: [],
  },
  {
    id: 5,
    title: "Review & Sign-Off",
    description: "Review your information and confirm the project details.",
    questions: [],
  },
];

const initialDetails: FormDetails = {
  formName: "VAI SPACE Client Onboarding",
  statusLabel: "Quotation Accepted",
  projectLabel: "Project Kickoff Setup",
  heading: "Welcome to VAI SPACE. Let’s build your ecosystem.",
  introduction:
    "Complete this onboarding form so our team can understand your business, prepare your workspace and get your project moving.",
  confirmationMessage:
    "Thank you! Your onboarding details have been submitted successfully.",
};

const fieldTypes: { type: FieldType; label: string }[] = [
  { type: "text", label: "Short answer" },
  { type: "textarea", label: "Paragraph" },
  { type: "email", label: "Email" },
  { type: "phone", label: "Phone" },
  { type: "number", label: "Number" },
  { type: "select", label: "Dropdown" },
  { type: "radio", label: "Multiple choice" },
  { type: "checkbox", label: "Checkboxes" },
  { type: "date", label: "Date" },
  { type: "file", label: "File upload" },
  { type: "url", label: "Website / URL" },
];

const makeId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const makeQuestion = (type: FieldType = "text"): Question => ({
  id: makeId(),
  label: "Untitled question",
  type,
  description: "",
  placeholder: "Your answer",
  required: false,
  options: ["Option 1", "Option 2"],
});

const dateLabel = (value = new Date()) =>
  value.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const escapeCsv = (value: string) => `"${String(value).replace(/"/g, '""')}"`;

async function readJson(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || data?.message || `Request failed (${response.status})`);
  }
  return data;
}

async function getAdminHeaders(json = false): Promise<HeadersInit> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.access_token) {
    throw new Error("Your admin session has expired. Please log in again.");
  }

  return {
    ...(json ? { "Content-Type": "application/json" } : {}),
    Authorization: `Bearer ${session.access_token}`,
  };
}

export default function ClientOnboarding() {
  const [view, setView] = useState<MainView>("overview");
  const [steps, setSteps] = useState<Step[]>(initialSteps);
  const [details, setDetails] = useState<FormDetails>(initialDetails);
  const [activeStep, setActiveStep] = useState(1);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [showFieldPicker, setShowFieldPicker] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [previewStep, setPreviewStep] = useState(1);
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, unknown>>({});
  const [completedPreviewSteps, setCompletedPreviewSteps] = useState<number[]>([]);
  const [previewSubmitted, setPreviewSubmitted] = useState(false);
  const [published, setPublished] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState("");
  const [publishedFormId, setPublishedFormId] = useState("");
  const [recipients, setRecipients] = useState<RecipientInput[]>([
    { id: makeId(), email: "" },
  ]);
  const [emailSearch, setEmailSearch] = useState("");
  const [responseSearch, setResponseSearch] = useState("");
  const [responses, setResponses] = useState<ResponseRecord[]>([]);
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [invitationsLoading, setInvitationsLoading] = useState(false);
  const [selectedResponse, setSelectedResponse] = useState<ResponseRecord | null>(null);
  const [draftDirty, setDraftDirty] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [responsesLoading, setResponsesLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const loadWorkspace = async () => {
      try {
        const response = await fetch(API.workspace, {
          method: "GET",
          cache: "no-store",
          headers: await getAdminHeaders(),
        });
        const data = await readJson(response);
        if (cancelled) return;

        const draft = data.draft;
        const activePublished = data.publishedForm;
        if (draft) {
          const savedDetails =
            draft.details && typeof draft.details === "object" ? draft.details : {};
          setSteps(Array.isArray(draft.steps) ? draft.steps : initialSteps);
          setDetails({
            ...initialDetails,
            ...savedDetails,
            formName: draft.form_name || savedDetails.formName || initialDetails.formName,
          });
        }
        setPublished(Boolean(activePublished));
        setPublishedFormId(activePublished?.id || "");
        setPublishedUrl(activePublished ? `${window.location.origin}/client-onboarding` : "");
        setDraftDirty(false);
      } catch (error) {
        if (!cancelled) {
          setNotice(error instanceof Error ? error.message : "Unable to load the shared onboarding workspace.");
        }
      } finally {
        if (!cancelled) setHasLoaded(true);
      }
    };

    void loadWorkspace();
    return () => { cancelled = true; };
  }, []);

  // Keep other admin sessions in sync. Never overwrite edits that have not been saved locally.
  useEffect(() => {
    if (!hasLoaded || draftDirty) return;
    let cancelled = false;
    const refreshWorkspace = async () => {
      try {
        const response = await fetch(API.workspace, {
          cache: "no-store",
          headers: await getAdminHeaders(),
        });
        const data = await readJson(response);
        if (cancelled || draftDirty) return;
        const draft = data.draft;
        const activePublished = data.publishedForm;
        if (draft) {
          const savedDetails = draft.details && typeof draft.details === "object" ? draft.details : {};
          setSteps(Array.isArray(draft.steps) ? draft.steps : initialSteps);
          setDetails({
            ...initialDetails,
            ...savedDetails,
            formName: draft.form_name || savedDetails.formName || initialDetails.formName,
          });
        }
        setPublished(Boolean(activePublished));
        setPublishedFormId(activePublished?.id || "");
        setPublishedUrl(activePublished ? `${window.location.origin}/client-onboarding` : "");
      } catch {
        // Keep the current workspace visible if a background refresh temporarily fails.
      }
    };
    const timer = window.setInterval(() => { void refreshWorkspace(); }, 10000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [hasLoaded, draftDirty]);

  useEffect(() => {
    if (view !== "responses" && view !== "overview") return;
    let cancelled = false;

    const loadResponses = async () => {
      setResponsesLoading(true);
      try {
        const response = await fetch(API.responses, {
          cache: "no-store",
          headers: await getAdminHeaders(),
        });
        const data = await readJson(response);
        if (!cancelled) {
          setResponses(Array.isArray(data.responses) ? data.responses : []);
        }
      } catch (error) {
        if (!cancelled) {
          setNotice(
            error instanceof Error
              ? error.message
              : "Unable to load client responses. Please try again."
          );
        }
      } finally {
        if (!cancelled) setResponsesLoading(false);
      }
    };

    void loadResponses();
    return () => {
      cancelled = true;
    };
  }, [view]);

  useEffect(() => {
    if (view !== "emails" && view !== "overview") return;
    let cancelled = false;
    const loadInvitations = async () => {
      setInvitationsLoading(true);
      try {
        const response = await fetch(API.invitations, {
          cache: "no-store",
          headers: await getAdminHeaders(),
        });
        const data = await readJson(response);
        if (!cancelled) setInvitations(Array.isArray(data.invitations) ? data.invitations : []);
      } catch (error) {
        if (!cancelled) setNotice(error instanceof Error ? error.message : "Unable to load invitation history.");
      } finally {
        if (!cancelled) setInvitationsLoading(false);
      }
    };
    void loadInvitations();
    return () => { cancelled = true; };
  }, [view]);

  const currentStep = steps.find((step) => step.id === activeStep) ?? steps[0];
  const selectedQuestion = currentStep?.questions.find(
    (question) => question.id === selectedQuestionId
  );

  const totalQuestions = useMemo(
    () => steps.reduce((sum, step) => sum + step.questions.length, 0),
    [steps]
  );
  const configuredSteps = useMemo(
    () => steps.filter((step) => step.questions.length > 0).length,
    [steps]
  );
  const filteredResponses = responses.filter((response) => {
    const haystack = `${response.clientName ?? ""} ${response.email}`.toLowerCase();
    return haystack.includes(responseSearch.toLowerCase());
  });

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 4200);
  };

  const saveDraft = async () => {
    if (!hasLoaded) {
      showNotice("The shared workspace is still loading. Please wait.");
      return false;
    }
    setLoading(true);
    try {
      const response = await fetch(API.workspace, {
        method: "POST",
        headers: await getAdminHeaders(true),
        body: JSON.stringify({ formName: details.formName, details, steps }),
      });
      const data = await readJson(response);
      if (data.draft?.steps) setSteps(data.draft.steps);
      setDraftDirty(false);
      showNotice("Your changes have been saved to the shared workspace.");
      return true;
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Unable to save the shared draft.");
      return false;
    } finally {
      setLoading(false);
    }
  };

  const updateStep = (patch: Partial<Step>) => {
    setDraftDirty(true);
    setSteps((old) =>
      old.map((step) => (step.id === activeStep ? { ...step, ...patch } : step))
    );
  };

  const updateQuestion = (id: string, patch: Partial<Question>) => {
    setDraftDirty(true);
    setSteps((old) =>
      old.map((step) =>
        step.id !== activeStep
          ? step
          : {
              ...step,
              questions: step.questions.map((question) =>
                question.id === id ? { ...question, ...patch } : question
              ),
            }
      )
    );
  };

  const addQuestion = (type: FieldType) => {
    const question = makeQuestion(type);
    updateStep({ questions: [...currentStep.questions, question] });
    setSelectedQuestionId(question.id);
    setShowFieldPicker(false);
  };

  const removeQuestion = (id: string) => {
    updateStep({ questions: currentStep.questions.filter((question) => question.id !== id) });
    if (selectedQuestionId === id) setSelectedQuestionId(null);
  };

  const duplicateQuestion = (question: Question) => {
    const copy = { ...question, id: makeId(), label: `${question.label} (Copy)`, options: [...question.options] };
    updateStep({ questions: [...currentStep.questions, copy] });
    setSelectedQuestionId(copy.id);
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const next = [...currentStep.questions];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    updateStep({ questions: next });
  };

  const updateDetails = (patch: Partial<FormDetails>) => {
    setDraftDirty(true);
    setDetails((old) => ({ ...old, ...patch }));
  };

  const publishForm = async () => {
    if (!details.formName.trim()) {
      showNotice("Add a form name before publishing.");
      return;
    }
    if (totalQuestions === 0) {
      showNotice("Add at least one question before publishing.");
      return;
    }
    setLoading(true);
    try {
      // Save the canonical shared draft first. The publish endpoint snapshots that DB version.
      const saved = await readJson(await fetch(API.workspace, {
        method: "POST",
        headers: await getAdminHeaders(true),
        body: JSON.stringify({ formName: details.formName, details, steps }),
      }));
      if (saved.draft?.steps) setSteps(saved.draft.steps);
      setDraftDirty(false);

      const data = await readJson(await fetch(API.publish, {
        method: "POST",
        headers: await getAdminHeaders(true),
        body: JSON.stringify({}),
      }));
      const newFormId = data.formId || data.publishedForm?.id || data.form?.id;
      if (!data.publicUrl || !newFormId) {
        throw new Error("The publish service did not return a public URL and form ID.");
      }
      setPublished(true);
      setPublishedUrl(data.publicUrl);
      setPublishedFormId(newFormId);
      showNotice("Your onboarding form has been published as a new version.");
      setPreviewMode(false);
      setView("overview");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Publishing could not be completed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const deletePublishedForm = async () => {
    if (!publishedFormId) {
      showNotice("No published form ID is available to delete.");
      return;
    }
    if (!window.confirm("Remove this form from the active workspace? Its published version, invitations and submissions will remain preserved in history.")) {
      return;
    }
    setLoading(true);
    try {
      await readJson(
        await fetch(`${API.delete}/${encodeURIComponent(publishedFormId)}`, {
          method: "DELETE",
          headers: await getAdminHeaders(),
        })
      );
      setPublished(false);
      setPublishedUrl("");
      setPublishedFormId("");
      showNotice("The active published form was removed. Historical versions and submissions are preserved.");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Unable to delete the published form.");
    } finally {
      setLoading(false);
    }
  };

  const copyPublishedLink = async () => {
    if (!published || !publishedUrl) {
      showNotice("Publish the form before copying its URL.");
      return;
    }
    try {
      await navigator.clipboard.writeText(publishedUrl);
      showNotice("Published form URL copied.");
    } catch {
      showNotice("Unable to copy the URL. Select and copy it manually.");
    }
  };

  const addEmailRow = () =>
    setRecipients((old) => [...old, { id: makeId(), email: "" }]);

  const updateEmailRow = (id: string, email: string) =>
    setRecipients((old) => old.map((row) => (row.id === id ? { ...row, email } : row)));

  const removeEmailRow = (id: string) =>
    setRecipients((old) => {
      const next = old.filter((row) => row.id !== id);
      return next.length ? next : [{ id: makeId(), email: "" }];
    });

  const sendPublishedForm = async () => {
    if (!published || !publishedUrl || !publishedFormId) {
      showNotice("Publish the form before sending invitations.");
      return;
    }
    const emails = [...new Set(recipients.map((row) => row.email.trim().toLowerCase()).filter(Boolean))];
    if (!emails.length) {
      showNotice("Add at least one client email address.");
      return;
    }
    const invalid = emails.find((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
    if (invalid) {
      showNotice(`Please check this email address: ${invalid}`);
      return;
    }
    setLoading(true);
    try {
      const data = await readJson(
        await fetch(API.send, {
          method: "POST",
          headers: await getAdminHeaders(true),
          body: JSON.stringify({ formId: publishedFormId, emails, publicUrl: publishedUrl }),
        })
      );
      showNotice(data.message || `Published form link sent to ${emails.length} recipient(s).`);
      setRecipients([{ id: makeId(), email: "" }]);
      const historyResponse = await fetch(API.invitations, { cache: "no-store", headers: await getAdminHeaders() });
      const historyData = await readJson(historyResponse);
      setInvitations(Array.isArray(historyData.invitations) ? historyData.invitations : []);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Email delivery failed.");
    } finally {
      setLoading(false);
    }
  };

  const exportResponses = () => {
    if (!responses.length) {
      showNotice("There are no responses to export yet.");
      return;
    }
    const questionColumns = new Map<string, string>();
    for (const response of responses) {
      for (const step of response.formSteps ?? []) {
        for (const question of step.questions ?? []) {
          if (!questionColumns.has(question.id)) {
            questionColumns.set(question.id, `${step.title} — ${question.label}`);
          }
        }
      }
    }
    const headers = ["Client name", "Email", "Submitted at", "Form version", ...questionColumns.values()];
    const rows = responses.map((response) => [
      response.clientName ?? "",
      response.email,
      response.submittedAt,
      response.formName ?? "",
      ...Array.from(questionColumns.keys()).map((questionId) => {
        const answer = response.answers?.[questionId];
        return Array.isArray(answer) ? answer.join(", ") : answer == null ? "" : typeof answer === "object" ? JSON.stringify(answer) : String(answer);
      }),
    ]);
    const csv = [headers, ...rows].map((row) => row.map((value) => escapeCsv(String(value))).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "vaispace-client-onboarding-responses.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const setPreviewAnswer = (questionId: string, value: unknown) => {
    setPreviewAnswers((old) => ({ ...old, [questionId]: value }));
  };

  const renderPreviewField = (question: Question) => {
    const common = "co-public-input w-full rounded-xl border px-3.5 py-3 text-sm outline-none transition sm:text-[15px]";
    const value = previewAnswers[question.id];
    if (question.type === "textarea") return <textarea className={common} rows={4} placeholder={question.placeholder} value={String(value ?? "")} onChange={(event) => setPreviewAnswer(question.id, event.target.value)} />;
    if (question.type === "select") {
      return (
        <select className={common} value={String(value ?? "")} onChange={(event) => setPreviewAnswer(question.id, event.target.value)}>
          <option value="">Select an option</option>
          {question.options.map((option, index) => <option key={index} value={option}>{option}</option>)}
        </select>
      );
    }
    if (question.type === "radio" || question.type === "checkbox") {
      const selected = Array.isArray(value) ? value.map(String) : [];
      return <div className="grid gap-2 sm:grid-cols-2">{question.options.map((option, index) => (
        <label key={index} className="co-public-option flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm">
          <input type={question.type} name={question.id} value={option} checked={question.type === "radio" ? value === option : selected.includes(option)} onChange={(event) => {
            if (question.type === "radio") setPreviewAnswer(question.id, option);
            else setPreviewAnswer(question.id, event.target.checked ? [...selected, option] : selected.filter((item) => item !== option));
          }} /> {option}
        </label>
      ))}</div>;
    }
    if (question.type === "file") {
      return <label className="co-public-input flex cursor-pointer flex-col items-center rounded-xl border border-dashed px-4 py-5 text-center text-sm"><FileText size={19} className="mb-2" />{typeof value === "string" && value ? value : "Choose a file to upload"}<input className="sr-only" type="file" onChange={(event) => setPreviewAnswer(question.id, event.target.files?.[0]?.name ?? "")} /></label>;
    }
    const inputType = question.type === "phone" ? "tel" : question.type === "url" ? "url" : question.type;
    return <input className={common} type={inputType} placeholder={question.placeholder} value={String(value ?? "")} onChange={(event) => setPreviewAnswer(question.id, event.target.value)} />;
  };

  const validatePreviewStep = (step: Step) => {
    const missing = step.questions.find((question) => {
      if (!question.required) return false;
      const answer = previewAnswers[question.id];
      return Array.isArray(answer) ? answer.length === 0 : answer == null || String(answer).trim() === "";
    });
    if (missing) {
      showNotice(`Please complete the required question: ${missing.label}`);
      return false;
    }
    return true;
  };

  const goToNextPreviewStep = () => {
    const step = steps.find((item) => item.id === previewStep);
    if (!step || !validatePreviewStep(step)) return;
    setCompletedPreviewSteps((old) => old.includes(step.id) ? old : [...old, step.id]);
    if (previewStep < steps.length) setPreviewStep((old) => old + 1);
    else setPreviewSubmitted(true);
  };


  const navItems: { id: MainView; label: string; icon: typeof FileText }[] = [
    { id: "overview", label: "Overview", icon: ClipboardList },
    { id: "editor", label: "Form Editor", icon: FileText },
    { id: "emails", label: "Emails", icon: Mail },
    { id: "responses", label: "Responses", icon: Inbox },
  ];

  const inputClass =
    "w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2.5 text-xs text-[var(--foreground)] outline-none placeholder:opacity-50 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15";
  const labelClass = "mb-1.5 block text-[10px] font-semibold uppercase tracking-wide opacity-65";
  const panelClass = "rounded-xl border border-[var(--border)] bg-[var(--card)]";

  return (
    <main className="co-page mx-auto w-full max-w-[1480px] min-w-0 space-y-5 px-3 pb-8 sm:px-5 lg:px-7">
      <style jsx>{`
        .co-page { color: var(--foreground, inherit); }
        .co-muted { color: var(--muted-foreground, #858595); }
        .co-soft { background: var(--muted, rgba(128,128,128,.08)); }
        .co-control { min-height: 33px; border: 1px solid var(--border,rgba(128,128,128,.22)); border-radius: 8px; padding: 6px 10px; font-size: 11px; font-weight: 550; transition: 150ms ease; }
        .co-control:hover { border-color: var(--ring,#7774ee); background: var(--muted,rgba(128,128,128,.08)); }
        .co-control:disabled { opacity: .4; cursor: not-allowed; }
        .co-primary { min-height: 33px; border-radius: 8px; padding: 6px 11px; background: var(--primary,#6558d3); color: var(--primary-foreground,#fff); font-size: 11px; font-weight: 600; transition: 150ms ease; }
        .co-primary:hover { filter: brightness(1.08); }
        .co-primary:disabled { opacity: .5; cursor: wait; }
        .co-field { width: 100%; min-height: 35px; border: 1px solid var(--border,rgba(128,128,128,.22)); border-radius: 8px; background: var(--input,transparent); color: var(--foreground,inherit); padding: 7px 10px; font-size: 11px; outline: none; }
        .co-field:focus { border-color: var(--ring,#7774ee); box-shadow: 0 0 0 2px color-mix(in srgb,var(--ring,#7774ee) 16%,transparent); }
        .co-field::placeholder { color: var(--muted-foreground,#858595); opacity: .75; }
        .co-tab { display:inline-flex; align-items:center; gap:7px; min-height:38px; padding:8px 12px; border-bottom:2px solid transparent; color:var(--muted-foreground,#858595); font-size:11px; font-weight:550; white-space:nowrap; }
        .co-tab[aria-current="page"] { color:var(--foreground,inherit); border-color:var(--primary,#6558d3); }
        .co-step { border:1px solid var(--border,rgba(128,128,128,.22)); background:var(--card,transparent); border-radius:9px; padding:10px; text-align:left; transition:150ms ease; }
        .co-step[aria-current="step"] { border-color:var(--ring,#7774ee); background:color-mix(in srgb,var(--primary,#6558d3) 9%,var(--card,transparent)); }
        .co-question { border:1px solid var(--border,rgba(128,128,128,.22)); background:var(--card,transparent); border-radius:9px; padding:11px; }
        .co-question[data-selected="true"] { border-color:var(--ring,#7774ee); box-shadow:0 0 0 1px color-mix(in srgb,var(--ring,#7774ee) 18%,transparent); }
        .co-table th { color:var(--muted-foreground,#858595); font-size:9px; font-weight:650; letter-spacing:.06em; text-transform:uppercase; text-align:left; padding:10px 13px; white-space:nowrap; }
        .co-table td { border-top:1px solid var(--border,rgba(128,128,128,.18)); padding:11px 13px; font-size:11px; vertical-align:middle; }
        .co-pill { display:inline-flex; align-items:center; gap:5px; border:1px solid var(--border,rgba(128,128,128,.22)); border-radius:999px; padding:3px 8px; font-size:9px; font-weight:650; white-space:nowrap; }
        .co-icon-btn { display:inline-flex; align-items:center; justify-content:center; width:28px; height:28px; border-radius:7px; color:var(--muted-foreground,#858595); transition:150ms ease; }
        .co-icon-btn:hover { background:var(--muted,rgba(128,128,128,.1)); color:var(--foreground,inherit); }
        .co-icon-btn:disabled { opacity:.3; cursor:not-allowed; }
        .co-stat { border:1px solid var(--border); background:var(--card); border-radius:11px; padding:14px; min-width:0; }
        .co-public-preview { color:#f8f5fb; border-color:rgba(190,145,255,.18); background:#100b15; box-shadow:0 24px 80px rgba(0,0,0,.22); }
        .co-public-hero { background:radial-gradient(ellipse at 12% 0%,rgba(113,57,160,.28),transparent 48%),radial-gradient(ellipse at 92% 12%,rgba(210,73,169,.16),transparent 40%),linear-gradient(115deg,#160e1d 0%,#1a1020 48%,#120d17 100%); border-color:rgba(218,180,255,.12); }
        .co-public-badge { display:inline-flex; align-items:center; gap:8px; border:1px solid rgba(193,145,255,.28); border-radius:999px; background:rgba(128,67,166,.16); color:#d9b9f3; padding:6px 11px; font-size:11px; font-weight:650; }
        .co-public-badge-dot { width:5px; height:5px; border-radius:50%; background:#d56acb; box-shadow:0 0 10px #d56acb; }
        .co-public-heading { color:#fff; line-height:1.15; }
        .co-public-heading span { background:linear-gradient(100deg,#a78bfa 0%,#e879cf 100%); background-clip:text; -webkit-background-clip:text; color:transparent; }
        .co-public-intro,.co-public-muted { color:#b7aebf; }
        .co-public-progress { height:7px; overflow:hidden; border-radius:999px; background:rgba(255,255,255,.08); }
        .co-public-progress span { display:block; width:20%; height:100%; border-radius:inherit; background:linear-gradient(90deg,#7657ed,#a34de0,#e35bb4); box-shadow:0 0 18px rgba(190,91,225,.28); }
        .co-public-step { min-width:0; border:1px solid rgba(255,255,255,.10); border-radius:13px; background:rgba(255,255,255,.035); padding:13px 14px; color:#e9e1ef; }
        .co-public-step.is-active { border-color:rgba(226,82,172,.58); background:linear-gradient(135deg,rgba(132,63,143,.26),rgba(66,35,73,.20)); box-shadow:inset 0 0 0 1px rgba(218,100,187,.08); }
        .co-public-step-number { color:#9f8da9; font-size:10px; font-weight:700; letter-spacing:.08em; }
        .co-public-step.is-active .co-public-step-number { color:#e879c8; }
        .co-public-step-count { color:#a99caf; font-size:11px; }
        .co-public-content { background:radial-gradient(ellipse at 50% 0%,rgba(116,62,139,.12),transparent 52%),linear-gradient(180deg,#100b15 0%,#0e0a12 100%); }
        .co-public-section { border-color:rgba(213,180,235,.14); background:rgba(255,255,255,.025); box-shadow:0 8px 30px rgba(0,0,0,.12); }
        .co-public-index { color:#c5a4ff; background:rgba(126,85,205,.18); border:1px solid rgba(171,128,255,.14); }
        .co-public-empty { color:#a99caf; border-color:rgba(213,180,235,.17); background:rgba(0,0,0,.12); }
        .co-public-input { border-color:rgba(221,193,237,.17); background:rgba(0,0,0,.20); color:#f7f0fb; }
        .co-public-input::placeholder { color:#83788c; }
        .co-public-option { border-color:rgba(221,193,237,.13); color:#e9e0ef; background:rgba(255,255,255,.025); }
        .co-public-option input { accent-color:#a779f5; width:15px; height:15px; }
        .co-public-confirm { border-color:rgba(213,180,235,.14); background:rgba(255,255,255,.035); }
        @media(max-width:640px) { .co-tab { padding-inline:9px; font-size:10px; } .co-table th,.co-table td { padding-inline:9px; } .co-public-hero { padding:22px 18px; } }
        @media(max-width:640px) { .co-tab { padding-inline:9px; font-size:10px; } .co-table th,.co-table td { padding-inline:9px; } }
      `}</style>

      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2 text-[9px] font-bold uppercase tracking-[.17em] text-indigo-500">
            {/* <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" /> VAI SPACE <span className="opacity-40">/</span> ADMIN */}
          </div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-[28px]">Client Onboarding</h1>
          <p className="co-muted mt-1 text-[11px]">Manage your onboarding form, client invitations and project submissions.</p>
        </div>
        <div className="flex items-center gap-2">
          {published && publishedUrl && (
            <button className="co-control inline-flex items-center gap-1.5" onClick={copyPublishedLink}>
              <Link2 size={12} /> Copy published URL
            </button>
          )}
          <button className="co-control inline-flex items-center gap-1.5" disabled={loading || !hasLoaded} onClick={() => void saveDraft()}>
            <Save size={12} /> Save draft
          </button>
        </div>
      </header>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-indigo-500/20 bg-indigo-500/[.07] px-3 py-2.5 text-[11px]">
          <span>{notice}</span>
          <button className="co-icon-btn" onClick={() => setNotice("")} aria-label="Dismiss notification"><X size={13} /></button>
        </div>
      )}

      {/* Main tabs */}
      <section className={`${panelClass} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
          <div>
            <h2 className="text-xs font-semibold">Onboarding workspace</h2>
            <p className="co-muted mt-0.5 text-[10px]">One place to build, publish and manage client onboarding.</p>
          </div>
          {published ? (
            <span className="co-pill border-emerald-500/30 text-emerald-600"><CheckCircle2 size={11} /> Published</span>
          ) : (
            <span className="co-pill">Draft form</span>
          )}
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 sm:px-3" aria-label="Onboarding workspace sections">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className="co-tab" aria-current={view === id ? "page" : undefined} onClick={() => { setView(id); setPreviewMode(false); }}>
              <Icon size={13} /> {label}
              {id === "responses" && responses.length > 0 && <span className="rounded-full bg-indigo-500/10 px-1.5 py-0.5 text-[9px] text-indigo-500">{responses.length}</span>}
            </button>
          ))}
        </nav>
      </section>

      {/* OVERVIEW */}
      {view === "overview" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Overview</h2>
              <p className="co-muted mt-1 text-[10px]">A snapshot of your onboarding activity and form performance.</p>
            </div>
            <button className="co-primary inline-flex items-center gap-1.5" onClick={() => { setView("editor"); setPreviewMode(false); }}>
              <FileText size={12} /> {published ? "Edit form" : "Create onboarding form"}
            </button>
          </div>

          {published && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[.06] p-3.5">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-500" />
                <div>
                  <p className="text-xs font-semibold">Form published successfully</p>
                  <p className="co-muted mt-0.5 text-[10px]">{details.formName} is live and ready to share.</p>
                  <p className="mt-1 max-w-xl break-all text-[10px] text-indigo-500">{publishedUrl}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button className="co-control inline-flex items-center gap-1.5" onClick={copyPublishedLink}><Copy size={12} /> Copy URL</button>
                <button className="co-control inline-flex items-center gap-1.5" onClick={() => setView("editor")}><Settings2 size={12} /> Edit</button>
              </div>
            </div>
          )}

          {/* Analytics */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="co-stat">
              <div className="flex items-center justify-between"><span className="co-muted text-[10px]">Form status</span><FileText size={14} className="text-indigo-500" /></div>
              <p className="mt-2 text-lg font-semibold">{published ? "Published" : "Draft"}</p>
              <p className="co-muted mt-0.5 text-[9px]">{published ? "Public link is available" : "Not visible to clients yet"}</p>
            </div>
            <div className="co-stat">
              <div className="flex items-center justify-between"><span className="co-muted text-[10px]">Total questions</span><ClipboardList size={14} className="text-indigo-500" /></div>
              <p className="mt-2 text-lg font-semibold tabular-nums">{totalQuestions}</p>
              <p className="co-muted mt-0.5 text-[9px]">Across five form steps</p>
            </div>
            <div className="co-stat">
              <div className="flex items-center justify-between"><span className="co-muted text-[10px]">Client responses</span><Inbox size={14} className="text-indigo-500" /></div>
              <p className="mt-2 text-lg font-semibold tabular-nums">{responses.length}</p>
              <p className="co-muted mt-0.5 text-[9px]">Successfully submitted forms</p>
            </div>
            <div className="co-stat">
              <div className="flex items-center justify-between"><span className="co-muted text-[10px]">Email recipients</span><Users size={14} className="text-indigo-500" /></div>
              <p className="mt-2 text-lg font-semibold tabular-nums">{recipients.filter((item) => item.email.trim()).length}</p>
              <p className="co-muted mt-0.5 text-[9px]">Addresses currently entered</p>
            </div>
          </div>

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,.85fr)]">
            {/* Form summary */}
            <section className={`${panelClass} overflow-hidden`}>
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                <div><h3 className="text-xs font-semibold">Form overview</h3><p className="co-muted mt-0.5 text-[10px]">Current form setup and completion.</p></div>
                <button className="text-[5px] font-semibold text-indigo-500" onClick={() => setView("editor")}>Open editor </button>
              </div>
              <div className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><p className="text-xs font-semibold">{details.formName}</p><p className="co-muted mt-1 text-[10px]">{details.projectLabel} · {totalQuestions} questions</p></div>
                  <span className="co-pill">{configuredSteps}/5 sections configured</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full co-soft">
                  <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${(configuredSteps / 5) * 100}%` }} />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {steps.map((step, index) => (
                    <button key={step.id} className="flex items-center gap-2.5 rounded-lg border border-[var(--border)] p-2.5 text-left hover:border-indigo-500/40" onClick={() => { setActiveStep(step.id); setView("editor"); }}>
                      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[9px] font-semibold ${step.questions.length ? "bg-emerald-500/10 text-emerald-600" : "co-soft co-muted"}`}>
                        {step.questions.length ? <Check size={12} /> : `0${index + 1}`}
                      </span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-[10px] font-semibold">{step.title}</span><span className="co-muted mt-0.5 block text-[9px]">{step.questions.length} questions</span></span>
                    </button>
                  ))}
                </div>
                {published && publishedUrl && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3"><span className="co-muted text-[10px]">Published client URL</span><button className="text-[10px] font-semibold text-indigo-500" onClick={copyPublishedLink}><Copy size={11} className="mr-1 inline" />Copy link</button></div>}
              </div>
            </section>

            {/* Quick links / workflow */}
            <section className={`${panelClass} overflow-hidden`}>
              <div className="border-b border-[var(--border)] px-4 py-3"><h3 className="text-xs font-semibold">Manage onboarding</h3><p className="co-muted mt-0.5 text-[10px]">Quick access to each workspace area.</p></div>
              <div className="divide-y divide-[var(--border)]">
                {[
                  { id: "editor" as const, icon: FileText, title: "Form editor", desc: "Manage form name, five steps and questions." },
                  { id: "emails" as const, icon: Mail, title: "Emails", desc: "Add clients and send the published URL." },
                  { id: "responses" as const, icon: Inbox, title: "Responses", desc: "Open and review client submissions." },
                ].map(({ id, icon: Icon, title, desc }) => (
                  <button key={id} onClick={() => setView(id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[var(--muted)]">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-500"><Icon size={15} /></span>
                    <span className="min-w-0 flex-1"><span className="block text-[11px] font-semibold">{title}</span><span className="co-muted mt-0.5 block text-[9px]">{desc}</span></span>
                    <ArrowRight size={13} className="co-muted" />
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Recent responses in overview */}
          <section className={`${panelClass} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
              <div><h3 className="text-xs font-semibold">Recent client responses</h3><p className="co-muted mt-0.5 text-[10px]">Latest submitted onboarding forms.</p></div>
              <button className="text-[10px] font-semibold text-indigo-500" onClick={() => setView("responses")}>View all responses </button>
            </div>
            {responsesLoading ? (
              <p className="co-muted px-4 py-8 text-center text-[10px]">Loading responses…</p>
            ) : responses.length === 0 ? (
              <div className="px-4 py-9 text-center"><Inbox size={20} className="co-muted mx-auto mb-2" /><p className="text-[11px] font-semibold">No client responses yet</p><p className="co-muted mt-1 text-[10px]">Once a client submits the published form, their details will appear here.</p></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="co-table w-full min-w-[520px]">
                  <thead><tr><th>Client</th><th>Email</th><th>Submitted</th><th className="text-right">Action</th></tr></thead>
                  <tbody>{responses.slice(0, 5).map((response) => (
                    <tr key={response.id}>
                      <td className="font-medium">{response.clientName || "Client submission"}</td>
                      <td className="co-muted">{response.email}</td>
                      <td className="co-muted">{dateLabel(new Date(response.submittedAt))}</td>
                      <td className="text-right"><button className="co-control inline-flex items-center gap-1" onClick={() => setSelectedResponse(response)}><Eye size={11} /> Preview</button></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* FORM EDITOR */}
      {view === "editor" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="text-sm font-semibold">Form editor</h2><p className="co-muted mt-1 text-[10px]">Set the form details, build all five steps, preview and publish.</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <button className="co-control inline-flex items-center gap-1.5" disabled={loading || !hasLoaded} onClick={() => void saveDraft()}><Save size={12} /> Save draft</button>
              <button className="co-control inline-flex items-center gap-1.5" onClick={() => { setPreviewMode((old) => !old); setPreviewStep(1); setPreviewSubmitted(false); setCompletedPreviewSteps([]); setPreviewAnswers({}); }}><Eye size={12} /> {previewMode ? "Back to editor" : "Preview form"}</button>
              {published ? (
                <>
                  <button className="co-primary inline-flex items-center gap-1.5" disabled={loading} onClick={publishForm}><Save size={12} /> Update published form</button>
                  <button className="co-control inline-flex items-center gap-1.5 !border-rose-500/30 !text-rose-500" disabled={loading} onClick={deletePublishedForm}><Trash2 size={12} /> Delete</button>
                </>
              ) : (
                <button className="co-primary inline-flex items-center gap-1.5" disabled={loading} onClick={publishForm}><CheckCircle2 size={12} /> {loading ? "Publishing…" : "Publish form"}</button>
              )}
            </div>
          </div>

          {published && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/[.06] px-3 py-2.5">
              <span className="flex items-center gap-2 text-[10px] font-semibold text-emerald-600"><CheckCircle2 size={13} /> Published form is live</span>
              <button className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-500" onClick={copyPublishedLink}><Copy size={11} /> Copy URL</button>
            </div>
          )}

          {!previewMode ? (
            <>
              {/* Form name/details are intentionally inside the editor */}
              <section className={`${panelClass} p-4`}>
                <div className="mb-3 flex items-center gap-2"><Settings2 size={14} className="text-indigo-500" /><h3 className="text-xs font-semibold">Form details</h3></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label><span className={labelClass}>Form name</span><input className="co-field" value={details.formName} onChange={(event) => updateDetails({ formName: event.target.value })} placeholder="Enter form name" /></label>
                  <label><span className={labelClass}>Project stage / badge</span><input className="co-field" value={details.statusLabel} onChange={(event) => updateDetails({ statusLabel: event.target.value })} placeholder="Quotation Accepted" /></label>
                  <label><span className={labelClass}>Project label</span><input className="co-field" value={details.projectLabel} onChange={(event) => updateDetails({ projectLabel: event.target.value })} placeholder="Project Kickoff Setup" /></label>
                  <label><span className={labelClass}>Welcome heading</span><input className="co-field" value={details.heading} onChange={(event) => updateDetails({ heading: event.target.value })} placeholder="Welcome heading" /></label>
                  <label className="sm:col-span-2"><span className={labelClass}>Welcome description</span><textarea className="co-field" rows={2} value={details.introduction} onChange={(event) => updateDetails({ introduction: event.target.value })} /></label>
                  <label className="sm:col-span-2"><span className={labelClass}>Submission success message</span><textarea className="co-field" rows={2} value={details.confirmationMessage} onChange={(event) => updateDetails({ confirmationMessage: event.target.value })} /></label>
                </div>
              </section>

              {/* Five editor steps */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {steps.map((step, index) => (
                  <button key={step.id} className="co-step" aria-current={activeStep === step.id ? "step" : undefined} onClick={() => { setActiveStep(step.id); setSelectedQuestionId(null); }}>
                    <div className="mb-2 flex items-center justify-between">
                      <span className={`flex h-6 w-6 items-center justify-center rounded-md text-[9px] font-semibold ${activeStep === step.id ? "bg-indigo-500 text-white" : "co-soft"}`}>{step.questions.length ? <Check size={12} /> : `0${index + 1}`}</span>
                      <span className="co-muted text-[9px]">{step.questions.length} fields</span>
                    </div>
                    <p className="text-[10px] font-semibold leading-snug">{step.title}</p>
                  </button>
                ))}
              </div>

              <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_270px]">
                <section className={`${panelClass} min-w-0 p-4`}>
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div><p className="text-[9px] font-bold uppercase tracking-[.13em] text-indigo-500">SECTION {String(activeStep).padStart(2, "0")} / 05</p><h3 className="mt-1 text-sm font-semibold">{currentStep.title}</h3><p className="co-muted mt-1 text-[10px]">{currentStep.description}</p></div>
                    <button className="co-primary inline-flex items-center gap-1.5" onClick={() => setShowFieldPicker((old) => !old)}><Plus size={12} /> Add question</button>
                  </div>
                  {showFieldPicker && (
                    <div className="mb-4 rounded-lg border border-indigo-500/20 co-soft p-3">
                      <div className="mb-2 flex items-center justify-between"><p className="text-[11px] font-semibold">Choose question type</p><button className="co-icon-btn" onClick={() => setShowFieldPicker(false)}><X size={13} /></button></div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {fieldTypes.map((field) => <button key={field.type} className="co-control flex items-center gap-2 text-left" onClick={() => addQuestion(field.type)}><Plus size={11} className="text-indigo-500" />{field.label}</button>)}
                      </div>
                    </div>
                  )}
                  <div className="mb-4 grid gap-3 border-y border-[var(--border)] py-3 sm:grid-cols-2">
                    <label><span className={labelClass}>Step title</span><input className="co-field" value={currentStep.title} onChange={(event) => updateStep({ title: event.target.value })} /></label>
                    <label><span className={labelClass}>Step description</span><input className="co-field" value={currentStep.description} onChange={(event) => updateStep({ description: event.target.value })} /></label>
                  </div>
                  <div className="mb-3 flex items-center justify-between"><h4 className="text-[11px] font-semibold">Questions</h4><span className="co-muted text-[9px]">{currentStep.questions.length} total</span></div>
                  {currentStep.questions.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[var(--border)] px-4 py-9 text-center"><ClipboardList size={21} className="co-muted mx-auto mb-2" /><p className="text-[11px] font-medium">No questions in this section yet</p><p className="co-muted mt-1 text-[10px]">Add your first question to build this step.</p><button className="mt-3 text-[10px] font-semibold text-indigo-500" onClick={() => setShowFieldPicker(true)}>+ Add first question</button></div>
                  ) : (
                    <div className="space-y-2">
                      {currentStep.questions.map((question, index) => (
                        <div key={question.id} className="co-question" data-selected={selectedQuestionId === question.id}>
                          <div className="flex items-center gap-2">
                            <div className="flex flex-col items-center"><button className="co-icon-btn h-5" disabled={index === 0} onClick={() => moveQuestion(index, -1)} aria-label="Move up"><ArrowDown className="rotate-180" size={12} /></button><GripVertical size={12} className="co-muted" /><button className="co-icon-btn h-5" disabled={index === currentStep.questions.length - 1} onClick={() => moveQuestion(index, 1)} aria-label="Move down"><ArrowDown size={12} /></button></div>
                            <button className="min-w-0 flex-1 text-left" onClick={() => setSelectedQuestionId(selectedQuestionId === question.id ? null : question.id)}><p className="truncate text-[11px] font-semibold">{question.label}</p><p className="co-muted mt-1 text-[9px]">{fieldTypes.find((field) => field.type === question.type)?.label} · {question.required ? "Required" : "Optional"}</p></button>
                            <button className="co-icon-btn" onClick={() => duplicateQuestion(question)} title="Duplicate"><Copy size={12} /></button>
                            <button className="co-icon-btn hover:!text-rose-500" onClick={() => removeQuestion(question.id)} title="Delete"><Trash2 size={12} /></button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-3">
                    <button className="co-control inline-flex items-center gap-1.5" disabled={activeStep === 1} onClick={() => { setActiveStep((step) => step - 1); setSelectedQuestionId(null); }}><ArrowLeft size={11} /> Previous</button>
                    <button className="co-primary inline-flex items-center gap-1.5" disabled={activeStep === 5} onClick={() => { setActiveStep((step) => step + 1); setSelectedQuestionId(null); }}>Next step <ArrowRight size={11} /></button>
                  </div>
                </section>

                <aside className={`${panelClass} p-4`}>
                  <div className="mb-3 flex items-center gap-2"><Settings2 size={13} className="text-indigo-500" /><h3 className="text-[11px] font-semibold">Question settings</h3></div>
                  {selectedQuestion ? (
                    <div className="space-y-3">
                      <label className="block"><span className={labelClass}>Question title</span><input className="co-field" value={selectedQuestion.label} onChange={(event) => updateQuestion(selectedQuestion.id, { label: event.target.value })} /></label>
                      <label className="block"><span className={labelClass}>Answer type</span><select className="co-field" value={selectedQuestion.type} onChange={(event) => updateQuestion(selectedQuestion.id, { type: event.target.value as FieldType })}>{fieldTypes.map((field) => <option key={field.type} value={field.type}>{field.label}</option>)}</select></label>
                      <label className="block"><span className={labelClass}>Help text</span><textarea className="co-field" rows={2} value={selectedQuestion.description} onChange={(event) => updateQuestion(selectedQuestion.id, { description: event.target.value })} /></label>
                      <label className="block"><span className={labelClass}>Placeholder</span><input className="co-field" value={selectedQuestion.placeholder} onChange={(event) => updateQuestion(selectedQuestion.id, { placeholder: event.target.value })} /></label>
                      {["select", "radio", "checkbox"].includes(selectedQuestion.type) && <div><span className={labelClass}>Options</span><div className="space-y-1.5">{selectedQuestion.options.map((option, index) => <div className="flex gap-1" key={`${selectedQuestion.id}-${index}`}><input className="co-field min-w-0" value={option} onChange={(event) => { const options = [...selectedQuestion.options]; options[index] = event.target.value; updateQuestion(selectedQuestion.id, { options }); }} /><button className="co-icon-btn" onClick={() => updateQuestion(selectedQuestion.id, { options: selectedQuestion.options.filter((_, i) => i !== index) })}><X size={12} /></button></div>)}</div><button className="mt-2 text-[10px] font-semibold text-indigo-500" onClick={() => updateQuestion(selectedQuestion.id, { options: [...selectedQuestion.options, `Option ${selectedQuestion.options.length + 1}`] })}>+ Add option</button></div>}
                      <div className="flex items-center justify-between border-t border-[var(--border)] pt-3"><div><p className="text-[10px] font-medium">Required question</p><p className="co-muted mt-0.5 text-[9px]">Client must answer</p></div><button role="switch" aria-checked={selectedQuestion.required} onClick={() => updateQuestion(selectedQuestion.id, { required: !selectedQuestion.required })} className={`relative h-5 w-9 rounded-full transition ${selectedQuestion.required ? "bg-indigo-500" : "co-soft"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${selectedQuestion.required ? "left-[18px]" : "left-0.5"}`} /></button></div>
                      <button className="co-control flex w-full items-center justify-center gap-2 !border-rose-500/30 !text-rose-500" onClick={() => removeQuestion(selectedQuestion.id)}><Trash2 size={12} /> Delete question</button>
                    </div>
                  ) : <div className="py-9 text-center"><Settings2 size={20} className="co-muted mx-auto mb-2" /><p className="text-[10px] font-medium">No question selected</p><p className="co-muted mt-1 text-[9px]">Select a question to edit its settings.</p></div>}
                </aside>
              </div>
            </>
          ) : (
            <div className="co-public-preview overflow-hidden rounded-2xl border">
              <div className="co-public-hero border-b px-5 py-7 sm:px-8 sm:py-9 lg:px-10">
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <span className="co-public-badge">{details.statusLabel}</span>
                  <span className="co-public-badge"><span className="co-public-badge-dot" />{details.projectLabel}</span>
                </div>
                <h2 className="co-public-heading max-w-5xl text-2xl font-semibold tracking-tight sm:text-3xl lg:text-[38px]">
                  {details.heading.split("VAI SPACE").length > 1 ? <>{details.heading.split("VAI SPACE")[0]}<span>VAISPACE</span>{details.heading.split("VAI SPACE").slice(1).join("VAI SPACE")}</> : details.heading}
                </h2>
                <p className="co-public-intro mt-3 max-w-3xl text-sm leading-relaxed sm:text-base">{details.introduction}</p>
                <div className="co-public-progress mt-7" aria-label={`Onboarding progress: ${Math.round((previewStep / steps.length) * 100)} percent`}><span style={{ width: `${(previewStep / steps.length) * 100}%` }} /></div>
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {steps.map((step, index) => {
                    const done = completedPreviewSteps.includes(step.id);
                    return <button type="button" key={step.id} disabled={previewSubmitted || (!done && step.id > previewStep)} onClick={() => { if (done || step.id === previewStep) setPreviewStep(step.id); }} className={`co-public-step text-left ${previewStep === step.id ? "is-active" : ""} ${done ? "is-complete" : ""}`}>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="co-public-step-number">STEP 0{index + 1}</span>
                        {done ? <CheckCircle2 size={15} className="shrink-0 text-emerald-400" /> : <span className="co-public-step-count">{index + 1}/05</span>}
                      </div>
                      <p className="text-xs font-semibold leading-snug sm:text-sm">{step.title}</p>
                      <p className="co-public-step-count mt-1.5">{step.questions.length} questions</p>
                    </button>;
                  })}
                </div>
              </div>
              <div className="co-public-content px-4 py-6 sm:px-6 sm:py-8 lg:px-8 xl:px-10">
                {previewSubmitted ? (
                  <div className="co-public-confirm rounded-2xl border px-5 py-12 text-center sm:px-8"><CheckCircle2 size={34} className="mx-auto mb-3 text-emerald-400" /><h3 className="text-lg font-semibold">{details.confirmationMessage}</h3><p className="co-public-muted mt-2 text-sm">This is the end of the five-step preview.</p><button className="co-primary mt-5" onClick={() => { setPreviewStep(1); setPreviewSubmitted(false); setCompletedPreviewSteps([]); setPreviewAnswers({}); }}>Restart preview</button></div>
                ) : (() => {
                  const step = steps.find((item) => item.id === previewStep) ?? steps[0];
                  const index = steps.findIndex((item) => item.id === step.id);
                  return <section key={step.id} className="co-public-section rounded-2xl border p-4 sm:p-5 lg:p-7">
                    <div className="mb-6 flex items-start gap-3.5"><span className="co-public-index flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold">0{index + 1}</span><div className="min-w-0 pt-0.5"><p className="co-public-step-number">STEP 0{index + 1} OF 05</p><h3 className="mt-1 text-base font-semibold sm:text-lg">{step.title}</h3><p className="co-public-muted mt-1 text-xs leading-relaxed sm:text-sm">{step.description}</p></div></div>
                    {step.questions.length === 0 ? <p className="co-public-empty rounded-xl border border-dashed px-4 py-8 text-center text-xs">No questions have been added to this step yet. You can continue to the next step.</p> : <div className="grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2">{step.questions.map((question) => <div key={question.id} className={`co-public-question min-w-0 space-y-2 ${question.type === "textarea" || question.type === "file" ? "sm:col-span-2" : ""}`}><label className="block text-[13px] font-semibold leading-snug sm:text-sm">{question.label}{question.required && <span className="ml-1 text-rose-400">*</span>}</label>{question.description && <p className="co-public-muted text-xs leading-relaxed">{question.description}</p>}{renderPreviewField(question)}</div>)}</div>}
                    <div className="mt-8 flex items-center justify-between gap-3 border-t border-white/10 pt-5"><button type="button" className="co-control inline-flex items-center gap-1.5" disabled={previewStep === 1} onClick={() => setPreviewStep((old) => Math.max(1, old - 1))}><ArrowLeft size={13} /> Previous</button><div className="flex items-center gap-3"><span className="co-public-step-count hidden text-xs sm:inline">{index + 1} of {steps.length}</span><button type="button" className="co-primary inline-flex items-center gap-1.5" onClick={goToNextPreviewStep}>{previewStep === steps.length ? "Submit preview" : "Next step"} <ArrowRight size={13} /></button></div></div>
                  </section>;
                })()}
              </div>
            </div>
          )}
        </section>
      )}

      {/* EMAILS */}
      {view === "emails" && (
        <section className={`${panelClass} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] p-4">
            <div><h2 className="text-sm font-semibold">Emails</h2><p className="co-muted mt-1 text-[10px]">Add multiple clients and send them the published onboarding form link together.</p></div>
            <span className="co-pill">{recipients.filter((item) => item.email.trim()).length} recipients entered</span>
          </div>
          {!published || !publishedUrl ? (
            <div className="m-4 rounded-lg border border-amber-500/25 bg-amber-500/[.06] p-3.5">
              <p className="text-[11px] font-semibold">Publish the form before sending invitations</p>
              <p className="co-muted mt-1 text-[10px]">The email invitation uses the live URL generated by the Form Editor after publishing.</p>
              <button className="co-primary mt-3 inline-flex items-center gap-1.5" onClick={() => setView("editor")}><FileText size={12} /> Go to form editor</button>
            </div>
          ) : (
            <div className="m-4 rounded-lg border border-emerald-500/20 bg-emerald-500/[.05] p-3">
              <p className="mb-1 text-[10px] font-semibold text-emerald-600">Published form link</p>
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-all text-[10px]">{publishedUrl}</span><button className="co-control inline-flex shrink-0 items-center gap-1" onClick={copyPublishedLink}><Copy size={11} /> Copy</button></div>
            </div>
          )}
          <div className="space-y-3 px-4 pb-4">
            <div className="flex items-center justify-between gap-2"><div><h3 className="text-xs font-semibold">Recipient email addresses</h3><p className="co-muted mt-0.5 text-[9px]">Add one or more email addresses. Use + Add email to create another empty field.</p></div><button className="co-control inline-flex items-center gap-1.5" onClick={addEmailRow}><Plus size={12} /> Add email</button></div>
            <div className="space-y-2">
              {recipients.map((recipient, index) => (
                <div key={recipient.id} className="flex items-center gap-2">
                  <span className="co-muted w-5 shrink-0 text-right text-[10px]">{index + 1}.</span>
                  <input className="co-field min-w-0 flex-1" type="email" value={recipient.email} onChange={(event) => updateEmailRow(recipient.id, event.target.value)} placeholder="client@company.com" />
                  <button className="co-icon-btn hover:!text-rose-500" onClick={() => removeEmailRow(recipient.id)} aria-label="Remove email field"><Trash2 size={13} /></button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
              <p className="co-muted text-[10px]">All valid addresses will receive the same published form URL.</p>
              <button className="co-primary inline-flex items-center gap-1.5" disabled={loading || !published} onClick={sendPublishedForm}><Send size={12} /> {loading ? "Sending…" : `Send to ${recipients.filter((item) => item.email.trim()).length} recipient(s)`}</button>
            </div>
          </div>

          <div className="border-t border-[var(--border)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div><h3 className="text-xs font-semibold">Shared invitation history</h3><p className="co-muted mt-1 text-[9px]">All admins can see invitations created across every published form version.</p></div>
              <div className="flex items-center gap-2">
                <input className="co-field !min-h-8 w-full sm:w-52" value={emailSearch} onChange={(event) => setEmailSearch(event.target.value)} placeholder="Search invitations" />
                <span className="co-pill">{invitations.length} total</span>
              </div>
            </div>
            {invitationsLoading ? (
              <p className="co-muted py-6 text-center text-[10px]">Loading invitation history…</p>
            ) : invitations.length === 0 ? (
              <p className="co-muted rounded-lg border border-dashed border-[var(--border)] px-3 py-7 text-center text-[10px]">No invitations have been created yet.</p>
            ) : (
              <div className="overflow-x-auto"><table className="co-table w-full min-w-[650px]"><thead><tr><th>Email</th><th>Form version</th><th>Status</th><th>Sent</th><th>Submitted</th></tr></thead><tbody>
                {invitations.filter((item) => `${item.email} ${item.formName}`.toLowerCase().includes(emailSearch.toLowerCase())).map((item) => (
                  <tr key={item.id}><td className="font-medium">{item.email}</td><td className="co-muted">{item.formName || "Onboarding form"}</td><td><span className="co-pill">{item.status}</span></td><td className="co-muted">{item.sentAt ? dateLabel(new Date(item.sentAt)) : "—"}</td><td className="co-muted">{item.submittedAt ? dateLabel(new Date(item.submittedAt)) : "—"}</td></tr>
                ))}
              </tbody></table></div>
            )}
          </div>
        </section>
      )}

      {/* RESPONSES */}
      {view === "responses" && (
        <section className={`${panelClass} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] p-4">
            <div><h2 className="text-sm font-semibold">Client responses</h2><p className="co-muted mt-1 text-[10px]">Open any submission to review the complete details provided across all five steps.</p></div>
            <button className="co-control inline-flex items-center gap-1.5" onClick={exportResponses} disabled={!responses.length}><Download size={12} /> Export Excel / CSV</button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 p-3">
            <p className="co-muted text-[10px]">{responses.length} submitted response(s)</p>
            <div className="relative w-full sm:max-w-[250px]"><Search size={12} className="co-muted absolute left-3 top-1/2 -translate-y-1/2" /><input className="co-field pl-8" value={responseSearch} onChange={(event) => setResponseSearch(event.target.value)} placeholder="Search client or email" /></div>
          </div>
          {responsesLoading ? <p className="co-muted px-4 py-10 text-center text-[10px]">Loading submissions…</p> : filteredResponses.length === 0 ? (
            <div className="border-t border-[var(--border)] px-4 py-12 text-center"><Inbox size={22} className="co-muted mx-auto mb-2" /><p className="text-[11px] font-semibold">No client responses yet</p><p className="co-muted mx-auto mt-1 max-w-sm text-[10px]">When a client opens the published link and submits the five-step form, their response will appear here.</p></div>
          ) : (
            <div className="overflow-x-auto"><table className="co-table w-full min-w-[570px]"><thead><tr><th className="w-10">#</th><th>Client</th><th>Email</th><th>Submitted on</th><th className="text-right">Action</th></tr></thead><tbody>{filteredResponses.map((response, index) => <tr key={response.id}><td className="co-muted">{index + 1}</td><td className="font-semibold">{response.clientName || "Client"}<span className="co-muted block text-[9px] font-normal">{response.formName || "Onboarding form"}</span></td><td className="co-muted">{response.email}</td><td className="co-muted">{dateLabel(new Date(response.submittedAt))}</td><td className="text-right"><button className="co-control inline-flex items-center gap-1.5" onClick={() => setSelectedResponse(response)}><Eye size={11} /> View response</button></td></tr>)}</tbody></table></div>
          )}
        </section>
      )}

      {/* Full response preview modal */}
      {selectedResponse && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Client response details">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] p-4">
              <div><p className="text-[9px] font-bold uppercase tracking-wider text-indigo-500">SUBMITTED CLIENT RESPONSE</p><h3 className="mt-1 text-sm font-semibold">{selectedResponse.clientName || "Client submission"}</h3><p className="co-muted mt-1 text-[10px]">{selectedResponse.email} · {dateLabel(new Date(selectedResponse.submittedAt))}</p></div>
              <button className="co-icon-btn" onClick={() => setSelectedResponse(null)} aria-label="Close response"><X size={16} /></button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {(selectedResponse.formSteps?.length ? selectedResponse.formSteps : steps).map((step, index) => (
                <section key={step.id} className="rounded-lg border border-[var(--border)] p-3.5">
                  <div className="mb-3 flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-500/10 text-[9px] font-bold text-indigo-500">0{index + 1}</span><h4 className="text-[11px] font-semibold">{step.title}</h4></div>
                  {step.questions.length === 0 ? <p className="co-muted text-[10px]">No questions were configured in this step.</p> : <div className="space-y-3">{step.questions.map((question) => {
                    const answer = selectedResponse.answers?.[question.id];
                    const answerText = Array.isArray(answer) ? answer.join(", ") : answer == null || answer === "" ? "No answer provided" : typeof answer === "object" ? JSON.stringify(answer, null, 2) : String(answer);
                    return <div key={question.id} className="border-b border-[var(--border)] pb-2.5 last:border-0 last:pb-0"><p className="text-[10px] font-semibold">{question.label}</p><p className="co-muted mt-1 whitespace-pre-wrap break-words text-[11px]">{answerText}</p></div>;
                  })}</div>}
                </section>
              ))}
            </div>
            <div className="flex justify-end border-t border-[var(--border)] p-3"><button className="co-control" onClick={() => setSelectedResponse(null)}>Close preview</button></div>
          </div>
        </div>
      )}

      <footer className="co-muted flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-[9px]"><span>VAI SPACE · Client Onboarding</span><span>5-step onboarding workflow</span></footer>
    </main>
  );
}

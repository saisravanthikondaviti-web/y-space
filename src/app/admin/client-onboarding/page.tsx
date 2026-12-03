
"use client";

import { useMemo, useState } from "react";
import {
  Plus,
  Trash2,
  GripVertical,
  Settings2,
  Eye,
  Save,
  Copy,
  Type,
  AlignLeft,
  List,
  CircleDot,
  CheckSquare,
  Calendar,
  Upload,
  Link2,
  Mail,
  Phone,
  Hash,
  X,
  ClipboardList,
  Sparkles,
  Blocks,
  FileText,
  Users,
  Send,
  Bell,
  CheckCircle2,
  ChevronDown,
  Settings,
  Inbox,
  Search,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Layers3,
  MessageSquare,
  Clock3,
  Check,
} from "lucide-react";

/* -------------------------------------------------------
   TYPES
------------------------------------------------------- */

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
  recipientEmails: string;
  emailSubject: string;
  emailMessage: string;
  confirmationMessage: string;
  notifyOnSubmission: boolean;
  sendConfirmation: boolean;
};

type MainTab = "builder" | "details";

/* -------------------------------------------------------
   INITIAL DATA
------------------------------------------------------- */

const STORAGE_KEY = "vaispace-onboarding-workspace";

const initialSteps: Step[] = [
  {
    id: 1,
    title: "Business & Scope",
    description:
      "Tell us about your business, goals and project requirements.",
    questions: [],
  },
  {
    id: 2,
    title: "Contacts & PR",
    description:
      "Share your key contacts and communication details.",
    questions: [],
  },
  {
    id: 3,
    title: "Social & Analytics",
    description:
      "Provide your social media and analytics information.",
    questions: [],
  },
  {
    id: 4,
    title: "Brand & Assets",
    description:
      "Share your brand guidelines, assets and creative references.",
    questions: [],
  },
  {
    id: 5,
    title: "Review & Sign-Off",
    description:
      "Review your information and confirm the project details.",
    questions: [],
  },
];

const initialDetails: FormDetails = {
  formName: "VAI SPACE Client Onboarding",
  statusLabel: "Quotation Accepted",
  projectLabel: "Project Kickoff Setup",
  heading: "Welcome to VAISPACE. Let’s build your ecosystem.",
  introduction:
    "Complete this structured intake so our strategy, design, and performance engineering teams can provision your workspace, brand vault, and ad/analytics accounts without friction.",
  recipientEmails: "",
  emailSubject: "New Client Onboarding Submission",
  emailMessage:
    "A new client has submitted the onboarding form.",
  confirmationMessage:
    "Thank you! Your onboarding details have been submitted successfully.",
  notifyOnSubmission: true,
  sendConfirmation: true,
};

/* -------------------------------------------------------
   FIELD TYPES
------------------------------------------------------- */

const fieldTypes: {
  type: FieldType;
  label: string;
  icon: typeof Type;
}[] = [
  { type: "text", label: "Short text", icon: Type },
  { type: "textarea", label: "Long text", icon: AlignLeft },
  { type: "email", label: "Email", icon: Mail },
  { type: "phone", label: "Phone", icon: Phone },
  { type: "number", label: "Number", icon: Hash },
  { type: "select", label: "Dropdown", icon: List },
  { type: "radio", label: "Single choice", icon: CircleDot },
  { type: "checkbox", label: "Multiple choice", icon: CheckSquare },
  { type: "date", label: "Date", icon: Calendar },
  { type: "file", label: "File upload", icon: Upload },
  { type: "url", label: "Website / URL", icon: Link2 },
];

const makeQuestion = (type: FieldType = "text"): Question => ({
  id: crypto.randomUUID(),
  label: "Untitled question",
  type,
  description: "",
  placeholder: "Enter your answer",
  required: false,
  options: ["Option 1", "Option 2"],
});

/* -------------------------------------------------------
   SHARED STYLES
------------------------------------------------------- */

const inputClass =
  "w-full rounded-lg border border-white/[0.09] bg-[#0b0b13] px-3 py-2.5 text-xs text-white outline-none transition placeholder:text-gray-600 focus:border-indigo-500";

const labelClass =
  "mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-gray-500";

const panelClass =
  "rounded-xl border border-white/[0.08] bg-[#11111a]";

/* -------------------------------------------------------
   COMPONENT
------------------------------------------------------- */

export default function ClientOnboardingBuilder() {
  const [activeTab, setActiveTab] = useState<MainTab>("builder");

  const [steps, setSteps] = useState<Step[]>(initialSteps);
  const [details, setDetails] = useState<FormDetails>(initialDetails);

  const [activeStep, setActiveStep] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [preview, setPreview] = useState(false);
  const [showTypes, setShowTypes] = useState(false);

  const [notice, setNotice] = useState("");
  const [responseSearch, setResponseSearch] = useState("");

  const currentStep =
    steps.find((step) => step.id === activeStep) ?? steps[0];

  const selectedQuestion = currentStep?.questions.find(
    (question) => question.id === selectedId
  );

  const totalQuestions = useMemo(
    () =>
      steps.reduce(
        (total, step) => total + step.questions.length,
        0
      ),
    [steps]
  );

  const completedSteps = useMemo(
    () =>
      steps.filter((step) => step.questions.length > 0).length,
    [steps]
  );

  /* -------------------------------------------------------
     NOTICE
  ------------------------------------------------------- */

  const showNotice = (message: string) => {
    setNotice(message);
  };

  /* -------------------------------------------------------
     STEP MANAGEMENT
  ------------------------------------------------------- */

  const updateStep = (patch: Partial<Step>) => {
    setSteps((old) =>
      old.map((step) =>
        step.id === activeStep
          ? { ...step, ...patch }
          : step
      )
    );
  };

  /* -------------------------------------------------------
     QUESTION MANAGEMENT
  ------------------------------------------------------- */

  const updateQuestion = (
    id: string,
    patch: Partial<Question>
  ) => {
    setSteps((old) =>
      old.map((step) =>
        step.id !== activeStep
          ? step
          : {
              ...step,
              questions: step.questions.map((question) =>
                question.id === id
                  ? { ...question, ...patch }
                  : question
              ),
            }
      )
    );
  };

  const addQuestion = (type: FieldType) => {
    const question = makeQuestion(type);

    updateStep({
      questions: [...currentStep.questions, question],
    });

    setSelectedId(question.id);
    setShowTypes(false);
  };

  const deleteQuestion = (id: string) => {
    updateStep({
      questions: currentStep.questions.filter(
        (question) => question.id !== id
      ),
    });

    if (selectedId === id) {
      setSelectedId(null);
    }
  };

  const duplicateQuestion = (question: Question) => {
    const duplicated: Question = {
      ...question,
      id: crypto.randomUUID(),
      label: `${question.label} (Copy)`,
      options: [...question.options],
    };

    updateStep({
      questions: [...currentStep.questions, duplicated],
    });

    setSelectedId(duplicated.id);
  };

  const moveQuestion = (
    index: number,
    direction: -1 | 1
  ) => {
    const next = [...currentStep.questions];
    const target = index + direction;

    if (target < 0 || target >= next.length) return;

    [next[index], next[target]] = [
      next[target],
      next[index],
    ];

    updateStep({ questions: next });
  };

  /* -------------------------------------------------------
     FORM DETAILS
  ------------------------------------------------------- */

  const updateDetails = (patch: Partial<FormDetails>) => {
    setDetails((old) => ({ ...old, ...patch }));
  };

  /* -------------------------------------------------------
     SAVE AND LOAD DRAFT
  ------------------------------------------------------- */

  const saveDraft = () => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          steps,
          details,
        })
      );

      showNotice("Your onboarding form draft has been saved.");
    } catch {
      showNotice("Unable to save your draft.");
    }
  };

  const loadDraft = () => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);

      if (!stored) {
        showNotice("No previously saved draft was found.");
        return;
      }

      const parsed = JSON.parse(stored);

      if (
        !Array.isArray(parsed.steps) ||
        !parsed.details
      ) {
        showNotice("The saved draft is invalid.");
        return;
      }

      setSteps(parsed.steps);
      setDetails({
        ...initialDetails,
        ...parsed.details,
      });

      setActiveStep(1);
      setSelectedId(null);

      showNotice("Saved draft loaded successfully.");
    } catch {
      showNotice("Unable to load the saved draft.");
    }
  };

  /* -------------------------------------------------------
     PUBLISH PLACEHOLDER
  ------------------------------------------------------- */

  const publishForm = () => {
    showNotice(
      "Publishing is not connected yet. Supabase and the public form route are required."
    );
  };

  /* -------------------------------------------------------
     COPY FORM URL
  ------------------------------------------------------- */

  const copyFormLink = async () => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/client-onboarding`
      );

      showNotice(
        "URL copied. The public client form route still needs to be connected."
      );
    } catch {
      showNotice("Unable to copy the form URL.");
    }
  };

  /* -------------------------------------------------------
     PREVIEW FIELD
  ------------------------------------------------------- */

  const previewField = (question: Question) => {
    const common = inputClass;

    if (question.type === "textarea") {
      return (
        <textarea
          className={common}
          placeholder={question.placeholder}
          rows={3}
          disabled
        />
      );
    }

    if (question.type === "select") {
      return (
        <select className={common} disabled defaultValue="">
          <option value="">Select an option</option>
          {question.options.map((option, index) => (
            <option key={index} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    }

    if (
      question.type === "radio" ||
      question.type === "checkbox"
    ) {
      return (
        <div className="space-y-2">
          {question.options.map((option, index) => (
            <label
              key={index}
              className="flex items-center gap-2 text-xs text-gray-300"
            >
              <input
                type={question.type}
                name={question.id}
                disabled
              />
              {option}
            </label>
          ))}
        </div>
      );
    }

    if (question.type === "file") {
      return (
        <div className="rounded-lg border border-dashed border-white/10 bg-[#0b0b13] p-5 text-center">
          <Upload
            size={19}
            className="mx-auto mb-2 text-gray-500"
          />
          <p className="text-xs text-gray-400">
            Upload your file
          </p>
        </div>
      );
    }

    const inputType =
      question.type === "phone"
        ? "tel"
        : question.type === "url"
          ? "url"
          : question.type;

    return (
      <input
        type={inputType}
        className={common}
        placeholder={question.placeholder}
        disabled
      />
    );
  };

  /* -------------------------------------------------------
     PUBLISHED FORM PREVIEW
  ------------------------------------------------------- */

  const renderPublishedPreview = () => (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#100d16]">
      <div className="bg-gradient-to-br from-[#29132e] via-[#1b101e] to-[#100d16] p-5 md:p-8">
        <div className="mb-5 inline-flex flex-wrap items-center gap-2 rounded-full border border-purple-400/20 bg-purple-500/10 px-3 py-1.5 text-[11px] font-semibold text-purple-200">
          {details.statusLabel}
          <span className="text-purple-400">•</span>
          {details.projectLabel}
        </div>

        <h2 className="max-w-5xl text-2xl font-semibold leading-tight tracking-tight text-white md:text-4xl">
          {details.heading}
        </h2>

        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-gray-400 md:text-base">
          {details.introduction}
        </p>

        <div className="mt-8 h-2 overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 transition-all duration-300"
            style={{
              width: `${(activeStep / steps.length) * 100}%`,
            }}
          />
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {steps.map((step, index) => {
            const completed = step.id < activeStep;
            const active = step.id === activeStep;

            return (
              <button
                key={step.id}
                onClick={() => setActiveStep(step.id)}
                className={`min-h-[78px] rounded-xl border p-3 text-left transition ${
                  completed
                    ? "border-emerald-500/30 bg-emerald-500/[0.05]"
                    : active
                      ? "border-pink-500/60 bg-pink-500/[0.12]"
                      : "border-white/[0.08] bg-white/[0.02] hover:border-white/20"
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span
                    className={`text-[10px] font-bold tracking-wider ${
                      completed
                        ? "text-emerald-400"
                        : active
                          ? "text-pink-400"
                          : "text-gray-500"
                    }`}
                  >
                    STEP {String(index + 1).padStart(2, "0")}
                  </span>

                  {completed && (
                    <Check
                      size={15}
                      className="text-emerald-400"
                    />
                  )}
                </div>

                <p
                  className={`text-xs font-semibold ${
                    active ? "text-white" : "text-gray-300"
                  }`}
                >
                  {step.title}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mx-auto max-w-3xl p-5 md:p-8">
        <div className="mb-6">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-indigo-400">
            Step {String(activeStep).padStart(2, "0")} of{" "}
            {steps.length}
          </p>

          <h3 className="mt-2 text-lg font-semibold text-white">
            {currentStep.title}
          </h3>

          <p className="mt-1 text-xs text-gray-400">
            {currentStep.description}
          </p>
        </div>

        {currentStep.questions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 p-8 text-center">
            <ClipboardList
              size={24}
              className="mx-auto mb-2 text-gray-600"
            />
            <p className="text-xs text-gray-400">
              No questions added to this step yet.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {currentStep.questions.map((question) => (
              <div key={question.id}>
                <label className="mb-2 block text-xs font-medium text-gray-200">
                  {question.label}
                  {question.required && (
                    <span className="ml-1 text-rose-400">
                      *
                    </span>
                  )}
                </label>

                {question.description && (
                  <p className="mb-2 text-[11px] text-gray-500">
                    {question.description}
                  </p>
                )}

                {previewField(question)}
              </div>
            ))}
          </div>
        )}

        <div className="mt-8 flex justify-between border-t border-white/[0.07] pt-5">
          <button
            disabled={activeStep === 1}
            onClick={() =>
              setActiveStep((step) => step - 1)
            }
            className="flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-xs text-gray-300 transition hover:bg-white/5 disabled:opacity-30"
          >
            <ArrowLeft size={13} />
            Previous
          </button>

          <button
            disabled={activeStep === steps.length}
            onClick={() =>
              setActiveStep((step) => step + 1)
            }
            className="flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-30"
          >
            Next step
            <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );

  /* -------------------------------------------------------
     MAIN UI
  ------------------------------------------------------- */

  return (
    <div className="min-h-screen bg-[#090910] text-white">
      <div className="mx-auto max-w-[1500px] px-4 py-5 md:px-6">

        {/* PAGE HEADER */}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-indigo-400">
              <Sparkles size={12} />
              VAI SPACE / ADMIN
            </div>

            <h1 className="text-xl font-semibold tracking-tight">
              Client Onboarding
            </h1>

            <p className="mt-1 text-xs text-gray-500">
              Create forms, manage delivery and monitor client submissions.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadDraft}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-gray-300 transition hover:bg-white/5"
            >
              <Clock3 size={13} />
              Load draft
            </button>

            <button
              onClick={saveDraft}
              className="flex items-center gap-1.5 rounded-lg border border-indigo-400/20 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-300 transition hover:bg-indigo-500/20"
            >
              <Save size={13} />
              Save changes
            </button>
          </div>
        </div>

        {/* OVERVIEW CARDS */}

        <div className="mb-5 grid grid-cols-2 gap-2 md:grid-cols-4">
          {[
            {
              label: "Form steps",
              value: String(steps.length).padStart(2, "0"),
              icon: Blocks,
            },
            {
              label: "Total questions",
              value: String(totalQuestions).padStart(2, "0"),
              icon: ClipboardList,
            },
            {
              label: "Configured steps",
              value: String(completedSteps).padStart(2, "0"),
              icon: CheckCircle2,
            },
            {
              label: "Form status",
              value: "Draft",
              icon: FileText,
            },
          ].map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className={`${panelClass} p-3`}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] text-gray-500">
                  {label}
                </span>
                <Icon
                  size={14}
                  className="text-indigo-400"
                />
              </div>

              <p className="text-lg font-semibold">
                {value}
              </p>
            </div>
          ))}
        </div>

        {/* MAIN TABS */}

        <div className="mb-5 flex gap-1 border-b border-white/[0.08]">
          <button
            onClick={() => {
              setActiveTab("builder");
              setPreview(false);
            }}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-medium transition ${
              activeTab === "builder"
                ? "border-indigo-400 text-white"
                : "border-transparent text-gray-500 hover:text-gray-300"
            }`}
          >
            <Blocks size={15} />
            Form Builder
          </button>

          <button
            onClick={() => {
              setActiveTab("details");
              setPreview(false);
            }}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-medium transition ${
              activeTab === "details"
                ? "border-indigo-400 text-white"
                : "border-transparent text-gray-500 hover:text-gray-300"
            }`}
          >
            <Settings size={15} />
            Form Details
          </button>
        </div>

        {/* NOTIFICATION */}

        {notice && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-indigo-400/20 bg-indigo-500/[0.08] px-3 py-2.5 text-xs text-indigo-200">
            <span>{notice}</span>

            <button
              onClick={() => setNotice("")}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* ================================================
            FORM BUILDER
        ================================================= */}

        {activeTab === "builder" && (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">
                  {preview ? "Published form preview" : "Form Builder"}
                </h2>

                <p className="mt-1 text-[11px] text-gray-500">
                  {preview
                    ? "Review how your client-facing onboarding form will appear."
                    : "Design the questions and sections your clients will complete."}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setPreview(!preview)}
                  className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-gray-300 transition hover:bg-white/5"
                >
                  <Eye size={14} />
                  {preview ? "Back to editor" : "Preview"}
                </button>

                <button
                  onClick={publishForm}
                  className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90"
                >
                  <Send size={13} />
                  Publish
                </button>
              </div>
            </div>

            {preview ? (
              renderPublishedPreview()
            ) : (
              <>
                {/* STEP NAVIGATION */}

                <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  {steps.map((step, index) => {
                    const active = activeStep === step.id;

                    return (
                      <button
                        key={step.id}
                        onClick={() => {
                          setActiveStep(step.id);
                          setSelectedId(null);
                          setShowTypes(false);
                        }}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-indigo-400/40 bg-indigo-500/[0.10]"
                            : "border-white/[0.08] bg-[#11111a] hover:border-white/20"
                        }`}
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-semibold ${
                              active
                                ? "bg-indigo-500 text-white"
                                : "bg-white/[0.06] text-gray-400"
                            }`}
                          >
                            {String(index + 1).padStart(2, "0")}
                          </span>

                          <span className="text-[9px] text-gray-500">
                            {step.questions.length} fields
                          </span>
                        </div>

                        <p className="text-[11px] font-medium text-gray-200">
                          {step.title}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* EDITOR LAYOUT */}

                <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">

                  {/* QUESTION EDITOR */}

                  <section className={`${panelClass} min-w-0 p-4`}>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-400">
                          STEP {String(activeStep).padStart(2, "0")} /{" "}
                          {String(steps.length).padStart(2, "0")}
                        </p>

                        <h3 className="mt-1 text-base font-semibold">
                          {currentStep.title}
                        </h3>

                        <p className="mt-1 text-[11px] text-gray-500">
                          Edit this section and its questions.
                        </p>
                      </div>

                      <button
                        onClick={() => setShowTypes(!showTypes)}
                        className="flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-2 text-xs font-semibold transition hover:bg-indigo-400"
                      >
                        <Plus size={14} />
                        Add question
                      </button>
                    </div>

                    {/* FIELD TYPE PICKER */}

                    {showTypes && (
                      <div className="mb-4 rounded-xl border border-indigo-400/20 bg-[#0b0b13] p-3">
                        <div className="mb-3 flex items-center justify-between">
                          <p className="text-xs font-semibold">
                            Choose a field type
                          </p>

                          <button
                            onClick={() => setShowTypes(false)}
                            aria-label="Close field picker"
                          >
                            <X
                              size={14}
                              className="text-gray-500"
                            />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {fieldTypes.map(
                            ({ type, label, icon: Icon }) => (
                              <button
                                key={type}
                                onClick={() => addQuestion(type)}
                                className="flex items-center gap-2 rounded-lg border border-white/[0.08] px-2.5 py-2.5 text-left text-[11px] text-gray-300 transition hover:border-indigo-400/40 hover:bg-indigo-500/[0.08]"
                              >
                                <Icon
                                  size={14}
                                  className="shrink-0 text-indigo-400"
                                />
                                {label}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    )}

                    {/* STEP SETTINGS */}

                    <div className="mb-5 grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className={labelClass}>
                          Step title
                        </label>

                        <input
                          value={currentStep.title}
                          onChange={(event) =>
                            updateStep({
                              title: event.target.value,
                            })
                          }
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>
                          Step description
                        </label>

                        <input
                          value={currentStep.description}
                          onChange={(event) =>
                            updateStep({
                              description: event.target.value,
                            })
                          }
                          className={inputClass}
                        />
                      </div>
                    </div>

                    {/* QUESTIONS HEADER */}

                    <div className="mb-3 flex items-center justify-between border-t border-white/[0.07] pt-4">
                      <h4 className="text-xs font-semibold">
                        Questions
                      </h4>

                      <span className="text-[10px] text-gray-500">
                        {currentStep.questions.length} total
                      </span>
                    </div>

                    {/* EMPTY STATE */}

                    {currentStep.questions.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-white/10 px-4 py-10 text-center">
                        <ClipboardList
                          size={25}
                          className="mx-auto mb-2 text-gray-600"
                        />

                        <p className="text-xs font-medium text-gray-300">
                          No questions in this step
                        </p>

                        <p className="mt-1 text-[11px] text-gray-500">
                          Start building this section by adding a question.
                        </p>

                        <button
                          onClick={() => setShowTypes(true)}
                          className="mt-3 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                        >
                          + Add your first question
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {currentStep.questions.map(
                          (question, index) => (
                            <div
                              key={question.id}
                              className={`rounded-lg border p-3 transition ${
                                selectedId === question.id
                                  ? "border-indigo-400/40 bg-indigo-500/[0.05]"
                                  : "border-white/[0.08] bg-[#0b0b13]"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <div className="flex flex-col gap-1 text-gray-600">
                                  <button
                                    onClick={() =>
                                      moveQuestion(index, -1)
                                    }
                                    disabled={index === 0}
                                    aria-label="Move question up"
                                    className="disabled:opacity-20"
                                  >
                                    <ChevronDown
                                      className="rotate-180"
                                      size={13}
                                    />
                                  </button>

                                  <GripVertical size={14} />

                                  <button
                                    onClick={() =>
                                      moveQuestion(index, 1)
                                    }
                                    disabled={
                                      index ===
                                      currentStep.questions.length - 1
                                    }
                                    aria-label="Move question down"
                                    className="disabled:opacity-20"
                                  >
                                    <ChevronDown size={13} />
                                  </button>
                                </div>

                                <button
                                  onClick={() =>
                                    setSelectedId(
                                      selectedId === question.id
                                        ? null
                                        : question.id
                                    )
                                  }
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <p className="truncate text-xs font-medium text-gray-200">
                                    {question.label}
                                  </p>

                                  <p className="mt-1 text-[10px] text-gray-500">
                                    {
                                      fieldTypes.find(
                                        (field) =>
                                          field.type === question.type
                                      )?.label
                                    }
                                    {" · "}
                                    {question.required
                                      ? "Required"
                                      : "Optional"}
                                  </p>
                                </button>

                                <button
                                  onClick={() =>
                                    duplicateQuestion(question)
                                  }
                                  title="Duplicate question"
                                  className="rounded-md p-1.5 text-gray-500 transition hover:bg-white/5 hover:text-white"
                                >
                                  <Copy size={13} />
                                </button>

                                <button
                                  onClick={() =>
                                    deleteQuestion(question.id)
                                  }
                                  title="Delete question"
                                  className="rounded-md p-1.5 text-gray-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    )}

                    {/* STEP FOOTER */}

                    <div className="mt-5 flex justify-between border-t border-white/[0.07] pt-4">
                      <button
                        disabled={activeStep === 1}
                        onClick={() => {
                          setActiveStep((step) => step - 1);
                          setSelectedId(null);
                        }}
                        className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-[11px] text-gray-300 transition hover:bg-white/5 disabled:opacity-30"
                      >
                        <ArrowLeft size={13} />
                        Previous step
                      </button>

                      <button
                        disabled={activeStep === steps.length}
                        onClick={() => {
                          setActiveStep((step) => step + 1);
                          setSelectedId(null);
                        }}
                        className="flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-2 text-[11px] font-semibold transition hover:bg-indigo-400 disabled:opacity-30"
                      >
                        Next step
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  </section>

                  {/* QUESTION SETTINGS */}

                  <aside className={`${panelClass} p-4`}>
                    <div className="mb-4 flex items-center gap-2">
                      <Settings2
                        size={15}
                        className="text-indigo-400"
                      />

                      <h3 className="text-xs font-semibold">
                        Question settings
                      </h3>
                    </div>

                    {selectedQuestion ? (
                      <div className="space-y-3">
                        <div>
                          <label className={labelClass}>
                            Question label
                          </label>

                          <input
                            value={selectedQuestion.label}
                            onChange={(event) =>
                              updateQuestion(selectedQuestion.id, {
                                label: event.target.value,
                              })
                            }
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className={labelClass}>
                            Field type
                          </label>

                          <select
                            value={selectedQuestion.type}
                            onChange={(event) =>
                              updateQuestion(selectedQuestion.id, {
                                type: event.target.value as FieldType,
                              })
                            }
                            className={inputClass}
                          >
                            {fieldTypes.map((field) => (
                              <option
                                key={field.type}
                                value={field.type}
                              >
                                {field.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className={labelClass}>
                            Description / help text
                          </label>

                          <textarea
                            rows={3}
                            value={selectedQuestion.description}
                            onChange={(event) =>
                              updateQuestion(selectedQuestion.id, {
                                description: event.target.value,
                              })
                            }
                            placeholder="Explain what the client should enter..."
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className={labelClass}>
                            Placeholder
                          </label>

                          <input
                            value={selectedQuestion.placeholder}
                            onChange={(event) =>
                              updateQuestion(selectedQuestion.id, {
                                placeholder: event.target.value,
                              })
                            }
                            className={inputClass}
                          />
                        </div>

                        {["select", "radio", "checkbox"].includes(
                          selectedQuestion.type
                        ) && (
                          <div>
                            <label className={labelClass}>
                              Options
                            </label>

                            <div className="space-y-2">
                              {selectedQuestion.options.map(
                                (option, index) => (
                                  <div
                                    key={index}
                                    className="flex gap-1.5"
                                  >
                                    <input
                                      value={option}
                                      onChange={(event) => {
                                        const options = [
                                          ...selectedQuestion.options,
                                        ];

                                        options[index] =
                                          event.target.value;

                                        updateQuestion(
                                          selectedQuestion.id,
                                          { options }
                                        );
                                      }}
                                      className={inputClass}
                                    />

                                    <button
                                      onClick={() =>
                                        updateQuestion(
                                          selectedQuestion.id,
                                          {
                                            options:
                                              selectedQuestion.options.filter(
                                                (_, i) => i !== index
                                              ),
                                          }
                                        )
                                      }
                                      aria-label="Remove option"
                                      className="px-1 text-gray-500 transition hover:text-rose-400"
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                )
                              )}
                            </div>

                            <button
                              onClick={() =>
                                updateQuestion(
                                  selectedQuestion.id,
                                  {
                                    options: [
                                      ...selectedQuestion.options,
                                      `Option ${
                                        selectedQuestion.options.length + 1
                                      }`,
                                    ],
                                  }
                                )
                              }
                              className="mt-2 text-[11px] text-indigo-400 hover:text-indigo-300"
                            >
                              + Add option
                            </button>
                          </div>
                        )}

                        {/* REQUIRED TOGGLE */}

                        <div className="flex items-center justify-between border-t border-white/[0.08] pt-3">
                          <div>
                            <p className="text-xs font-medium">
                              Required field
                            </p>

                            <p className="mt-0.5 text-[10px] text-gray-500">
                              Client must answer this
                            </p>
                          </div>

                          <button
                            onClick={() =>
                              updateQuestion(
                                selectedQuestion.id,
                                {
                                  required:
                                    !selectedQuestion.required,
                                }
                              )
                            }
                            aria-label="Toggle required field"
                            aria-pressed={selectedQuestion.required}
                            className={`h-5 w-9 rounded-full p-0.5 transition ${
                              selectedQuestion.required
                                ? "bg-indigo-500"
                                : "bg-gray-700"
                            }`}
                          >
                            <span
                              className={`block h-4 w-4 rounded-full bg-white transition ${
                                selectedQuestion.required
                                  ? "translate-x-4"
                                  : ""
                              }`}
                            />
                          </button>
                        </div>

                        <button
                          onClick={() =>
                            deleteQuestion(selectedQuestion.id)
                          }
                          className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-500/20 py-2.5 text-xs text-rose-400 transition hover:bg-rose-500/10"
                        >
                          <Trash2 size={13} />
                          Delete question
                        </button>
                      </div>
                    ) : (
                      <div className="py-10 text-center">
                        <Settings2
                          size={23}
                          className="mx-auto mb-2 text-gray-600"
                        />

                        <p className="text-xs text-gray-400">
                          No question selected
                        </p>

                        <p className="mt-1 text-[10px] text-gray-600">
                          Select a question to edit its settings.
                        </p>
                      </div>
                    )}
                  </aside>
                </div>
              </>
            )}
          </>
        )}

        {/* ================================================
            FORM DETAILS
        ================================================= */}

        {activeTab === "details" && (
          <div className="space-y-4">

            {/* DETAILS HEADER */}

            <div>
              <h2 className="text-sm font-semibold">
                Form Details
              </h2>

              <p className="mt-1 text-[11px] text-gray-500">
                Configure the published form, email delivery and client responses.
              </p>
            </div>

            {/* FORM CONFIGURATION AND EMAIL SETTINGS */}

            <div className="grid gap-4 xl:grid-cols-2">

              {/* FORM CONFIGURATION */}

              <section className={`${panelClass} p-4`}>
                <div className="mb-4 flex items-center gap-2">
                  <FileText
                    size={15}
                    className="text-indigo-400"
                  />

                  <h3 className="text-xs font-semibold">
                    Form configuration
                  </h3>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className={labelClass}>
                      Form name
                    </label>

                    <input
                      value={details.formName}
                      onChange={(event) =>
                        updateDetails({
                          formName: event.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Status badge
                    </label>

                    <input
                      value={details.statusLabel}
                      onChange={(event) =>
                        updateDetails({
                          statusLabel: event.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Project stage
                    </label>

                    <input
                      value={details.projectLabel}
                      onChange={(event) =>
                        updateDetails({
                          projectLabel: event.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Welcome heading
                    </label>

                    <textarea
                      rows={2}
                      value={details.heading}
                      onChange={(event) =>
                        updateDetails({
                          heading: event.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Welcome description
                    </label>

                    <textarea
                      rows={4}
                      value={details.introduction}
                      onChange={(event) =>
                        updateDetails({
                          introduction: event.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Form sharing URL
                    </label>

                    <div className="flex gap-2">
                      <input
                        readOnly
                        value={`${
                          typeof window !== "undefined"
                            ? window.location.origin
                            : ""
                        }/client-onboarding`}
                        className={`${inputClass} min-w-0 text-gray-400`}
                      />

                      <button
                        onClick={copyFormLink}
                        title="Copy form URL"
                        className="shrink-0 rounded-lg border border-white/10 px-3 text-gray-300 transition hover:bg-white/5"
                      >
                        <Copy size={14} />
                      </button>
                    </div>

                    <p className="mt-1.5 text-[10px] text-gray-600">
                      The public client-facing route must be connected before sharing.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setActiveTab("builder");
                      setPreview(true);
                    }}
                    className="flex items-center gap-2 rounded-lg border border-indigo-400/20 bg-indigo-500/[0.06] px-3 py-2.5 text-xs text-indigo-300 transition hover:bg-indigo-500/10"
                  >
                    <Eye size={13} />
                    Preview welcome page
                    <ExternalLink size={12} />
                  </button>
                </div>
              </section>

              {/* EMAIL SETTINGS */}

              <section className={`${panelClass} p-4`}>
                <div className="mb-4 flex items-center gap-2">
                  <Mail
                    size={15}
                    className="text-indigo-400"
                  />

                  <h3 className="text-xs font-semibold">
                    Email notifications
                  </h3>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className={labelClass}>
                      Notification recipient emails
                    </label>

                    <textarea
                      rows={3}
                      value={details.recipientEmails}
                      onChange={(event) =>
                        updateDetails({
                          recipientEmails: event.target.value,
                        })
                      }
                      placeholder="admin@vaispace.com, manager@vaispace.com"
                      className={inputClass}
                    />

                    <p className="mt-1 text-[10px] text-gray-600">
                      Separate multiple email addresses with commas.
                    </p>
                  </div>

                  <div>
                    <label className={labelClass}>
                      Email subject
                    </label>

                    <input
                      value={details.emailSubject}
                      onChange={(event) =>
                        updateDetails({
                          emailSubject: event.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Notification message
                    </label>

                    <textarea
                      rows={4}
                      value={details.emailMessage}
                      onChange={(event) =>
                        updateDetails({
                          emailMessage: event.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div className="rounded-lg border border-white/[0.07] bg-[#0b0b13] p-3">
                    <div className="flex items-start gap-2">
                      <Bell
                        size={15}
                        className="mt-0.5 text-indigo-400"
                      />

                      <div>
                        <p className="text-xs font-medium">
                          Submission notifications
                        </p>

                        <p className="mt-1 text-[10px] leading-relaxed text-gray-500">
                          Admin recipients can be notified whenever a client completes the form.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* NOTIFICATION PREFERENCES */}

            <section className={`${panelClass} p-4`}>
              <div className="mb-3 flex items-center gap-2">
                <Bell
                  size={15}
                  className="text-indigo-400"
                />

                <h3 className="text-xs font-semibold">
                  Notification preferences
                </h3>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  {
                    key: "notifyOnSubmission" as const,
                    title: "Admin email notification",
                    description:
                      "Notify configured recipients when a client submits the form.",
                  },
                  {
                    key: "sendConfirmation" as const,
                    title: "Client confirmation email",
                    description:
                      "Send a confirmation to the client's submitted email address.",
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#0b0b13] p-3"
                  >
                    <div>
                      <p className="text-xs font-medium">
                        {item.title}
                      </p>

                      <p className="mt-1 text-[10px] text-gray-500">
                        {item.description}
                      </p>
                    </div>

                    <button
                      onClick={() =>
                        updateDetails({
                          [item.key]: !details[item.key],
                        })
                      }
                      aria-label={`Toggle ${item.title}`}
                      aria-pressed={details[item.key]}
                      className={`h-5 w-9 shrink-0 rounded-full p-0.5 transition ${
                        details[item.key]
                          ? "bg-indigo-500"
                          : "bg-gray-700"
                      }`}
                    >
                      <span
                        className={`block h-4 w-4 rounded-full bg-white transition ${
                          details[item.key]
                            ? "translate-x-4"
                            : ""
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <label className={labelClass}>
                  Client confirmation message
                </label>

                <textarea
                  rows={3}
                  value={details.confirmationMessage}
                  onChange={(event) =>
                    updateDetails({
                      confirmationMessage: event.target.value,
                    })
                  }
                  className={inputClass}
                />
              </div>
            </section>

            {/* FORM RESPONSES */}

            <section className={`${panelClass} overflow-hidden`}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Inbox
                      size={15}
                      className="text-indigo-400"
                    />

                    <h3 className="text-xs font-semibold">
                      Form responses
                    </h3>
                  </div>

                  <p className="mt-1 text-[10px] text-gray-500">
                    View and manage submitted client onboarding forms.
                  </p>
                </div>

                <span className="rounded-md border border-white/10 px-2 py-1 text-[10px] text-gray-400">
                  0 submissions
                </span>
              </div>

              <div className="border-b border-white/[0.07] p-3">
                <div className="relative max-w-xs">
                  <Search
                    size={13}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                  />

                  <input
                    value={responseSearch}
                    onChange={(event) =>
                      setResponseSearch(event.target.value)
                    }
                    placeholder="Search responses..."
                    className={`${inputClass} pl-8`}
                  />
                </div>
              </div>

              <div className="px-4 py-12 text-center">
                <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04]">
                  <Users
                    size={19}
                    className="text-gray-500"
                  />
                </div>

                <p className="text-xs font-medium text-gray-300">
                  No responses yet
                </p>

                <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-gray-500">
                  Client submissions will appear here once the public form and Supabase response storage are connected.
                </p>
              </div>
            </section>

            {/* SAVE DETAILS */}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                onClick={saveDraft}
                className="flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2.5 text-xs text-gray-300 transition hover:bg-white/5"
              >
                <Save size={14} />
                Save draft
              </button>

              <button
                onClick={publishForm}
                className="flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-xs font-semibold transition hover:bg-indigo-400"
              >
                <Send size={14} />
                Publish form
              </button>
            </div>
          </div>
        )}

        {/* FOOTER */}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-4 text-[10px] text-gray-600">
          <span>VAI SPACE · Client Onboarding</span>
          <span>{steps.length}-step form structure</span>
        </div>
      </div>
    </div>
  );
}

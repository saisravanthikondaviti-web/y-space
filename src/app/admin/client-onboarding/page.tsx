
"use client";

import { useMemo, useState } from "react";
import {
  Plus, Trash2, GripVertical, Settings2, Eye, Save,
  ChevronDown, ChevronRight, Copy, FileText, Type,
  AlignLeft, List, CircleDot, CheckSquare, Calendar,
  Upload, Link2, Mail, Phone, Hash, X, Monitor,
  ClipboardList, Sparkles, MoreHorizontal
} from "lucide-react";

type FieldType =
  | "text" | "textarea" | "email" | "phone" | "number"
  | "select" | "radio" | "checkbox" | "date" | "file" | "url";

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

const initialSteps: Step[] = [
  { id: 1, title: "Business & Scope", description: "Tell us about your business and project requirements.", questions: [] },
  { id: 2, title: "Contacts & PR", description: "Share the people and communication details.", questions: [] },
  { id: 3, title: "Social & Analytics", description: "Provide your social media and analytics information.", questions: [] },
  { id: 4, title: "Step 4", description: "Questions will be added soon.", questions: [] },
  { id: 5, title: "Step 5", description: "Questions will be added soon.", questions: [] },
  { id: 6, title: "Step 6", description: "Questions will be added soon.", questions: [] },
];

const fieldTypes: { type: FieldType; label: string; icon: any }[] = [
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

export default function ClientOnboardingBuilder() {
  const [steps, setSteps] = useState<Step[]>(initialSteps);
  const [activeStep, setActiveStep] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [showTypes, setShowTypes] = useState(false);
  const [notice, setNotice] = useState("");

  const currentStep = steps.find((step) => step.id === activeStep)!;
  const selectedQuestion = currentStep.questions.find((q) => q.id === selectedId);

  const updateStep = (patch: Partial<Step>) => {
    setSteps((old) => old.map((s) => s.id === activeStep ? { ...s, ...patch } : s));
  };

  const updateQuestion = (id: string, patch: Partial<Question>) => {
    setSteps((old) => old.map((s) => s.id !== activeStep ? s : {
      ...s,
      questions: s.questions.map((q) => q.id === id ? { ...q, ...patch } : q),
    }));
  };

  const addQuestion = (type: FieldType) => {
    const question = makeQuestion(type);
    updateStep({ questions: [...currentStep.questions, question] });
    setSelectedId(question.id);
    setShowTypes(false);
  };

  const deleteQuestion = (id: string) => {
    updateStep({ questions: currentStep.questions.filter((q) => q.id !== id) });
    if (selectedId === id) setSelectedId(null);
  };

  const duplicateQuestion = (q: Question) => {
    const copy = { ...q, id: crypto.randomUUID(), label: `${q.label} (Copy)` };
    updateStep({ questions: [...currentStep.questions, copy] });
    setSelectedId(copy.id);
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const next = [...currentStep.questions];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    updateStep({ questions: next });
  };

  const saveDraft = () => {
    try {
      localStorage.setItem("vaispace-onboarding-builder-draft", JSON.stringify(steps));
      setNotice("Draft saved in this browser.");
      setTimeout(() => setNotice(""), 3000);
    } catch {
      setNotice("Unable to save draft in this browser.");
    }
  };

  const publish = () => {
    setNotice("Publishing will be enabled after Supabase is connected.");
    setTimeout(() => setNotice(""), 3500);
  };

  const previewField = (q: Question) => {
    const common = "w-full rounded-xl border border-white/10 bg-[#101019] px-4 py-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-indigo-500";
    if (q.type === "textarea") return <textarea className={common} placeholder={q.placeholder} rows={4} />;
    if (q.type === "select") return <select className={common}><option value="">Select an option</option>{q.options.map((o, i) => <option key={i}>{o}</option>)}</select>;
    if (q.type === "radio" || q.type === "checkbox") return <div className="space-y-3">{q.options.map((o, i) => <label key={i} className="flex items-center gap-3 text-sm text-gray-300"><input type={q.type === "radio" ? "radio" : "checkbox"} name={q.id} />{o}</label>)}</div>;
    if (q.type === "file") return <input type="file" className={common} />;
    const inputType = q.type === "phone" ? "tel" : q.type === "url" ? "url" : q.type;
    return <input type={inputType} className={common} placeholder={q.placeholder} />;
  };

  return (
    <div className="min-h-screen bg-[#090910] text-white">
      <div className="mx-auto max-w-[1500px] px-4 py-7 md:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-indigo-400">
              <Sparkles size={14} /> VAI SPACE / ADMIN
            </div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Form Builder</h1>
            <p className="mt-1 text-sm text-gray-500">Create and manage your client onboarding experience.</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setPreview(!preview)} className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-gray-300 hover:bg-white/5">
              <Eye size={16} /> {preview ? "Edit form" : "Preview"}
            </button>
            <button onClick={saveDraft} className="flex items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/10 px-4 py-2.5 text-sm text-indigo-300 hover:bg-indigo-500/20">
              <Save size={16} /> Save draft
            </button>
            <button onClick={publish} className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2.5 text-sm font-semibold hover:opacity-90">
              Publish form
            </button>
          </div>
        </div>

        {notice && <div className="mb-5 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-200">{notice}</div>}

        {preview ? (
          <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#11111b] p-6 md:p-10">
            <div className="mb-8">
              <p className="text-xs uppercase tracking-[0.2em] text-indigo-400">Client onboarding</p>
              <h2 className="mt-3 text-2xl font-semibold">{currentStep.title}</h2>
              <p className="mt-2 text-sm text-gray-400">{currentStep.description}</p>
              <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${activeStep / 6 * 100}%` }} /></div>
              <p className="mt-2 text-xs text-gray-500">Step {activeStep} of 6</p>
            </div>
            {currentStep.questions.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-gray-500">No questions have been added to this step yet.</p> :
              <div className="space-y-6">{currentStep.questions.map((q) => <div key={q.id}><label className="mb-2 block text-sm font-medium">{q.label}{q.required && <span className="ml-1 text-rose-400">*</span>}</label>{q.description && <p className="mb-3 text-xs text-gray-500">{q.description}</p>}{previewField(q)}</div>)}</div>}
          </div>
        ) : (
          <>
            <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {steps.map((step, index) => (
                <button key={step.id} onClick={() => { setActiveStep(step.id); setSelectedId(null); }} className={`rounded-2xl border p-4 text-left transition ${activeStep === step.id ? "border-indigo-400/50 bg-indigo-500/10" : "border-white/10 bg-[#11111a] hover:border-white/20"}`}>
                  <div className="mb-3 flex items-center justify-between">
                    <span className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs font-semibold ${activeStep === step.id ? "bg-indigo-500 text-white" : "bg-white/5 text-gray-400"}`}>{index + 1}</span>
                    <span className="text-[10px] text-gray-500">{step.questions.length} fields</span>
                  </div>
                  <p className="text-sm font-medium">{step.title}</p>
                </button>
              ))}
            </div>

            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
              <section className="min-w-0 rounded-2xl border border-white/10 bg-[#11111a] p-5 md:p-7">
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-indigo-400">STEP {activeStep} / 6</p>
                    <h2 className="mt-1 text-xl font-semibold">{currentStep.title}</h2>
                    <p className="mt-1 text-xs text-gray-500">Manage the questions shown in this step.</p>
                  </div>
                  <button onClick={() => setShowTypes(!showTypes)} className="flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold hover:bg-indigo-400">
                    <Plus size={16} /> Add question
                  </button>
                </div>

                {showTypes && <div className="mb-6 rounded-2xl border border-indigo-400/20 bg-[#0c0c15] p-4">
                  <div className="mb-3 flex items-center justify-between"><p className="text-sm font-medium">Choose a field type</p><button onClick={() => setShowTypes(false)}><X size={17} className="text-gray-500" /></button></div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {fieldTypes.map(({ type, label, icon: Icon }) => <button key={type} onClick={() => addQuestion(type)} className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-3 text-left text-xs text-gray-300 hover:border-indigo-400/40 hover:bg-indigo-500/10"><Icon size={15} />{label}</button>)}
                  </div>
                </div>}

                <div className="mb-6 space-y-3">
                  <label className="block text-xs font-medium text-gray-400">STEP TITLE</label>
                  <input value={currentStep.title} onChange={(e) => updateStep({ title: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0c0c15] px-4 py-3 text-sm outline-none focus:border-indigo-500" />
                  <label className="block pt-2 text-xs font-medium text-gray-400">STEP DESCRIPTION</label>
                  <textarea rows={2} value={currentStep.description} onChange={(e) => updateStep({ description: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0c0c15] px-4 py-3 text-sm outline-none focus:border-indigo-500" />
                </div>

                <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">Questions</h3><span className="text-xs text-gray-500">{currentStep.questions.length} total</span></div>
                {currentStep.questions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/10 px-5 py-12 text-center">
                    <ClipboardList size={30} className="mx-auto mb-3 text-gray-600" />
                    <p className="text-sm font-medium text-gray-300">No questions in this step yet</p>
                    <p className="mt-1 text-xs text-gray-500">Add a question to start building this section.</p>
                    <button onClick={() => setShowTypes(true)} className="mt-4 text-sm font-medium text-indigo-400">+ Add your first question</button>
                  </div>
                ) : currentStep.questions.map((q, index) => (
                  <div key={q.id} className={`mb-3 rounded-xl border p-4 ${selectedId === q.id ? "border-indigo-400/40 bg-indigo-500/5" : "border-white/10 bg-[#0c0c15]"}`}>
                    <div className="flex items-start gap-3">
                      <div className="mt-1 flex flex-col gap-1 text-gray-600">
                        <button onClick={() => moveQuestion(index, -1)} disabled={index === 0} title="Move up" className="disabled:opacity-20"><ChevronDown className="rotate-180" size={15} /></button>
                        <GripVertical size={16} />
                        <button onClick={() => moveQuestion(index, 1)} disabled={index === currentStep.questions.length - 1} title="Move down" className="disabled:opacity-20"><ChevronDown size={15} /></button>
                      </div>
                      <button onClick={() => setSelectedId(selectedId === q.id ? null : q.id)} className="min-w-0 flex-1 text-left">
                        <p className="truncate text-sm font-medium">{q.label}</p>
                        <p className="mt-1 text-xs text-gray-500">{fieldTypes.find((f) => f.type === q.type)?.label} · {q.required ? "Required" : "Optional"}</p>
                      </button>
                      <button onClick={() => duplicateQuestion(q)} title="Duplicate" className="rounded-lg p-2 text-gray-500 hover:bg-white/5 hover:text-white"><Copy size={15} /></button>
                      <button onClick={() => deleteQuestion(q.id)} title="Delete" className="rounded-lg p-2 text-gray-500 hover:bg-rose-500/10 hover:text-rose-400"><Trash2 size={15} /></button>
                    </div>
                  </div>
                ))}
              </section>

              <aside className="rounded-2xl border border-white/10 bg-[#11111a] p-5">
                <div className="mb-5 flex items-center gap-2"><Settings2 size={17} className="text-indigo-400" /><h3 className="text-sm font-semibold">Question settings</h3></div>
                {selectedQuestion ? (
                  <div className="space-y-4">
                    <div><label className="mb-2 block text-xs text-gray-400">QUESTION LABEL</label><input value={selectedQuestion.label} onChange={(e) => updateQuestion(selectedQuestion.id, { label: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0c0c15] px-3 py-3 text-sm outline-none focus:border-indigo-500" /></div>
                    <div><label className="mb-2 block text-xs text-gray-400">FIELD TYPE</label><select value={selectedQuestion.type} onChange={(e) => updateQuestion(selectedQuestion.id, { type: e.target.value as FieldType })} className="w-full rounded-xl border border-white/10 bg-[#0c0c15] px-3 py-3 text-sm">{fieldTypes.map((f) => <option key={f.type} value={f.type}>{f.label}</option>)}</select></div>
                    <div><label className="mb-2 block text-xs text-gray-400">DESCRIPTION / HELP TEXT</label><textarea rows={3} value={selectedQuestion.description} onChange={(e) => updateQuestion(selectedQuestion.id, { description: e.target.value })} placeholder="Explain what the client should enter..." className="w-full rounded-xl border border-white/10 bg-[#0c0c15] px-3 py-3 text-sm outline-none focus:border-indigo-500" /></div>
                    <div><label className="mb-2 block text-xs text-gray-400">PLACEHOLDER</label><input value={selectedQuestion.placeholder} onChange={(e) => updateQuestion(selectedQuestion.id, { placeholder: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0c0c15] px-3 py-3 text-sm outline-none focus:border-indigo-500" /></div>
                    {["select", "radio", "checkbox"].includes(selectedQuestion.type) && <div><label className="mb-2 block text-xs text-gray-400">OPTIONS</label><div className="space-y-2">{selectedQuestion.options.map((option, index) => <div key={index} className="flex gap-2"><input value={option} onChange={(e) => { const options = [...selectedQuestion.options]; options[index] = e.target.value; updateQuestion(selectedQuestion.id, { options }); }} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0c0c15] px-3 py-2 text-sm outline-none" /><button onClick={() => updateQuestion(selectedQuestion.id, { options: selectedQuestion.options.filter((_, i) => i !== index) })} className="text-gray-500 hover:text-rose-400"><X size={16} /></button></div>)}</div><button onClick={() => updateQuestion(selectedQuestion.id, { options: [...selectedQuestion.options, `Option ${selectedQuestion.options.length + 1}`] })} className="mt-3 text-xs text-indigo-400">+ Add option</button></div>}
                    <div className="flex items-center justify-between border-t border-white/10 pt-4"><div><p className="text-sm font-medium">Required field</p><p className="mt-1 text-xs text-gray-500">Client must answer this question</p></div><button onClick={() => updateQuestion(selectedQuestion.id, { required: !selectedQuestion.required })} className={`h-6 w-11 rounded-full p-1 transition ${selectedQuestion.required ? "bg-indigo-500" : "bg-gray-700"}`}><span className={`block h-4 w-4 rounded-full bg-white transition ${selectedQuestion.required ? "translate-x-5" : ""}`} /></button></div>
                    <button onClick={() => deleteQuestion(selectedQuestion.id)} className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/20 py-3 text-sm text-rose-400 hover:bg-rose-500/10"><Trash2 size={15} /> Delete question</button>
                  </div>
                ) : <div className="py-10 text-center"><Settings2 size={26} className="mx-auto mb-3 text-gray-600" /><p className="text-sm text-gray-400">Select a question to edit its settings.</p><p className="mt-2 text-xs text-gray-600">Or add a new question to this step.</p></div>}
              </aside>
            </div>
          </>
        )}
        <div className="mt-6 flex items-center justify-between text-xs text-gray-600"><span>VAI SPACE · Client Onboarding Builder</span><span>6-step form structure</span></div>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  FileText,
  Lock,
  Save,
  Send,
} from "lucide-react";
import {
  publishLegalDocumentAction,
  saveLegalDraftAction,
} from "@/actions/legal";
import { formatNdjamenaDate } from "@/lib/formatters";
import type { Database, LegalDocType } from "@/types/database.types";

type LegalDocRow = Database["public"]["Tables"]["legal_documents"]["Row"];

interface DirectionLegalBoardProps {
  documents: LegalDocRow[];
  acceptanceCounts: Record<string, number>;
}

const DOC_TYPE_LABELS: Record<LegalDocType, string> = {
  cgu: "Conditions Générales d'Utilisation (CGU)",
  privacy_policy: "Politique de confidentialité",
};

export function DirectionLegalBoard({
  documents,
  acceptanceCounts,
}: DirectionLegalBoardProps) {
  const router = useRouter();

  // Formulaire vide : aucun contenu juridique inventé ou prérempli
  const [docType, setDocType] = useState<LegalDocType>("cgu");
  const [draftId, setDraftId] = useState<string | null>(null);
  const [version, setVersion] = useState("");
  const [title, setTitle] = useState("");
  const [contentMarkdown, setContentMarkdown] = useState("");
  const [busyAction, setBusyAction] = useState<"draft" | "publish" | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const currentCgu = documents.find(
    (d) => d.doc_type === "cgu" && d.is_current && d.status === "published"
  );
  const currentPrivacy = documents.find(
    (d) =>
      d.doc_type === "privacy_policy" &&
      d.is_current &&
      d.status === "published"
  );

  const resetForm = (nextType?: LegalDocType) => {
    if (nextType) setDocType(nextType);
    setDraftId(null);
    setVersion("");
    setTitle("");
    setContentMarkdown("");
  };

  const loadDraftIntoForm = (doc: LegalDocRow) => {
    setFeedback(null);
    setDocType(doc.doc_type);
    setDraftId(doc.id);
    setVersion(doc.version);
    setTitle(doc.title);
    setContentMarkdown(doc.content_markdown);
  };

  const handleSaveDraft = async () => {
    setFeedback(null);
    setBusyAction("draft");
    try {
      const res = await saveLegalDraftAction({
        docType,
        version,
        title,
        contentMarkdown,
        draftId,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible d'enregistrer le brouillon.",
        });
        return;
      }

      if (res.draftId) {
        setDraftId(res.draftId);
      }
      setFeedback({
        type: "success",
        message:
          "Brouillon légal enregistré (non publié — non visible à l'inscription).",
      });
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handlePublish = async () => {
    setFeedback(null);
    setBusyAction("publish");
    try {
      const res = await publishLegalDocumentAction({
        docType,
        version,
        title,
        contentMarkdown,
        draftId,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de publier cette version.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `Version officielle publiée et activée pour ${DOC_TYPE_LABELS[docType]}. L'historique précédent reste immuable.`,
      });
      resetForm();
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
          Direction uniquement • Conformité & versions légales
        </p>
        <h1 className="mt-1 text-2xl font-bold">
          Documents légaux versionnés (CGU & Confidentialité)
        </h1>
        <p className="mt-1.5 text-sm text-emerald-100">
          Rédigez des brouillons puis publiez explicitement les textes officiels
          exigés à l’inscription. Chaque version publiée et chaque acceptation
          historique sont conservées de manière immuable.
        </p>
      </section>

      {/* État de disponibilité pour l'inscription */}
      {(!currentCgu || !currentPrivacy) && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
          <div className="space-y-1 text-xs">
            <p className="text-sm font-bold">
              Inscription publique bloquée : document(s) légal(aux) actif(s)
              manquant(s)
            </p>
            <ul className="list-disc pl-4">
              {!currentCgu && (
                <li>
                  Aucune version active publiée pour les{" "}
                  <strong>CGU</strong> (`cgu`).
                </li>
              )}
              {!currentPrivacy && (
                <li>
                  Aucune version active publiée pour la{" "}
                  <strong>Politique de confidentialité</strong> (`privacy_policy`).
                </li>
              )}
            </ul>
            <p>
              Tant que les deux documents ne sont pas publiés avec{" "}
              <code>is_current = true</code>, l’inscription partenaire reste
              bloquée.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-brand-emerald-soft/40 text-brand-forest"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Rédaction brouillon & publication */}
      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {draftId
                ? "Modifier le brouillon sélectionné"
                : "Rédiger une nouvelle version"}
            </h2>
            <p className="text-xs text-slate-600">
              Aucun texte juridique n’est prérempli ni inventé. Saisissez le
              texte officiel validé par la Direction.
            </p>
          </div>
          {draftId && (
            <button
              type="button"
              onClick={() => resetForm()}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Nouveau document vierge
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Type de document
            </label>
            <select
              value={docType}
              disabled={Boolean(draftId) || busyAction !== null}
              onChange={(e) => setDocType(e.target.value as LegalDocType)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm disabled:bg-slate-100"
            >
              <option value="cgu">CGU (`cgu`)</option>
              <option value="privacy_policy">
                Politique de confidentialité (`privacy_policy`)
              </option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Numéro / code de version <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              placeholder="Ex. 1.0 ou 2026-12"
              value={version}
              disabled={busyAction !== null}
              onChange={(e) => setVersion(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-forest"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Titre officiel <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              placeholder="Saisir le titre officiel"
              value={title}
              disabled={busyAction !== null}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-forest"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Contenu officiel (Markdown / texte){" "}
            <span className="text-red-600">*</span>
          </label>
          <textarea
            rows={8}
            placeholder="Saisissez le texte juridique officiel (20 caractères minimum)..."
            value={contentMarkdown}
            disabled={busyAction !== null}
            onChange={(e) => setContentMarkdown(e.target.value)}
            className="w-full rounded-2xl border border-slate-200 p-3.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
          />
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-2 rounded-xl border border-brand-forest bg-white px-4 py-2.5 text-xs font-semibold text-brand-forest hover:bg-brand-emerald-soft/40 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {busyAction === "draft"
              ? "Enregistrement..."
              : "Enregistrer le brouillon"}
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handlePublish}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-forest px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {busyAction === "publish"
              ? "Publication..."
              : "Publier cette version officielle"}
          </button>
        </div>
      </section>

      {/* Historique & brouillons */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <FileText className="h-4 w-4 text-brand-forest" />
          Versions enregistrées ({documents.length})
        </h2>

        {documents.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
            Aucun document légal ni brouillon enregistré pour le moment.
          </div>
        ) : (
          documents.map((doc) => {
            const acceptCount = acceptanceCounts[doc.id] ?? 0;
            const isDraft = doc.status === "draft";

            return (
              <div
                key={doc.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {doc.title}
                      </span>
                      <span className="rounded-full bg-brand-surface px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {DOC_TYPE_LABELS[doc.doc_type]} • v{doc.version}
                      </span>
                      {doc.is_current && doc.status === "published" ? (
                        <span className="rounded-full bg-brand-emerald-soft px-2.5 py-0.5 text-xs font-semibold text-brand-forest">
                          Version active à l’inscription
                        </span>
                      ) : isDraft ? (
                        <span className="rounded-full bg-brand-orange-soft px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                          Brouillon non publié
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          <Lock className="h-3 w-3" />
                          Archivée (immuable)
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {isDraft
                        ? `Brouillon mis à jour le ${formatNdjamenaDate(doc.updated_at)}`
                        : `Publiée le ${formatNdjamenaDate(doc.published_at)} • ${acceptCount} acceptation(s) enregistrée(s)`}
                      {" • "}SHA-256 : <code>{doc.content_sha256.slice(0, 12)}…</code>
                    </p>
                  </div>

                  {isDraft && (
                    <button
                      type="button"
                      onClick={() => loadDraftIntoForm(doc)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Charger ce brouillon
                    </button>
                  )}
                </div>

                <details className="mt-3 rounded-2xl bg-brand-surface px-3.5 py-2.5 text-xs text-slate-700">
                  <summary className="cursor-pointer font-semibold text-slate-800">
                    Consulter le texte ({doc.content_markdown.length} caractères)
                  </summary>
                  <pre className="mt-2 whitespace-pre-wrap font-sans leading-relaxed text-slate-700">
                    {doc.content_markdown}
                  </pre>
                </details>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

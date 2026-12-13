import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DocumentListItem, UploadedDocument } from '../types/study';

interface PdfUploadCardProps {
  activeDoc: UploadedDocument | null;
  documents: DocumentListItem[];
  isUploading: boolean;
  uploadError: string | null;
  onUploadFile: (file: File) => Promise<void>;
  onSelectDocument: (doc: DocumentListItem) => void;
  onDeleteDocument: (docId: string) => Promise<void>;
  onClearError: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function estimateReadMinutes(wordCount: number): number {
  return Math.max(1, Math.round(wordCount / 200));
}

export function PdfUploadCard({
  activeDoc,
  documents,
  isUploading,
  uploadError,
  onUploadFile,
  onSelectDocument,
  onDeleteDocument,
  onClearError,
}: PdfUploadCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    onClearError();
    await onUploadFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    await handleFiles(e.dataTransfer.files);
  };

  return (
    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Study Document Workspace</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Drop lecture slides, textbook chapters, or revision sheets to extract text for AI chat, summaries, and quizzes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          {isUploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Extracting PDF...</span>
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{activeDoc ? 'Upload Another PDF' : 'Choose PDF File'}</span>
            </>
          )}
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => void handleDrop(e)}
        onClick={() => !isUploading && fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`group rounded-xl border-2 border-dashed px-6 py-8 text-center transition-all duration-150 ${
          isDragging
            ? 'border-blue-500 bg-blue-50/70'
            : 'border-slate-200 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/35'
        }`}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white border border-slate-200 text-blue-600 shadow-xs mb-3 transition-transform duration-150 group-hover:-translate-y-0.5">
          {isUploading ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <FileText className="h-5 w-5" aria-hidden="true" />
          )}
        </div>
        <p className="text-sm font-semibold text-slate-900">
          {isUploading
            ? 'Extracting pages and indexing study text...'
            : 'Drag and drop your PDF notes here, or click to browse'}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Text-based PDF files up to 20 MB · Multi-document switching supported
        </p>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
          <div className="flex-1">{uploadError}</div>
          <button
            type="button"
            onClick={onClearError}
            className="text-xs font-medium text-red-700 hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeDoc && (
        <div className="mt-5 border-t border-slate-200 pt-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 shrink-0">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {activeDoc.filename}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                  Ready · {activeDoc.pageCount}{' '}
                  {activeDoc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                  {activeDoc.wordCount.toLocaleString()} words · ~
                  {estimateReadMinutes(activeDoc.wordCount)} min read ·{' '}
                  {formatBytes(activeDoc.sizeBytes)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPreview((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              <span>{showPreview ? 'Hide Excerpt' : 'Inspect Extracted Text'}</span>
              {showPreview ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {showPreview && (
            <div className="mt-3.5 rounded-xl border border-slate-200 bg-slate-50/90 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-slate-600">
                  Extracted Text Preview
                </span>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {activeDoc.charCount.toLocaleString()} characters
                </span>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap max-h-52 overflow-y-auto">
                {activeDoc.preview}
              </p>
            </div>
          )}
        </div>
      )}

      {documents.length > 0 && (
        <div className="mt-5 border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-xs font-semibold text-slate-600">
              Session Document Library ({documents.length})
            </p>
            <span className="text-xs text-slate-400">
              Click any document to make it active
            </span>
          </div>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 overflow-hidden">
            {documents.map((doc) => {
              const isSelected = activeDoc?.docId === doc.id;
              return (
                <div
                  key={doc.id}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm transition-colors ${
                    isSelected ? 'bg-blue-50/60' : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectDocument(doc)}
                    className={`flex-1 text-left truncate transition-colors ${
                      isSelected
                        ? 'font-semibold text-blue-700'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    {doc.filename}
                  </button>
                  <span className="hidden sm:inline text-xs text-slate-500 font-mono tabular-nums shrink-0">
                    {doc.pageCount}p · {doc.wordCount.toLocaleString()}w
                  </span>
                  <button
                    type="button"
                    onClick={() => void onDeleteDocument(doc.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                    aria-label={`Remove ${doc.filename}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

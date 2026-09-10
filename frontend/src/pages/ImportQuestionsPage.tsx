<<<<<<< HEAD
import { useRef, useState } from 'react';
import { BackButton } from '../components/BackButton';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { importApi } from '../api/importApi';
import { ApiRequestError } from '../api/client';
import { ImportSummary } from '../types';

export function ImportQuestionsPage() {
=======
import { DragEvent, useRef, useState } from 'react';
import { importApi } from '../api/importApi';
import { ApiRequestError } from '../api/client';
import { ImportSummary } from '../types';
import { BackButton } from '../components/BackButton';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';

export function ImportQuestionsPage() {
  const inputRef = useRef<HTMLInputElement>(null);
>>>>>>> origin/main
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
<<<<<<< HEAD
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleUpload() {
    if (!file) return;
    setUploading(true);
    setError(null);
    setSummary(null);
    try {
      const result = await importApi.uploadCsv(file);
      setSummary(result);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <BackButton to="/" />
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Import Questions</h1>
        <p className="text-slate-400 mt-1">
          Upload a CSV of CCNA questions. Format:{' '}
          <code className="text-brand-300 text-xs">
            external_id,day_number,topic,question_type,question,option_a..f,correct_answers,explanation
          </code>
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <div
          className="border-2 border-dashed border-ink-500 rounded-lg p-8 text-center hover:border-brand-500 transition-colors cursor-pointer"
          onClick={() => inputRef.current?.click()}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <p className="text-slate-300">{file ? file.name : 'Click to select a CSV file'}</p>
          <p className="text-slate-500 text-sm mt-1">or drag and drop</p>
        </div>

        <div className="flex items-center gap-3">
          <Button onClick={handleUpload} disabled={!file || uploading}>
            {uploading ? 'Uploading…' : 'Upload and Import'}
          </Button>
          {file && (
            <Button variant="ghost" onClick={() => setFile(null)} disabled={uploading}>
              Clear
            </Button>
          )}
        </div>

        {uploading && <LoadingSpinner label="Parsing and importing…" />}
        {error && <ErrorMessage message={error} />}
      </Card>

      {summary && (
        <Card className="p-6 space-y-4">
          <h2 className="font-semibold text-slate-100">Import Summary</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <SummaryStat label="Total Rows" value={summary.totalRows} />
            <SummaryStat label="Valid" value={summary.validRows} accent="text-brand-400" />
            <SummaryStat label="Invalid" value={summary.invalidRows} accent="text-red-400" />
            <SummaryStat label="Imported" value={summary.importedCount} accent="text-brand-400" />
          </div>

          {summary.errors.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-slate-300 mb-2">Row Errors</h3>
              <div className="max-h-64 overflow-y-auto border border-ink-600 rounded-lg divide-y divide-ink-700">
                {summary.errors.map((e, idx) => (
                  <div key={idx} className="px-3 py-2 text-sm flex gap-3">
                    <span className="text-slate-500 shrink-0">Row {e.row}</span>
                    <span className="text-red-300">{e.error}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}
=======

  function chooseFile(next: File | null) {
    setSummary(null); setError(null); setFile(next);
  }
  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    chooseFile(event.dataTransfer.files[0] ?? null);
  }
  async function upload() {
    if (!file) return;
    setUploading(true); setError(null); setSummary(null);
    try { setSummary(await importApi.uploadCsv(file)); }
    catch (err) { setError(err instanceof ApiRequestError ? err.message : 'Import failed'); }
    finally { setUploading(false); }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <BackButton to="/" />
      <div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">Question bank</p><h1 className="mt-1 text-3xl font-black text-white">Import Questions</h1><p className="mt-2 text-sm leading-6 text-slate-500">The backend validates each record independently and imports only valid questions in a transaction.</p></div>
      <Card className="p-6">
        <div onDragOver={(event) => event.preventDefault()} onDrop={onDrop} onClick={() => inputRef.current?.click()} className="cursor-pointer rounded-2xl border-2 border-dashed border-ink-500 bg-ink-900/30 px-6 py-12 text-center transition hover:border-brand-500/70 hover:bg-brand-500/5">
          <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
          <div className="text-3xl text-brand-400">↑</div><p className="mt-3 font-semibold text-slate-200">{file ? file.name : 'Drop a CSV here or click to browse'}</p><p className="mt-1 text-xs text-slate-500">Maximum file size: 5 MB</p>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3"><Button onClick={() => void upload()} disabled={!file || uploading}>{uploading ? 'Importing…' : 'Validate & Import'}</Button>{file && <Button variant="ghost" onClick={() => chooseFile(null)} disabled={uploading}>Clear</Button>}<a href="/questions-template.csv" download className="ml-auto text-sm font-semibold text-brand-400 hover:text-brand-300">Download CSV template</a></div>
        <p className="mt-4 break-words rounded-xl bg-ink-900/50 p-3 font-mono text-[11px] leading-5 text-slate-500">external_id,day_number,topic,question_type,question,option_a,option_b,option_c,option_d,option_e,option_f,correct_answers,explanation</p>
        {uploading && <LoadingSpinner label="Parsing, validating, and importing…" />}{error && <div className="mt-4"><ErrorMessage message={error} /></div>}
      </Card>

      {summary && <Card className="p-6">
        <h2 className="text-lg font-bold text-white">Import Summary</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat label="Total rows" value={summary.totalRows} /><Stat label="Imported" value={summary.importedCount} good /><Stat label="Invalid" value={summary.invalidRows} bad /><Stat label="Batch" value={summary.batchId ? 'Saved' : '—'} /></div>
        {summary.validQuestions.length > 0 && <div className="mt-6"><h3 className="mb-2 text-sm font-semibold text-brand-300">Valid questions ({summary.validQuestions.length})</h3><div className="max-h-56 overflow-y-auto rounded-xl border border-ink-600">{summary.validQuestions.map((item) => <div key={`${item.row}-${item.externalId ?? item.question}`} className="border-b border-ink-700 px-4 py-3 text-sm last:border-b-0"><span className="mr-3 text-slate-500">Row {item.row}</span><span className="text-slate-300">Day {item.dayNumber} — {item.topic}</span><p className="mt-1 truncate text-xs text-slate-500">{item.question}</p></div>)}</div></div>}
        {summary.errors.length > 0 && <div className="mt-6"><h3 className="mb-2 text-sm font-semibold text-red-300">Invalid questions ({summary.errors.length})</h3><div className="max-h-64 overflow-y-auto rounded-xl border border-red-900/60">{summary.errors.map((item, index) => <div key={`${item.row}-${index}`} className="border-b border-red-950 px-4 py-3 text-sm last:border-b-0"><span className="mr-3 text-slate-500">Row {item.row}</span><span className="text-red-300">{item.error}</span></div>)}</div></div>}
      </Card>}
>>>>>>> origin/main
    </div>
  );
}

<<<<<<< HEAD
function SummaryStat({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <div className="bg-ink-700/50 rounded-lg p-3">
      <div className={`text-xl font-bold ${accent ?? 'text-slate-100'}`}>{value}</div>
      <div className="text-slate-400 text-xs mt-0.5">{label}</div>
    </div>
  );
}
=======
function Stat({ label, value, good, bad }: { label: string; value: string | number; good?: boolean; bad?: boolean }) {
  return <div className="rounded-xl border border-ink-600 bg-ink-900/50 p-4"><div className={`text-xl font-black ${good ? 'text-brand-400' : bad ? 'text-red-400' : 'text-white'}`}>{value}</div><div className="mt-1 text-xs text-slate-500">{label}</div></div>;
}
>>>>>>> origin/main

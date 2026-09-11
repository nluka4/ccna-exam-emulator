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
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);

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
    </div>
  );
}

function Stat({ label, value, good, bad }: { label: string; value: string | number; good?: boolean; bad?: boolean }) {
  return <div className="rounded-xl border border-ink-600 bg-ink-900/50 p-4"><div className={`text-xl font-black ${good ? 'text-brand-400' : bad ? 'text-red-400' : 'text-white'}`}>{value}</div><div className="mt-1 text-xs text-slate-500">{label}</div></div>;
}
